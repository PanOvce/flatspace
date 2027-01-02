# Credits for bundled files

Everything listed here except the typeface is [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/): free for any use, no credit required. We give it anyway.

## Models from Poly Haven

The licence was checked on each model's page and at <https://polyhaven.com/license> on 2027-01-02.

| File in `catalogue/` | Original | Author | Licence | Changes |
|---|---|---|---|---|
| `chair.glb` | [School Chair 01](https://polyhaven.com/a/SchoolChair_01) | Ethan Place | CC0 1.0 | Seat and frame split into two parts |
| `armchair.glb` | [Modern Arm Chair 01](https://polyhaven.com/a/modern_arm_chair_01) | Vibrant Nordic | CC0 1.0 | - |
| `ceiling-lamp.glb` | [Modern Ceiling Lamp 01](https://polyhaven.com/a/modern_ceiling_lamp_01) | James Ray Cock | CC0 1.0 | Cord 320 mm shorter, bulb inside the globe removed |
| `desk-lamp.glb` | [Industrial Pipe Lamp](https://polyhaven.com/a/industrial_pipe_lamp) | Mateusz Sadek | CC0 1.0 | Pieces joined into body and bulb |

All four [catalogue models](catalogue/): made from the 1k glTF download, moved to the origin, textures scaled to 512 pixels or less, materials renamed to the part ids of the item type, saved as one `.glb`.

## Made for Flatspace

The [23 catalogue thumbnails](catalogue/thumbnails/) are rendered from our own items and the models above by `src/catalogue/thumbnails/render.ts`.

## Typeface

[Figtree](https://github.com/erikdkennedy/figtree) by Erik Kennedy and the Figtree Project Authors, under the [SIL Open Font License 1.1](figtree-licence.txt), not CC0. The files in `src/app/fonts/` are the unchanged Latin and extended Latin parts from Google Fonts.
