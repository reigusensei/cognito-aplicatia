# Decorul Cognito: prompturile pentru ChatGPT și numele fișierelor

Prototipul ia imaginile din acest dosar după nume. Dacă un fișier lipsește, folosește un fundal neutru.

## Cum se lucrează
- Toate imaginile se fac într-o singură conversație ChatGPT. La primul mesaj atașezi cele două imagini de referință din acest dosar, `referinta-desene.png` și `referinta-obiecte.png`, decupate din modelul lui Andrei fără interfață și fără albastru, apoi lipești stilul de bază.
- Fiecare imagine se cere într-un mesaj separat, la cea mai mare dimensiune oferită, în formatul scris lângă ea. Fiecare prompt se termină cu trimiterea la regulile anti-AI.
- Obiectele și emblemele se cer pe fond transparent. Dacă fondul nu iese transparent, se cere negru uniform, iar decuparea o face agentul.
- Texturile (pergament, lemn) se cer fără margini și fără umbre. Dacă nu se îmbină perfect, le repară agentul.
- Dacă o imagine iese tot „de AI” (strălucire, albastru, prea curată, scris inventat): `Redo it: remove all glow, shine and any blue; flatter light, matte, more irregular, no text; it must look like a scanned original.`

## Stilul de bază și regulile anti-AI (primul mesaj)
```
I am designing a desktop app for studying medicine. I will ask you for a series of separate images that must all share exactly the style of the two attached reference images: Renaissance anatomical drawings in the manner of Leonardo da Vinci's notebooks, and antique brass instruments with old leather books. Keep their subjects, palette and mood. Do not copy any of their text or interface elements.

Drawings: iron-gall brown ink and red chalk (sanguine) on aged laid paper, fine cross-hatching, light construction lines, visible paper grain, chain lines, light foxing. Flat, even light, as in a museum scan of an original sheet.

Objects: aged brass with patina and fine scratches, worn leather, dull glass, dark wood. Soft natural daylight from one window, as in a museum object photograph.

Anti-AI rules, apply to every image:
- It must look like a real scanned 16th-century sheet or a real photograph of a real object, not like a digital or AI-generated image.
- Imperfect, hand-made lines: uneven pressure, small ink blots, slight bleed into the paper, corrections, lines that do not meet perfectly.
- Natural irregularity: asymmetric composition, uneven aging of the paper, real dust and wear; nothing perfectly clean or perfectly symmetrical.
- Moderate detail density with calm empty areas; no over-sharpening, no over-detailed clutter, no smooth airbrushed gradients, no plastic or waxy surfaces.
- Matte surfaces; no glow, no shine bloom, no sparkles, no light rays, no lens flare, no dramatic or cinematic lighting, no HDR.
- No blue, cyan, teal or neon anywhere; no holograms or glowing elements.
- No text of any kind: no letters, words, numbers, mirror writing, pseudo-handwriting, labels, signatures or watermarks.

Reply "ok" and wait for my first request.
```

## Prima tranșă (deblochează prototipul)
| Fișier | Format | Promptul |
|---|---|---|
| `fundal-pergament.png` | pătrat | `Seamless tileable texture of aged laid paper, warm parchment tone, subtle grain, faint chain lines, very light foxing. No drawing, no borders, no shadows, even lighting. Follow the style and anti-AI rules from my first message.` |
| `fundal-lemn.png` | pătrat | `Seamless tileable texture of very dark walnut wood, matte, fine natural grain, slight wear. No borders, no shadows, even lighting. Follow the style and anti-AI rules from my first message.` |
| `antet-acasa.png` | lat | `A wide sheet from a Renaissance notebook: a study of the human figure in a circle and square (proportion study), a heart study and a profile head study, arranged on the right two thirds. The left third is empty paper for a title. Follow the style and anti-AI rules from my first message.` |
| `antet-tyto.png` | lat | `A wide notebook sheet: a barn owl studied from two angles, with a small study of an eye and a skull, arranged on the right two thirds. Left third empty paper. Follow the style and anti-AI rules from my first message.` |
| `antet-statistici.png` | lat | `A wide notebook sheet: geometric construction studies, a proportional compass and a few measured diagrams of the human body, on the right two thirds. Left third empty paper. Follow the style and anti-AI rules from my first message.` |
| `antet-apis.png` | lat | `A wide notebook sheet: a honeybee studied from above and from the side, with small studies of a wing and a honeycomb cell, on the right two thirds. Left third empty paper. Follow the style and anti-AI rules from my first message.` |
| `obiect-sfera.png` | pătrat, transparent | `A single antique brass armillary sphere on a small wooden base, isolated on a transparent background. Follow the style and anti-AI rules from my first message.` |
| `obiect-carti.png` | pătrat, transparent | `A small stack of three old leather-bound books with worn spines, one slightly open, isolated on a transparent background. Follow the style and anti-AI rules from my first message.` |
| `obiect-microscop.png` | portret, transparent | `A single 18th-century brass microscope, isolated on a transparent background. Follow the style and anti-AI rules from my first message.` |
| `emblema-cognito.png` | pătrat, transparent | `An engraved emblem: a caduceus inside a thin circle, drawn in sepia ink like a copperplate engraving, isolated on a transparent background. Follow the style and anti-AI rules from my first message.` |

## A doua tranșă
| Fișier | Format | Promptul |
|---|---|---|
| `antet-corvus.png` | lat | `A wide notebook sheet: a raven studied in profile and in flight, with a small study of a feather, on the right two thirds. Left third empty paper. Follow the style and anti-AI rules from my first message.` |
| `antet-biblioteca.png` | lat | `A wide notebook sheet: studies of open books, a lectern and a quill, on the right two thirds. Left third empty paper. Follow the style and anti-AI rules from my first message.` |
| `emblema-apis.png` | pătrat, transparent | `An engraved emblem of a honeybee, sepia ink, copperplate engraving style, isolated on a transparent background. Follow the style and anti-AI rules from my first message.` |
| `emblema-corvus.png` | pătrat, transparent | `An engraved emblem of a raven, sepia ink, copperplate engraving style, isolated on a transparent background. Follow the style and anti-AI rules from my first message.` |
| `emblema-tyto.png` | pătrat, transparent | `An engraved emblem of a barn owl, sepia ink, copperplate engraving style, isolated on a transparent background. Follow the style and anti-AI rules from my first message.` |
| `coloana-laterala.png` | portret | `A tall narrow notebook sheet: a study of an old man's head in profile, with a few anatomical studies of the neck muscles below it. Follow the style and anti-AI rules from my first message.` |
| `obiect-clepsidra.png` | portret, transparent | `A single antique hourglass with a brass and wood frame, isolated on a transparent background. Follow the style and anti-AI rules from my first message.` |
| `obiect-pana.png` | pătrat, transparent | `A quill pen resting next to a small glass inkwell, isolated on a transparent background. Follow the style and anti-AI rules from my first message.` |
| `obiect-craniu.png` | pătrat, transparent | `A single old human skull, ivory with age, matte, isolated on a transparent background. Follow the style and anti-AI rules from my first message.` |

## Plăcile materiilor (pătrat, câte un singur subiect pe foaie)
| Fișier | Promptul |
|---|---|
| `materie-genetica.png` | `A single study on one notebook sheet, centered, with generous empty paper around it: a double helix drawn as an anatomical study, with a small study of paired chromosomes. Follow the style and anti-AI rules from my first message.` |
| `materie-farmacologie.png` | `A single study on one notebook sheet, centered, with generous empty paper around it: a mortar and pestle with a few medicinal plant studies. Follow the style and anti-AI rules from my first message.` |
| `materie-histologie.png` | `A single study on one notebook sheet, centered, with generous empty paper around it: tissue cells and layers as seen under a lens, drawn in ink and red chalk. Follow the style and anti-AI rules from my first message.` |
| `materie-fiziologie.png` | `A single study on one notebook sheet, centered, with generous empty paper around it: the heart and the great vessels, with small arrows of flow. Follow the style and anti-AI rules from my first message.` |
| `materie-fiziopatologie.png` | `A single study on one notebook sheet, centered, with generous empty paper around it: a diseased lung beside a healthy lung, comparative study. Follow the style and anti-AI rules from my first message.` |
| `materie-anatopatologie.png` | `A single study on one notebook sheet, centered, with generous empty paper around it: a dissected organ on a tray with a scalpel, comparative study. Follow the style and anti-AI rules from my first message.` |
| `materie-embriologie.png` | `A single study on one notebook sheet, centered, with generous empty paper around it: the stages of a human embryo in a row. Follow the style and anti-AI rules from my first message.` |
| `materie-microbiologie.png` | `A single study on one notebook sheet, centered, with generous empty paper around it: microorganisms as seen under an early microscope, with a small microscope study. Follow the style and anti-AI rules from my first message.` |
