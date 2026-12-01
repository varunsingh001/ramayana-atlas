# Branding prompts (Nano Banana Pro): logo, landing hero, social card (v2, modern)

v1 prompts produced dated, low-quality results: words like "painterly", "storybook", "calligraphic flair", "decorative flourish" and "flat vector" pull models toward vintage clip art. v2 asks for **contemporary, premium** output and lists what to avoid.

## Settings that matter
- **Output resolution: choose 2K or 4K** in Nano Banana Pro (the default is lower). Set the aspect ratio in the UI too, not only in the prompt.
- **Attach `art/raw/sheet.jpg`** as a style reference for anything with characters.
- **One change at a time:** if a result is close, reply with an edit ("make the lighting warmer", "simplify the background") instead of regenerating from scratch. Nano Banana is strongest at iterative edits.
- **Map rule:** never let the model draw a map of India or political borders (they'd be inaccurate; the site must follow the Government of India depiction). Keep "no maps, no borders".
- Generate the hero **without text**; the site sets title and tagline in HTML (sharp, bilingual, searchable).

Tagline: **"Walk the epic, place by place."** / **"स्थान-स्थान पर रामायण की यात्रा"**

---

## 1. Logo mark

A strong mark is **one bold shape carrying one idea**, recognisable as a silhouette at 32 px. Stacking symbols (e.g. a candle over an arrow) makes each one weak. Explore first, then refine one.

### 1a. Explore: four concepts in one image
```
A logo design exploration board: a 2x2 grid of four distinct modern logo marks for "Ramayana Yatra", an interactive map that tells the Indian epic Ramayana as a journey. Each mark sits centred on its own rounded-square tile of deep indigo #1E2A5A, separated by white gutters. Every mark is a single bold, simple, geometric shape in a smooth saffron #E8873A to gold #F5B942 gradient: one idea per mark, strong silhouette, generous negative space, works at 32 px, no small details, no text.

1. (top left) MAP PIN + BOW: a location map pin whose curved outline is formed by a drawn archer's bow, with the arrow's point forming the pin's sharp tip pointing down.
2. (top right) SETU ARC: five rounded stepping stones rising in a smooth arch like a bridge, the last stone glowing brighter, like a destination.
3. (bottom left) BOW MONOGRAM: a bold letter "R" whose curved bowl is a drawn bow and whose leg is the arrow, shooting forward.
4. (bottom right) LEAP ARC: one confident sweeping arc trajectory across a small rising sun disc, suggesting Hanuman's leap, made of a single brush-free geometric stroke.

Contemporary premium brand design, like a top design studio's identity work: flat, crisp vector-quality edges, perfect geometry. Avoid: candles, flames on top of other symbols, multiple combined icons, ornaments, gold filigree, gradients with texture, people, faces, deities, text, maps, country borders, vintage style. Square 1:1, 4K.
```

### 1b. Refine the chosen concept (example: Map pin + bow)
```
A single modern logo mark for "Ramayana Yatra": a location map pin whose entire outline is formed by a drawn archer's bow (the bow's curve makes the pin's round top), with the bowstring as the pin's inner edge and the arrow running vertically through it so the arrowhead forms the pin's sharp tip at the bottom. One unified shape, bold and balanced, with clever negative space where the string meets the arrow. Smooth saffron #E8873A to gold #F5B942 gradient on the mark, centred on a deep indigo #1E2A5A rounded-square tile. Flat, crisp, vector-quality edges, perfect symmetry, no texture, no shadow. Must stay recognisable at 32 px. Avoid: candles, flames, extra symbols, thin hairlines, ornaments, text, people, maps, country borders. Square 1:1, 4K.
```
For other concepts, keep the same structure and swap the description (e.g. *"five rounded stepping stones rising in a single smooth arch like a bridge; the last stone glows brighter"*). Ask for **"the same mark in solid white on transparent-looking flat magenta #FF00FF"** to get a version that can be cut out for the header.

## 2. Wordmark (logo + name)

```
A clean modern horizontal logo lockup: on the left the attached logo mark (rounded indigo tile with a saffron-gold bow-and-arrow path). To its right the name "Ramayana Yatra" set in a contemporary geometric sans-serif, semi-bold, generous letter spacing, in warm off-white #FFF6E6; directly beneath, smaller, "रामायण यात्रा" in a matching modern Devanagari sans-serif in saffron #F5B942. Minimal, premium, perfectly kerned, exact spelling, crisp vector-quality edges. Solid deep indigo #141C3A background. Avoid: serif flourishes, calligraphy, ornaments, gradients on text, drop shadows, vintage styling, maps, borders. Wide 4:1, 4K.
```
(Ask for a second version "on a solid white background with the text in deep indigo #1E2A5A" for light contexts.)

## Character references (use these, not the whole sheet)
Run `uv run tools/export_refs.py` → `art/refs/<id>.png`: one full-resolution image per character on white. **Attach the four separately, in this order: `rama.png`, `sita.png`, `lakshmana.png`, `hanuman.png`.** A whole 8-character sheet makes each figure tiny and the model drops details (e.g. Hanuman's mace).

Character block (paste into any prompt with the heroes; descriptions match the current sheet):
```
CHARACTERS (match the attached reference images exactly, one image per character, same order):
1. RAMA (image 1): blue skin, dark hair in a topknot, green tunic over a yellow dhoti, holds a tall dark wooden bow in his left hand, quiver of arrows on his back.
2. SITA (image 2): fair skin, long black braid, red-orange sari with gold border and a veil over her head, hands joined in namaste.
3. LAKSHMANA (image 3): golden skin, hair in a topknot, saffron-yellow tunic with brown leather straps and belt, holds a bow, quiver on his back.
4. HANUMAN (image 4): vanara hero with a monkey face and muzzle, reddish-brown fur, muscular, silver-grey helmet-crown, grey loincloth, long curling tail. He MUST be holding his gada (a large round-headed mace) in his RIGHT hand, resting on his right shoulder, clearly visible and not hidden behind anyone.
All four face the viewer in a three-quarter view; faces, hands and weapons fully visible; no one overlaps Hanuman's mace.
```

## 3. Landing hero (behind the intro card): attach the four reference images

```
A breathtaking cinematic key art still in the style of a modern high-end 3D animated feature film (stylised characters, physically based rendering, global illumination, volumetric god rays, soft depth of field, rich colour grading). Render the characters as polished 3D versions of the attached reference images, keeping the same faces, costumes, colours and chibi proportions.

[paste the CHARACTER block here]

Scene, golden hour: the four heroes stand together on a rocky headland in the lower right third, in a three-quarter view toward the viewer, looking out to sea with resolve. Behind them, a long causeway of floating stones (the Setu) arcs across luminous turquoise shallows toward a distant misty island crowned by a faint golden city. Far left and behind: a lush river valley with stone ghats and tiny warm diya lights. Dramatic sky with a warm amber sun low on the horizon, clouds catching pink and gold light, a few birds. Sense of wonder and adventure; clean, uncluttered composition.

Composition for a website: the left 40% of the frame is open sky and soft sea with low detail (space for a title). Avoid: characters seen from behind, missing or hidden weapons, extra characters, painting texture, watercolour, vintage tones, sepia, parchment, flat clip art, oversaturation, text, logos, watermark, maps, country borders. 16:9, 4K, razor sharp.
```
**Phone version:** same prompt with *"Vertical 9:16. Characters in the lower third; top 40% open sky for a title."*

### Fixing a near-miss (edit the image you like; don't regenerate)
Attach the generated image plus `art/refs/hanuman.png`, then:
```
Edit only Hanuman, keeping everything else exactly the same. Make him match the attached Hanuman reference: silver-grey helmet-crown, reddish-brown fur, grey loincloth, curling tail, and holding a large round-headed golden-bronze gada (mace) in his right hand resting on his right shoulder, clearly visible. Same lighting and 3D style as the rest of the image.
```
The same pattern works for any character ("Edit only Sita…").

## 4. Social sharing card (1200×630): attach the four reference images and the logo mark

```
A premium social media preview card, 1.91:1. Right 55%: the four heroes rendered as a polished modern 3D animated-film still (same faces, costumes and proportions as the attached references), standing together on a shoreline at golden hour in a three-quarter view facing the viewer, with the stone causeway of the Setu glowing behind them toward a distant island, volumetric light and soft depth of field.

[paste the CHARACTER block here]

Left 45%: a smooth deep indigo #141C3A to midnight-blue gradient panel blending softly into the image, holding the attached logo mark (small), the title "Ramayana Yatra" in a bold contemporary geometric sans-serif in warm white, the tagline "Walk the epic, place by place." in a lighter weight in saffron #F5B942, and a small "रामायण यात्रा". Exact spelling, crisp text, strong contrast, everything at least 60 px from the edges, legible as a small thumbnail. Avoid: characters from behind, missing weapons, vintage, parchment, ornate frames, serif flourishes, clutter, watermark, maps, country borders. 4K.
```

---

## After generating
Save to `art/raw/` as `emblem.png`, `wordmark.png`, `hero.png`, `hero-portrait.png`, `og.png`. The code then: exports favicon and app-icon sizes (32/180/192/512) from the emblem, places the text-free hero behind the intro card with HTML title, tagline and button, resizes `og.png` to 1200×630 into `public/og.png` for Open Graph, and adds an "AI-generated with Nano Banana Pro" credit in About.
