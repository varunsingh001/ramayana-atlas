# Branding prompts (Nano Banana Pro): logo, landing hero, social card

Style should match the character sheet (`art/raw/sheet.jpg`): attach it as a **style reference** in every prompt below so the characters look the same as on the map.

**Map rule:** never let the model draw a map of India or any political borders. Generated outlines are inaccurate and would break the requirement that India's boundary follow the Government of India depiction. Every prompt below says "no maps, no borders"; keep it.

**Text tip:** Nano Banana Pro renders text well, but generate each asset **twice**: once with the text baked in, and once **without text**. The text-free version lets the site set the title in HTML, which stays sharp, translates (English / हिन्दी) and is readable by search engines and screen readers. Use the baked-text version for the social card, where HTML isn't possible.

Tagline options (pick one, use it everywhere):
- **"Walk the epic, place by place."** / हिन्दी: **"स्थान-स्थान पर रामायण की यात्रा"**
- "From Ayodhya to Lanka: the Ramayana, mapped." / "अयोध्या से लंका तक: नक्शे पर रामायण"
- "Every step of the epic, on the land where it happened."

---

## 1. Logo emblem (square, for header, favicon and app icon)

```
Design a logo emblem for an educational website called "Ramayana Yatra" (a journey through the Indian epic Ramayana on an illustrated map). A circular emblem: a golden bow (Kodanda) drawn back with an arrow pointing forward to the upper right, as if setting out on a journey. Behind it, a small glowing clay diya flame and a few soft rays of a rising sun. Inside the circle, a gentle hint of landscape: a winding river and a stepping-stone path (suggesting the Setu) curving toward a distant small island. Colour palette: saffron orange #E8873A, deep gold #F2C230, warm maroon #6B1F1A and cream #F6ECD6. Clean modern flat vector style with subtle depth, bold simple shapes that stay recognisable at 32 pixels, thin gold outline ring. Respectful and joyful, not religious kitsch. No text inside the emblem, no maps, no country borders, no people. Centred on a single flat solid magenta background (#FF00FF), with no gradient, no shadow and no other elements. Square 1:1, high resolution.
```

## 2. Wordmark lockup (horizontal logo with name)

```
A horizontal logo lockup for "Ramayana Yatra": on the left, a circular emblem with a golden drawn bow and arrow pointing right, a small diya flame and soft sunrise rays in saffron, gold and maroon (exactly like the attached emblem if provided). To its right, the words "Ramayana Yatra" in an elegant modern serif with subtle Indian calligraphic flair (graceful curves on the R and Y, a small decorative flourish), deep maroon #6B1F1A with a thin gold edge. Under the name, a small line in Devanagari: "रामायण यात्रा" in matching style. Clean, premium, minimal, perfectly legible, correct spelling. No maps, no borders, no people. Flat solid magenta background (#FF00FF), no gradient. Wide 3:1 canvas, high resolution.
```

## 3. Landing hero (first page, behind the "Begin the journey" card)

Attach `art/raw/sheet.jpg` as the character style reference.

```
A wide cinematic illustration for the landing page of "Ramayana Yatra", an educational journey through the Indian epic Ramayana. Use the attached character sheet as the exact style reference for the characters (same chibi proportions, outlines, shading and costumes).

Scene: at golden hour, Rama (blue skin, bow), Sita (red sari, veil), Lakshmana (bow, quiver) and Hanuman (monkey hero with a mace) walk together along a winding path, seen from behind and slightly to the side, looking toward the horizon. The path leads past a sacred river with stone ghats and small temples, through green forest and over gentle hills, then down to a shining sea where a long causeway of stones (the Setu) stretches toward a misty, distant island with a faint golden city on a hill. Warm sunrise light, saffron and gold sky, a few birds, small diyas glowing along the riverbank, soft atmospheric depth. Painterly modern animated-film quality, rich but not cluttered.

Composition: the characters in the lower right third; the left 40% of the image is calm sky and soft landscape with low detail, left clear for a title and button to be placed on top later. No text, no logos, no watermark, no maps, no country borders. Aspect ratio 16:9, high resolution.
```

**Mobile variant:** same prompt but "Aspect ratio 9:16 (portrait). Characters in the lower half; the top 35% is calm sky left clear for a title."

## 4. Social sharing card (WhatsApp / X / Facebook preview, 1200×630)

Attach the character sheet (and the emblem, if made).

```
A social media preview card for "Ramayana Yatra", aspect ratio 1.91:1 (1200 by 630). Use the attached character sheet as the style reference. On the right half: Rama, Sita, Lakshmana and Hanuman in the same chibi animated style, standing together on a riverbank at golden hour with diyas glowing and the stone causeway of the Setu stretching to a distant island behind them. On the left half, over a calm saffron-to-cream gradient sky, the title "Ramayana Yatra" in an elegant modern serif in deep maroon with a thin gold edge, and below it the tagline "Walk the epic, place by place." in a clean modern sans-serif, plus a small line "रामायण यात्रा". Spelling must be exactly correct. Generous margins, everything important at least 60 px from the edges, readable when shown small. No maps, no country borders, no watermark.
```

---

## After generating
Save the PNGs to `art/raw/` as `emblem.png`, `wordmark.png`, `hero.png` (and `hero-portrait.png`), `og.png`. Then the code needs to:
- key out the magenta on the emblem and wordmark (same method as `tools/cut_sprites.py`) and export the favicon sizes (32, 180, 192, 512);
- put the text-free hero behind the intro card, with the title, tagline and button in HTML;
- copy `og.png` (resized to 1200×630) to `public/og.png` for the Open Graph tags;
- add credits to the About dialog (AI-generated with Nano Banana Pro from original prompts).
