# 3D asset credits

Pre-built 3D models used on the Tavqen Technology website. Each asset is
stored locally under `website/public/models/` (no remote model URLs in
production) and is loaded only by the scene that uses it.

All other 3D objects (devices, monitors, desks, chairs, product objects,
architecture modules, gallery frames, the logo mark, speech bubbles and all
on-screen interface artwork) are custom geometry and procedural canvas art
written for this project in `website/src/components/three/`.

## Gaming Console

| | |
|---|---|
| Source | https://polyhaven.com/a/gaming_console |
| Author | Sean Buckley |
| License | CC0 1.0 (public domain). See https://polyhaven.com/license |
| Attribution required | No (credited here voluntarily) |
| Files | `website/public/models/gaming-console/` (`gaming-console.gltf`, `.bin`, normal and emissive maps) |
| Used in | Projects page hero, `ProjectsScene.tsx` (desktop / high quality only), beside the game piece |
| Changes | 1k glTF download. Base colour and ARM maps removed. Shell re-finished in matte white via material factors to suit the light theme. Files renamed. |

## Potted Plant 04 (succulent)

| | |
|---|---|
| Source | https://polyhaven.com/a/potted_plant_04 |
| Author | James Ray Cock |
| License | CC0 1.0 (public domain). See https://polyhaven.com/license |
| Attribution required | No (credited here voluntarily) |
| Files | `website/public/models/potted-succulent/` (`potted-succulent.gltf`, `.bin`, colour map) |
| Used in | Careers page hero, `CareersScene.tsx` (desktop / high quality only), on the workstation desk |
| Changes | 1k glTF download. Normal and ARM maps removed to keep the download small. Constant roughness used instead. Files renamed. |

## Adding assets

Before adding a model:

1. Check the licence on the asset's own page. Use CC0 or another licence that
   explicitly allows commercial use, modification and redistribution.
2. Store the files locally under `website/public/models/<name>/`.
3. Register the path in `ASSETS` in `website/src/components/three/models/assets.tsx`.
4. Add an entry to this file with the source, author, licence, attribution
   requirements, location and any changes.
