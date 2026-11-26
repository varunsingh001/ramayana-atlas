# Character art prompts (Nano Banana Pro)

Goal: cartoon character figures for the map tokens. They must read clearly at about 50 px tall and be stylistically consistent. Original designs based on traditional Ramayana iconography, **not** copies of any film's character designs or actors' likenesses.

## Workflow
1. Run **Prompt 1** (the full sheet). Regenerate until all eight characters look right together.
2. If one character is off, run **Prompt 2** for that character and attach the good sheet as a style reference.
3. Save results as PNG (full resolution) into `art/raw/`:
   - the sheet as `art/raw/sheet.png`, and/or
   - individual images as `art/raw/<id>.png` with ids `rama, sita, lakshmana, bharata, vishvamitra, hanuman, sugriva, ravana`
4. Tell Claude. It will remove the magenta background, trim, export 2× sprites, and switch the tokens over. The coloured disc under each figure keeps the trail colour, so garment colours can be traditional.

---

## Prompt 1: full character sheet (one image)

```
A character sheet of eight original cartoon characters from the Indian epic Ramayana, in a polished modern animated-feature style: stylized 3D look with soft cel shading, clean bold outlines, rounded friendly shapes, large expressive eyes, warm saturated colours. Chibi proportions, about 3 heads tall, so each figure reads clearly at a very small size. Respectful, dignified, reverent depiction of revered figures, family-friendly, no gore.

Layout: a 4 x 2 grid on a square 1:1 canvas, one character per cell, all the same height and scale, each centred in its cell with generous empty space between cells (no overlapping). Every character is full body, standing, facing the viewer in a slight three-quarter pose, feet visible, in a calm heroic stance. Background is a single flat solid magenta colour (#FF00FF) everywhere, with no gradient, no floor, no shadow, no scenery, no text, no labels, no borders.

Top row, left to right:
1. RAMA: young prince in forest exile, serene and kind, deep blue skin, dark hair tied up in a topknot with a small gold ornament, ochre-yellow dhoti and a light shawl, gold armlets, holding a tall wooden bow with a quiver of arrows on his back.
2. SITA: graceful young princess, warm fair skin, long black braid, red and gold sari with a soft veil over her head, small gold jewellery, gentle smile, hands held together.
3. LAKSHMANA: Rama's younger brother, fair golden skin, alert and protective expression, hair in a topknot, saffron-orange dhoti, holding a bow, quiver on his back.
4. BHARATA: Rama's brother living as an ascetic, dusky skin, matted hair in a topknot, simple bark-brown and green garments, reverently holding a pair of golden wooden sandals (padukas) against his chest.

Bottom row, left to right:
5. VISHVAMITRA: elderly sage, long flowing white beard, hair in a high matted bun, saffron robes, rudraksha bead necklace, holding a tall wooden staff, wise stern expression.
6. HANUMAN: heroic vanara (monkey hero) with a clearly monkey face and muzzle, reddish-orange fur, strong muscular build, small golden crown, red loincloth, a long curling tail raised behind him, holding a large golden mace (gada) on his shoulder, brave and devoted expression.
7. SUGRIVA: vanara king with a clearly monkey face, brown fur, golden crown and royal jewellery, olive-green garment, a long tail, proud and regal expression.
8. RAVANA: imposing demon king of Lanka with ten heads (one large central head with four smaller heads fanned to each side, all the same face), each wearing a golden crown, dark skin, thick moustache, rich black and gold royal armour with a red cape, confident proud stance. Grand and intimidating but cartoon-friendly, not scary or grotesque.

Consistent lighting from the top left across all eight characters. High resolution, crisp edges, game sprite quality.
```

**2D variant:** replace the first sentence's style with:
`in a vibrant hand-drawn 2D cartoon style inspired by classic Indian storybook illustration: flat colours with simple shading, thick clean ink outlines,`

---

## Prompt 2: one character, matching the sheet (attach the sheet as reference)

```
Using the attached image as the exact style reference (same art style, outline weight, shading, proportions and colour palette), create a single image of [CHARACTER NAME] from that sheet: full body, standing, facing the viewer in a slight three-quarter pose, feet visible, centred, filling about 80% of the image height. Square 1:1 canvas. Background: one flat solid magenta colour (#FF00FF) everywhere, with no gradient, no floor shadow, no scenery, no text. [Paste that character's description from the sheet prompt.] High resolution, crisp edges.
```

---

## Optional extras (for later scenes)
Same Prompt 2 format, same style reference:
- **Jatayu**: noble giant vulture with golden-brown feathers and a kind, brave face, wings half spread.
- **Vibhishana**: Ravana's righteous brother, one head, dark skin, simple gold crown, white and gold garments, hands folded in greeting.
- **Kumbhakarna**: enormous sleepy giant with a crown, round belly and a friendly, drowsy face.
- **Jambavan**: wise old bear king with grey-black fur, a crown and a walking staff.
- **Angada**: young vanara prince, monkey face, light brown fur, crown and armlets.
- **Royal Rama** (for the coronation): Rama in a tall golden crown and royal yellow silk with jewels, seated or standing.
