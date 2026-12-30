# Surface appearance and fish vision

## Matched surface experiment

Reproduce from the project root after the expanded capture and v2b run. Use a fresh model output directory. Keep Unreal slot 9 free.

```powershell
.\build-school.ps1
.venv\Scripts\python python/capture_surfaces.py python/runs/recognition-surfaces
.venv\Scripts\python python/train_surfaces.py
.venv\Scripts\python python/surface_sheet.py python/runs/recognition-surfaces Local/recognition-materials
```

The bench samples eight views at each of two distances for the same 116 structures. It exports the left eye before gain, original G8, exposure, visibility and local 3D coordinates reconstructed from Unreal scene depth. The Python material pass uses those coordinates only for rendering. It varies tint and scalar pattern in a two-factor design. Neutral retains the original capture. Color alone uses a constant swatch per individual. Texture alone varies brightness in local space. Combined applies both. All four use identical framing, gain and background. The sheets show enlarged crops. The color sheet is before sensor gain, while the grayscale sheet includes it.

The patterns include growth tips, radial plate ridges, crusts, mineral bands, sponge pores, kelp striations, rubber tread and wood grain. The swatches below are references for procedural approximations. The renderer multiplies tone-mapped channels with a fixed 12% unmodulated contribution to approximate scattered light. This cannot reproduce calibrated spectral attenuation, material-dependent highlights, self-shadowing or new geometric relief. Patterns remain tied to the mesh, but subpixel detail can alias. The live reef and fish controller are unchanged.

The v3 run starts from recognition-model-v2b/best.pt, using a fresh AdamW optimizer with initial learning rate 0.00045 for 24 epochs. All four conditions share IDs. Expanded neutral training crops are replayed. Validation pools classification and negative rejection across conditions and averages four separate retrieval scores. One common threshold per checkpoint is calibrated across all validation conditions. The training loss and epoch selection weights follow the expanded comparison. The test compares saved checkpoints on matched views plus the original expanded set. The model sees only standardized 64 × 64 grayscale crops. Ground truth still locates the object. The original neutral captures partly overlap replay, so training counts include repeated views.

## Neutral reference

The isolated recognition bench renders each specimen with the same neutral base material (linear RGB 0.52, 0.52, 0.52). It still has shape-dependent shading, self-occlusion, a reef background and exposure variation. The fish reads final LDR pixels in LabMode.cpp. Each 8-bit sample is rounded and clipped after multiplying 0.6 G + 0.4 B by gain and adding optional noise. Red has no direct contribution at this stage. Earlier lighting and tone mapping can still change the final green and blue values. Per-crop standardization suppresses uniform brightness shifts, but cannot restore clipped detail or edges that blend into the background.

In the original test, median absolute differences across object boundaries were 17 gray levels for sea fans and branching coral, 22 for plates, 33 for boulders, 31 for arches and 25 for tubes. Each median pools horizontal and vertical inside-to-outside neighbor pairs across 72 left-eye frames of one specimen. Bigger silhouettes contribute more pairs. This describes contrast in these images. It cannot establish that color caused any particular error.

[NOAA on ocean color](https://oceanservice.noaa.gov/facts/oceanblue.html) explains selective absorption and suspended material. [Akkaynak and Treibitz](https://openaccess.thecvf.com/content_cvpr_2018/papers/Akkaynak_A_Revised_Underwater_CVPR_2018_paper.pdf) distinguish direct transmission from backscatter. The current two-channel mix is a sensor approximation. Physical transfer needs measured camera response, water conditions, illumination and [reef reflectance spectra](https://www.sciencedirect.com/science/article/pii/S0034425702002018).

## Material references for a matched experiment

| Structure | Candidate surface variations |
|---|---|
| [Branching coral](https://www.coralsoftheworld.org/species_factsheets/species_factsheet_summary/acropora-muricata/) | Cream, blue and brown branches with lighter tips |
| [Plate coral](https://www.coralsoftheworld.org/species_factsheets/species_factsheet_summary/montipora-foliosa/) | Pink or brown centers, radial ridges and pale growing margins |
| [Sea fans](https://www.animaldiversity.org/accounts/Gorgonia_ventalina/) | Purple, yellow and brown mesh with small contrasting polyps |
| [Boulders and arches](https://repository.library.noaa.gov/view/noaa/14205/noaa_14205_DS1.pdf#page=160) | Bare patches, pink and purple encrusting algae |
| [Tube sponges](https://coralpedia.bio.warwick.ac.uk/en/sponges/aplysina_fistularis) | Golden walls, dark openings, rough projections |
| [Vent chimneys](https://oceanexplorer.noaa.gov/wp-content/uploads/2022/10/hydrothermal-vents-fact-sheet.pdf) | Dark sulfides or pale deposits, with plumes as a separate factor |
| [Kelp](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/bull-kelp) | Golden brown blades and patchy reproductive areas |
| [Discarded tires](https://floridadep.gov/sites/default/files/StatusReport_TireReef_FINAL.pdf#page=16) | Bare tread and partial encrustation |
| [Broken trunks](https://www.mbari.org/news/seafloor-ecology-spring-2020-log-6/) | Grain, erosion and marine growth |

## Further controls

1. Freeze the encoder, object IDs, camera poses, random noise, reef seeds, gain and lighting. Render each view in neutral, tint-only, texture-only and combined variants. Use object-space coordinates so patterns stay attached across rotations. Reuse palettes across categories to expose shortcuts.
2. Keep a second realistic palette per habitat. Vary haze and range separately. Keep whole mesh and texture families disjoint across training and evaluation.
3. Measure edge contrast and clipping on raw exposures. Score the same accepted views for classification, identity retrieval and unfamiliar-object acceptance. Include low-contrast failures. Bootstrap paired differences by geometry.
4. Keep all new texture labels, masks and color reference data outside the encoder. No external assets have been imported.
