import { getLang } from '../i18n/i18n.ts';

/**
 * Lazy single-channel narrator for Hindi & English event audio clips.
 * Reuses one HTMLAudioElement so skipping, muting, or language-switching
 * cleanly cancels previous playback without overlapping voices.
 */
export class Narrator {
  enabled = false;
  private el: HTMLAudioElement;
  private gen = 0;
  private lastClip: string | null = null;
  private waiters: (() => void)[] = [];
  private listeners: (() => void)[] = [];

  constructor() {
    this.el = new Audio();
    this.el.preload = 'none';
    const settle = () => this.resolveWaiters();
    this.el.addEventListener('ended', settle);
    this.el.addEventListener('error', settle);
  }

  onChange(fn: () => void): void {
    this.listeners.push(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  private resolveWaiters(): void {
    if (!this.waiters.length) return;
    const list = this.waiters.splice(0);
    for (const fn of list) fn();
  }

  /** Enable or disable narration. Turning on immediately narrates currentClip if given. */
  setEnabled(on: boolean, currentClip: string | null = this.lastClip): void {
    if (this.enabled === on) return;
    this.enabled = on;
    this.emit();
    if (!on) {
      this.stop();
      return;
    }
    if (currentClip) this.play(currentClip);
  }

  /** Play the audio clip for an event id (or 'intro'), cancelling any active playback. */
  play(clipId: string): void {
    this.lastClip = clipId;
    if (!this.enabled) return;
    const myGen = ++this.gen;
    this.resolveWaiters();
    this.el.pause();
    const lang = getLang();
    this.el.src = `${import.meta.env.BASE_URL}audio/${lang}/${clipId}.mp3`;
    this.el.play().catch((err: unknown) => {
      if (myGen !== this.gen) return;
      const name = err instanceof DOMException ? err.name : '';
      // AbortError happens normally on fast skipping; NotAllowedError if autoplay is blocked.
      if (name === 'NotAllowedError') {
        this.enabled = false;
        this.emit();
      }
      this.resolveWaiters();
    });
  }

  /** Stop active playback without disabling the user's audio preference. */
  stop(): void {
    ++this.gen;
    this.el.pause();
    if (this.el.readyState > 0) this.el.currentTime = 0;
    this.resolveWaiters();
  }

  /**
   * Resolves once the current clip ends (or immediately if disabled/idle/errored).
   * Used by StoryEngine autoplay so narration is never cut off mid-sentence.
   */
  whenEnded(forGen = this.gen): Promise<void> {
    if (!this.enabled || forGen !== this.gen || this.el.ended || this.el.paused || this.el.error) {
      return Promise.resolve();
    }
    return new Promise(resolve => {
      this.waiters.push(resolve);
    });
  }

  get currentGen(): number {
    return this.gen;
  }
}
