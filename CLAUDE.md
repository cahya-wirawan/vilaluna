# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Vilaluna is a calm first-person walk through an alien forest that runs in the browser: Three.js (WebGPU renderer with TSL shaders, WebGL 2 as fallback), Rapier, TypeScript, Vite. There is no backend. [README.md](README.md) describes the game, all bake commands and all address options.

## Commands

```bash
npm run dev                             # http://localhost:5173
npm run check                           # types only; unused names are errors
npm run build                           # types, then dist/
npm run test:rocks                      # one suite; `test:*` in package.json lists all of them
node tools/test-walk.ts --part 1/5      # a share of a large suite (those that package.json starts through run-parallel.ts)
```

There is no linter and no `npm test`. To run every suite one after the other:

```bash
for t in $(node -p "Object.keys(require('./package.json').scripts).filter((s) => s.startsWith('test:')).join(' ')"); do npm run -s $t > /dev/null || echo "FAILED $t"; done
```

Tests are plain Node scripts that print `pass` or `FAIL` lines. They need no browser and load the real assets from `public/assets` through `tools/testWorld.ts`, which builds the complete collision world. Whatever is drawn or heard has to be checked in the browser:

- `?bench` measures the viewpoints in `CONFIG.bench.views`. The dev and preview servers save its results and pictures in `.reports/`. Run it on its own, nothing else beside it.
- `?fresh` keeps your saved forest out of a test. Combine it with `?time=22&hold`, `?quality=…`, `?webgl`, `?touch`, `?leaf`, `?dream=<name>`, `?tour=<chapter>` and so on (`src/core/flags.ts`).
- In dev builds, `window.vilaluna` holds the world, player, input, settings and more. `player.place(x, z, yawDeg, pitchDeg, aloft?)` moves you anywhere; `aloft` is needed for everything above the land.

## Architecture

**`src/config.ts` holds every tunable value.** It is pure data and also read by the tools. Values marked `[bake]` shape the generated assets, so changing one needs the matching `npm run bake…`. The README lists which bake has to follow which.

**Node runs the TypeScript directly.** Tools and tests import modules from `src/`, so imports end in `.ts`, and there are no enums, parameter properties or other syntax that has to be compiled. Anything a tool or test imports must work without a DOM or a graphics device.

**Logic and graphics are separate files.** Most features in `src/world` and `src/wildlife` come in up to four parts:

- `*Plan.ts` or `*Shape.ts`: positions, shapes and colliders as pure functions, shared by the game, the bake tools and the tests
- a class with the behaviour, without browser code, which tests drive with `update(dt, visitor, …)` (for example `skyRocks.ts`)
- `*Mesh.ts`: geometry and instancing
- a material in `src/rendering`

Such classes report what happens through callbacks (`onFound`, `onAnswer`, …), which are empty by default.

**`src/main.ts` connects everything.** It creates the renderer, `World`, `Player`, `Soundscape`, `Interface` and the rest, joins their callbacks, restores saved data and runs the frame loop: input, player, `World.update`, touching, sound, `Post.render`. Modules don't know the interface or the sound; `main.ts` passes things on.

**`World`** (`src/world/world.ts`) loads the assets and owns all places, plants, weather and animals. `main.ts` hands it a `Presence` (where the player is and what they do). `Wildlife` turns that into a `Visitor` with `calm` and `alarm`, and all behaviour reacts to this visitor. `level` says whether they are on the land, `aloft` or `below` (in the cave), and `land.height()` only knows the land.

**Shaders** share module-level uniforms such as `worldTime`, `wetness`, `season`, `humField` and `lightRings`, which `World.update` sets once per frame. `worldTime` stands still in photo mode, so animate with it and not with the clock of the browser. The preset in `quality` is fixed when the page loads and decides which shader code is built at all; changing it reloads the page. Lists for all materials go through `sharedArray`, `sharedCount` and `each` in `src/rendering/shared.ts`. All shaders are compiled behind the loading screen (`world.showAll()`, then `post.compile()`), so an object that is only added later makes the game stutter when it first appears.

**A plant's place in its list matters.** `individual(i)` gives each plant a random number from its index within its kind, and shaders and game logic have to arrive at the same one. Don't reorder or filter plants on one side only.

**Saved data** is one object, `Kept` in `src/core/keepsake.ts`, in `localStorage`. Everything read from it or from the link of a gift or a postcard counts as untrusted and is checked by a `recall…` or `restore` function. New fields need a default, because older forests don't have them. Links that people have already sent (`src/gift/code.ts`) have to keep working.

**Keys and fingers:** every text that names a key needs a version for touch: `byHand(touch, keys)` in the interface, and an entry in `src/guide/touchWords.ts` for each sentence of the guided walk about keys or the mouse. `test:handheld` finds missing ones.

**Styles** are one global file, `src/ui/style.css`. Before giving something a new class, look whether another part of the interface uses that name already: in 1.17.1 a new `.edge` hid the outline of the journal's leaf for two versions.

**Sound** is synthesized with Web Audio, without any files. `Soundscape` is the only entrance; it owns the `Engine` (buses and echoes) and one class for each group of sounds.

### Adding something people can find or touch

A new discovery touches many places. The secrets of the floating rocks (search for `skyRocks`) show all of them:

1. Values in `src/config.ts`, plan, behaviour, mesh and material, then creation and `update` in `World`
2. Colliders in both `World` and `tools/testWorld.ts`
3. A `Reach` in `src/player/touching.ts`, and its hint in `PROMISES` in `src/ui/interface.ts`
4. Callbacks in `main.ts` for notes, sound and light; sounds in `src/audio`
5. `Kept`, restoring and forgetting it in `main.ts`, and `src/guide/shelter.ts`, which puts back what the guided walk has changed
6. A journal page in `src/journal/pages.ts`, a sketch in `sketches.ts` (tests insist on one per page), and how photo mode recognises it in `subjects.ts`
7. A chapter or a stop in `src/guide/tour.ts`
8. A suite in `tools/` with its `test:*` script

## Rules of the game

- The goal is calm and wonder: no combat, timers, scores or ways to fail. Secrets are hinted at, in the game as well as in the README and changelog, not explained.
- The landscape is green, not yellow or brown. Plant lights at night change slowly; many of them never blink at once.
- The lamps are flowers that glow at night. Nobody built them.
- No head bob, and `reducedMotion` is respected by everything that moves the camera.
- Budgets at Medium and 1080p: 60 FPS on a base M2 MacBook Air, fewer than 300 draw calls, 1.5 million visible triangles. `dist/` stays below 80 MB.
- Phones: iOS ends Safari's graphics process when it takes too much memory, and the game then stops with "GPUDevice.createBuffer: Unable to create buffer". At Light, textures and buffers take about 140 MB together. Whatever is large needs a smaller version in the `light` and `low` presets (`skipMips`, `skyLight`, `carving`, `leaves`).
- Safari also keeps memory for every pass and every write that still waits, which such a count doesn't show. Between many passes, wait with `finished(renderer)`. Don't mark buffers as `DynamicDrawUsage`: Three.js 0.188 then sends all of them again in every frame, and `needsUpdate` is enough. The iPhone simulator runs the game on WebGL, so it says nothing about WebGPU.
- Apple's chips also set memory aside for the triangles of a picture, and Safari keeps it for a while. So the first picture, which shows everything to get it ready, draws one triangle of each copy (`World.showAll`). Peak in Safari's engine on a Mac while loading: about 340 to 370 MB at Light and 430 MB at Low; an iPad Air 4 failed at 560 MB.
- Assets from others must be CC0. Each source goes into [ASSETS.md](ASSETS.md), and so does everything made for the game.
- WebGPU and TSL APIs of Three.js change between releases. Check the current documentation before using one that isn't in the code yet.

## Releases

Pushing to `main` publishes the game on GitHub Pages (`.github/workflows/page.yml`), unless only Markdown files or `docs/` have changed. The top of [CHANGELOG.md](CHANGELOG.md) says what each part of the version number means. For a release:

1. `npm version <x.y.z> --no-git-tag-version`, and a section in the changelog (New, Changed, Better)
2. Update the numbers in the README: test suites, journal pages, minutes of the guided walk, test views
3. Commit on a branch as `Version x.y.z: …`, and merge it into `main` with `--ff-only`; the history is linear
4. When the published page works, create the annotated tag `vx.y.z` and a GitHub release with the changelog section as its text
