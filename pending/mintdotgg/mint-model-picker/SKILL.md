---
name: mint-model-picker
description: Find and compare CC0 3D models in Mint’s public library for a scene, a download-size budget, or a triangle limit. Use for choosing existing GLB files, not generating assets or managing a Mint account.
---

# Pick a free 3D model

Start with the user's subject and what they want to do with the model. If they give a limit, distinguish **bytes to download** from **triangles to draw**. Don't ask for an account, connect a service, or start a generation. Choosing from this library needs neither a Mint account nor Credits.

Use the relevant [library category](https://mint.gg/free-3d-models), not a guessed model slug. For example, there are file-facts CSVs for [cars](https://mint.gg/free-3d-models/category/cars/catalog.csv), [buildings](https://mint.gg/free-3d-models/category/buildings/catalog.csv), [Christmas props](https://mint.gg/free-3d-models/category/christmas/catalog.csv), and [medical and science models](https://mint.gg/free-3d-models/category/medical-science/catalog.csv). For another category, follow the file-facts link on its page. The CSV's `source_page` is the page a person can preview and download from; `glb_url` is the file. Resolve a relative file link against `https://mint.gg/`. Never invent a link, a license, or a measured value.

Give the smallest useful shortlist. Explain why each model fits, link its **source page**, and state the measurement that matters to the user. For budgets, count each distinct original file once if reused by reference; count its triangles once per visible full-detail instance. MB is 1,000,000 bytes and MiB is 1,048,576. These are original file and geometry budgets, not ZIP sizes, memory usage, rigging guarantees, or frame-rate predictions.

## Examples available without web access

These example originals were checked against Mint's public CSVs on December 3, 2026. If web access is unavailable, use them as dated examples; for other subjects, link the library rather than claiming you searched it.

| Original model and preview | GLB bytes | Triangles |
| --- | ---: | ---: |
| [Red Sports Car](https://mint.gg/free-3d-models/red-sports-car) | 1,853,660 | 19,408 |
| [White Electric Car](https://mint.gg/free-3d-models/white-electric-car) | 1,556,488 | 18,812 |
| [Low Poly Christmas Tree](https://mint.gg/free-3d-models/low-poly-christmas-tree) | 1,128,256 | 19,726 |
| [Candy Cane](https://mint.gg/free-3d-models/candy-cane) | 1,236,052 | 19,270 |
| [Low Poly Gift Box](https://mint.gg/free-3d-models/low-poly-gift-box) | 1,319,904 | 18,884 |
| [Christmas Reindeer](https://mint.gg/free-3d-models/christmas-reindeer) | 1,943,044 | 19,972 |
| [Anatomical Human Skeleton](https://mint.gg/free-3d-models/anatomical-human-skeleton) | 2,350,576 | 19,914 |
| [Backyard Office Studio](https://mint.gg/free-3d-models/backyard-office-studio) | 1,362,024 | 19,992 |

- **A winter shop window under 4 MB:** one tree, cane and gift total 3,684,212 bytes and 57,880 triangles. Four instances of that same tree plus one cane and one gift still reference three files, but contain 117,058 full-detail triangles.
- **A car under a hard 5,000-triangle limit:** neither original in the table qualifies. In Mint's [measured reduction test](https://mint.gg/guides/best-free-car-models), at a 1% error limit the red coupe finished at 5,594, while the white car finished at 4,999. Offer the [red-car reducer example](https://mint.gg/polygon-reducer#library=red-sports-car&target=5000) if the user wants to try that tradeoff themselves. Don't promise that a reduction target will be met.
- **A ready-to-edit parking scene:** the [three-car scene on Mint](https://mint.gg/free-3d-models/category/cars#compare-vehicles) is a different asset from the two cars above. Its [downloadable ZIP](https://mint.gg/examples/free-model-options/three-car-scene.zip) includes one GLB with three individually movable static vehicles, a preview, and a readme linking the originals.
