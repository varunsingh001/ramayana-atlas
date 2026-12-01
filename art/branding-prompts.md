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

## 1. Logo emblem (app-icon style)

```
A modern minimalist logo mark for "Ramayana Yatra", an interactive map that tells the Indian epic Ramayana as a journey. Contemporary app-icon design, in the spirit of today's premium travel and education brands. Concept: a single bold geometric arrow-and-bow shape, an elegant curved bow whose arrow becomes a path sweeping forward to the upper right, ending in a small glowing point like a diya flame or a destination marker. Use negative space cleverly; maximum 3 colours: deep saffron #E8873A to warm gold #F5B942 smooth gradient on the mark, with a rich indigo #1E2A5A rounded-square background tile. Crisp clean edges, perfect symmetry and balance, subtle soft inner glow, no texture. Must read clearly at 32 px. Avoid: ornate details, vintage or antique style, parchment, clip art, religious kitsch, gold foil filigree, thin lines, text, people, maps, country borders. Square 1:1, ultra sharp, 4K.
```
Variation to try: replace the concept with *"a stylised footprint-trail of dots that curves into the shape of a bow"* or *"a minimal monoline Setu bridge of stepping stones forming an upward arc"*.

## 2. Wordmark (logo + name)

```
A clean modern horizontal logo lockup: on the left the attached logo mark (rounded indigo tile with a saffron-gold bow-and-arrow path). To its right the name "Ramayana Yatra" set in a contemporary geometric sans-serif, semi-bold, generous letter spacing, in warm off-white #FFF6E6; directly beneath, smaller, "रामायण यात्रा" in a matching modern Devanagari sans-serif in saffron #F5B942. Minimal, premium, perfectly kerned, exact spelling, crisp vector-quality edges. Solid deep indigo #141C3A background. Avoid: serif flourishes, calligraphy, ornaments, gradients on text, drop shadows, vintage styling, maps, borders. Wide 4:1, 4K.
```
(Ask for a second version "on a solid white background with the text in deep indigo #1E2A5A" for light contexts.)

## 3. Landing hero (behind the intro card): attach the character sheet

```
A breathtaking cinematic key art still in the style of a modern high-end 3D animated feature film (stylised characters, physically based rendering, global illumination, volumetric god rays, soft depth of field, rich colour grading). Use the attached character sheet as the exact design reference for the characters: same faces, costumes and chibi proportions, rendered in polished 3D.

Scene, wide establishing shot at golden hour: Rama (blue skin, bow), Sita (red sari, veil), Lakshmana (bow and quiver) and Hanuman (mace on his shoulder) stand on a rocky headland in the lower right, seen from slightly behind, gazing out over a vast glowing sea. From the shore a long causeway of floating stones (the Setu) arcs across luminous turquoise shallows toward a distant misty island crowned by a faint golden city. Behind them, a lush river valley with stone ghats and tiny warm diya lights. Dramatic sky: warm amber sun low on the horizon, soft clouds catching pink and gold light, a few birds. Sense of scale, wonder and adventure; clean, uncluttered composition.

Composition for a website: the left 40% of the frame is open sky and soft sea with low detail (space for a title). Avoid: painting texture, watercolour, vintage tones, sepia, parchment, flat clip art, oversaturation, text, logos, watermark, maps, country borders. 16:9, 4K, razor sharp.
```
**Phone version:** same prompt with *"Vertical 9:16. Characters in the lower third; top 40% open sky for a title."*

## 4. Social sharing card (1200×630): attach the character sheet and the logo mark

```
A premium social media preview card, 1.91:1. Right 55%: the four heroes (Rama, Sita, Lakshmana, Hanuman) from the attached character sheet, rendered as a polished modern 3D animated-film still, standing on a shoreline at golden hour with the stone causeway of the Setu glowing behind them toward a distant island, with volumetric light and soft depth of field. Left 45%: a smooth deep indigo #141C3A to midnight-blue gradient panel blending softly into the image, holding the attached logo mark (small), the title "Ramayana Yatra" in a bold contemporary geometric sans-serif in warm white, and the tagline "Walk the epic, place by place." in a lighter weight in saffron #F5B942, plus a small "रामायण यात्रा". Exact spelling, crisp text, strong contrast, everything at least 60 px from the edges, legible as a small thumbnail. Avoid: vintage, parchment, ornate frames, serif flourishes, clutter, watermark, maps, country borders. 4K.
```

---

## After generating
Save to `art/raw/` as `emblem.png`, `wordmark.png`, `hero.png`, `hero-portrait.png`, `og.png`. The code then: exports favicon and app-icon sizes (32/180/192/512) from the emblem, places the text-free hero behind the intro card with HTML title, tagline and button, resizes `og.png` to 1200×630 into `public/og.png` for Open Graph, and adds an "AI-generated with Nano Banana Pro" credit in About.
