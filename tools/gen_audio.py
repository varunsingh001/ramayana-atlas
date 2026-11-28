# /// script
# requires-python = ">=3.11"
# dependencies = ["edge-tts>=7.0.0"]
# ///
"""Generate Hindi and English narration MP3 clips for every event + intro.

Usage:
  uv run tools/gen_audio.py           # generate missing clips
  uv run tools/gen_audio.py --force   # regenerate all clips
"""

from __future__ import annotations

import argparse
import asyncio
import json
import re
from pathlib import Path
import edge_tts

ROOT = Path(__file__).resolve().parent.parent
EVENTS_PATH = ROOT / "public/data/events.json"
HI_PATH = ROOT / "public/data/hi.json"
I18N_TS = ROOT / "src/i18n/i18n.ts"
OUT_DIR = ROOT / "public/audio"

VOICES = {
    "en": ("en-IN-PrabhatNeural", "-6%"),
    "hi": ("hi-IN-MadhurNeural", "-6%"),
}
CONCURRENCY = 6


def clean_speech(text: str) -> str:
    text = text.replace("\u2014", ", ").replace("\u2013", ", ")
    text = re.sub(r"\s+", " ", text).strip()
    return text


def join_spoken(lang: str, *parts: str) -> str:
    end_punct = (".", "!", "?", "।")
    out: list[str] = []
    sep = "।" if lang == "hi" else "."
    for raw in parts:
        s = clean_speech(raw)
        if not s:
            continue
        if not s.endswith(end_punct):
            s += sep
        out.append(s)
    return " ".join(out)


def read_en_intro() -> tuple[str, str]:
    src = I18N_TS.read_text(encoding="utf-8")
    m_title = re.search(r"appTitle:\s*'([^']+)'", src)
    m_intro = re.search(r"introText:\s*'([^']+)'", src)
    if not m_title or not m_intro:
        raise RuntimeError("Could not extract appTitle/introText from src/i18n/i18n.ts")
    return m_title.group(1), m_intro.group(1)


def build_jobs() -> list[tuple[str, str, str, Path]]:
    events = json.loads(EVENTS_PATH.read_text(encoding="utf-8"))["events"]
    hi = json.loads(HI_PATH.read_text(encoding="utf-8"))
    hi_events: dict[str, dict[str, str]] = hi["events"]
    en_title, en_intro = read_en_intro()

    jobs: list[tuple[str, str, str, Path]] = []
    jobs.append(("en", "intro", join_spoken("en", en_title, en_intro), OUT_DIR / "en/intro.mp3"))
    jobs.append(("hi", "intro", join_spoken("hi", hi["ui"]["appTitle"], hi["ui"]["introText"]), OUT_DIR / "hi/intro.mp3"))

    for ev in events:
        eid = ev["id"]
        jobs.append((
            "en",
            eid,
            join_spoken("en", ev["title"], ev["text"], ev["significance"]),
            OUT_DIR / f"en/{eid}.mp3",
        ))
        hev = hi_events[eid]
        jobs.append((
            "hi",
            eid,
            join_spoken("hi", hev["title"], hev["text"], hev["significance"]),
            OUT_DIR / f"hi/{eid}.mp3",
        ))
    return jobs


async def synth_one(sem: asyncio.Semaphore, lang: str, clip_id: str, text: str, dest: Path) -> int:
    voice, rate = VOICES[lang]
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(".mp3.tmp")
    async with sem:
        for attempt in range(1, 4):
            try:
                comm = edge_tts.Communicate(text, voice=voice, rate=rate)
                await comm.save(str(tmp))
                size = tmp.stat().st_size
                if size < 1000:
                    raise RuntimeError(f"Clip too small ({size} bytes)")
                tmp.replace(dest)
                return size
            except Exception:
                if tmp.exists():
                    tmp.unlink()
                if attempt == 3:
                    raise
                await asyncio.sleep(1.5 * attempt)
    return 0


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--force", action="store_true", help="Regenerate existing files")
    parser.add_argument("--limit", type=int, default=0, help="Only process first N missing clips")
    args = parser.parse_args()

    jobs = build_jobs()
    todo = [j for j in jobs if args.force or not j[3].exists() or j[3].stat().st_size < 1000]
    if args.limit > 0:
        todo = todo[: args.limit]

    print(f"Total clips: {len(jobs)} | Generating: {len(todo)}")
    if not todo:
        return

    sem = asyncio.Semaphore(CONCURRENCY)
    done = 0
    total_bytes = 0

    async def run_job(job: tuple[str, str, str, Path]) -> None:
        nonlocal done, total_bytes
        lang, eid, text, dest = job
        sz = await synth_one(sem, lang, eid, text, dest)
        done += 1
        total_bytes += sz
        if done % 15 == 0 or done == len(todo):
            print(f"  [{done}/{len(todo)}] {lang}/{eid}.mp3 ({sz // 1024} KB)")

    await asyncio.gather(*(run_job(j) for j in todo))

    all_sizes = sum(p.stat().st_size for p in OUT_DIR.rglob("*.mp3"))
    print(f"Generated {done} clips ({total_bytes / (1024 * 1024):.2f} MB). Total audio size: {all_sizes / (1024 * 1024):.2f} MB")


if __name__ == "__main__":
    asyncio.run(main())
