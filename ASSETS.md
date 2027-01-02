# Vilaluna: assets and licences

_`npm run assets:fetch` writes the section about the downloads. Everything else is written by hand._

## Downloaded (Poly Haven, CC0)

Licence: https://polyhaven.com/license. Exact file URLs and checksums: `public/assets/credits.json`.
Source maps used per texture: diffuse, OpenGL normal, AO/roughness/metal, displacement (2k JPG).

| Layer | Texture | Author | Licence |
|---|---|---|---|
| soil | [Brown Mud Leaves 01](https://polyhaven.com/a/brown_mud_leaves_01) | Rob Tuytel | CC0 1.0 |
| moss | [Forest Ground 01](https://polyhaven.com/a/forrest_ground_01) | Rob Tuytel | CC0 1.0 |
| gravel | [Rocks Ground 02](https://polyhaven.com/a/rocks_ground_02) | Rob Tuytel | CC0 1.0 |
| rock | [Mossy Rock](https://polyhaven.com/a/mossy_rock) | Rob Tuytel | CC0 1.0 |
| cliff | [Cliff Side](https://polyhaven.com/a/cliff_side) | James Ray Cock, Jenelle van Heerden, Dario Barresi | CC0 1.0 |
| bark | [Bark Willow](https://polyhaven.com/a/bark_willow) | Dario Barresi, Dimitrios Savva | CC0 1.0 |

## Made by this project

Licence: MIT, see [LICENSE](LICENSE).

| Asset | Made by |
|---|---|
| Terrain, cliffs, boulders in all three regions | `src/world/terrainShape.ts`, `tools/bake-terrain.ts` |
| Floating rocks with bushes, vines, roots and root bridges; hovering stones | `tools/islandShapes.ts`, `tools/bake-islands.ts`, `src/world/islands.ts`, `src/rendering/drift.ts` |
| The great arch over the lake of the Lowfen, and the rock needles behind it | `src/world/archPlan.ts`, `tools/islandShapes.ts`, `tools/bake-islands.ts` |
| Garden on a floating rock with its spring, and the root bridge that leads up to it | `tools/gardenShape.ts`, `tools/islandShapes.ts`, `src/world/garden.ts`, `src/rendering/gardenMap.ts` |
| Trees, leaves, ferns, reeds, bell flowers, hanging vines | `tools/plants.ts`, `tools/bake-forest.ts`; where they stand on the Windmoor is kept in `tools/heath.json` |
| The way up into the crown of the great fan tree, and the parasol leaves at its top | `src/world/crownPlan.ts`, `tools/heroTree.ts`, `tools/plants.ts`, `tools/membranes.ts` |
| What waits on the eight floating rocks, the clouds below them, and the cloud lilies | `src/world/skyPlan.ts`, `src/world/skyShapes.ts`, `src/world/skyMesh.ts`, `src/rendering/skyMaterials.ts`, `src/rendering/atmosphere.ts`, `tools/membranes.ts` |
| Lantern-caps, moon pads, bead rushes (Lowfen); sail trees, drift-globes, cushions (Windmoor) | `tools/membranes.ts`, `src/rendering/skinMaterial.ts` |
| Great floating pads across the deep water of the Lowfen | `src/world/rafts.ts`, `tools/bake-forest.ts` |
| The seed of a parasol leaf with its light, and the patterns on the leaf that grows from it | `src/world/leafSeed.ts`, `src/rendering/seedLight.ts`, `src/journal/leafPaint.ts`, `src/rendering/leafPaint.ts` |
| The small light that meets newcomers, and its sounds | `src/world/firstDay.ts`, `src/rendering/seedLight.ts`, `src/audio/spark.ts` |
| The leaf that wanders over the lake, its blossom, the ripple lilies, and the light in its wake | `src/world/leafBoatShape.ts`, `src/rendering/leafBoatMaterial.ts`, `src/rendering/wake.ts` |
| The great bud in the meadow | `src/world/budShape.ts`, `src/rendering/budMaterial.ts` |
| Sea of clouds beyond the Windmoor | `tools/bake-vale.ts`, `src/world/valeMesh.ts`, `src/rendering/cloudSeaMaterial.ts` |
| Rock towers in the clouds, and the mountains behind them | `src/world/terrainShape.ts`, `tools/bake-terrain.ts` |
| The seven hollow rocks at the edge of the Windmoor, and the light and sound in them | `src/world/pipePlan.ts`, `src/world/windPipes.ts`, `src/rendering/pipeMaterial.ts`, `src/audio/pipes.ts` |
| Blossom trees, the old tree on the hill, and the tall flowers of the meadow | `tools/plants.ts`, `tools/bake-forest.ts`, `src/world/grass.ts` |
| Cloudwings | `src/wildlife/cloudwingShape.ts`, `src/wildlife/cloudwings.ts`, `src/rendering/cloudwingMaterial.ts`, `src/audio/cloudwings.ts` |
| Circle of eight singing stones on the Windmoor | `src/world/stoneCircle.ts`, `src/world/singingStones.ts`, `src/rendering/stoneMaterial.ts` |
| Hidden cave behind a waterfall: its rock, crystals, dripstones, roots and glowing pool | `src/world/caveShape.ts`, `src/world/cavePlan.ts`, `src/world/cave.ts`, `src/rendering/caveMaterials.ts`, `tools/bake-cave.ts` |
| World below the lake of the Lowfen: its rock, weed, bells, anemones, shelves, bubbles and light | `src/world/deepShape.ts`, `src/world/deepPlan.ts`, `src/world/deep.ts`, `src/rendering/underwater.ts`, `src/rendering/deepMaterials.ts`, `tools/bake-deep.ts` |
| Moonwhale, drifting lanterns and the shoal below the lake | `src/wildlife/`, see `deepMeshes.ts` |
| Moss sprouts, sedge, feather-grass | `src/world/grass.ts`, `src/rendering/plantMaterials.ts` |
| Pools, streams and waterfalls | `src/world/watercourse.ts`, `tools/bake-water.ts` |
| Ripple, caustic and foam texture | `src/rendering/waterTexture.ts` |
| Mist map | `tools/bake-water.ts` |
| Sky, planet, rings, clouds, the eclipse | `src/rendering/sky.ts` |
| Shooting stars | `src/rendering/fallingStars.ts` |
| The night on which every flower opens | `src/rendering/flowering.ts`, `src/world/openNight.ts` |
| Tiling noise texture | `src/rendering/noiseTexture.ts` |
| Moss-backed grazers | `src/wildlife/grazerBody.ts`, `tools/grazerShape.ts`, `tools/bake-animals.ts` |
| Grazer skin (1k tiled albedo, height, normal, roughness and occlusion) | `tools/grazer-texture.mjs`, `tools/encode-grazer-texture.mjs` |
| The young grazer (the same body, smaller, with a larger head and a gait of its own) | `src/wildlife/youngGrazer.ts`, `src/wildlife/grazerPose.ts` |
| Seeds to plant, and what grows from them (the plants of the forest, no models of their own) | `src/world/planting.ts`, `src/world/growth.ts` |
| Six-winged moths | `src/wildlife/moths.ts`, `src/rendering/mothMaterial.ts` |
| Ribbon fish | `src/wildlife/fishMesh.ts`, `src/rendering/fishMaterial.ts` |
| Reedstriders, lantern snails, sky rays, tumblers | `src/wildlife/`, see `newcomers.ts` |
| Sailkins and noddlings in the crown of the great fan tree | `src/wildlife/`, see `treetop.ts` |
| The four seasons: colours, frost, ice, drifting petals and down, glowing mushrooms | `src/world/seasons.ts`, `src/rendering/season.ts`, `src/rendering/flurry.ts` |
| The small tree that shows them, and everything it carries | `src/world/yearShape.ts`, `src/world/yearMesh.ts`, `src/rendering/yearMaterial.ts` |
| Whirlets, thrums, seedkeepers and the frostwing, who come for one season | `src/wildlife/migrantShapes.ts`, `src/wildlife/migrants.ts`, `src/rendering/migrantMaterial.ts` |
| The dreams: the planet close by, the sea above the trees, the petal, and what lies beside you in the morning | `src/world/dreams.ts`, `src/world/dreamShapes.ts`, `src/world/dreamMesh.ts`, `src/wildlife/seaDream.ts`, `src/rendering/dream.ts`, `src/rendering/dreamMaterials.ts` |
| Bloomtail, traces and nests of the guests in a garden | `src/wildlife/`, see `company.ts` |
| The great sky ray that carries you, and its way through the air (the same body as the small ones, finer) | `src/wildlife/greatRay.ts`, `src/wildlife/skyway.ts`, `src/rendering/rayMaterial.ts` |
| Footprints and folding plants | `src/world/floor.ts`, `src/rendering/footprints.ts`, `src/rendering/touchField.ts` |
| Touch light, rings of light and glowing seeds | `src/rendering/touchLight.ts`, `src/rendering/lightRings.ts`, `src/rendering/seeds.ts` |
| A garden that plays: the light that goes around with its tail, and the glow of a plant that sounds | `src/rendering/gardenLights.ts`, `src/rendering/plantNote.ts` |
| Night colours of each region | `src/rendering/night.ts` |
| The journal: its leaf, and the sketches on its pages | `src/journal/sketches.ts`, `src/journal/book.ts` |
| Rain | `src/rendering/rain.ts` |
| All sounds, voices and music (synthesized while you play, no recordings) | `src/audio/` |

### Botanical micro-surfaces

`src/rendering/vegetationPixels.ts` creates original fan-leaf veins, parallel grass fibres and meadow leaflet/petal micro-surfaces. The shared `DataTexture` maps pack relative reflectance, roughness, transverse relief slope and ambient occlusion into RGBA8 without baked colour or lighting. They use the existing plant coordinates, silhouettes, wind, seasonal colours and glowing/translucent material effects. Light mode allocates none of these maps; low/medium use 128², high uses 256². Three full mip chains occupy about 256 KiB or 1 MiB respectively (excluding driver overhead). The large terrain texture arrays and their mip skipping are untouched. Grass uses detail only in the nearest ring. `?plainvegetation` disables the new maps at any quality for comparison or troubleshooting. Run `npm run test:vegetation-texture` to check the generator, texture sharing, sampling configuration and preset budgets.

## Bundled third-party code

| Package | Licence |
|---|---|
| three.js (incl. Basis Universal transcoder, Apache-2.0, and meshoptimizer decoder, MIT) | MIT |
| Rapier (`@dimforge/rapier3d-compat`) | Apache-2.0 |
