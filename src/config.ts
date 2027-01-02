// Every tunable value in Vilaluna lives here.
// This file is pure data: the browser game and the offline tools in /tools both import it.
// Values marked [bake] shape the terrain mesh. After changing one, run `npm run bake`.
//
// Axes: +Y is up. -Z looks down the canyon, as in the opening view, so +Z is the high back wall,
// +X is to the right and -X to the left. Units are metres.

export type QualityName = 'light' | 'low' | 'medium' | 'high';

export interface QualityPreset {
  /** Upper limit on rendered pixels. The canvas is scaled to fit, whatever the display density. */
  maxPixels: number;
  msaa: boolean;
  shadowMapSize: number;
  shadowCascades: number;
  shadowDistance: number;
  /** Top mip levels left out of GPU memory (0 = full 2K textures). */
  skipMips: number;
  anisotropy: number;
  /** Multiplies every LOD switch distance. */
  lodScale: number;
  /** Glass bark and water bend the real scene behind them. Off, bark bends the sky only and water is plainly see-through. */
  refraction: boolean;
  /** Size of the mirror image in pools, as a share of the screen. 0 reflects the sky only. */
  reflection: number;
  /** Samples per pixel for occlusion and ground mist. Both run at half resolution. */
  occlusionSamples: number;
  mistSteps: number;
  focusBlur: boolean;
  bloomScale: number;
  /** Number of moths, and of raindrops around the camera. */
  moths: number;
  rainDrops: number;
  /** Visible triangles that plants should not go beyond: from there on they simplify sooner. */
  triangles: number;
  /** Land and walls far away take the simple shapes that are otherwise only for mirrors and distant shadows. */
  plainLand: boolean;
  /** Thin layers on top of the sea of clouds. */
  cloudLayers: number;
  /** Share of the leaves on a tree. The fewer, the larger each of them is. */
  leaves: number;
  /** Side of the images of the sky that light everything, in pixels. There is one for each time of day, six sides each: 256 takes 52 MB in all, 64 takes 3. */
  skyLight: number;
  /** Side of the drawing on a carved stone, in pixels. */
  carving: number;
  /** The picture with the colours of somebody's own leaf: pixels along one side. */
  leafPaint: number;
}

export const CONFIG = {
  /** Where the source code lives. The welcome screen links to it. */
  repository: 'https://github.com/cahya-wirawan/vilaluna',

  world: {
    seed: 7341,
    spawn: { x: 1, z: 39.5, yawDeg: 9, pitchDeg: -5 },
    /** [bake] A low rise under the spawn point, for a view over the terraces. */
    lookout: { x: 1, z: 40, radius: 7, height: 1.5 },

    /** [bake] Terrace steps from the back wall to the rim. `edge` is the z of the step at x = 0. */
    terraces: [
      { edge: 36, drop: 9.4, wrap: 22, ramps: [16, -36] },
      { edge: 4, drop: 8, wrap: 24, ramps: [31, -45] },
      { edge: -32, drop: 7.4, wrap: 20, ramps: [13, -36] },
    ],
    cliffHalfWidth: 0.6, // [bake] horizontal half-width of a terrace cliff
    /** [bake] Ramp half-length per metre of drop. 1.45 gives slopes of about 27 degrees at most. */
    rampLength: 1.45,
    rampHalfWidth: 3.4, // [bake]

    /** [bake] Edges of the walkable area. */
    halfWidth: 67,
    backWall: 67,
    frontRim: -63,

    /** [bake] Canyon wall steps outside the walkable area: distance from the edge, and rise. */
    wallSteps: [
      { at: 1.5, rise: 11 },
      { at: 9, rise: 15 },
      { at: 19, rise: 18 },
      { at: 33, rise: 15 },
      { at: 52, rise: 10 },
    ],
    /** [bake] Wall height multipliers. The right side stays low so sunlight reaches the terraces. */
    wallScale: { left: 1.15, back: 0.85, right: 0.42 },
    /** [bake] The drop beyond the far rim of the Lowfen. Together with the step down into the fen it is 52 m deep. */
    canyonSteps: [
      { at: 0, drop: 7 },
      { at: 6, drop: 13 },
      { at: 15, drop: 20 },
    ],

    /**
     * [bake] The Lowfen: a wide lake below the front rim, with green shores and small islands. `drop` is the step down from the lowest
     * terrace, `water` the level of the lake. `bay` widens it to the right, below the cliffs of the heath. `causeways` are dry ways
     * through it, `isles` more land: x, z and radius. The shore wanders by `wander` metres. The lake is `shallow` near the shore and
     * `deep` in the middle, which begins `shelf` metres from land.
     */
    fen: {
      drop: 12,
      ramps: [24, -52],
      farRim: -204,
      water: -12.15,
      /** The island of the elder, the largest lantern-cap. `roots`: how far they reach out at the height of a tall animal, in metres. */
      elder: { x: -8, z: -114, radius: 8, roots: 4 },
      bay: { x: 92, z: -108, radius: 40 },
      causeways: [
        [[24, -84], [19, -98], [8, -110], [3, -124], [2, -140], [-10, -152], [-22, -168], [-30, -184], [-34, -200]],
        [[-52, -84], [-50, -102], [-42, -116], [-34, -128], [-32, -142], [-22, -168]],
        [[19, -98], [36, -97], [50, -106], [64, -112], [74, -96], [92, -90], [108, -98]],
        [[5, -118], [-3, -115.5]],
      ] as [number, number][][],
      isles: [
        // Where old lamps, stones and landings need dry ground.
        [13.5, -107, 3.2], [4, -112, 4], [-51.5, -112, 3.6], [74.5, -100, 3.6], [-32, -187, 3.6], [-9, -148, 3.6], [-31, -134, 3.4], [-30, -148, 4], [2, -131, 3.4],
        // Out in the lake.
        [-23, -90, 3.4], [-19, -94, 2.2], [-17, -118.5, 1.8], [-47, -152, 4.4], [-54, -176, 5], [-63, -170, 3], [18, -141, 3.6], [24, -137, 2.4], [33, -170, 4.6], [27, -186, 3.4], [44, -186, 5.4], [-10, -182, 4.2], [-6, -192, 2.6],
        [94, -124, 3], [100, -112, 4.4], [80, -116, 2.4], [22, -128, 2.2],
        // Larger pieces of forest.
        [-80, -182, 9], [-72, -192, 7], [-46, -194, 6], [55, -166, 8], [60, -180, 7], [52, -196, 6], [36, -92, 5], [44, -80, 6], [-14, -76, 5], [12, -150, 3.4], [-62, -84, 5], [116, -98, 6], [118, -118, 5], [70, -122, 4],
      ] as [number, number, number][],
      wander: 3.1, shallow: 0.34, deep: 0.8, shelf: 9,
      /**
       * Low places where the water runs across a way. People wade through them with wet ankles, and a floating leaf drifts from one
       * part of the lake into the next. x and z of both ends. `half`: half their width, `side`: how far their banks reach, in metres.
       */
      fords: {
        at: [[11.5, -99, 23, -105], [-17.5, -151.9, -7.4, -157.7], [-26.6, -140.2, -37, -141.6], [-46, -117.7, -37, -113.4], [54.2, -115.4, 59.3, -105.2], [91.3, -99, 91.8, -86]] as [number, number, number, number][],
        half: 1.55, side: 1.7, deep: 0.2,
      },
      /** Where a way passes below the great arch. Not baked. */
      shade: [-12.5, -155.2] as [number, number],
    },
    /**
     * [bake] The Windmoor: a high, rolling heath to the right of the terraces, reached through a pass from the
     * highest one. `x` and `z` are its middle, `halfX` and `halfZ` its size, `round` the radius of its corners.
     */
    heath: { x: 131, z: 10, halfX: 50, halfZ: 60, round: 28, level: 31, roll: 5.2, pass: { z: 50, halfWidth: 3.6, from: 61, to: 85 }, knoll: { x: 91, z: -30, radius: 9, height: 2.6 },
      // A shallow dale that leads the brook of the heath to its fall into the bay of the fen.
      dale: { path: [[116, -18], [110, -29], [106, -38], [102, -52]], width: 8, from: 30.6, to: 29.7 },
      /** Level ground around its lake, this far beyond the shore, in metres. */
      shore: 5,
      /** The hill of the old tree. Toward the lake it ends in a cliff, for the falls. On all other sides one can walk up, over `slope` metres. `face`: where the cliff looks. */
      hill: { x: 148, z: -20, radius: 10.5, height: 6.8, slope: 19, face: [-0.963, 0.27] as [number, number] },
      /** The old tree on top of it. */
      tree: { x: 148.6, z: -19.6 },
      /** A round nose of land that reaches out over the clouds. */
      bow: { x: 172.5, z: 16, radius: 9.5 } },
    /**
     * [bake] The valley of clouds, where the land ends to the right of the Windmoor. `north`, `south`: where its sides begin, as x and z, and how
     * far they spread with each metre out. `steps`: the cliffs below the edge. `hills`: how uneven its ground is. `peaks`: the mountains beyond it.
     */
    vale: {
      north: [163, -53, -0.46] as [number, number, number], south: [176, 71, 0.5] as [number, number, number],
      steps: [{ at: 0, drop: 11 }, { at: 4.5, drop: 15 }, { at: 12, drop: 22 }], hills: 8,
      peaks: { from: 390, to: 500, base: 20, high: 150 },
      /** Height of the sea of clouds. Not baked. */
      clouds: 15,
    },

    /** The part of the world covered by the maps of the ground, of mist and of night light: middle and half width. */
    map: { x: 36, z: -68, half: 148 },

    /**
     * [bake] Warm mineral pools. `level` is the height of the water; the ground around is shaped to hold it.
     * The three steps form a chain of small basins, close enough for fish to leap between them.
     */
    pools: [
      { name: 'main', x: -17, z: -8, rx: 11.5, rz: 9.5, depth: 1.5, level: 7.65 },
      { name: 'upper', x: -20, z: 14, rx: 5.6, rz: 4.4, depth: 0.9, level: 15.4 },
      { name: 'mirror', x: -7, z: 9, rx: 5.4, rz: 4, depth: 0.8, level: 15.22 },
      { name: 'step1', x: -14.2, z: -20, rx: 3, rz: 2.1, depth: 0.7, level: 7.3 },
      { name: 'step2', x: -11.8, z: -24, rx: 2.7, rz: 1.9, depth: 0.65, level: 6.95 },
      { name: 'step3', x: -10, z: -27.6, rx: 2.3, rz: 1.6, depth: 0.6, level: 6.6 },
      { name: 'lower', x: -5, z: -46, rx: 8.5, rz: 6.2, depth: 1.2, level: 0.08 },
      { name: 'side', x: 37, z: -17, rx: 4.2, rz: 3.4, depth: 0.7, level: 7.42 },
      // Deeper places in the Lowfen. They have no rim of their own, since the water goes on around them.
      { name: 'basin', x: 3, z: -80, rx: 7, rz: 5.8, depth: 1.3, level: -12.15, open: true },
      { name: 'eye', x: -15, z: -133, rx: 13, rz: 11, depth: 1.5, level: -12.15, open: true },
      { name: 'west', x: -62, z: -122, rx: 8, rz: 7.5, depth: 1.2, level: -12.15, open: true },
      { name: 'bay', x: 88, z: -110, rx: 13, rz: 10, depth: 1.4, level: -12.15, open: true },
      // The lake of the Windmoor: two that run into each other.
      { name: 'tarn', x: 125, z: -13, rx: 11.5, rz: 8.5, depth: 1.15, level: 30.5 },
      { name: 'mere', x: 112.5, z: -21.5, rx: 9, rz: 7, depth: 1, level: 30.5 },
    ] as { name: string; x: number; z: number; rx: number; rz: number; depth: number; level: number; open?: boolean }[],
    /** [bake] Streams run downhill along these points. Where the ground drops away, they become waterfalls. */
    streams: [
      { width: 1, path: [[-24, 74], [-25, 69], [-26, 60], [-27, 50], [-23, 39], [-21.5, 32], [-20, 22], [-20, 15]] },
      { width: 0.85, path: [[-20, 13], [-19, 8], [-17.5, 3], [-17, -3]] },
      { width: 0.7, path: [[-18, 13], [-14, 11.4], [-11, 9.8], [-8, 9]] },
      { width: 0.62, path: [[-8, 8], [-9.6, 4], [-10.6, 0], [-12, -4]] },
      { width: 0.9, path: [[-15.6, -13], [-14.2, -20]] },
      { width: 0.8, path: [[-14.2, -20], [-11.8, -24]] },
      { width: 0.75, path: [[-11.8, -24], [-10, -27.6]] },
      { width: 0.95, path: [[-10, -27.6], [-9, -31], [-8, -36], [-6, -44]] },
      { width: 1, path: [[-4, -48], [-2, -54], [1, -59], [2, -64], [2.6, -69], [3, -75], [3, -80]] },
      { width: 1, path: [[112.5, -21.5], [109.5, -30], [106, -38], [102, -50], [100, -56], [98, -63], [96, -71], [94, -80], [91, -94], [88, -110]] },
      // Two springs below the old tree of the Windmoor, and their falls into the lake.
      { width: 0.95, path: [[145.5, -15.4], [142, -15.8], [138.5, -15.2], [135, -14.4], [131, -13.8]] },
      { width: 0.7, path: [[144.4, -24.6], [141, -25], [137.5, -24], [134, -21.5], [130, -18.5]] },
    ] as { width: number; path: [number, number][] }[],
    streamDepth: 0.3, // [bake]
    /** [bake:water] More mist runs down the terraces here, besides the mist that follows every stream. */
    mistRivers: [
      [[46, 62], [41, 46], [41, 30], [39, 12], [37, -2], [36, -17], [31, -30], [30, -42], [28, -55], [27, -70]],
      [[-58, 30], [-54, 12], [-50, -6], [-47, -24], [-40, -42], [-36, -60]],
    ] as [number, number][][],

    /** [bake] A raised clearing kept for the hero tree. */
    heroTree: { x: 9, z: 17, radius: 9, mound: 0.9 },

    /**
     * [bake] Rock spires. `top` is height above the terrace. With `canyon` it is absolute, and they are slim towers that rise out of
     * the lake or the canyon beyond, with furrowed sides and round heads. Those that stand close together become one group.
     */
    spires: [
      { x: 47, z: -36, r: 2.6, top: 9, canyon: false },
      { x: -53, z: 27, r: 3.0, top: 12, canyon: false },
      { x: 50, z: 24, r: 2.2, top: 7, canyon: false },
      { x: -34, z: -98, r: 6.6, top: 19, canyon: true },
      { x: -40.5, z: -94.5, r: 4.4, top: 7, canyon: true },
      { x: 42, z: -120, r: 6.2, top: 17, canyon: true },
      { x: 47.5, z: -115.5, r: 3.9, top: 5, canyon: true },
      { x: 15, z: -166, r: 8.6, top: 33, canyon: true },
      { x: 23.5, z: -170.5, r: 5.2, top: 17, canyon: true },
      { x: 7.5, z: -172, r: 4.4, top: 9, canyon: true },
      { x: 55, z: -90, r: 4.6, top: 11, canyon: true },
      { x: -67, z: -141, r: 7, top: 21, canyon: true },
      { x: -60, z: -147, r: 4.2, top: 8, canyon: true },
      { x: 74, z: -132, r: 4.8, top: 17, canyon: true },
      { x: 79, z: -136, r: 3.6, top: 6, canyon: true },
      { x: -28, z: -212, r: 7.4, top: 27, canyon: true },
      { x: -19.5, z: -214, r: 5, top: 12, canyon: true },
      { x: 34, z: -216, r: 6.4, top: 20, canyon: true },
      { x: -72, z: -262, r: 10, top: 34, canyon: true },
      { x: -58, z: -268, r: 7, top: 17, canyon: true },
      { x: -38, z: -246, r: 7, top: 12, canyon: true },
      { x: 8, z: -262, r: 9, top: 30, canyon: true },
      { x: 20, z: -268, r: 6.5, top: 12, canyon: true },
      { x: -104, z: -276, r: 9, top: 22, canyon: true },
      // These stand in the sea of clouds beyond the Windmoor.
      { x: 250, z: -12, r: 8.5, top: 43, canyon: true },
      { x: 260, z: -19, r: 5, top: 28, canyon: true },
      { x: 263, z: 40, r: 9.5, top: 49, canyon: true },
      { x: 251.5, z: 46.5, r: 5.4, top: 31, canyon: true },
      { x: 287, z: -47, r: 11, top: 57, canyon: true },
      { x: 298.5, z: -38, r: 7, top: 34, canyon: true },
      { x: 299, z: 9, r: 7, top: 40, canyon: true },
    ],

    /**
     * [islands] Floating rocks, made by `npm run bake:islands`. `x` and `z` are the middle, `bottom` the height of the
     * lowest tip, `radius` that of the crown. Shapes are listed in tools/islandShapes.ts.
     */
    islands: {
      seed: 9173,
      rocks: [
        { name: 'great', shape: 'bulb', x: -64, z: -106, bottom: 8, height: 47, radius: 17 },
        { name: 'twin', shape: 'bulb', x: -22, z: -132, bottom: 11, height: 25, radius: 8 },
        { name: 'carrot', shape: 'carrot', x: -50, z: -162, bottom: 32, height: 27, radius: 5.6 },
        { name: 'hammer', shape: 'hammer', x: 50, z: -142, bottom: 9, height: 39, radius: 10.5, turnDeg: 190 },
        { name: 'stack', shape: 'stack', x: 0, z: -186, bottom: 14, height: 30, radius: 9.5 },
        { name: 'crumb', shape: 'carrot', x: 24, z: -160, bottom: 34, height: 13, radius: 3.4 },
        { name: 'bay', shape: 'stack', x: 112, z: -122, bottom: 13, height: 27, radius: 8 },
        { name: 'terrace', shape: 'bulb', x: 47, z: -38, bottom: 31, height: 21, radius: 6.8 },
        { name: 'far', shape: 'bulb', x: -92, z: -290, bottom: 26, height: 64, radius: 24, distant: true },
        { name: 'farther', shape: 'hammer', x: 46, z: -318, bottom: 14, height: 62, radius: 18, turnDeg: 20, distant: true },
        { name: 'east', shape: 'bulb', x: 208, z: -62, bottom: 45, height: 40, radius: 13.5 },
        // It hangs over the valley of clouds, as high as the edge of the Windmoor. Only a leaf carries people there.
        { name: 'dawn', shape: 'table', x: 208, z: 39, bottom: 18, height: 17, radius: 10.5, clear: 0.8 },
        { name: 'garden', shape: 'table', x: -39, z: -9, bottom: 19.5, height: 17.5, radius: 10.5 },
        // Groups of slim towers that stand far down the canyon.
        { name: 'needles', shape: 'needles', x: -52, z: -345, bottom: -62, height: 108, radius: 27, distant: true },
        { name: 'needles2', shape: 'needles', x: -128, z: -352, bottom: -62, height: 92, radius: 25, distant: true },
        { name: 'needles3', shape: 'needles', x: -96, z: -430, bottom: -62, height: 134, radius: 33, distant: true },
      ] as { name: string; shape: 'bulb' | 'carrot' | 'hammer' | 'stack' | 'table' | 'needles'; x: number; z: number; bottom: number; height: number; radius: number; turnDeg?: number; /** Share of its radius that is meadow, with bushes around it. */ clear?: number; /** Too far away for anyone to come close. */ distant?: boolean }[],
      /** Sagging roots from one rock to another, or to a pillar. `at` is where they join, as a share of a rock's height. */
      bridges: [
        { from: 'great', at: 0.21, to: { x: -36, y: 11, z: -98 }, sag: 7, radius: 1.25 },
        { from: 'great', at: 0.3, to: 'twin', toAt: 0.2, sag: 9, radius: 1.05 },
        { from: 'hammer', at: 0.1, to: { x: 43, y: 3.4, z: -122 }, sag: 4, radius: 1.3 },
      ] as { from: string; at: number; to: string | { x: number; y: number; z: number }; toAt?: number; sag: number; radius: number }[],
      /** A great arch of stone over the lake, from the flank of one tower to that of another. `rise`: metres from its feet to its middle, `radius`: half its width. `trees`: where they stand on it, from 0 to 1, their kind and their size. */
      arch: {
        from: { x: -66, y: -4, z: -141.5 }, to: { x: 13.5, y: -5, z: -166 }, rise: 36, radius: 4.3,
        trees: [[0.3, 'tree1', 0.72], [0.4, 'tree3', 0.8], [0.47, 'tree0', 0.95], [0.62, 'tree3', 0.66], [0.7, 'tree0', 0.78]] as [number, string, number][],
      },
      /** Water that falls from a crown into a pool far below, and trees that grow up there. */
      springs: [{ from: 'twin', towardDeg: -8, width: 0.85, into: 'eye' }, { from: 'garden', towardDeg: 0, width: 0.6, into: 'main' }, { from: 'dawn', towardDeg: 203, width: 0.75, into: 'clouds' }],
      trees: { great: 3, twin: 1, hammer: 2, stack: 1, terrace: 1, east: 2 } as Record<string, number>,
      /** Trees at chosen places on a crown: x and z from its middle, kind and size. And how many small plants grow around them. */
      planted: { dawn: [[1.2, 1.6, 'blossom0', 1.3], [-4.4, 4.6, 'blossom1', 0.82], [5.4, -3.2, 'blossom0', 0.72]] } as Record<string, [x: number, z: number, kind: string, size: number][]>,
      meadow: { globe0: 7, globe1: 5, cushion0: 9, cushion1: 8, fern0: 5, bell0: 7 } as Record<string, number>,
      /** Small stones that hover around the rocks. They rise and sink by `bob` metres and turn slowly. */
      stones: { count: 46, size: [0.35, 1.7], bob: [0.15, 0.55], riseSeconds: [9, 17], turnSeconds: [70, 180] },
      /**
       * The one crown that people can reach: a garden on the rock of that name, and a bridge of living roots that leads up
       * to it. Angles are seen from the middle of the garden: 0 is +X, 90 is +Z.
       */
      garden: {
        /** Side with low plants only, for the view: its middle and half its width, in degrees. */
        view: { deg: -62, half: 52 },
        /** A rise at the edge of the view, a good place to sit. */
        knoll: { deg: -80, off: 5.6, radius: 3.4, height: 0.65 },
        /** The spring. Its water leaves toward the fall listed in `springs`. */
        pool: { off: 3.7, radius: 1.5, depth: 0.42, below: 0.1 },
        /** Plants by kind (see tools/plants.ts), and trees at chosen places. */
        trees: [{ kind: 'tree0', deg: 152, off: 6.1, scale: 0.92 }, { kind: 'tree3', deg: 212, off: 5.6, scale: 0.86 }, { kind: 'tree4', deg: 46, off: 6.2, scale: 1.05 }],
        plants: { fern0: 7, fern1: 7, bell0: 14, reed0: 4, cushion0: 5, cushion1: 4 } as Record<string, number>,
        /** The bridge: where it leaves the land, how far it sags, its walkable width and the height of its handrails. */
        bridge: { x: -47, y: 24.72, z: 40, sag: 1.5, sway: 1.4, width: 1.9, rail: 0.95 },
      },
    },

    /** [forest] Great pads that lie across the pond called eye, one after the other: the way they follow, and the metres between them. */
    pads: { way: [[-0.6, -130.6], [-5.6, -129.6], [-10.6, -130.2], [-15.2, -132.4], [-19.8, -134.9], [-24.2, -134.4], [-28.4, -132.8]] as [number, number][], every: 2.02, size: [0.9, 1.04] },
    /**
     * [bake] The cave behind the right-hand fall into the main pool. A passage bends out of sight and leads to a hall below the
     * hero tree. `path`: x, floor, z and half width of the passage. `halls`: rounded rooms that run into each other, with the
     * height of their ceiling. `seam`: from here inward the rock belongs to the cave and no longer to the cliff. `bend`: what
     * lies beyond can't be seen from outside. `deep`: from here inward, outside can't be seen either.
     */
    cave: {
      path: [[-10.3, 7.95, -0.4, 1.2], [-10.5, 7.95, 4.4, 1.2], [-9.4, 7.8, 7.2, 1.3], [-6.2, 7.35, 9, 1.35], [-2.6, 6.7, 11, 1.5], [1.2, 5.95, 13.8, 1.9]],
      headroom: 2.75,
      halls: [{ x: 5.5, z: 18, rx: 8.6, rz: 7.4, top: 12.3 }, { x: 12.5, z: 22, rx: 6.6, rz: 6.2, top: 10.8 }, { x: 3, z: 26, rx: 4.8, rz: 4.6, top: 9.8 }],
      pillars: [{ x: 7.6, z: 24.4, r: 0.62 }, { x: 0.4, z: 20.6, r: 0.5 }],
      pool: { x: 12.4, z: 21.4, r: 4.5, level: 5.2, depth: 0.7 },
      seam: 2.6, bend: -5.2, deep: -4.6,
      /** Dry ground beside the fall. A grazer that wants to show the cave goes this far. */
      outside: { x: -6.6, z: -1.2 },
      /** The crystals that sing: how many, and the height of the lowest and the highest one. The lowest is the tallest. */
      voices: { count: 8, height: [2.3, 1.05] },
      /** Small crystals, roots that hang down from the great tree, and stones that drip from the ceiling. */
      small: 420, roots: 13, drips: 70,
    },
    /**
     * [bake] The water below the Lowfen. The pond called eye goes down like a well, into a round garden where sunlight falls in from
     * above. From there an arch leads to a hall below the elder, whose roots hang into it. The hall opens into a wide, dark
     * blue, and a winding passage climbs from it to the pond called basin. All heights are metres above the world's zero.
     * `seam`: rock below this height belongs to the deep and no longer to the fen. `lip`: how far a mouth widens at its top.
     */
    deep: {
      seam: -14.6,
      /** On the shore of the first pond, where one can wade in. */
      outside: { x: -9.2, z: -147.8 },
      mouths: [
        { name: 'eye', x: -15.5, z: -137, r: 3.7, lip: 1.7, to: -20 },
        { name: 'basin', x: 3.4, z: -82, r: 1.75, lip: 0.8, to: -18.4 },
      ],
      /** Round rooms: middle, half their size, and the height of the ground. */
      rooms: [
        { name: 'well', x: -15.5, y: -22.6, z: -137, rx: 8.4, ry: 5, rz: 7.8, floor: -25.6 },
        { name: 'hall', x: -6.5, y: -22.4, z: -112.5, rx: 12.5, ry: 5.9, rz: 10.5, floor: -26.6 },
        { name: 'blue', x: -39, y: -26, z: -109, rx: 22, ry: 9.4, rz: 19, floor: -33.2 },
      ],
      /** Ways between them: x, y, z and radius at each point. The first is the arch, then the gate to the blue, then the passage. */
      ways: [
        [[-14.6, -23, -131, 2.7], [-12.6, -23.2, -126, 2.4], [-10.4, -23, -120.5, 3]],
        [[-14, -22.8, -111, 4.6], [-24, -24.2, -110, 5]],
        [[1.5, -23.6, -106, 2.3], [6.6, -23, -100.4, 1.9], [9.6, -22, -94.6, 1.75], [7.4, -20.6, -88.8, 1.75], [3.9, -18.9, -83.4, 1.8]],
      ] as [number, number, number, number][][],
    },
    /** [forest] A circle of singing stones on the Windmoor: its middle and radius, and their heights in metres, tallest first. */
    stones: { x: 124.5, z: 34, radius: 4.3, count: 8, height: [2.55, 1.35] },

    /** [bake] */
    rocks: { fen: { large: 78, small: 170 } }, // the terraces keep the 534 in tools/terraces.json, and the heath the 124 in tools/heath.json
  },

  /** The hidden cave: its light, its crystals and the song they remember. */
  cave: {
    /** Colours of the singing crystals, from the lowest note to the highest, and of the pool, the roots and the bend in the passage. */
    colours: ['#5b5cff', '#2f8dff', '#19cfe0', '#1fe0a0', '#ffc04d', '#ff7a4a', '#ff5a9e', '#f0dcff'],
    pool: '#12c9b8', root: '#ffb060', bend: '#2fb6d8',
    /** Light of a crystal at rest, when it sings, and while the whole cave is awake. */
    rest: 0.12, sung: 1.15, awake: 0.3,
    /** Seconds that a sung note stays in the crystal, and how fast light climbs in it, in metres per second. */
    fade: 1.9, climb: 3.4,
    /** How far a crystal lights the rock, in metres, and how strongly. Gloss is the shine of wet stone. */
    reach: 13, light: 10, gloss: 0.5,
    /** Light that has bounced from wall to wall and reaches every corner. */
    bounce: 4.2,
    crystal: 1.35, roots: 0.85, motes: { count: 120, size: 0.011, glow: 1.5 },
    /** Eyes get used to the dark: brightness of the picture inside, and the seconds it takes. */
    exposure: 1.45, adaptSeconds: 2.2,
    song: {
      /** Seconds from one beat to the next. */
      beat: 0.66,
      /** The song of the singing stones: 0 is the lowest stone and 7 the highest, null is a rest. */
      old: [3, null, 5, 4, null, 6, 5, null, 7, null, 6, 5, null, 4, 3, null, 5, null, 4, 1, null, 0] as (number | null)[],
      /** Whoever plays a few notes hears them again after this many seconds of silence. */
      echoAfter: 2.1, echoMost: 14, echo: 0.5,
      /** Seconds that the cave stays awake after a whole song. */
      awake: 48,
    },
  },

  /** The deep pools and the world below the Lowfen, seen by someone who is in the water. */
  deep: {
    /** Light lost per metre, for red, green and blue. It is far clearer in there than it looks from above. */
    absorption: [0.21, 0.05, 0.056] as [number, number, number],
    /** Share of the light per metre that the water throws aside. It turns distance into colour. */
    scatter: 0.062,
    /** The colour of that light: near the surface, further down, and in the wide blue. */
    water: ['#7fe0c4', '#2f9fb4', '#1b57b8'] as [string, string, string],
    /** How strongly the water itself shines by day, and how little is left of it where no day reaches. */
    haze: 1.9, ember: 0.17,
    /** The water never gets darker than this, also at night. */
    least: 0.07,
    /** At night whatever swims down there shines so much brighter: lanterns, and the lights of the moonwhale. */
    night: { lanterns: 1.9, whale: 2 },
    /** Sunbeams: their strength in the water and on the ground, how much the ripples break them up, and how upright they stay when the sun is low. */
    beams: 0.021, sunlit: 0.75, streaks: 1.5, upright: 0.55, web: 1.55,
    /** How far daylight spreads into the rooms from the foot of each mouth, in metres. */
    spread: [9.5, 5] as [number, number],
    /** Light from the open mouths on the rock, and light that comes from everywhere. */
    sky: 3, fill: 2.4,
    /** Lamps: how strongly they shine, how far, and how glossy wet rock is. */
    light: 24, reach: 10, gloss: 0.3,
    /** How brightly the water glows around them. */
    halo: 0.05,
    /** Lamps fade in and out at these distances from the eyes, in metres. */
    fades: [30, 22] as [number, number],
    /** Eyes get used to the dark: brightness of the picture, and the seconds it takes. */
    exposure: 1.7, adaptSeconds: 2.6,
    rock: '#6f8583', sand: '#c9d2ac', moss: ['#1d6b46', '#5fa648'] as [string, string],
    /** Colours of everything that glows down there: shelves, bells, anemones and the tips of the weed. */
    hues: ['#27e6c4', '#3f8cff', '#8f5cff', '#ff6fae'] as [string, string, string, string],
    weed: ['#0f5a3c', '#6fbf4a'] as [string, string],
    /** Brightness of things that glow, and what is left of it in full daylight. */
    glows: { bell: 2.1, fan: 0.85, anemone: 1.1, weed: 0.8, root: 1.1, byDay: 0.3 },
    /** A singing bell: its light at rest, when it sings, and the seconds until that has faded. */
    bell: { rest: 0.42, sung: 0.95, fade: 2.6 },
    /** Tiny living things that drift in the water: number, box in metres, size and strength. */
    motes: { count: 420, wide: 15, high: 9, size: 0.0085, glow: 0.9 },
    /** Bubbles in each column, and free ones at a time. */
    bubbles: { column: 26, free: 48 },
    /** Small fish that live in the well and the hall. They part around someone who swims through, and circle someone who is still. */
    glints: { count: 130, length: [0.09, 0.17] as [number, number], speed: 0.62, quick: 2.4, shy: 1.25, around: [1.3, 2.5] as [number, number], hears: 16 },
    /** Drifting lanterns: middle of their round, its radius, and the size of the bell. */
    lanterns: {
      rounds: [[-8.5, -22.6, -114.6, 2.3, 0.34], [-2.4, -21.6, -110, 1.7, 0.27], [-12, -21.4, -109.4, 1.6, 0.24], [-27.5, -24.6, -104, 3, 0.42], [-33, -27.4, -113.6, 3.4, 0.36], [-44, -25, -97.4, 2.6, 0.46], [-50.5, -27, -110.5, 2.8, 0.38], [-40.5, -22.4, -118.6, 2.8, 0.3]] as [number, number, number, number, number][],
      /** Seconds from one beat to the next, and for how long they beat together after a hum. */
      beat: [3.6, 5.4] as [number, number], together: 16,
      level: 0.2,
    },
    /** The moonwhale. */
    whale: {
      length: 9.4, speed: 0.85, coming: 1.2, turn: 0.2, tilt: 0.12,
      /** Its round through the blue: middle, half the size, and how far it rises and sinks. */
      round: { x: -39, y: -25.4, z: -109, rx: 11.6, rz: 8.6, rise: 2.4 },
      /** It never leaves this space. */
      room: { rx: 15, rz: 12, low: -29.6, high: -21.2 },
      /** How near it comes, how near it lets someone come to it, how long it stays in seconds, how long it is on its own afterwards, and how long someone has to be still for it to come. */
      near: 3.9, hand: 1.1, stays: [24, 75] as [number, number], alone: 30, still: 7,
      /** Seconds until it answers a hum. */
      answers: 1.7,
      back: '#22455f', belly: '#cfe2dc', light: ['#7fe8ff', '#b7a2ff'] as [string, string],
    },
    /** A hand or a hum down there: metres from the eyes, seconds an anemone stays shut after a touch and wide open after a hum, how far it is open otherwise, how far a hum goes, and the seconds between two bells that answer it. */
    answers: { reach: { whale: 2.8, plant: 2.6, ground: 2.2 }, shut: 5, wide: 14, open: 0.72, hum: { reach: 36, strength: 0.7 }, apart: 0.16 },
    /**
     * The wells as one sees them from above: light lost per metre of water, and how milky it is. Their ground is drawn for
     * someone less than `within` metres to the side of a mouth and `height` above it. The view fades in before that.
     */
    above: { absorption: [0.11, 0.022, 0.024] as [number, number, number], milkiness: 0.018, within: 8, height: 9 },
    /** The surface from below: how strongly ripples bend the view through it. */
    ripples: 0.13,
  },

  /** [forest] Values marked [forest] are used by `npm run bake:forest`, which grows and places all plants. */
  forest: {
    seed: 5209,
    /**
     * [forest] The terraces keep the 1180 plants listed in tools/terraces.json, and the cliffs of the heath the vines in tools/heath.json. These are the
     * plants of the Lowfen. `boughs`: trees that lean over the lake at chosen places: x, z and size. `leaning`: more of them along the shore.
     */
    fen: {
      lanterns: 26, spacing: 8.5, rushes: 210, pads: 130, vines: 230, leaning: 11, umbrellas: 24, trees: 26, ferns: 190, bells: 110, reeds: 150,
      boughs: [[17.2, -89.5, 1.12], [4.4, -133.5, 0.98], [-16.2, -116.6, 0.8], [-38.4, -128.6, 1], [-27.8, -172.5, 1.05], [66.5, -107.2, 1]] as [number, number, number][],
    },
    /**
     * [forest] The plants of the Windmoor. `trees`: blossom trees at chosen places: x, z, size, and 0 for the low pink ones or 1 for the
     * taller white ones. `views`: lines from x, z to x, z along which one looks out, and where no crown stands. `open`: x, z and radius of
     * places that stay free.
     */
    moor: {
      blossoms: 24, trees5: 9, sails: 15, globes: 42, cushions: 190, ferns: 120, bells: 120, reeds: 80, vines: 56,
      trees: [
        [97, 17.5, 1.15, 0], [94.3, 22.4, 0.9, 1], [111.5, 36.4, 1.1, 1], [107.6, 40, 0.95, 0], // on both sides of the first view
        [111.2, -5.4, 1.2, 0], [108.2, -8.6, 0.95, 1], [121.4, -25.6, 1.2, 0], [125.4, -27.8, 1, 1], [129.2, -25.4, 0.85, 0], [140.2, -4.6, 1.2, 0], [143.6, -1.8, 1, 1], [100.8, -19.6, 1.05, 0], // around the lake
        [157.6, -11.6, 1.1, 0], [160.4, -27.4, 1, 1], [166.8, 4.4, 1.15, 0], [167.2, 30.4, 1.1, 1], [164.2, 33, 0.9, 0], // below the hill, and toward the edge
      ] as [number, number, number, 0 | 1][],
      views: [[92, 46, 128, 1], [128, 1, 146, -14], [132, 9, 176, 16], [156, 12, 178, -6], [160, 18, 181, 34]] as [number, number, number, number][],
      open: [[178.4, -7, 2.6], [178.6, 0, 2.6], [176.6, 7, 2.6], [175.2, 13.6, 2.6], [176.6, 21, 2.6], [179, 28.6, 2.6], [180.8, 36, 2.6], [171.5, 15, 3]] as [number, number, number][],
    },
    /** [forest] Resolution of the map that tells grass how high and how fertile the ground is. */
    fieldSize: 896,

    wind: {
      /** 0 is still air, 1 is a light breeze. */
      strength: 1,
      /** Degrees, like the sky: 0 blows down the canyon, 90 to the right. */
      towardsDeg: -62,
      gustMetres: 48,
      gustSpeed: 2.6,
      /**
       * How much of its fine grain a gust leaves out: the mip levels of the noise for the wide and for the fine part of it. At 0
       * the wind turns twice a second, every leaf shakes, and the lights in them flicker at night. At these it turns three seconds apart.
       */
      gustSoftness: [4, 5],
      /** What is left of the breeze after dark, when every leaf that shakes also makes its light flicker. Gusts that someone calls keep their strength. */
      atNight: 0.45,
      trunkSway: 0.011,
      branchSway: 0.055,
      flutter: 0.34,
      /** Radians per second: the slowest leaf, and what the quickest adds. */
      flutterPace: [2.1, 1.5],
    },
    /** Leaves turn toward the sun: the quickest and slowest ones take this many seconds. */
    leafTurnSeconds: [5, 16],
    /** 0 keeps leaves as they grew, 1 faces them fully to the light. */
    leafTurn: 0.62,

    leaf: {
      /** From deep to fresh green; every plant has its own place between them. Only a few reach the accent. */
      emerald: '#0e4a30',
      green: '#2a7030',
      lime: '#6f9c35',
      accent: '#a04a9e',
      /** Share of the undergrowth and hanging vines that wears the accent. */
      accentShare: 0.08,
      /** Light that has passed through a leaf shifts toward this. */
      through: '#c9f060',
      translucency: 1,
    },
    /** Blossoms on trees: pink, white and violet, their heart, and how much darker or lighter single ones are. */
    blossom: { petals: ['#ea86bf', '#f2eef6', '#8b78e0'], heart: '#f7d3e4', varies: 0.3 },
    bark: {
      /** Glass in the depth of a trunk, and the paler glass of its ridges and twigs. */
      glass: '#a9c79a',
      ridge: '#e2ead8',
      sap: '#ffb648',
      sapDeep: '#f0703a',
      /** Speed of the rising sap in metres per second. */
      sapSpeed: 0.22,
      /** How far below the surface the sap appears, in metres. */
      sapDepth: 0.11,
      translucency: 1.25,
      /** How much each metre of glass absorbs, for red, green and blue: bottle green in the trunk, clear in twigs. */
      absorption: [1.15, 0.5, 1.05] as [number, number, number],
      /** 1 lets all unabsorbed light through. Lower looks frosted. */
      clarity: 0.8,
      /** Glow that remains without any sunlight. The night waves in step 4 raise it. */
      innerGlow: 0.3,
      /** Close-up surface variation over the original glass; all scans are already loaded. */
      detail: {
        distance: [8, 38], radius: [0.035, 0.14], rootHeight: [0.045, 0.21],
        crackDark: 0.24, crackRelief: 0.35, crackRoughness: 0.09, cavityAo: 0.12,
        mossCover: 0.62, mossShade: 0.78, mossRoughness: 0.78, mossWetRoughness: 0.53,
      },
    },
    /** The thin, veined plants of the Lowfen and the Windmoor. */
    skin: {
      translucency: 1.1,
      /** Light that has passed through, and their own faint light at night. */
      through: '#d2f07a',
      glow: '#9dffc8',
      nightGlow: 0.75,
      /** How far a gust fills a sail, in metres, and how far a pad sinks under something that passes. */
      billow: 0.55,
      dip: 0.12,
      /** The same below the wandering leaf, which goes over them. */
      under: 0.3,
      /** How far the blossoms of cloud lilies rise when somebody hums, in metres. */
      floats: 0.42,
    },
    grass: {
      /** Rings around the player: how far they reach in metres, how far apart their tufts stand, and how much broader their blades are. */
      rings: [{ to: 7, spacing: 0.19, broad: 1 }, { to: 17, spacing: 0.29, broad: 1.45 }, { to: 38, spacing: 0.58, broad: 2.7 }],
      /** Height of a tuft, half the width of a blade, and the size of the clumps that it grows in. */
      height: 0.19, blade: 0.0185, clumps: 5.3,
      /** Tall feather-grass covers the Windmoor, sedge the Lowfen: how much taller they are, and the colour of the plumes. */
      moor: 1.95, fen: 1.75, plume: '#d3e8b4' },
    /**
     * Small plants in the grass. `patches`: metres from one patch to the next. `where`: from which value of the noise one begins, and
     * where it is full. `most`, `least`: share of the places that are taken inside and outside of it. `fen`, `moor`: how much taller there.
     */
    meadow: {
      clover: { to: 11, spacing: 0.29, patches: 9, where: [0.44, 0.56], most: 0.92, least: 0.06, size: [0.028, 0.046], height: [0.03, 0.07], fen: 1.5, moor: 1.6, glow: 0, colours: ['#ffffff', '#ffffff', '#ffffff'] },
      flowers: { to: 22, spacing: 0.52, patches: 11, where: [0.47, 0.62], most: 0.6, least: 0.03, size: [0.022, 0.036], height: [0.1, 0.2], fen: 1.6, moor: 2.3, glow: 0.24, colours: ['#fdf8ee', '#f2b4d8', '#b5a8ff'] },
      /** Mushrooms that stand in rings in the time of seeds. */
      caps: { to: 19, near: 8, spacing: 0.56, patches: 10, where: [0.5, 0.57], most: 0.85, least: 0.03, size: [0.03, 0.074], height: [0.06, 0.17], fen: 1.35, moor: 1.5, glow: 3.2, colours: ['#7fc9b0', '#9d93e6', '#e08fc0'] },
      heart: '#ffd27a',
      /** The tall flowers of the Windmoor, in drifts: spires of many small blossoms, and lilies. Drawn in full up to `near`. */
      spires: { to: 32, near: 9, spacing: 0.5, patches: 1, where: [0, 1], most: 0.74, least: 0, size: [0.052, 0.08], height: [0.42, 0.9], fen: 1, moor: 1, glow: 0.5, colours: ['#6a86ea', '#8b66dc', '#e68cc6', '#f1eafc'] },
      lilies: { to: 30, near: 9, spacing: 0.66, patches: 1, where: [0, 1], most: 0.55, least: 0, size: [0.075, 0.125], height: [0.26, 0.52], fen: 1, moor: 1, glow: 0.4, colours: ['#f39ac8', '#fff6f4', '#f7b9d6', '#ffe88f'], heart: '#d6407f' },
    },
    /** Distance in metres at which each level of detail hands over to the next. `vineStem`: up to here a hanging vine keeps its stem and its shadow. `vineShare`: how many of its leaves are left further away. With too few of them its strands fall apart. */
    lod: { hero: 7, heroFar: 100, oldFar: 58, trees: [11, 40, 88], shadow: 20, plants: [9, 22], /** Blossom trees get simpler at this share of the second distance for trees, and have a shadow up to so many metres. */ blossoms: 0.68, blossomShadow: 75, plantCull: 62, vineCull: 130, vineStem: 48, vineShare: 0.9, skins: [9, 30], elder: 14, /** The leaves of the way up into the great tree, and the parasols on top, are seen so many times as far as other small plants. */ crown: [2, 3.2] },
  },

  camera: { fov: 62, near: 0.12, far: 1600 },

  /** The guided walk. */
  guide: {
    /** Degrees per second that its view turns at most, seconds to fade to dark, and seconds to read one word. */
    turnDeg: 46,
    dim: 0.5,
    word: 0.27,
  },

  player: {
    height: 1.72,
    eyeHeight: 1.6,
    /** Only when a player asks for it: height of the sway, and steps per metre. */
    headBob: { height: 0.022, side: 0.012, perMetre: 0.62 },
    radius: 0.32,
    walkSpeed: 2.1,
    briskSpeed: 3.5,
    /** Seconds to settle into a new speed. Higher feels softer. */
    acceleration: 0.24,
    gravity: 12,
    maxFallSpeed: 14,
    maxSlopeDeg: 44,
    slideSlopeDeg: 58,
    stepHeight: 0.36,
    groundSnap: 0.45,
    /** Seconds of smoothing on camera height, so steps and bumps glide. */
    heightSmoothing: 0.11,
    /** Falling below this height gently returns the player to the last safe spot. */
    rescueBelow: -20,
  },

  /** Slipping under the water of a deep pool, and swimming there. Nobody needs to breathe, and nothing hurries anyone. */
  diving: {
    /** So deep must the water be, in metres, for someone to slip under. */
    least: 1.12,
    /** Radius of the body under water, how far below the eyes its middle lies, and how high the eyes are above the point that counts as the feet. */
    radius: 0.32, crown: 0.14, eye: 0.5,
    speed: 1.55, briskSpeed: 2.7,
    /** Metres per second straight up, for those who hold the key. */
    rise: 1.25,
    /** Seconds to settle into a new speed. Water is slow. */
    glide: 0.55,
    /** The eyes stay so far below the surface until they come up. */
    skin: 0.17,
    /** Seconds for slipping under and for coming up, and how deep the eyes are at first. */
    down: 1.25, up: 0.95, first: 0.62,
    /** Where the ground lies less deep than this, one stands up by oneself. */
    stand: 0.78,
    /** Seconds without a move until stillness begins. */
    settle: 3.5,
    /** Seconds in deep water until somebody hears that they can slip under. */
    hint: 1.6,
  },

  /** Sitting still, anywhere. */
  /** Seeds that are caught and planted. They stay in this browser, and keep growing while nobody is there. */
  planting: {
    /** Plants that can grow at the same time, and how many of them may be trees. */
    most: 40,
    trees: 14,
    /** Plants from older forests that move because the land has changed: north of this z, away from water at this height, so many metres at most. And on the Windmoor, right of this x. */
    moves: { valley: -56, water: -12.15, most: 48, moor: 77 },
    /** Seconds until a sprout stands there, and the share of its full height that it has by then. */
    sproutSeconds: 7,
    sprout: { tree: 0.12, small: 0.42 },
    /** Minutes until it is grown. A day in the canyon lasts twelve. */
    minutes: { tree: 30, small: 9 },
    /** Height of a grown tree in metres, give or take. */
    treeHeight: 5,
    /** Metres between a new plant and others: from tree to tree, and around small plants. */
    room: { tree: 2.7, small: 0.42 },
    /** Poorest and steepest ground that takes a seed. */
    soil: 0.2,
    slope: 0.62,
    /** How far from the middle of the view a drifting seed can be caught, in metres, and how far away. */
    hand: 0.34,
    reach: 2.6,
    /** Seconds the key is held until a plant starts to turn back into a seed, and how long that takes. */
    hold: 0.55,
    back: 1.1,
    /** Light around someone who carries a seed. */
    lantern: { radius: 4.2, strength: 0.6 },
    /** Seconds that a caught seed takes to float into the hand, and how high it swings on the way, as a share of the distance. */
    catch: { seconds: 0.9, swing: 0.16 },
    /** A seed that is thrown: how far it goes, in metres; the seconds it takes, plus some for each metre, plus some when thrown upwards; and how it falls. */
    flight: {
      reach: 8, seconds: [0.6, 0.12, 0.6], gravity: 3.6, fastest: 6,
      /** Half its thickness; how level ground has to be for it to stay there; the share of its speed that is left after it met a trunk or a wall, and after how many steps against one it stays there. */
      radius: 0.05, level: 0.6, keeps: 0.3, touches: 150,
      /** It is given up after this many seconds in the air. */
      longest: 14,
      /** Seconds that it lies where it can't grow, and its size there. */
      lies: 120, size: 0.045,
      /** On ground that is taken it looks for a free spot, this many metres around. */
      around: [0.35, 0.7],
    },
  },
  /** A seed of a plant of the player's own, with a tune that they have hummed to it, travels to a friend in a link. */
  gift: {
    /**
     * What a plant can remember of a tune: seconds for each beat, the most notes, the lowest and the highest step of the scale, the
     * most beats for a note and for the silence after it, how short a note may be before it only counts as a slide to the next one,
     * after how much silence the tune is over, and its greatest length. The link has room for exactly this: see gift/letter.ts.
     */
    tune: { beat: 0.125, notes: 16, steps: [-4, 11] as [number, number], long: 32, rest: 15, shortest: 0.15, ends: 2.2, seconds: 15 },
    /**
     * What the voice can do while a plant listens. `notes`: steps of the scale from low to high, five to an octave, so that every tune
     * sounds well. `deg`: degrees to look further up for the next one, and `hold`: how much further before the voice lets go of a note, in
     * notes. `least`, `rest`: seconds of the shortest hum, and before the next one.
     */
    voice: { notes: [-3, -2, 0, 1, 2, 4, 5, 7, 8, 9, 11], deg: 6, hold: 0.65, least: 0.17, rest: 0.05 },
    /** Metres that someone may walk away from the plant while it listens, and how far away it can be at first. */
    leaves: 6,
    reach: 3.2,
    /** Where seeds from friends wait: a little ahead of where every visit begins, side by side. How many, how high they float, and their size. */
    waits: {
      x: 0.5, z: 36.9, apart: 1.1, most: 8, height: 1.15, sway: 0.06, size: 0.15, light: { radius: 2.6, strength: 0.5 }, /** Seconds from one ring of light to the next. */ ring: 7,
      /** Small lights that circle around the first few of them: how many, how far out, their size, and seconds for one round. */
      around: { count: 6, gifts: 3, radius: [0.26, 0.4] as [number, number], size: 0.021, seconds: 13 },
    },
    /** Such a seed hums its tune to someone this close, and again after so many seconds. */
    calls: { within: 7, every: 30 },
    /** At night a plant sings its tune to someone this close, and again after so many seconds. `loud`: its voice then, and `asked`: when someone touches it or has just taught it, as shares of the player's own. */
    sings: { within: 13, every: [26, 48] as [number, number], loud: 0.48, asked: 0.72, light: 0.7 },
  },
  /** A view from photo mode that fits into a link. What it holds is in gift/postcard.ts. */
  postcard: {
    /** The space that a camera can be in, in metres. Older links stay valid only as long as these numbers stay the same. So does `reach`: how far the camera may be from its owner. */
    room: { x: [-120, 200] as [number, number], y: [-60, 120] as [number, number], z: [-230, 100] as [number, number] },
    reach: 16,
    /** The distances for which it can be sharp, and how upright or how wide a picture can be: width by height. */
    focus: [0.6, 90] as [number, number], shape: [0.4, 2.7] as [number, number],
    /** Whoever steps into it stands where its sender stood, or at most this far beside it. If its sender was flying or swimming, the nearest ground may be this far away. Up in the garden and down in the cave, the ground may be this much higher or lower. */
    aside: 4, shore: 45, step: 1.2,
    /** From this hour on, the canyon goes on with its own season and its own weather. Every night is over by then. */
    morning: 5.1,
    /** Seconds from the view of the picture to one's own eyes, and how far away it may be for that, in metres. From further away it fades. */
    glide: 2.4, near: 7,
    /** The friend's picture on the screen: the room around it in pixels, at the sides and above and below, and the widest angle from top to bottom that the camera takes for it, in degrees. */
    frame: { side: 26, end: 104, low: 74, widest: 104 },
    /** Longer side of the small picture on the card, in pixels. */
    picture: 640,
  },
  /** Animals that settle where the player has planted something. */
  /**
   * What the player has planted close together is a piece of music, and the ground is its sheet. In the middle stands the oldest plant,
   * the heart. A light goes around it: how far around a plant stands decides when it sounds, how far from the heart decides how high.
   */
  gardenSong: {
    /** Metres around the heart, also up and down, that belong to it. How many plants it takes, and the share of its full size from which each has a voice. */
    within: 7.5, level: 3, least: 3, grown: 0.25,
    /** How close to one of them somebody has to hum, and how far from the heart nobody listens any more, in metres. */
    hears: 4.5, leaves: 20,
    /** Seconds of a beat, and beats of the whole way around. Where nothing grows the light takes no more than `rest` of them, or as many as it needs for a round of about `few`. */
    beat: 0.46, beats: 24, rest: 3, few: 16,
    /** Notes between the heart and the edge, and how many sound in the same direction before the others have to wait for the next round. */
    notes: 10, together: 2,
    /** Seconds of silence after the hum, and until the light has gathered. */
    breath: 0.6, gathers: 2.2,
    /** It goes around at least this often, and for at least so many seconds. For those who are this still it goes on. */
    rounds: 2, seconds: 24, still: 0.5,
    /** Chords that it stands on, one for each round. In a round this long the heart sounds twice. */
    grounds: 4, twice: 14,
    /** Beats between two in the same place. How loud voices are in the first round and behind a tune, and how many for each beat are not too many. */
    strum: 0.25, loud: { first: 0.8, behind: 0.5 }, crowd: 0.7,
    /** Every so many of them answers itself, so many beats later and so many notes higher. */
    answers: { every: 3, after: 1.5, higher: 5, loud: 0.34 },
    /** Seconds in which the last chord spreads, and until all is quiet again. */
    spread: 2.2, closes: 7.5,
    /** Seconds by which everything is known in advance, so that the sound is on time. */
    ahead: 0.12,
    /** Someone with a seed in the hand hears which note it would have here: seconds between two of them, and how loud. A hand on a plant of a garden wakes its note. */
    tries: { every: 0.3, loud: 0.4 }, hand: 0.8,
    /** The light: how high above the ground it goes at most, how far above a plant, and beside a trunk. Its bow on the way, as a share of the way and in metres, how far it rises at the end, its parts, the seconds between them and the metres at most, and the sizes of the first and the last one. */
    light: { highest: 2.1, above: 0.16, beside: 0.24, bow: [0.16, 0.6] as [number, number], leaves: 2.6, parts: 30, apart: 0.022, gap: 0.085, size: [0.3, 0.08] as [number, number] },
    /** The ring that opens where a plant sounds: seconds, how clearly it is seen, and its size at first and at last, in metres. */
    notesSeen: { seconds: 1.5, seen: 0.8, size: [0.16, 0.62] as [number, number] },
    /** A plant that sounds: seconds until its light is there and until most of it is gone again, how bright it is, metres per second up a trunk, and how far it opens. Then the light at its foot. */
    glow: { rises: 0.35, fades: 1.5, strength: 0.75, climbs: 6, opens: 0.7, foot: { radius: 1, strength: 0.62 } },
    /** Rings of light from the heart: how far and how strong, as it begins, with each round, and at the end. */
    rings: { begin: [6, 0.5], round: [5, 0.22], close: [13, 0.7] } as Record<string, [number, number]>,
    /** The garden of the guided walk and of `?music`: where its heart stands, and around it each kind with its direction in degrees, 0 for north and 90 for east, and its distance. */
    sample: {
      x: 6.5, z: 26, heart: 'lantern0',
      plants: [
        ['bell0', 15, 2.4], ['fern0', 45, 4.6], ['globe0', 75, 3.2], ['rush0', 110, 1.6], ['bell0', 135, 5.2], ['reed0', 165, 3.6],
        ['cushion0', 200, 1.5], ['fern1', 232, 5.6], ['globe0', 262, 2.9], ['rush0', 290, 4.2], ['bell0', 318, 6.2], ['lily0', 345, 3.3],
      ] as [kind: string, deg: number, r: number][],
    },
  },
  guests: {
    /** So many of these plants have to stand within so many metres, or so many different ones. Lamp snails also want water that close. */
    needs: {
      moths: { of: ['bell'], count: 3, within: 3.5, water: 0 },
      snail: { of: ['reed', 'rush'], count: 3, within: 3.5, water: 3.5 },
      tumbler: { of: ['globe'], count: 3, within: 5, water: 0 },
      bloomtail: { of: null, count: 5, within: 6, water: 0 },
    },
    /** Plants count from this share of their full size. */
    grown: 0.6,
    /** Minutes until there is a trace, then until they come to visit, then until they have a nest. Each counts from when the player has found the one before. */
    minutes: { trace: 2, visit: 5, nest: 12 },
    /** Seconds until someone leaves whose plants are gone. */
    patience: 20,
    /** Seconds between two looks at all this. */
    every: 0.5,
    /** Nothing changes this close to the player, or up to this far away in front of them: within an angle with this cosine. */
    close: 5,
    sight: 32,
    aside: 0.3,
    /** How far away a trace, a visitor and a nest can be discovered, in metres, and how many seconds that takes. */
    meet: [4, 11, 4.5],
    look: 1,
    /** How far from its nest each of them roams, in metres. */
    roam: { snail: 4.5, tumbler: 7, bloomtail: 7.5 },
    /** Their traces and nests are drawn up to this far away, in metres, and have a shadow up to `shadow`. */
    farthest: 45,
    shadow: 14,
    colours: { silver: '#dff5ee', down: '#ffe6bd', silk: '#fff0d2', straw: '#b9b873', leaf: '#5fa055', petal: '#ff7f78', glow: '#8dffd0', warm: '#ffbe55', soil: '#1f2a1a', bare: '#747a52' },
  },
  /** Small hidden places that only the young grazer knows. They lie below the moss until it scrapes them free for a friend. */
  finds: {
    /** Where each of them is, x and z, and how wide: half of it, in metres. */
    at: {
      moths: [-16.8, 57.6, 0.8], grove: [50.7, 55.9, 0.9], star: [-60.6, -37.6, 0.66], flower: [25, -30, 0.5],
      bed: [84.8, -5.5, 1.2], print: [-31.2, -146, 1.4], breath: [168, -37.7, 1.35],
    },
    /** Height of the part of each that a hand or a picture is meant for, in metres. */
    high: { moths: 0.12, grove: 0.14, star: 0.16, flower: 0.5, bed: 0.1, print: 0.04, breath: 0.16 },
    /** Seconds that each of them stays awake after a hand, a hum or a rest. The flower goes by who is there. */
    awake: { moths: 14, grove: 8, star: 11, flower: 0, bed: 13, print: 8, breath: 8 },
    /** Seconds to wake up, and to fall asleep again. */
    wakes: 1.6,
    sleeps: 5,
    /** How far away a hand reaches, and a hum is heard, in metres. */
    reach: 3,
    hears: 7,
    /** The flower opens when the player and their friend are both this close and nobody walks for some seconds. It closes when one of them is further away than `leaves`. */
    pair: { player: 3.4, friend: 4.4, leaves: 6.5, seconds: 1.8, opens: 4.5, shy: 6 },
    /** Someone who sits down this close to the bed hears the canyon after so many seconds, and again after a while. */
    rest: { within: 2.4, seconds: 5, again: 60 },
    /** The ground breathes once in so many seconds, and faster when it is awake. It rises by this much, in metres. */
    breath: { seconds: 7, awake: 3.6, metres: 0.1 },
    /** Nobody plants anything this close to the middle of one, in metres besides its own width. */
    keep: 0.7,
    /** They are drawn up to this far away, in metres, and have a shadow up to `shadow`. */
    farthest: 45,
    shadow: 14,
    colours: {
      soil: '#3a3d24', mud: '#33402a', moss: '#5c8a3a', deep: '#2c5228', straw: '#b9b873', down: '#ffe6bd', amber: '#ff9a2e', wing: '#ffcf8f', rose: '#ff8f9d', mint: '#8dffd0',
      petal: '#ff9fb4', throat: '#fff1c9', wood: '#6b5a44', water: '#0d2b2a',
    },
  },
  /** What waits on the eight floating rocks that no way leads to. Only somebody with a parasol leaf gets there. */
  /**
   * The sea of clouds beyond the edge of the Windmoor. `wide`: how large its hills are, from the broad ones to the small ones, in metres.
   * `high`: how far they rise. `drift`: metres per second. `soft`: over how many metres of depth it thins out at the shore. `thick`: how far
   * the thin layers on top of it reach up, how soft their edges are (`wisps`), and how much each of them hides (`veil`).
   */
  cloudSea: {
    wide: [190, 84, 27] as [number, number, number], high: 11, drift: 0.9, soft: 7, thick: 5.5, wisps: 0.36, veil: 0.6, /** How many metres a tatter of the thin layers is wide, and how deep these are torn. */ torn: [8.5, 0.5] as [number, number],
    /** Light: of the sky, of the sun, how much brighter the side towards it is, and how dark it is between the hills. */
    sky: 0.76, sun: 0.54, lit: 1.7, deep: 0.58, colour: '#f2f6fb',
    /** At night the valley shines through from below, here and there, and the rings of the singing rocks run over it. */
    through: 0.2, rings: 1.5,
  },
  /** Hollow rocks at the edge of the Windmoor, in which the wind sings. */
  pipes: {
    /**
     * [bake:vale] Where each of them stands, which way its hollows look, its height in metres, how many hollows it has and how far its sides
     * part there, how thick these are, how far it is turned on its way up (radians), and how far its top leans to the side.
     */
    rocks: [
      { x: 178.4, z: -7, yawDeg: 74, high: 2.5, hollows: 1, wide: 0.86, thick: 0.4, twist: 0.35, lean: 0.3 },
      { x: 178.6, z: 0, yawDeg: 58, high: 3.3, hollows: 2, wide: 0.68, thick: 0.34, twist: -0.75, lean: -0.35 },
      { x: 176.6, z: 7, yawDeg: 69, high: 2, hollows: 1, wide: 1.02, thick: 0.38, twist: 0.2, lean: -0.15 },
      { x: 175.2, z: 13.6, yawDeg: 78, high: 3.8, hollows: 3, wide: 0.6, thick: 0.33, twist: 1.05, lean: 0.42 },
      { x: 176.6, z: 21, yawDeg: 96, high: 2.4, hollows: 1, wide: 0.8, thick: 0.42, twist: -0.4, lean: 0.4 },
      { x: 179, z: 28.6, yawDeg: 84, high: 3.1, hollows: 2, wide: 0.7, thick: 0.36, twist: 0.6, lean: -0.45 },
      { x: 180.8, z: 36, yawDeg: 102, high: 2.2, hollows: 1, wide: 0.92, thick: 0.37, twist: -0.25, lean: 0.2 },
    ],
    /** Up to how many metres they are drawn in full, and at all, and from which height of the eye on. Their light, from low notes to high ones, and how bright it is. */
    lod: 20, farthest: 150, above: 24, colours: ['#8f7bff', '#5fa8ff', '#57e6d0', '#a6f0a0', '#ffc9e4'], glow: 1.1,
    song: {
      /** Each has so many notes to choose from. Metres from which a hand, and a voice, reaches one. Degrees to look up or down for its middle note, and from one note to the next. Seconds until a voice can change it again. */
      notes: 5, reach: 2.7, hears: 5.5, middleDeg: -2, noteDeg: 9, slow: 0.45,
      /** Once all are awake: seconds until they play together, how long that lasts, how long a gust takes from one end of the edge to the other, how long the last chord is, and how long they rest before they do it again. */
      after: 4, seconds: 46, wave: 7.2, chord: 8, rest: 45,
      /** How bright it gets in one that sleeps when a gust goes through it. */
      asleep: 0.2,
      /** Rings of light over the clouds, one for each rock that the great gust reaches: how far out they begin, how far they run and how strong they are. */
      ring: { out: 12, reach: 34, strength: 0.9 },
    },
  },
  skyRocks: {
    /** The rock (its place in the list of rocks), where on it: x and z from its middle, and how wide: half of it. All in metres. */
    at: {
      harp: [3, 10, -1, 2], nest: [1, 1.25, 1.25, 1], pool: [0, 0.25, 4.5, 1.7], lily: [2, -0.5, 0, 1.7],
      sleepers: [4, 0.5, -0.5, 1.4], seat: [5, -0.5, 0, 0.95], cups: [6, 0.75, -0.75, 1.1], vent: [7, -0.25, -0.75, 1.05],
    } as Record<'harp' | 'nest' | 'pool' | 'lily' | 'sleepers' | 'seat' | 'cups' | 'vent', [rock: number, x: number, z: number, r: number]>,
    /** Height of the part of each that a hand or a picture is meant for, and how large that part is. */
    high: { harp: 1.8, nest: 0.3, pool: 0.05, lily: 1.1, sleepers: 2.1, seat: 0.4, cups: 1.2, vent: 0.25 },
    size: { harp: 1.9, nest: 0.75, pool: 1.3, lily: 1.4, sleepers: 1.4, seat: 0.9, cups: 1, vent: 0.7 },
    /** Somebody has found one when they stand this close to its edge, in metres, for a moment (seconds). */
    notice: { within: 2.8, seconds: 0.5 },
    /** Seconds that each stays awake after a hand or a hum, and seconds to wake up and to fall asleep. */
    awake: { harp: 6, nest: 0, pool: 17, lily: 0, sleepers: 15, seat: 0, cups: 9, vent: 15 },
    wakes: 1.8, sleeps: 6,
    /** How far a hand reaches, and how far away a hum is heard. */
    reach: 3, hears: 9,
    /** No bush of the rock grows this close to one, besides its own width. */
    keep: 0.55,
    /** Drawn up to this far away, moss and other small things only up to `detail`, and with a shadow up to `shadow`. */
    farthest: 110, detail: 34, shadow: 16,
    /** The scan of the moss is darker than the moss of the rocks: how much brighter it is drawn on the secrets. */
    mossBright: 3.2,
    /** Strings: how many, half of the width that they take up, seconds until one is still again, how hard the wind plucks, and how often per second in a strong breeze. */
    harp: { strings: 11, half: 1.12, fades: 1.5, wind: 0.42, often: 0.9, hum: 0.11 },
    /** The pool: how high its water stands above the highest ground around, how wide it and its bank are, and how long one ring takes to cross it. */
    pool: { above: 0.05, water: 1.18, bank: 1.62, /** Where the ground falls away, the moss reaches further out: no steeper than this, and no further. */ steep: 0.58, farthest: 3.5, ring: 3.2, /** Pictures in the stars. */ figures: 4 },
    /** Where the lilies stand: x and z from the middle, and their size. */
    lilies: [[0, 0.1, 1.12], [0.75, -0.5, 0.95], [-0.7, 0.55, 1], [-0.55, -0.75, 0.88], [0.9, 0.7, 0.9], [0.1, 1.25, 0.82], [-1.35, -0.1, 0.8], [0.2, -1.4, 0.84], [1.55, 0.1, 0.78]] as [number, number, number][],
    moths: { count: 82, /** How far they lift off when a hand lies on the trunk. */ hand: 0.3, high: 2.3 },
    /** Clouds rise for somebody who sits still: how close, after so many seconds, how many seconds they take to come and to go, how far below the seat they stay, and how thick they are. */
    sea: { /** Where somebody looks who has sat down there, in degrees. */ yaw: 160, pitch: -7, within: 1.7, after: 2.5, comes: 16, goes: 9, below: 9.5, falloff: 4.5, density: 0.045,
      /** Their hills: how wide the large and the small ones are, how high, how fast they drift in m/s, how dark it is between them, how bright the side towards the light is. `warm`: how much of the evening they take on. At night: light of the planet from above, and of the forest from below. */
      cloud: { wide: [230, 120] as [number, number], high: 7, drift: 1.1, deep: 0.42, lit: 0.8, warm: 0.5, night: 0.1, through: 0.07 } },
    /** The cups: how many, seconds from one to the next, how long one stays tipped, how far it tips (radians), and seconds until dew has filled it again. */
    cups: { count: 7, every: 0.62, stays: 1.5, tips: 1.12, fills: 24, /** In the rain they run over by themselves, once in so many seconds. */ rain: 15 },
    /** The ground that breathes: seconds from one breath to the next, how fast its air rises in m/s, usually and after a hand or a hum, how far around, and how high. */
    vent: { seconds: 9, lifts: 2.3, deep: 5.4, beside: 4.2, high: 46, /** Whoever stands on it then, with a leaf of their own, is carried up after so many seconds. */ carries: 1.3, on: 1.15, /** It stays below their leaf for so many seconds, wherever they fly, up to this far away. */ along: { seconds: 7, far: 60 } },
    /** Air that climbs along the flanks of the rocks: how fast, how far out from them, how far below their middle it begins, and how far above their top it ends. */
    flank: { up: 2.35, beside: 7, below: 30, above: 5 },
    /** At night each rock has a light. Those that somebody knows glow in their own colour, the others wait, paler. Size in metres, brightness, and seconds of one slow swell. Closer than `near` they fade. */
    lights: { /** Metres above the ground. */ above: 3.4, size: [0.8, 1.25], bright: [0.72, 1.25], breath: [8.5, 13], near: [22, 48], /** Once all are known, light goes round from one to the next: seconds between two rounds, and from rock to rock. */ round: 80, step: 1.5 },
    colours: {
      moss: '#5c8a3a', deep: '#264d28', wood: '#5d5a3f', root: '#7d8a55', string: '#d8ffe6', straw: '#b9b873', down: '#ffe6bd', water: '#050d1a', leaf: '#3f8a35', pale: '#8fc060',
      cup: '#5fae5a', rim: '#ffd9a0', mint: '#8dffd0', gold: '#ffc46b', rose: '#ff9fb4', blue: '#8fc4ff', violet: '#c3a6ff', ember: '#ff9a4a',
    },
    /** The light of each at night. */
    own: { harp: '#8dffd0', nest: '#ffcf6e', pool: '#a9c8ff', lily: '#ffb3dc', sleepers: '#ffc46b', seat: '#dff3ff', cups: '#7fe8ff', vent: '#ff9a4a' },
  },
  /** A ledge high on the canyon wall, behind the place where visits begin, and the stones that lead up to it once the other pictures are known. */
  rim: {
    /** Middle of the ledge, half its size, and the height of its ground. Its back is sunk into the wall. */
    x: 10.5, z: 79.4, halfX: 8.7, halfZ: 7.3, level: 47.45,
    /** Where the canyon wall comes furthest out behind the ledge: x and z, from one end to the other. */
    wall: [[-0.5, 82], [1, 82.4], [3, 83.8], [5, 85.4], [7, 86.4], [9, 86.6], [11, 86.1], [13, 86.1], [15, 85.4], [17, 84.7], [19, 84.7], [21, 85.2]] as [number, number][],
    /** What keeps people who fly from getting behind the wall, on both sides of it: from the edge of the walkable land to the wall, and back. */
    fence: [[[-3.2, 67.2], [-2.8, 79], [-1.4, 81.6]], [[22.6, 84.4], [24, 81], [24.1, 71.7]]] as [[number, number][], [number, number][]],
    /** The way up, seen from above, from the first stone to the edge of the ledge. */
    way: [[43.2, 55.4], [39.2, 60.2], [32, 63.2], [22, 63.9], [15, 65.8], [11.4, 69.4], [10.8, 74]] as [number, number][],
    /** Width of the way, and how much higher one stone lies than the one before, in metres. */
    width: 1.9, rise: 0.42,
    /**
     * Until then the stones hover above their places, so that one can guess where they lead: how high at the foot of the way and at its
     * end, how far each may be from there (up or down, along X, along Z), and how much further from the wall than toward it.
     */
    asleep: { up: [11, 5.5], spread: 1.7, aside: 2.2, out: 1.9, away: 0.5, bob: 0.22, /** They drift out of the way of somebody who flies toward them: from how far, how far aside, and in how many seconds. */ yields: { from: 8, room: 3, seconds: 0.45 } },
    /** Their undersides, which one sees from the terraces: colour, how much of it covers the rock, and the light that comes up from the ground by day. `worn`: how much of it shows around a sign. */
    below: { colour: '#95a388', share: 0.72, light: 0.13, worn: 0.75 },
    /** Moss that hangs from their edges: tufts for each stone and strands in a tuft, their length and width in metres, and how far the tips sway. */
    strands: { tufts: [2, 4], count: [3, 6], length: [0.3, 1.05], width: [0.03, 0.075], sway: 0.05, colours: ['#25501f', '#6fa044'] },
    /** They begin once somebody who knows the other pictures comes this close to the first one, in metres, and wait for so many seconds. */
    wakes: { within: 62, after: 2.5 },
    /** Seconds from one stone to the next, and how long each is on its way. */
    comes: { every: 0.17, takes: 5.5 },
    /** Seconds that the sign on a stone goes on shining once a foot has left it. */
    shines: 2.6,
    /** How brightly the signs glow at night while nobody is there. */
    glows: 0.3,
    /** Lights on stalks that they have left standing around the ledge, one for each picture: degrees around its middle (0 is +X, 90 is +Z), and heights. */
    lamps: { at: [-158, -128, -101, -52, -24, 6, 196], height: [0.85, 1.1], bow: 0.22, bell: 0.66, thick: 0.7, colour: '#ffb45e', glow: 2.6, rest: 0.2, stays: 14 },
    /** Plants on the ledge: kind, degrees, share of the way to its edge, size. */
    plants: [['bell0', 28, 0.8, 1], ['bell0', 38, 0.72, 0.85], ['bell0', 158, 0.78, 1.05], ['bell0', 148, 0.7, 0.8], ['fern0', 45, 0.86, 1.1], ['fern0', 142, 0.88, 1.15], ['fern1', 168, 0.86, 0.9], ['fern1', 18, 0.88, 0.9], ['fern0', -12, 0.88, 0.8], ['fern1', -146, 0.9, 0.7]] as [string, number, number, number][],
  },
  /**
   * The way up into the crown of the great fan tree. Some of its branches have grown into a braid that carries people. It winds around
   * the trunk, past two places to rest, to a round landing above the crown. All of it is measured from the foot of the tree.
   */
  crown: {
    /**
     * [shapes] x, height and z along the middle of the way. The points come from a search for a line that keeps away from all thick
     * limbs. Twigs and leaves make way for it when the tree is grown (`npm run bake:shapes`).
     */
    way: [
      [3.67, -0.13, 6.95], [4.34, 0.56, 5.56], [3.99, 1.19, 3.86], [3.84, 1.84, 2.28], [4.46, 2.58, 0.71], [4.34, 3.3, -0.9], [3.21, 4.01, -2.1], [1.65, 4.72, -2.58], [0.01, 5.45, -2.58], [-1.29, 6.14, -1.73],
      [-1.84, 6.86, -0.21], [-1.72, 7.61, 1.5], [-1.23, 8.36, 3.14], [-0.43, 8.93, 4.62], [0.87, 8.93, 5.53], [2.43, 9.21, 6.03], [4.05, 9.93, 6.03], [5.4, 10.65, 5.12], [6.3, 11.35, 3.8], [6.76, 12, 2.31],
      [6.88, 12.69, 0.63], [6.78, 13.38, -1.02], [6.36, 14.12, -2.7], [6.02, 14.81, -4.26], [5.82, 15.5, -6.02], [5, 16.19, -7.46], [3.5, 16.62, -8.08], [1.94, 16.62, -8.42], [0.24, 17.03, -8.17], [-1.14, 17.72, -7.38],
      [-2.61, 18.44, -6.65], [-3.52, 19.13, -5.39], [-3.8, 19.88, -3.69], [-4.2, 20.62, -1.99], [-4.38, 21.28, -0.42], [-4.26, 22.02, 1.31], [-3.64, 22.76, 2.87], [-2.37, 23.46, 3.81], [-0.8, 24.15, 3.8], [0.58, 24.3, 3.03], [1.57, 24.3, 1.78], [1.97, 24.3, 0.65],
    ] as [number, number, number][],
    /** Half the width of the way, and metres from one of its leaves to the next. They grow to the left and right by turns. */
    half: 0.75, every: 1.05,
    /**
     * [shapes] The branches that carry it: how many, how thick at the bottom and at the top, metres from one crossing to the same one again,
     * and how far the lower ones pass below the upper ones. `runners`: thin shoots that wind around them.
     * `keeps`: how far forward in the list the leaves on its twigs stand (0–1). Presets with fewer leaves use the first part of that list.
     */
    braid: { boughs: 7, thick: [0.155, 0.095], swing: 4.6, under: 0.17, runners: 3, thin: [0.042, 0.026], keeps: 0.4 },
    /** Places to rest: the height at which they lie, how far they reach out from the middle of the way, and how long they are. */
    rests: [{ y: 8.93, out: 2.15, long: 2.1 }, { y: 16.62, out: 2.2, long: 2.3 }],
    /** The landing above the crown: its middle, height, radius, and the number of its leaves. */
    top: { x: 2.4, y: 24.3, z: -1.2, radius: 2.45, leaves: 9 },
    /** A bough beside the upper one, where the noddlings sit: which place to rest, how far in from the middle of the way, how high above it, metres from one seat to the next, how many, and how thick it is. */
    roost: { rest: 1, inward: 1.34, high: 0.96, every: 0.35, seats: 6, thick: 0.062, free: 0.62 },
    /** Free of twigs: how far beside the way, and above it. Where somebody rests, the crown opens for the view, so many metres deep. */
    free: { beside: 0.4, above: 2.2, view: 5.5 },
    /**
     * Parasol leaves on the landing, which carry people through the air: degrees around its middle (0 is +X, 90 is +Z), and how large they
     * are. The last stalk is bare until somebody has brought its leaf back.
     */
    parasols: {
      at: [8, 48, 172, 275], out: 2.12, size: [0.96, 1.08, 0.9, 1.04], reach: 2.6, /** Seconds until a new one has grown. */ regrows: 60,
      /** A young one is rolled up. It unrolls once it is this large, and takes so many seconds for that. */
      rolled: 0.8, unrolls: 5.5,
    },
    /** Small plants along the way: kind, height of the way there, metres out from its middle, and size. */
    plants: [['bell0', 8.93, 1.75, 0.9], ['bell0', 9.05, 1.5, 0.7], ['fern0', 8.7, 1.05, 0.8], ['bell0', 16.62, 1.85, 0.95], ['fern1', 16.5, 1.35, 0.75], ['bell0', 16.75, 1.5, 0.75]] as [string, number, number, number][],
    /** A leaf rings when someone steps on it: how far its ring of light reaches, and how bright it is. */
    ring: { reach: 1.5, strength: 0.4 },
  },

  /** The seed of a parasol leaf that the wind has carried away, and the leaf that somebody grows from it, on the bare stalk on the landing. */
  ownLeaf: {
    /** Where the seed lies on the heath, in sight of the landing, and where it goes if somebody runs at it. */
    at: [{ x: 101, z: 22 }, { x: 108.5, z: 26.5 }, { x: 104, z: 15 }, { x: 98, z: 26.5 }],
    /** Its size as a share of a grown leaf, how high above the ground it hangs, and how far it bobs. */
    size: 0.16, high: 0.5, bob: 0.07,
    /** It shies away from those who come closer than this faster than that, so many times. Then it has got used to them. */
    shy: { within: 3.4, speed: 2.7, times: 3, seconds: 2.6, high: 2.4 },
    /** A hum from this close brings it to the hand. From further away it answers with its light. */
    hears: 9, answers: 130, flares: 3.2,
    /** How far a hand reaches for it, and how close to it one has to look. */
    reach: 2.7, close: 0.42,
    /** Its light: colour, size in metres, how much that grows with each metre of distance, and how bright it is by day and at night. */
    light: { colour: '#ffe2a0', size: 0.2, grows: 0.019, day: 1.1, night: 1.9, flare: 1.3 },
    /** Where it floats beside its finder: to the right, up and ahead of the eyes, in metres; on a narrow screen no further out than this share of the way to the edge. And how late it follows, in seconds. */
    along: { hold: [-0.95, 0.12, 1.5], edge: 0.64, late: 0.32, pull: 0.06 },
    /** It sees the bare stalk from this far away, and hangs so high above it. */
    shows: 5.2, over: 0.16,
    /** How large the young leaf is once it is on its stalk, and how large once somebody has hummed to it from this close, in metres. Then how much it grows each second before and after that. */
    shoot: 0.2, full: 0.86, hums: 5, rises: 0.09, grows: 0.022,
    /** It opens in the first morning after a night: from this hour to that one. Whoever holds the time, or has been away, waits no longer than this many seconds. */
    opens: [5.3, 19], patience: 600, dark: [20.6, 4.2], /** Not in the first seconds of a visit. */ lets: 7,
    /** Seconds from the opening of one leaf to that of the next. */
    next: 1.4,
    /** The colours on it, one field for each chapter of the journal: the radius of a leaf and of the picture in metres, how much they cover, and how bright they are at night. */
    paint: { radius: 1.5, reach: 1.66, covers: 0.86, night: 0.5 },
    /** Rolled up, a leaf is a bud that stands upright: how steep it rises at its heart and at its rim, in radians, how often it is wound, how many folds it has, and how deep they are. */
    bud: { heart: 1.24, rim: 1.96, wound: 2.3, folds: 5, deep: 0.3 },
    /** After so many seconds on the landing the seed shows itself: with a flare of light, and with a sailkin that flies over to it. Then it does so again after this many more. */
    hint: { after: 20, again: 75 },
  },

  /** The light that meets those who have never been here. */
  firstDay: {
    /** Seconds until it comes. It rises this far ahead of them and so far below, and stops this far in front of their eyes. */
    begins: 4.5, meet: { from: 17, below: 7, seconds: 3.6, ahead: 2.7 },
    /** It keeps this far ahead on the way, or on bends at most so far, and only this far up the tree until they are on the way up. It flies at this height, no faster than this. Somebody belongs to the way as long as they are this close to it, and has arrived this close to its end. Ways are at most so long. */
    ahead: 5.5, most: 13, step: 1.6, high: 1.25, speed: 5, beside: 7, near: 5.5, limit: 190,
    /** It calls after so many seconds without a step forward. If they can't see it, it comes back to them first. */
    beckons: 7,
    /** Somebody is this far away for so many seconds: they would rather go their own way. */
    lost: { far: 24, after: 16 },
    /** To sit still: it rests on a flower that is this close and hardly further than this angle from where they look (an upright phone shows little more), or so far ahead. A moth comes after so many seconds. It is enough after at least, or at most, this many. Whoever sits down further away than this is joined by it. */
    still: { within: 9, side: 0.33, ahead: 3.4, after: 1.5, least: 9, most: 24, beside: 7, /** It grows brighter while they sit: seconds until it has done most of that. */ grows: 8 },
    /** What it waits for is said until it is done, to those who are this close. To follow it: for so many seconds, and again after so many without a step forward. To get up: after so many. To look for it: once it has been out of their view for so many. And whatever is new has to last this long. `hand`: a flower below it can be touched from this close, and until they are this far away. */
    hints: { near: 12, hand: [2.5, 2.9], follow: 9, idle: 3, rise: 7, look: 0.8, steady: 0.6 },
    /** To hum: it looks this far for flowers, and likes those that have so many around them this close, itself included. */
    flowers: { within: 90, around: 5, least: 4 },
    /** How high above a flower it rests, how long it is glad, and how long its light flares, in seconds. */
    above: 0.28, glad: 2.6, flares: 2.4,
    /** On the landing it stays so many seconds while somebody is this close, and then takes so many to fly home. While it waits for somebody, it stands this far above the stalk. */
    lingers: 11, landing: 7, home: 11, star: 6.5,
    /** How far a hand reaches for it, and how close to it one has to look. */
    reach: 3, close: 0.45,
    /** Its light: colour, size in metres, how much that grows with each metre of distance, and how bright it is by day and at night. Then the thread behind it: how many points, and the seconds from one to the next. */
    light: { colour: '#ffdc90', size: 0.27, grows: 0.019, day: 2.3, night: 1.7, flare: 0.9, /** How much larger and brighter it gets while somebody sits beside it. */ glow: [0.7, 0.55], trail: 18, every: 0.045 },
  },

  /** The lamp flowers of those who lived here before: the old ones that still stand in the canyon, asleep, and the one that somebody may carry. They glow at night. */
  lamps: {
    /** Where the old ones stand. All of them can be seen from the ledge. */
    at: {
      start: { x: 9, z: 37.5 }, left: { x: -48, z: 14 }, pool: { x: -3.5, z: -12 }, lower: { x: 4.5, z: -52.5 }, heath: { x: 118, z: 12 },
      elder: { x: 13.5, z: -107.5 }, west: { x: -51.5, z: -113 }, bay: { x: 74.5, z: -99.5 }, far: { x: -32.5, z: -186 },
    },
    /** Heights in metres, how far their tops bend over, and how much larger their bells are than those on the ledge. */
    height: [1.25, 1.5], bow: 0.29, bell: 0.92, thick: 0.86,
    /** The light that all of them had once. A colour that comes from something else gets this much white, and it has to be this dark for that. */
    colour: '#ffb45e', white: 0.14, dips: 0.35,
    /** How bright a bell is, and how much of that is left in the middle of the day. */
    glow: 1.9, byDay: 0.07,
    /** One wakes when somebody hums this close, in metres. Seconds until it burns, until it burns down, and until its colour has changed. */
    hears: 6.5, wakes: 3.2, fades: 2.5, turns: 2.4,
    /** It flares up when somebody hums to it again, or trades light with it: how much, and for how many seconds. */
    flare: 0.7, flares: 3,
    /** The light that falls on everything around: how far it reaches in metres, how strong it is, and where the ones too far away to matter fade out. */
    light: { reach: 13, strength: 13, soft: 5, fades: [130, 190] },
    /** The same for the small lamps on the ledge. */
    ledge: { reach: 6.5, strength: 3.4 },
    /** From far away each of them is a point of light: its size in metres, how much that grows with each metre of distance, and the distances over which it takes over from the bell. */
    star: { size: 0.9, grows: 0.017, from: [16, 46], bright: 1.9 },
    /** Moths like to be near one that burns: how high, and how far around. */
    moths: { up: 1.7, r: 2 },
    /** How far a hand reaches, in metres, and how close to the stalk or the bell one has to look. */
    reach: 2.7, close: [0.2, 0.34],
    /** Once all of them burn, light runs from one to the next: metres per second. */
    feast: 26,
    /** The one to carry. */
    hand: {
      high: 1.36, /** This much of its stalk is in the ground where it stands. Nobody sees the end of it in the hand. */ sunk: 0.34, bow: 0.2, bell: 0.42, thick: 0.38, /** How much its stalk wavers, as a share of what the old ones do. */ wild: 0.8, /** Nothing closer than this many metres gets blurred while somebody holds it. */ sharp: 1.5,
      /** Where its bell is, seen from the eyes: to the right, down and ahead. On a narrow screen it comes closer to the middle: this share of the way to the edge. And how the stalk leans: ahead and to the left, in radians. */
      hold: [0.5, -0.17, 0.98], edge: 0.66, lean: [0.05, 0.12], turnDeg: 208,
      /** How much of a look up or down it follows, how late it follows a turn in seconds, and how far behind it may fall in radians. */
      follows: 0.42, late: 0.085, behind: 0.3,
      /** Seconds to take it out, and how far down it is before that. */
      seconds: 0.75, below: 0.95,
      /** The bell swings: length of the thread in metres, how soon it comes to rest, and the most it swings, in radians. */
      swing: { long: 0.42, calms: 1.5, most: 0.42, step: 0.5 },
      light: { reach: 11, strength: 9.5 },
      glow: 1.25, /** How much brighter while its owner hums. */ hum: 0.45,
      /** How far beside somebody it stands while they take a picture, in metres. */
      beside: 0.55,
      /** Where it leans until somebody takes it: seen from the last stone, to the side and in front of it, in metres, how far it leans, and which way its bell hangs. */
      waits: { side: -1.7, before: 1, lean: -0.08, turnDeg: 80 },
      /** Fish come to its light at night: seconds from one call to the next, and how close to the water in metres. */
      fish: { every: 7, within: 3.5 },
    },
  },
  /** Stones with pictures of somebody who lived here before. They look like any other rock until the right moment comes. */
  carved: {
    /**
     * Where each of them stands, and which way its picture looks in degrees: 0 is +Z, 90 is +X, where the sun is. Then its size in
     * metres: half the width, half the thickness and the height above the ground, how far it leans back and to the side in radians, and
     * the picture: its side, and how high its middle is. `skew`: how much further its top reaches to one side.
     */
    at: {
      mist: { x: 3, z: -110, yawDeg: 68, wide: 1.5, thick: 0.6, high: 2.55, lean: 0.12, roll: -0.045, skew: 0.3, side: 1.9, mid: 1.3 },
      rain: { x: 9, z: -6.5, yawDeg: 72, wide: 1.72, thick: 0.74, high: 2.4, lean: 0.08, roll: 0.03, skew: -0.24, side: 2.05, mid: 1.24 },
      song: { x: 131.5, z: -1.2, yawDeg: 66, wide: 1.4, thick: 0.56, high: 2.95, lean: 0.07, roll: 0.05, skew: 0.42, side: 1.85, mid: 1.42 },
      arrival: { x: -7.5, z: 50.5, yawDeg: 76, wide: 1.64, thick: 0.62, high: 2.36, lean: 0.24, roll: -0.04, skew: 0.2, side: 1.8, mid: 1.24 },
      tree: { x: 8.8, z: 14.6, yawDeg: -8, wide: 1.4, thick: 0.5, high: 2.35, lean: 0.06, roll: 0.03, skew: -0.2, side: 1.8, mid: 1.24 },
      deep: { x: -6.5, z: -107, yawDeg: 158, wide: 1.76, thick: 0.66, high: 2.5, lean: 0.14, roll: 0.03, skew: 0.16, side: 1.82, mid: 1.28 },
      farewell: { x: 9.2, z: 82.4, yawDeg: 180, wide: 1.6, thick: 0.62, high: 2.5, lean: 0.08, roll: -0.03, skew: -0.3, side: 1.95, mid: 1.3 },
    },
    /** How deep they stand in the ground, in metres. */
    sunk: 0.62,
    /** A height below the ponds of the fen that lies in open water, wherever the one down there may stand. */
    water: -23,
    /** How wet the stones, and how thick the mist must be before a picture begins to show, and until all of it does. */
    wet: [0.2, 0.6],
    mist: [0.3, 0.7],
    /** Seconds in which a picture comes, and in which it goes. */
    comes: 7,
    goes: 14,
    /** The one that waits for a voice: how close somebody must hum, in metres, how many seconds the light takes to draw the picture, and how long that stays. */
    hum: { within: 9, draws: 8, stays: 18 },
    /**
     * The one under the open sky waits for a falling star, whose light stays in it for a while. If somebody waits beside it on a dry night,
     * a star falls for them: how close, after how many seconds, and how long until the next one.
     */
    star: { flashes: 2.2, stays: 26, wish: { within: 7, after: 12, rest: 150 } },
    /** The one in the cave gathers the songs of the crystals: how much of each, how many seconds until all is gone again, and how much it takes. */
    crystals: { each: 0.24, leaks: 26, shows: [0.22, 0.9] },
    /** The one in the deep waits for somebody who is still: how close, in metres, and the seconds in which small lights gather and scatter. */
    still: { within: 6.5, gathers: 8, scatters: 15 },
    /** The last one waits for the low sun: the hours in which its light comes and goes. */
    evening: { comes: [16.6, 17.5], goes: [19.1, 19.7] },
    /** Somebody has seen it: from this close, in metres, with the picture this close to the middle of the view (a cosine), after so many seconds. */
    seen: { within: 7.5, ahead: 0.8, seconds: 1.4 },
    /** They are drawn up to this far away, in metres. */
    farthest: 110,
    /** How deep the lines are: as good as gone, and once the picture shows. The first number after somebody has seen it. */
    relief: { hidden: 0.12, known: 0.62, shown: 1.15, last: 0.5 },
    colours: { lime: '#ece4cc', ochre: '#f0a63c', dew: '#cdeeff', lantern: '#ffcf82', star: '#cfdcff', plankton: '#5ff0d8', gold: '#ffc25a' },
    glow: { dew: 0.55, lantern: 1.4, song: 0.8, ochre: 0.3, star: 0.8, crystals: 0.75, plankton: 0.8, gold: 0.9 },
  },
  stillness: {
    eyeHeight: 0.95,
    /** Seconds to sit down, to settle completely, and to come back. */
    sitSeconds: 1.8,
    settleSeconds: 16,
    wakeSeconds: 2.5,
    /** Degrees by which the view narrows, how much the edges darken, and the share of the mouse speed that is left. */
    narrow: 5,
    vignette: 0.4,
    lookSpeed: 0.55,
  },

  /** Fingers on the screen of a phone or a tablet. Lengths are in CSS pixels, which are about as large on every device. */
  fingers: {
    /** A finger that moves no further than this has not moved. One that rests on something may tremble this many times as far. */
    slop: 9, tremble: 2.6,
    /** Seconds after which a finger has come to stay. */
    stays: 0.3,
    /**
     * The stick appears where the thumb comes down: on this share of the width, and below this share of the height.
     * `brisk`: pushed this many times as far as its edge, it walks faster. Beyond `leash` it follows the thumb.
     */
    stick: { wide: 0.45, top: 0.22, radius: 48, dead: 0.14, brisk: 1.5, leash: 1.9 },
    /** How far the view turns when the shorter side of the screen is crossed, in radians, at sensitivity 1. On a tablet, `wide` pixels are enough. */
    turn: 1.75, wide: 560,
    /** A tap is forgiving: if nothing is right below it, it looks around by this many radians. */
    around: 0.045,
    /** Upright, the view gets this many degrees higher at most, so that it is not too narrow. */
    upright: 22,
  },

  input: {
    speedScale: 1,
    mouseSensitivity: 1,
    gamepadSensitivity: 1,
    /** Radians per pixel of mouse travel at sensitivity 1. */
    mouseRadians: 0.0017,
    /** Radians per second at full stick at sensitivity 1. */
    stickRadians: 1.9,
    /** Seconds of look smoothing. 0 is raw input. */
    lookSmoothing: 0.035,
    stickDeadzone: 0.16,
    pitchLimitDeg: 84,
    /** KeyboardEvent.code values. Players can change them in the settings. */
    keys: {
      forward: ['KeyW', 'ArrowUp'],
      back: ['KeyS', 'ArrowDown'],
      left: ['KeyA', 'ArrowLeft'],
      right: ['KeyD', 'ArrowRight'],
      brisk: ['ShiftLeft', 'ShiftRight'],
      /** Sit down and be still. Any step stands you up again. */
      sit: ['KeyC', 'Space'],
      /** Hold for a longer note. */
      hum: ['KeyH'],
      /** Touches whatever is close and in the middle of the view. */
      touch: ['KeyE'],
      /** Takes the lamp out, or puts it away, for those who have one. */
      lamp: ['KeyF'],
      /** Opens the parasol leaf and sails away, for those who have one. In the air it sets down. */
      glide: ['KeyQ'],
      /** Beside a plant of the player's own: gives a seed of it to a friend. */
      give: ['KeyG'],
      photo: ['KeyP'],
      /** Opens the field journal. In photo mode it keeps the picture there. */
      journal: ['KeyJ'],
      rain: ['KeyR'],
      stats: ['F3', 'Backquote'],
      /** Hold down to move the time of day. */
      timeBack: ['KeyK'],
      timeAhead: ['KeyL'],
      /** Holds the time of day, or lets it run again. */
      hold: ['KeyT'],
      qualityLow: ['Digit1'],
      qualityMedium: ['Digit2'],
      qualityHigh: ['Digit3'],
    },
  },

  sky: {
    /** Strength of full sunlight. `power` in the day table is a share of this. */
    sunIntensity: 5.6,
    /** Density of the stars, their size in radians, and their brightness. The band is a faint river of light among them. */
    stars: { cells: 74, share: 0.17, size: 0.00125, brightness: 0.55, band: 0.02 },
    clouds: { cover: 0.47, opacity: 0.42, drift: 0.0016 },
    planet: {
      azimuthDeg: -12,
      elevationDeg: 15.5,
      radiusDeg: 12.5,
      /** Tilt of the rings toward the viewer, and their roll across the sky. */
      ringOpening: 0.24,
      ringRollDeg: -21,
      ringInner: 1.28,
      ringOuter: 2.25,
      brightness: 0.6,
      /** How much of the blue air is kept off the lit side, so that it stays amber. */
      holdBackSky: 0.62,
      /** Faint light on the night side, so the globe never vanishes against the sky. */
      nightSide: 0.07,
      dark: '#5a1c06',
      amber: '#c9560a',
      cream: '#ee9f3e',
      ring: '#d98f45',
    },
  },

  /**
   * One day. Hours run from 0 to 24, and the whole cycle takes `minutes` of real time.
   * Between two entries of `keys`, everything changes smoothly.
   */
  day: {
    minutes: 12,
    startHour: 9.6,
    sunrise: 6,
    sunset: 19,
    /** Azimuth 0 looks down the canyon and 90 is to the right. The sun sets down the canyon, beside the planet. */
    sun: { riseAzimuthDeg: 148, noonAzimuthDeg: 80, noonElevationDeg: 47, setAzimuthDeg: 13 },
    /** At these hours light and shadows change over between the sun and the planet, fading out and in over `lampFade` hours. */
    lampChange: [5.6, 19.35],
    lampFade: 0.55,
    /** Hours per second while a time key is held down. */
    scrubSpeed: 2,
    /**
     * zenith, middle, horizon, glow: the sky, and the halo around the sun. `lamp` and `power`: colour and strength
     * of the sun, or of the planet at night. `ambient` scales the light from the sky, `mist` the ground mist.
     * `waves` is the strength of the light that passes from tree to tree.
     */
    keys: [
      { hour: 0, zenith: '#16306e', middle: '#20637f', horizon: '#4f7aa8', glow: '#ff9a5a', brightness: 0.12, lamp: '#a0a8ff', power: 0.12, ambient: 2.9, exposure: 1.4, mist: 1, stars: 1, waves: 1, planetGlow: 0.3 },
      { hour: 4.2, zenith: '#183370', middle: '#2c6888', horizon: '#6c7eae', glow: '#ff9a5a', brightness: 0.125, lamp: '#b4a8ff', power: 0.15, ambient: 2.9, exposure: 1.4, mist: 1.25, stars: 1, waves: 1, planetGlow: 0.35 },
      { hour: 5.3, zenith: '#2a5484', middle: '#7486ac', horizon: '#e8988e', glow: '#ff9a78', brightness: 0.24, lamp: '#e0b0d8', power: 0.13, ambient: 2.1, exposure: 1.2, mist: 1.6, stars: 0.35, waves: 0.45, planetGlow: 0.25 },
      { hour: 6.3, zenith: '#2f6a8a', middle: '#9aa2b2', horizon: '#ffb290', glow: '#ff9c62', brightness: 0.55, lamp: '#ffab70', power: 0.5, ambient: 1.05, exposure: 1.02, mist: 1.7, stars: 0, waves: 0, planetGlow: 0.1 },
      { hour: 7.8, zenith: '#22668c', middle: '#7fb0ae', horizon: '#dcd9b8', glow: '#ffd08c', brightness: 0.76, lamp: '#ffe0b4', power: 0.9, ambient: 1, exposure: 0.95, mist: 1.3, stars: 0, waves: 0, planetGlow: 0 },
      { hour: 10.5, zenith: '#1b5f8c', middle: '#6aa8ae', horizon: '#bcd8c6', glow: '#ffe2ae', brightness: 0.8, lamp: '#fff0d8', power: 1, ambient: 1, exposure: 0.95, mist: 1, stars: 0, waves: 0, planetGlow: 0 },
      { hour: 14.5, zenith: '#1b5f8c', middle: '#6aa8ae', horizon: '#bcd8c6', glow: '#ffe2ae', brightness: 0.8, lamp: '#fff0d8', power: 1, ambient: 1, exposure: 0.95, mist: 1, stars: 0, waves: 0, planetGlow: 0 },
      { hour: 17, zenith: '#1f5478', middle: '#83a6a0', horizon: '#e4cf9e', glow: '#ffc47c', brightness: 0.75, lamp: '#ffdca6', power: 0.95, ambient: 1, exposure: 0.95, mist: 1, stars: 0, waves: 0, planetGlow: 0 },
      { hour: 18.5, zenith: '#25426b', middle: '#97828f', horizon: '#ff9a5c', glow: '#ff8038', brightness: 0.6, lamp: '#ff9a52', power: 0.8, ambient: 1, exposure: 1, mist: 1.1, stars: 0, waves: 0, planetGlow: 0 },
      { hour: 19.35, zenith: '#2a3c70', middle: '#86698f', horizon: '#ff805a', glow: '#ff6a3c', brightness: 0.42, lamp: '#ff8048', power: 0.3, ambient: 1.75, exposure: 1.24, mist: 1.2, stars: 0.05, waves: 0.12, planetGlow: 0.3 },
      { hour: 20.2, zenith: '#204070', middle: '#4a6e98', horizon: '#a4789a', glow: '#ff7a52', brightness: 0.2, lamp: '#d8a6dc', power: 0.11, ambient: 2.4, exposure: 1.36, mist: 1.1, stars: 0.6, waves: 0.75, planetGlow: 0.25 },
      { hour: 21.3, zenith: '#16306e', middle: '#20637f', horizon: '#4f7aa8', glow: '#ff9a5a', brightness: 0.125, lamp: '#a0a8ff', power: 0.11, ambient: 2.9, exposure: 1.4, mist: 1, stars: 1, waves: 1, planetGlow: 0.3 },
    ],
  },

  /**
   * Rare days and nights. Nothing announces them. Each kind comes once in six days, on either day of a pair, so there are one to
   * three days between two of them.
   */
  wonders: {
    /** What the first six days of a new visitor bring. A night belongs to the day before it. */
    first: ['stars', null, 'eclipse', null, 'bloom', null] as ('eclipse' | 'stars' | 'bloom' | null)[],
    /** The sun passes behind the planet in the middle of the day. */
    eclipse: {
      /** On such a day the sun stays low. It rises and sets here, and stands right behind the planet halfway between. */
      sun: { riseAzimuthDeg: 71, setAzimuthDeg: -95 },
      /** Hours of the night during which the sun, far below the horizon, changes over to that path, and back again a day later. */
      turn: [21.5, 27.5],
      /** Radii from the middle of the globe at which the sunlight begins to go, and at which the last of it is gone. */
      sunlight: [1.1, 0.95],
      /** The same for the light of the sky. */
      sky: [1.5, 0.93],
      /** Share of the sunlight that the rings hold back. */
      rings: 0.62,
      /** The sky and the light of those minutes, like an entry of the day table. */
      light: { zenith: '#10204f', middle: '#255a86', horizon: '#5f93b4', glow: '#ff9a94', brightness: 0.16, lamp: '#b7b0ff', power: 0.05, ambient: 2.6, exposure: 1.38, mist: 1, stars: 0.88, waves: 0.9, planetGlow: 0.1 },
      /**
       * The low sun shines into the canyon from the front all day, and the ground would only show its sheen. So its light falls on
       * the land from so many degrees higher than one sees it, it is a little weaker, less mist lies in its way, and the sky gives
       * more light. That keeps the land green.
       */
      day: { liftDeg: 22, sun: 0.8, mist: 0.3, sky: 1.2, bounce: 1.4 },
      /** The air around the globe glows with the sun behind it: colour close to the globe and further out, how thick it is in radii, and how bright. */
      rim: { inner: '#ffd9a0', outer: '#ff6f86', width: 0.014, glow: 6.5 },
      /** How bright the rings are with the sun behind them, and how much of the sky the dark globe hides. */
      ringGlow: 1.6,
      globe: 0.72,
    },
    /** Slow shooting stars, all from one part of the sky. */
    stars: {
      /** Hours between which they come, with the first and the last of them being rare. */
      hours: [21.5, 27.6],
      soft: 0.7,
      /** Where they seem to come from. */
      from: { azimuthDeg: 28, elevationDeg: 66 },
      /** Seconds from one to the next. */
      every: [1.4, 4.6],
      /** Degrees that one crosses, seconds that it takes, degrees of its tail, and seconds until that has faded. */
      arcDeg: [15, 28], seconds: [2.4, 3.8], tailDeg: 12, fade: 2.4,
      /** Every so many of them is a great one: how much longer and brighter it is. The trees answer it with a wave of light. */
      great: { every: 7, longer: 1.6, brighter: 1.7 },
      /** Most of them pass within so many degrees of where one looks, at these heights. */
      asideDeg: 46, heightDeg: [11, 40],
      /** Half their width in radians, their brightness, and the colours of the tail. */
      width: 0.0017, glow: 3.4, colours: ['#7ff5da', '#8fb4ff', '#e79bff'],
    },
    /** The night on which every flower opens. */
    bloom: {
      /** Hours at which they begin to open, at which all are open, at which they begin to close, and at which all are closed. */
      hours: [20.9, 23, 27.2, 29],
      /** It spreads from the great tree. Metres to the last ones, and the share of the time that distance and mood make a plant wait. */
      reach: 150, late: [0.45, 0.3],
      /** How much brighter flowers and leaves shine, how many more tips of grass, and how bright those are. */
      petals: 0.6, leaves: 0.6, tips: 0.5, tipGlow: 0.9, moss: 0.5,
      /** Seeds that the plants around let go: how many per second, from how far away, the share that comes out of the grass, and the share that rises. */
      seeds: { rate: 14, within: 17, grass: 0.7, rising: 0.55 },
    },
  },

  /** Slow waves of light that pass from tree to tree at night, like breathing. */
  audio: {
    /** Overall level at full volume, and the share that is left behind a menu. */
    loudness: 1.6,
    menuLevel: 0.3,
    /**
     * The sound of a phone can stop although it seems to run. In seconds: how long its clock may stand still, how long the sound is
     * stopped then to wake it up, and after how long the next touch builds it anew. `shakes`: how often it is stopped. `rise`: how
     * slowly a new one comes up.
     */
    pulse: { patience: 0.7, pause: 0.25, broken: 1.5, shakes: 2, rise: 0.5 },
    /** Volumes before the player changes them. */
    volume: { master: 0.8, music: 0.7, nature: 0.8, animals: 0.8 },
    echo: { level: 1.1, seconds: 4.6 },
    /** Stillness: more bass in decibels, where highs begin to fade in hertz, and how much more echo there is. */
    still: { bassDb: 5, highs: 5200, echo: 0.7 },
    music: { pad: 0.075, lead: 0.12, drone: 0.1, swell: 0.03, /** Seconds per chord, and between phrases. */ chord: [15, 23], phrase: [6, 15] },
    nature: { fall: 0.4, stream: 0.45, pool: 0.5, wind: 0.46, leaves: 0.08, /** The sail trees of the Windmoor, humming in the wind. */ sails: 0.5, rain: 0.26, drop: 0.09, bubble: 0.16, splash: 0.34, step: 0.18 },
    animals: { hum: 0.17, young: 0.12, bite: 0.08, step: 0.3, wings: 0.11, chime: 0.03, breath: 0.05, shake: 0.16 },
    voice: { hum: 0.085, flower: 0.1, touch: 0.12, stone: 0.1 },
    /** The song of the forest: how loud each singer is, the soft glass that answers a found note, the strings of the great tree, and the chord below them when everybody sings. `hush`: the share of the other music that is left meanwhile. */
    song: { grazers: 0.27, young: 0.1, striders: 0.17, ray: 0.2, found: 0.05, tree: 0.12, chord: 0.05, hush: 0.22 },
    /** Rare days and nights: one note of a falling star, the chords, and the strings when the sun comes back. */
    wonders: { star: 0.028, swell: 0.045, light: 0.085 },
    /** Thunder far away, and the strings and the chord of a rainbow. In thick mist highs begin to fade at so many hertz, and there is more echo. */
    weather: { thunder: 0.5, bow: 0.06, swell: 0.032, mist: { highs: 8200, echo: 0.3 } },
    /** A garden that plays: the voices of its plants, the chords below them, the last one, and those who live there. Metres at which they are at full level, and no more than so many at once. */
    garden: { note: 0.1, ground: 0.03, last: 0.085, guest: 0.05, near: 4.5, most: 30 },
    /** What the young grazer has shown: how loud each of them is. */
    finds: { moths: 0.06, grove: 0.075, star: 0.07, flower: 0.055, bed: 0.11, print: 0.085, breath: 0.075 },
    /** Cloudwings: their calls, their wings, and how far away one hears them. */
    cloudwings: { call: 0.13, wings: 0.7, hears: 95 },
    /** The singing rocks: metres from which each is heard in full and at all, the wind in them, a note, a touch, and the chord below them when all of them play. */
    pipes: { near: 6, hears: 60, air: 0.18, note: 0.15, touch: 0.1, valley: 0.04 },
    /** What waits on the floating rocks. */
    skyRocks: { string: 0.085, wind: 0.06, step: 0.06, star: 0.05, moths: 0.05, cup: 0.075, tip: 0.05, breath: 0.12, puff: 0.05, sea: 0.045, peep: 0.04, round: 0.05 },
    /** The tree of the year in each season, and the moment in which the year turns. */
    /** Falling asleep, the run into a dream and out of it, its chords, and what answers a hand. */
    dreams: { sinks: 0.035, run: 0.05, opens: 0.03, bed: 0.028, bowl: 0.05, drops: 0.022, planet: 0.16, keeps: 0.07, sea: 0.16 },
    seasons: { wakes: 0.06, drop: 0.055, pod: 0.05, chime: 0.034, turns: 0.05 },
    /** The great bud: its slow heart, what it answers, and how it opens. */
    bud: { beat: 0.22, answers: 0.055, opens: 0.06 },
    /** The animals that come for one season only. */
    migrants: { flute: 0.055, thrum: 0.085, keeper: 0.085, wing: 0.05, glass: 0.04 },
    /** Lamps: how loud each of these things is. */
    lamps: { wakes: 0.06, answers: 0.035, runs: 0.08, trades: 0.045, dips: 0.045, taken: 0.07, hand: 0.03, cold: 0.03 },
    /** Carved stones: how loud a picture is as it comes, and once somebody has seen it. Then the stones of the way up to the rim as they set out, arrive and carry somebody, and the lamps up there. */
    carved: { comes: 0.06, seen: 0.075, way: { comes: 0.07, lands: 0.034, step: 0.05, lamp: 0.055 } },
    /** The hidden cave: how long and how loud its echo is, how much of the outside is left deep inside, drops and crystals. */
    cave: { echo: 1.5, seconds: 5.5, outside: 0.1, music: 0.4, drop: 0.12, air: 0.05, crystal: 0.13 },
    /** Below the surface: where the sounds of the world above, the music and voices lose their highs in hertz, and what is left of the first two. `echo`: near the surface and far down. The rest is how loud things are. */
    deep: { highs: { outside: 330, music: 1300, voice: 3000 }, outside: 0.4, music: 0.62, echo: [0.35, 1.15] as [number, number], body: 0.13, rush: 0.1, bubble: 0.12, through: 0.8, bell: 0.1, beat: 0.15, touch: 0.12, whale: 0.18 },
  },
  photo: {
    fov: [16, 95],
    /** Metres per second, and how far the camera may leave the player. */
    speed: 1.6,
    reach: 14,
    /** Longer side of a large picture, in pixels. */
    longEdge: 3840,
    /** The same on a phone or a tablet. */
    handEdge: 2560,
  },
  /** The field journal: what counts as a picture of something, and how the pictures are kept. */
  journal: {
    /** Longer side of a picture in pixels, and its quality as a JPEG. */
    longEdge: 1280,
    quality: 0.86,
    /** Seconds between two looks at what is in the picture. */
    every: 0.3,
    /** How far from the middle something may be, in halves of the picture's height. */
    edge: 0.55,
    /** Metres that a wall may reach into something, and how far away rock still hides the sky. */
    slack: 0.4,
    far: 320,
    /** How many of each kind are checked for walls in between. */
    tries: 4,
    /** Share of the least size from which it says that something is there, but too small. */
    hint: 0.3,
    /** How much rather a picture fills an empty page. */
    fresh: 3,
    /** What a picture is about, if there are several things in it. */
    weight: { animal: 1.6, habit: 1.75, sign: 1.7, secret: 1.8, plant: 1, tree: 0.85, place: 0.8, planet: 1, rare: 1.6 },
    /** The least share of the picture's height that each has to fill. */
    least: {
      moth: 0.07, grazer: 0.25, young: 0.2, little: 0.14, bud: 0.2, vigil: 0.3, fish: 0.1, strider: 0.28, snail: 0.11, ray: 0.1, cloudwing: 0.1, tumbler: 0.12, great: 0.18,
      rock: 0.22, 'rock-lily': 0.2,
      asleep: 0.24, drinking: 0.22, sheltered: 0.22, shaking: 0.2, tucked: 0.26, nose: 0.13,
      fantree: 0.6, lantern: 0.6, sail: 0.55, blossom: 0.5, oldtree: 0.5, globe: 0.4, bell: 0.24, fern: 0.32, reed: 0.36, cushion: 0.24, rush: 0.36,
      trace: 0.16, cocoons: 0.16, pearls: 0.09, bowl: 0.16, bloomtail: 0.12, leafhouse: 0.18, plays: 0.2,
      whale: 0.3, drifter: 0.16, glint: 0.045, waterbell: 0.17, anemone: 0.17, shelf: 0.16, weed: 0.45,
      step: 0.3, parasol: 0.42, sailkin: 0.12, noddling: 0.16,
      secret: 0.24, leaf: 0.3, lily: 0.1, petals: 0.09,
      whirlet: 0.1, thrum: 0.13, keeper: 0.13, frostwing: 0.18, year: 0.42,
      hero: 0.6, elder: 0.6, raft: 0.24, bridge: 0.45, garden: 0.4, foot: 0.4, arch: 0.45, stones: 0.4, tarn: 0.4, edge: 0.3, isle: 0.3, rim: 0.15, hill: 0.17, planet: 0.25,
    },
  },
  /** Humming: what the player's voice does to the plants around. The voice itself is in `audio`. */
  hum: {
    /** Metres that a hum carries, and how fast it travels outward. */
    reach: 11,
    speed: 4.6,
    openSeconds: 1.5,
    staySeconds: 13,
    closeSeconds: 7,
    /** Seconds of the shortest hum, before the next one can begin, and of the longest breath. */
    least: 0.8,
    rest: 0.7,
    longest: 8,
    /** Degrees to look further up for the next note of the scale, and how much further before the voice lets go of a note, in notes. */
    noteDeg: 7,
    hold: 0.7,
    /** Light in opened plants, and in the ring that runs through the moss. */
    glow: 0.5,
    ring: 0.5,
    colour: '#ffb070',
  },
  /** The living floor: what feet do to the plants they pass. */
  floor: {
    /** Metres around the player in which the ground remembers, and texels of the map that holds it. */
    wide: 16,
    mapSize: 128,
    /** Grass bends away within `press` metres of a foot, and takes `rise` seconds to stand up again. */
    press: 0.62,
    rise: 4.5,
    /** Ferns, reeds and flowers fold within this distance. Seconds to fold, to stay folded, and to open. */
    fold: 1.25,
    foldSeconds: 0.35,
    foldStay: 1.8,
    foldOpen: 3.4,
    /** How far folding plants lean out of the way, in metres at their tips. */
    lean: 0.24,
    /** Glowing footprints: seconds until they have faded, brightness by night, colour, metres between steps, and how far apart left and right are. */
    print: { seconds: 11, glow: 1.5, colour: '#5dffc4', stride: 0.74, apart: 0.13, length: 0.29 },
    /** Light that a print lends to the grass and plants around it. */
    printLight: 0.55,
  },
  /** The touch key: how far a hand reaches, and what answers it. The sounds are in `audio`. */
  /**
   * The great sky ray, which circles in front of the garden in the sky. It comes to whoever sits quietly up there, and carries
   * them once around the whole canyon.
   */
  ride: {
    span: 8.6,
    /** What feels gentle: metres per second, metres per second² ahead and sideways, and radians per second of turning. Alone, it is quicker by `alone`, and by `eager` on top of that once it has heard someone. */
    gentle: { speed: 6, push: 0.45, side: 0.85, turn: 0.2 },
    alone: 1.35,
    eager: 1.4,
    beat: 0.24,
    /** It comes when someone in the garden is as calm as this for some seconds, or at once when they hum. */
    calm: 0.4,
    patience: 2.5,
    /** Seconds it waits at the edge while nobody is near, and seconds before a quiet person can call it again after it has left. */
    waits: 45,
    rest: 25,
    /** Metres from which one can climb on. */
    reach: 7.5,
    /** Where one sits: height of the eyes above the back and metres ahead of the middle, or behind it if below 0. Seconds to climb on and off. */
    seat: { up: 1.45, ahead: -0.95 },
    climbSeconds: 4.6,
    /** How far away it answers a hum. */
    hears: 90,
    /** At night the land below lights up: a ring of light every so many metres, how far ahead it begins, how far it reaches and how bright it is, and a wave through the trees every so many metres. */
    wake: { every: 17, ahead: 17, reach: 27, strength: 1.7, waves: 75 },
    /** Small sky rays that fly along over the Windmoor: metres aside, behind (ahead if below 0) and above. */
    escort: [[-7.5, -5.5, -0.7], [8.2, -7.5, 0.2], [-11, -10.5, 0.9]],
    /** Loudness of the air that streams past, of the slow wings, and of its own song while one sits right above it (share). */
    voice: { air: 0.16, wings: 0.1, song: 0.62 },
    /**
     * Its ways through the air: x, height, z. They are smooth curves that pass close by these points, not exactly through them.
     * `perch` is where it waits beside the garden. `come` and `leave` connect it with the circle. All are checked by tools/test-ride.ts.
     */
    perch: [[-46.6, 36.6, -24.9], [-35.6, 37.45, -21.7], [-24.6, 37.6, -18.9]],
    circle: [[-53, 37.5, -53], [-48, 40, -37], [-30, 41.5, -32.5], [-5, 42, -34], [14, 42, -47], [15, 41, -70], [-4, 40, -86], [-29, 38, -82], [-47, 36.5, -70]],
    come: { from: 7, via: [[-52, 35, -39]] },
    leave: { via: [[-9, 39, -22], [7, 41, -33], [15.5, 42, -52]], to: 5 },
    tour: [
      // Out over the terraces and down along the falls into the Lowfen.
      [-9, 37, -21], [6, 35.5, -34], [12, 32, -54], [9, 27, -74], [4, 21, -94], [0, 14.5, -114], [-5, 9, -133], [-13, 4.5, -151], [-28, 2, -163], [-44, 1, -160], [-51, 0, -143], [-52, -1, -124],
      // Under the hanging root of the great rock, along the foot of the falls, and up through the bay.
      [-55, -2, -106], [-54.5, -0.8, -89], [-44, 2.5, -76.5], [-27, 6, -73.5], [-7, 9.5, -77], [13, 13, -86], [34, 17, -98], [58, 22, -107], [82, 27, -104], [104, 32.5, -92], [113, 38, -74],
      // Over the lake on the Windmoor, past its old tree, and over the singing stones.
      [111, 43.5, -53], [109, 47.5, -30], [112, 49.5, -8], [121, 50, 14], [120, 50, 35], [105, 49, 46], [84, 47.5, 48], [62, 46, 49],
      // Past the great tree, between its crown and the garden, and around to the edge.
      [40, 43.5, 49], [18, 41, 47], [-1, 38.5, 41], [-13, 36, 27], [-17, 35, 9], [-16, 35.5, -10], [-16, 37, -30], [-24, 37, -48], [-40, 36, -56], [-53, 35, -48], [-54, 35.2, -33],
    ],
    /** Where someone stands who gets off on the way: x, z and direction. */
    landings: [{ x: 1, z: 39.5, yaw: 9 }, { x: 4, z: -118, yaw: 108 }, { x: -28, z: -150, yaw: 141 }, { x: 124, z: 41, yaw: 0 }],
    /** Where they stand after the flight, up in the garden. */
    home: { x: -37.6, z: -15.4, yaw: -10 },
  },

  /**
   * Sailing through the air below a parasol leaf. The leaf goes where one looks and always sinks a little. Someone who hums is carried
   * up, as long as the ground is close enough to send the voice back. Nobody can fall: a leaf opens by itself, and every landing is soft.
   */
  /**
   * The wandering leaf: one of the great leaves of the Lowfen has come loose, and carries people over the lake. It goes where they
   * look. Its waves wake the ripple lilies in the quiet corners that no way leads to.
   */
  boat: {
    /** What counts as open water: the part of the world that is looked at, cells of so many metres, how deep the water has to be, how much air above it, and how much room a boat needs to all sides. */
    lake: {
      x: [-112, 140] as [number, number], z: [-212, -64] as [number, number], cell: 0.5, deep: 0.15, high: 1.6, room: 1.05,
      /** Somebody steps ashore this far from the middle of the leaf, into water no deeper than `wet`, and up to `aside` radians beside where they look. */
      shore: { near: 1.4, far: 3.9, wet: 0.55, aside: 1.05, turns: 6 },
    },
    /** Where it lies at first, and which way its tip points, in degrees. */
    home: { x: 17.6, z: -83, yawDeg: 72 },
    /** Metres: from the middle to the tip and to the stem, half its width, and how high its floor lies above the water. */
    size: { ahead: 1.72, behind: 1.55, half: 0.98, floor: 0.055 },
    /** What touches a shore: metres ahead of the middle, and how far around it. */
    hull: [[0, 0.8], [1.05, 0.55], [-0.95, 0.6]] as [number, number][],
    /** Metres per second: by itself, with the key for walking ahead, backwards, and what a hum adds. Seconds it takes to get going and to come to rest. */
    speed: { drifts: 0.75, quick: 1.6, back: -0.35, hum: 0.6, gains: 1.7, rests: 2.6 },
    /** Radians per second at most, how quickly it follows a look, and the angles that it doesn't follow: close to its own way, and far behind. */
    turn: { most: 0.42, follows: 0.7, dead: 0.14, behind: [2, 2.35] as [number, number], keys: 0.75, eases: 0.9 },
    /** While somebody is still, it finds its own way, a little slower. `every`: seconds between two looks at the map. `arrives`: metres from where it wanted to go. */
    alone: { speed: 0.62, turn: 0.3, every: 0.5, ahead: 5, arrives: 1.3, rests: 7 },
    /** Where it goes by itself once it knows every lily. */
    tour: [[-5, -162], [40, -180], [122, -126], [57, -120], [3, -82], [-58, -96], [-64, -124], [-15, -137], [-62, -182]] as [number, number][],
    /** A hum on the shore calls it. `hears`: how far the water may be from whoever hums. `from`: if it is out of sight, it appears this far away. Metres per second, radians per second, and seconds between two calls. */
    call: { hears: 9, from: [20, 34] as [number, number], speed: 2.3, turn: 1.1, slows: 5, stops: 0.35, rest: 3, unseen: 42 },
    /** Metres from its middle within which somebody can step onto it. */
    reach: 3.6,
    /** Where they sit: metres behind the middle, height of the eyes above the water, and seconds to get on and off. */
    seat: { behind: 0.42, up: 0.98, seconds: 1.9, over: 0.22 },
    /** How far it rises and falls, in metres and radians, and how slowly. */
    bobs: { up: 0.012, tips: 0.012, seconds: 5.2, step: 0.05 },
    /** Seconds after which it goes back to where it was at first, once nobody is within `far` metres of it. */
    forgets: { far: 58, seconds: 20 },
    /**
     * Ripple lilies: where each group floats, how many there are and how wide they are spread. They sleep with closed petals. A wave
     * opens one, with a note, and it stays open for a while. When all of a group are open at once, they stay awake for good.
     */
    lilies: {
      groups: [
        { name: 'falls', x: -22, z: -72, count: 6, wide: 2.3 },
        { name: 'west', x: -73, z: -130, count: 6, wide: 2.3 },
        { name: 'cove', x: -81, z: -198, count: 7, wide: 2.4 },
        { name: 'rim', x: -4, z: -198, count: 5, wide: 2.1 },
        { name: 'channel', x: 50, z: -179, count: 6, wide: 2.3 },
        { name: 'wall', x: 62, z: -67, count: 5, wide: 2.1 },
        { name: 'heath', x: 128, z: -119, count: 7, wide: 2.4 },
      ] as { name: string; x: number; z: number; count: number; wide: number }[],
      size: [0.3, 0.46] as [number, number],
      /** Metres from the leaf within which its waves reach one, how fast it has to go for that, how far the waves of a hand and a hum reach, and how far a hand itself. */
      wave: 5.4, least: 0.18, hand: 1.9, hum: 8, reach: 3.7,
      /** Seconds: until a wave has got there (per metre), to open, how long one stays open, and between two that a hum opens. */
      travels: 0.32, opens: 1.5, stays: 48, apart: 0.42,
      /** How far they are open while they sleep, and at night once they are awake for good. By day those are half closed. */
      asleep: 0.06, night: 0.86, day: 0.34,
      /** Light: asleep at night, open, and what is left of it by day. One slow breath in seconds. */
      glow: { asleep: 0.16, open: 1.25, byDay: 0.12, breath: 11 },
      hues: ['#6fe8ff', '#9db4ff', '#c79bff', '#7dffd0', '#ff9fd4', '#8fe0ff', '#b6ffb0'],
    },
    /** The light in the wake: how many places of it are kept, metres between them, and seconds until it is gone. `glow`: how bright it is at night. `waves`: how high the water stands behind the leaf. */
    wake: { points: 16, every: 0.55, seconds: 11, glow: 0.6, waves: 0.05, wide: 0.62, spreads: 0.1 },
    /** The leaf: its light at night while it waits, what somebody on it adds, and what a hum adds. The colours of its ribs, of its rim and of the outer side. */
    look: { glow: 0.2, aboard: 0.16, hum: 0.55, rib: '#cfe08a', rim: '#a4527e', skin: '#5c9450', light: '#7dffd0', farthest: 120, shadow: 46, lilies: 85 },
    /** Loudness of the water along the leaf, of a step, and of a lily. */
    voice: { water: 0.15, step: 0.5, lily: 0.34, chord: 0.3 },
  },

  glide: {
    /** Metres per second: as usual, on the way down, and for those who hold back. */
    speed: 6.2, quick: 10.5, slow: 2.4,
    /** Metres per second that it sinks: looking ahead, looking up, and what a look straight down adds. */
    sinks: 0.8, floats: 0.5, dives: 5.6,
    /** How quickly it turns to where one looks: radians per second at most, and share of what is left per second. `keys`: how fast the keys for left and right turn the view. */
    turn: 0.85, follows: 1.5, keys: 0.75,
    /** Seconds to settle into a new speed. */
    settle: 0.75,
    /** Someone who has gone down fast and looks up again rises a little, by this share of what is left of the speed. */
    swoop: 0.42,
    /** A hum lifts so fast, up to so many metres above the ground. Beyond `fades` it only slows the sinking down to `holds` (share). */
    voice: { up: 1.7, free: 12, fades: 19, holds: 0.35 },
    /** Warm air rises above pools and falls: how fast, how far around, and how high above the water. The wind of an afternoon carries as well. */
    warm: { up: 1.9, beside: 5, high: 34, wind: 0.55 },
    /** Nothing lifts any more above these heights. */
    ceiling: [60, 69],
    /** Taking off: seconds, and metres per second up and ahead. */
    off: { seconds: 0.95, up: 1.5, ahead: 3.2 },
    /** Setting down on purpose: how fast it goes ahead and down. */
    down: { ahead: 1.3, sinks: 3 },
    /** So many metres above the ground it slows down, and then comes down at these speeds. */
    flare: { from: 2.6, ahead: 2.2, sinks: 0.7, /** Whoever comes down fast is slowed down so hard, in m/s². */ brake: 2.6 },
    /** It opens by itself for someone who falls this fast, with so many metres below. */
    falls: { speed: 4.2, room: 2.6 },
    /** Whoever sinks no faster than this for so many seconds has come down, even if there is nothing below the feet. */
    held: { speed: 0.25, seconds: 0.7 },
    /** Around the ledge on the canyon wall the air pushes back, until its stones have come down: how far, and how hard. */
    ledge: { from: 11, push: 7 },
    /** Over the valley of clouds. Nobody can land there, so the air carries them, and it brings them back. */
    clouds: {
      /** [x, z] of the invisible wall around it, from the northern end of the edge to the southern one. */
      fence: [[171.5, -41.2], [190, -53], [224, -51], [237, -31], [238, 26], [247, 58], [230, 75], [197, 76], [172.9, 61]] as [number, number][],
      /** How fast the air rises along the edge, from how many metres before it to how far out, and how fast it does everywhere else above the clouds. It reaches `inland` metres back from the ends of the wall. Above `high` metres it is calm. */
      up: 2.6, begins: -20, full: -10, inland: 16, beside: 17, over: 0.35, high: 54,
      /** Metres above the middle of the clouds: their tops, and how low one can get. */
      top: 1.5, above: 5.5,
      /** Close to the edge one is lifted over it: from and to so many metres beyond it, so many metres above its ground, which counts as at least `level`. */
      rim: { from: -2.9, to: 30, above: 2.6, level: 30 },
      /** How strongly the air carries: m/s for each metre that somebody is too low, and at most. */
      pull: 1.1, most: 4.6,
      /** Closer than `from` metres to the wall the wind blows back, and hardest at `keeps`. In m/s. */
      back: { from: 20, keeps: 5, push: 9.5 },
    },
    /** Degrees that the view leans in a bend, and seconds to get there. */
    bank: { deg: 5, seconds: 0.7 },
    /** The leaf above the head: where the middle of its cap is (to the right, up and ahead of the eyes), how large it is, seconds to open, and how far it leans in a bend. */
    leaf: { right: 0.36, up: 0.95, ahead: 0.54, size: 0.92, opens: 0.7, bob: 0.03, lean: 0.12 },
    /** Loudness of the air, of the leaf that opens, and of the soft chord when it sets off. */
    voices: { air: 0.9, opens: 0.09, chord: 0.05, step: 0.07 },
  },

  touch: {
    /** Metres from the eyes. */
    reach: { grazer: 3.4, water: 3.2, plant: 2.9, tree: 2.7, ground: 2.6 },
    /** Seconds before the next touch. */
    rest: 0.5,
    /** Light in a touched tree: size of the glow under the palm, metres per second up the trunk, length of the trail, and seconds until all is dark again. */
    palm: 0.42,
    climb: 5,
    trail: 2.6,
    lastsSeconds: 11,
    /** How much brighter it is by day, to be seen in the sun. */
    dayBoost: 1.9,
    sap: '#ffc061',
    seed: '#8dffd8',
    /** Light in the rings that a hand leaves on water. */
    ringGlow: 0.3,
    /** Light of an opened flower at night. */
    bloom: 0.2,
    /** `lift`: metres per second at which the seeds of a drift-globe rise. */
    seeds: { most: 220, lift: 0.42, perFlower: 24, seconds: [11, 18], size: 0.024, glow: 1.7,
      /** Those that the warm wind brings: metres above the ground, their share of the speed of the wind, and how much slower they are close to the visitor. */
      skim: [0.6, 2], pace: 0.6, lee: 0.58,
      /** The one seed that a touched tree lets go: larger, brighter, and slower to sink. */
      treeSize: 0.05 },
    /** Animals: how calm the player must be for a grazer to lean in, and how long fish stay curious about rings in the water. */
    calm: 0.3,
    /** Metres by which its head comes closer than it would otherwise. */
    lean: 0.45,
    lureSeconds: 20,
  },
  /**
   * Weather that a day brings by itself, besides the showers. Each kind comes once in three days and keeps away from the rare
   * ones. The numbers of `hours` are where it begins, where it is all there, where it begins to go, and where it is gone.
   */
  /**
   * The four seasons, in the order green, seeds, frost, buds. The canyon stays green in all of them: they change which green it is,
   * and what else can be seen in it.
   */
  seasons: {
    /** Days that one of them lasts, and how much of a day before and after midnight one takes to turn into the next. */
    days: 3,
    turn: [0.3, 0.4],
    /** Seconds it takes at least, when somebody picks another one. */
    seconds: 9,
    /** Frost by the hour, counted on past midnight: from, full, going, gone. The ice melts later. `least`: what is left of the frost by day. */
    rime: { hours: [20.4, 25.6, 32.2, 35.4], ice: [22.6, 29, 33.4, 36.6], least: 0.1, rain: 0.7, seconds: 7 },
    look: {
      /** The green of all leaves, from deep to fresh, and the rim of the blossoms between them. */
      emerald: { green: '#0e4a30', seeds: '#12493a', frost: '#0f4440', buds: '#1a6338' },
      green: { green: '#2a7030', seeds: '#2c6d3e', frost: '#276352', buds: '#41903f' },
      lime: { green: '#6f9c35', seeds: '#639345', frost: '#5d967a', buds: '#86bd58' },
      petal: { green: '#a04a9e', seeds: '#8a4fae', frost: '#7f9ee0', buds: '#e0569f' },
      heart: { green: '#f9e7d7', seeds: '#efe3e8', frost: '#e6f2ff', buds: '#ffd3e6' },
      /** Multiplies the green of moss, grass and clover. */
      verdure: { green: [1, 1, 1], seeds: [0.84, 0.96, 1.1], frost: [0.78, 0.96, 1.32], buds: [1, 1.22, 1.14] } as Record<'green' | 'seeds' | 'frost' | 'buds', [number, number, number]>,
      /** Share of the leaves that are blossoms. How many times as many small plants wear the accent, and flowers stand in the grass. */
      blossoms: { green: 0.04, seeds: 0.025, frost: 0.012, buds: 0.2 },
      accent: { green: 1, seeds: 1.7, frost: 0.4, buds: 1.2 },
      flowers: { green: 1, seeds: 0.6, frost: 0.22, buds: 2.6 },
      /** Grass in seed, and frost on its tips: how much of the colour shows. */
      plume: '#dfe8dc', plumes: 0.95, tips: 1, taller: 1.15,
      rime: '#dff2ff',
      /** How strong the aurora is, and how much ground mist there is. */
      aurora: { green: 1, seeds: 1.05, frost: 2.5, buds: 0.95 },
      mist: { green: 1, seeds: 1.1, frost: 1.35, buds: 0.95 },
      /** Multiplies the light of sun and planet. */
      light: { green: [1, 1, 1], seeds: [1, 0.99, 0.97], frost: [0.9, 0.97, 1.07], buds: [1.03, 1.02, 1] } as Record<'green' | 'seeds' | 'frost' | 'buds', [number, number, number]>,
    },
    /** How much down drifts by in the time of seeds, also without the warm wind. */
    down: 0.4,
    /** A small tree on the high meadow, which carries something else in each season. */
    tree: {
      at: [-43, 38] as [number, number], seed: 11,
      /** Length and half the width of the trunk, how wide and high the crown is, and how far it has grown to one side. In metres. */
      trunk: 1.5, thick: 0.105, wide: 1.5, high: 3.1, lean: 0.35,
      /** How many drops, pods and chimes hang in it. Flakes let go when it wakes, and petals lie below it. */
      drops: 21, pods: 13, chimes: 24, flakes: 90, litter: 110,
      reach: 3.1, hears: 11, heard: 17,
      /** Seconds to wake and to fall asleep, and how long it stays awake. `round`: seconds until each of the things that hang there had its turn. */
      wakes: 1.2, sleeps: 5, awake: 13, round: { green: 7.4, seeds: 7.6, frost: 6.8, buds: 5.6 },
      /** Somebody who rests this close to it for so many seconds wakes it as well. */
      company: { within: 3.2, seconds: 5, again: 50 },
      /** Seconds between two sounds that the wind makes in it. */
      breath: [2.2, 7],
      /** After so many seconds awake, another hand turns the year on for those who know all four of its faces. */
      turnAfter: 2,
      /** Nothing is planted this close to it, in metres. */
      keep: 2.4,
      farthest: 130, near: 26, shadow: 40,
      colours: { bark: '#a9b3a2', deep: '#4f5a50', moss: '#4f8a3c', drop: '#8dffd0', gold: '#ffe08a', husk: '#d58fd0', core: '#ffb45e', ice: '#cfeeff', blossom: '#ffe6f0', rim: '#f07fb4' },
    },
    /** What drifts through the air: petals by day in the time of buds, and glittering ice in the time of frost. `box`: metres around the camera. `moor`: how many of the petals are in the air on the Windmoor in every season, 0..1. */
    flurry: { moor: 0.6, count: 340, box: [30, 9], petals: { size: 0.026, fall: 0.42, colours: ['#fff3ee', '#f7b6d6'] }, ice: { size: 0.007, fall: 0.11, glint: 2.4 } },
  },
  /**
   * The great bud, from which the next small grazer comes. It sprouts at dawn in the time of buds, once the young one has grown up.
   */
  bud: {
    /** Where it may stand. The first of these places where nothing has been planted. */
    places: [[36, 19.5], [48, 46.5], [-37.5, 12]] as [number, number][],
    /** Metres around it that stay free of what people plant, and that have to be free when it sprouts. */
    keep: 6, room: 5,
    /** Something happens to it at this hour: a day begins for those who grow up, it sprouts, and it opens. It needs so many days until then. */
    dawn: 5.35, days: 1.6,
    /** Height and width when it is ready, in metres, and how large it is on the day when it sprouts. */
    tall: 2.05, wide: 1.02, first: 0.2,
    /** Seconds that it takes to open, and to answer a hand or a hum. */
    opens: 13, answers: 5,
    /** Somebody has found it from this close. It can be touched from so far away, and hears a hum. */
    seen: 9, reach: 2.2, hears: 14,
    /** Light in it at night: how often it swells, per minute, on the first night and on the last one. */
    beats: [7, 15],
    /** What it throws on everything around it at night: how strong, how far in metres, and the least of it between two beats. It has faded so many seconds after it has opened. */
    light: { strength: 1.5, reach: 7, least: 0.45 }, fades: 240,
    colours: { sepal: '#3f7d46', rib: '#8fce6a', inside: '#e58f8c', heart: '#ffb98a', fringe: '#f8cfa8' },
    /** The night before it opens, the grazers sleep around it: in these directions (radians), and so many lengths of their bodies away, with this much room for people. They wake up and watch it from this hour on. */
    vigil: { turns: [0, 2.09, -2.09], nose: 4.55, from: 4.85, room: 2.6 },
    /** Seconds until the little one lifts its head, stands up, and walks. */
    wakes: { stirs: 15, stands: 24, walks: 31 },
    /** Metres from which it is drawn, and has a shadow. */
    farthest: 130, shadow: 45,
  },
  /** Somebody who sits still beside the sleeping grazers at night falls asleep as well, and dreams. */
  dreams: {
    sleep: {
      /** Metres to the nearest one that is fast asleep, and seconds of stillness until the eyes begin to close. */
      within: 7, after: 26,
      /** Seconds of drowsiness, and how often the lids sink during them. Then seconds for the lids to close, and to stay closed. */
      drowsy: 11, nods: 3, shuts: 1.8, dark: 0.7,
      /** Seconds in which they open in the dream, in which they close at its end, or when somebody ends it, and in which they open in the morning. */
      opens: 3.2, fades: 3, starts: 0.8, wakes: 4.2,
      /** The hour at which one wakes up. */
      morning: 6.9,
      /** How far one's head is bowed then, in radians. */
      bowed: -0.32,
    },
    /** How one drifts where one looks. */
    moves: {
      /** Seconds in which a step does not wake anybody yet, in which one gets going, and to settle into another direction. */
      deaf: 1.2, begins: 7, settle: 1.6,
      /** Metres per second: up and down by itself, and what a hum lifts. `plain`: share of all speed that is left with reduced motion. */
      sway: 0.16, lifts: 0.7, plain: 0.3,
      /** Lowest height above the ground or the water, greatest height, and the part of the canyon that one never leaves: its middle and half its size (x, z), in metres. */
      low: 2.6, high: 46, room: { middle: [0, -40], half: [58, 120] },
      /** Seconds until somebody who keeps looking at the planet is there. */
      comes: 62,
      /** Somebody very small sits on a petal: their eyes above it, how far it floats above the ground, how much higher it goes for those who look up, and within how many metres of where they sit it begins. */
      small: { eye: 0.24, above: 0.12, up: 1.4, room: 3 },
    },
    /**
     * Each dream: how long it lasts, in seconds, where it begins (x, height, z, and the way one looks, in degrees), how fast one
     * drifts, and its light: the hour whose sky lights the land, where the sun stands (azimuth and height in degrees), and all colours.
     */
    planet: {
      seconds: 95, from: [-2, 30.5, 43, 11, 8], pace: 1.7,
      hour: 20.2, sun: [150, 34], light: { zenith: '#10286a', middle: '#1f7f94', horizon: '#8fe0cc', glow: '#ffd9a0', brightness: 0.34, lamp: '#f4ffdc', power: 0.52, ambient: 2.2, exposure: 1.25, mist: 0.8, stars: 0.75, waves: 0.9, planetGlow: 0.12 },
      /** Where the planet stands, and how large it looks: at the beginning, and when one is close to it. Degrees. */
      near: { azimuthDeg: -12, elevationDeg: [21, 25], radiusDeg: [25, 43] },
    },
    sea: {
      seconds: 95, from: [-13.5, 35, 37, -6, -4], pace: 1.5,
      /** Height of the surface, and the share of its murk that the water keeps. */
      level: 58, clear: 0.13,
      /** The colour of the water: far down, and near the surface. */
      water: ['#083f80', '#4cc4dc'] as [string, string],
      /** The moonwhale: how large it is, its speed in metres per second, how far behind it starts, how far ahead of the dreamer it swims, the room it leaves between them (at least, and when they don't come nearer), how far below their eyes it swims, and how far it may leave its way for that. */
      whale: { size: 1.7, speed: [0.5, 2.7], behind: 17, lead: 5, room: [1.2, 3.6] as [number, number], below: 1.1, most: 5 },
      /** The shoal: how large the fish are, and how far apart. The lanterns: metres to the first one, from one to the next, and to the side of the way, and the size of their bells. */
      glints: { size: 2.6, wide: 1.9 }, lanterns: { first: 12, apart: 17, aside: 7, size: [0.7, 1.5] },
      hour: 7.8, sun: [-30, 60], light: { zenith: '#0f5f8f', middle: '#3fa7b0', horizon: '#9fe8d8', glow: '#e8ffe8', brightness: 0.3, lamp: '#c8fff0', power: 0.9, ambient: 0.9, exposure: 1, mist: 0.4, stars: 0.2, waves: 0.3, planetGlow: 0 },
    },
    small: {
      seconds: 85, from: [0, 0, 0, 0, 0], pace: 0.55,
      hour: 6.6, sun: [100, 30], light: { zenith: '#2a7393', middle: '#7fd0b4', horizon: '#bfeec6', glow: '#e9ffd2', brightness: 0.62, lamp: '#f4ffdc', power: 0.85, ambient: 1.15, exposure: 1, mist: 0.7, stars: 0.1, waves: 0.2, planetGlow: 0 },
    },
    /** What a hand reaches: how near the planet has to be, 0..1, and in metres its voice, the whale, the lanterns, and flowers for somebody very small, within so many radians of the look. */
    touch: { near: 0.25, planet: 40, whale: 5.5, lantern: 6, flower: 2.6, aim: 0.3 },
    /** What lies there in the morning. */
    keepsakes: {
      /** Metres from whoever sat there, to the front, and radians to the side. `counts`: seconds one has to have dreamt. `reach`: of a hand, and how closely one has to look at it. */
      ahead: 1, aside: 0.5, counts: 8, reach: [2.8, 0.2] as [number, number],
      /** Its size as a share of what the shapes say, and how far the grass lies down around it. */
      size: 1.25, bed: 0.42, glow: 0.3,
      /** Once it is touched it rises, for so many seconds and metres. */
      rises: 5, lifts: 0.42,
      colours: { planet: ['#f0a860', '#c8683c', '#ffe2b0'] as [string, string, string], shell: ['#f3ead8', '#b9654a'] as [string, string], cup: ['#3f8a3c', '#a9d46a', '#e6f2b4'] as [string, string, string], dew: '#a8f4ff', glow: '#9fdcff', petal: ['#e98bb8', '#b93a7c', '#ffd3e6'] as [string, string, string] },
    },
  },
  weather: {
    /** What the first six days of a new visitor bring. A night belongs to the day before it. */
    first: [['wind'], ['mist', 'storm'], [], ['wind'], ['mist'], ['storm']] as ('mist' | 'wind' | 'storm')[][],
    /** Mist that fills the canyon in the morning, until only crowns and floating rocks look out of it. Visits begin while it lifts. */
    mist: {
      hours: [4.3, 5.8, 8.3, 11.4],
      /** Seconds it takes at least to come or to go. */
      seconds: 9,
      /** Density per metre at the height of the feet, metres over which it thins out, and how many metres it climbs while it lifts. */
      density: 0.025, falloff: 7.5, climb: 9,
      /** How much further it reaches up, and how much thinner it is, by the time it is gone. */
      wider: 1.5,
      /** It follows the ground below the visitor, in so many seconds. */
      follow: 7,
      /** Banks of it: metres from one to the next, how fast they drift, and how much thicker and thinner they are. */
      bank: 74, drift: 1.1, uneven: 1.1,
      /** Its own colour, and how much of that it has. The rest it takes from the sky. */
      colour: '#d6f0e8', own: 0.84,
      /** Share of the sun that it takes, how much more ground mist there is, and how much brighter sunbeams stand in it. */
      sun: 0.42, ground: 0.9, beams: 1.3,
      /** A hum makes it draw back: metres, and seconds to open, to stay open and to close. */
      part: { metres: 36, open: 3, stay: 13, close: 11 },
    },
    /** A warm wind on some afternoons. It brings seeds from everywhere. */
    wind: {
      hours: [12.9, 13.7, 16.9, 17.8],
      seconds: 6,
      /** How much stronger the breeze is and how much faster gusts travel. At night it is mostly gone. */
      stronger: 0.5, faster: 1, atNight: 0.25,
      /** Long waves that roll over the meadows: metres from one to the next, and how strong they are. */
      wave: { metres: 30, strength: 0.6, /** How far their fronts are from straight, in waves. More than this, and plants jerk as one passes. */ uneven: 0.3, /** How much brighter grass is where one bends it. */ sheen: 0.4 },
      /** Seeds that can be caught: how many per second, how far upwind, to the side and up they set out, and the share that comes from another region. */
      seeds: { rate: 4.6, ahead: [2.5, 12], aside: 6.5, high: [0.6, 2.2], foreign: 0.4 },
      /** Tiny down in the air: how many, the box that they fill, their size, and their speed as a multiple of the wind. */
      down: { count: 260, box: [30, 7], size: 0.013, pace: 1.35 },
    },
    /** A storm far away, on some nights. Light swells inside its clouds and fades again, never faster than a breath. */
    storm: {
      hours: [20.6, 21.9, 25.7, 26.9],
      seconds: 10,
      /** Seconds from one light to the next, and how long each one takes to swell and to fade. */
      every: [7, 15], swell: [0.9, 1.6], fade: [2.2, 3.4],
      /** Most of them are within so many degrees of where one looks. Their height and size in degrees. */
      asideDeg: 48, heightDeg: [3, 11], wideDeg: [8, 15],
      /** How high the clouds stand over the horizon, as sines: the lowest gaps and the tallest towers. In front of the planet they stay lower, by this share. */
      top: [0.15, 0.47], shy: 0.6,
      cloud: '#161d3d', rim: '#7d8fd0', edge: 0.3, light: '#c3bdff', glow: 1.05,
      /** What one light does to the air in front of it, and to the light of the sky. */
      air: 0.075, sky: 0.12,
      /** How much of the sky above the canyon its clouds cover, compared with rain. */
      over: 0.35,
      /** Kilometres to the storm, for the time that the thunder takes. Every so many of them the trees answer. */
      away: [1.1, 2.2], answer: 2,
      /** Their light sets out so many metres toward the storm. */
      from: 70,
    },
    /** What is left in the air after a shower. */
    bow: {
      seconds: 65,
      /** Degrees from the point opposite the sun, how wide it is, and where the second, fainter one stands. */
      radiusDeg: 42, wideDeg: 4.6, second: { radiusDeg: 52, wideDeg: 6, strength: 0.3 },
      /** The sun never pushes it lower than this, so that the top of it can always be seen. */
      lowestDeg: -26,
      strength: 0.32, atNight: 0.8, inside: 0.04,
      /** Metres of air that it takes for the bow to show in front of something. */
      air: 55,
      /** For the journal: rock that is closer than this hides it. */
      before: 24,
    },
  },
  rain: {
    /** Seconds without rain and with rain, when the weather is left to itself. */
    drySeconds: [260, 520],
    rainSeconds: [80, 160],
    fadeSeconds: 14,
    wetSeconds: 38,
    drySurfaceSeconds: 170,
    /** Wetness of all surfaces at the end of a shower. */
    wetness: 0.85,
    /** Width and height in metres of the box around the camera that is filled with drops. */
    box: [22, 11],
    speed: 6.2,
    slant: 0.13,
    length: 0.26,
    width: 0.0032,
    opacity: 0.55,
    rings: 0.34,
    /** What clouds do to the light: share of sun, sky, stars, aurora and of the planet at night that is lost, and how much mist rises. */
    sun: 0.62,
    sky: 0.2,
    stars: 0.75,
    aurora: 0.35,
    planet: 0.5,
    /** Colour of rain clouds at night, lit from above by the aurora. */
    nightClouds: '#7f8cff',
    mist: 1.2,
    clouds: 0.24,
  },
  /**
   * Colours that wake after dark. Every region has three of its own; plants, moss, water and the lights in the air share
   * them. All strengths are those of deep night, and fade with the stars.
   */
  night: {
    /** Seconds that the light in a plant takes to swell and fade again: the quickest and the slowest of them. */
    breathSeconds: [14, 30],
    colours: {
      terraces: ['#17d9a8', '#2f7bff', '#ff4aa6'],
      fen: ['#12e6c4', '#2a78ff', '#a03cff'],
      moor: ['#35e08c', '#ffa62e', '#ff4a8c'],
      /** The garden, the bridge and all floating rocks. */
      aloft: ['#2fd0e8', '#7a5cff', '#ff58b8'],
    },
    /** Leaves of trees and vines, and of small plants; sap in the smaller trees. Only some leaves of a plant glow. */
    leaf: 0.85,
    undergrowth: 1.1,
    sap: 0.3,
    /** Thin skins of the fen and the heath, by the light their veins hold. */
    skin: 1.6,
    /** How dark their bodies are, so that the colours stand out. */
    skinShade: 0.5,
    /** Threads of light in the moss, and the tips of some blades of grass. */
    moss: 0.7,
    /** The same on cliffs. */
    cliff: 0.1,
    grass: 0.45,
    /** Its share on the Windmoor, where the wind swings the blades about and their lights would seem to blink. */
    moorGrass: 0.55,
    /** Tiny living lights in the water. They gather where it moves. */
    water: 0.8,
    fall: 0.5,
    /** What trees throw on the ground around them. */
    lamp: 0.3,
    /** Curtains of light in the sky. */
    aurora: { strength: 0.3, low: '#22f0b4', middle: '#4a78ff', high: '#e04fc8' },
    /** Lights that drift through the air around the player: number, box in metres, size and strength. */
    motes: { count: 260, wide: 26, high: 3.6, size: 0.011, glow: 2.6 },
  },
  /** Rings of coloured light that spread from a hum, a singing stone, the roots of the bridge or falling light. */
  rings: {
    /** Metres per second, width of the bright front in metres, and seconds of light behind it. */
    speed: 9,
    width: 1.5,
    trail: 0.8,
    plants: 0.55,
    ground: 0.8,
    /** How far the ring of a hum goes, and how bright it is. Only at night. */
    hum: { reach: 24, strength: 0.8 },
  },
  /** What the lands beyond the terraces do when someone touches them. */
  answers: {
    /** Lantern-caps pass a touch on: to how many others, how far, and how fast in metres per second. */
    lanterns: { most: 8, within: 60, speed: 9, strength: 0.85, /** Metres that a touched one swings. */ swing: 0.16 },
    /** A hand on a sail tree calls a gust: how fast it spreads, how far, how long it blows, and how strong it is. */
    wind: { speed: 8.5, reach: 75, seconds: 3.4, strength: 0.95, /** Drift-globes let seeds go as it passes: how many of them, and how many seeds each. */ globes: 9, seeds: 10 },
    /** Touching the roots of the bridge. */
    roots: { reach: 52, strength: 1.5, notes: 11 },
    /** Light poured into the spring of the garden falls with the water into the pool below. */
    spring: { strength: 3.2, ring: { reach: 19, strength: 1.4 } },
    /** Great pads carry you over the pond. Each one sings and lights up under your feet. */
    pads: { above: 0.055, glow: 1.5, ring: { reach: 4.2, strength: 0.8 } },
    /**
     * Singing stones. A touch wakes a stone or puts it back to sleep. A light goes round the circle, `beat` seconds from one
     * stone to the next, and whoever is awake sings as it passes. They fall asleep by themselves after `rounds`.
     */
    stones: { beat: 0.62, rounds: 45, hears: 70, ring: { reach: 6.5, strength: 0.36 }, glow: 1.7 },
  },
  /**
   * The song of the forest. Five singers know one piece of it each. They sing it to someone who sits still, then its notes hang
   * in the air as small lights, each as high as one has to look to hum it. The great fan tree would like to hear all of it, at night.
   */
  song: {
    /**
     * The pieces in the order of the song. Notes as on the singing stones and the crystals: 0 is the lowest, 7 the highest.
     * `beats` says how long each one lasts, `beat` how many seconds a beat takes when this singer sings.
     */
    pieces: [
      { singer: 'grazers', notes: [3, 4, 3, 5], beats: [2, 1, 1, 3], beat: 0.95, colour: '#ffb45e' },
      { singer: 'stones', notes: [3, 5, 4, 6], beats: [2, 1, 2, 2], beat: 0.8, colour: '#8cf0a2' },
      { singer: 'striders', notes: [5, 6, 5, 7], beats: [1, 1, 2, 3], beat: 0.88, colour: '#62dcff' },
      { singer: 'ray', notes: [6, 7, 5, 4], beats: [2, 2, 1, 2], beat: 1.05, colour: '#b9a0ff' },
      { singer: 'cave', notes: [5, 3, 2, 3], beats: [1, 1, 2, 3], beat: 0.88, colour: '#ff9cc4' },
    ],
    /** How still someone has to be, 0..1, and from how many metres away they can hear each singer. For the ray: while it waits at the edge. */
    still: 0.28,
    within: { grazers: 24, stones: 8, striders: 34, ray: 22, cave: 14, tree: 15 },
    /** Seconds from the moment a singer lifts its head until its first note. */
    lead: 1.15,
    /** Degrees to look up or down for the middle of the eight notes, and from one to the next. */
    middleDeg: 1,
    noteDeg: 8,
    /** Whoever looks further up or down than the first of these degrees when it begins has the notes around there, but no further than the second. */
    levelDeg: [6, 18],
    /** Seconds that a note has to be held to count. */
    hold: 0.24,
    /** The voice leans toward the note that comes next: from how far away at first, in notes, and how fast that grows while someone searches. After a few seconds nobody can miss it. */
    lean: 0.68,
    leanGrows: 0.2,
    /** Seconds of silence until a singer repeats its piece, how often it does, seconds it waits for someone who walks away, and seconds before it sings again: to somebody who knows its piece, and to somebody who doesn't. */
    patience: 15,
    repeats: 2,
    leaves: 5,
    rest: { known: 150, new: 25 },
    /** Seconds between the last note that somebody hums and the answer. */
    breath: 0.8,
    /** The whole song: seconds of a beat when the tree recalls a piece, when the canyon echoes it, and when everybody sings, and the pause after an echo. */
    tree: { beat: 0.3, echo: 0.62, all: 0.6, pause: 1.5, /** Seconds before it can be sung again. */ rest: 90 },
    /** After it all flowers open: seconds until they do, that they stay, and until they have closed. */
    bloom: { opens: 22, stays: 70, closes: 45 },
    /** The lights: metres from the eyes, degrees between two beats, and size in degrees. */
    lights: { away: 1.9, beatDeg: 4.6, sizeDeg: 2.3, beads: 5, /** Seconds of the flight to the singer, or up into the tree. */ flight: 2.4 },
    /** Where the notes hang in the great tree afterwards: metres above the ground for the lowest note and from one to the next, metres from the trunk, and turns around it. */
    crown: { from: 5.4, note: 1.1, radius: [5.5, 9], turns: 1.6, size: 0.3 },
  },
  waves: {
    colours: ['#ff9d3c', '#ff6a55', '#ffe6cf'],
    /** Metres per second from tree to tree, and up from the roots into the crown. */
    speed: 6.5,
    climb: 5.5,
    /** Seconds a tree takes to brighten and to fade, and up to how long it hesitates before it answers. */
    inhale: 1.9,
    exhale: 4.2,
    lag: 1.3,
    /** Seconds from one wave to the next. Every other wave starts at the hero tree. */
    every: 13,
    /** Faint light that never quite leaves the trees at night. */
    ember: 0.05,
    leaf: 0.65,
    bark: 1.15,
    /** Brightness of ferns, reeds, flowers and vines compared with trees. */
    undergrowth: 0.5,
    /** Light that falls from the crowns on the ground, on water and into the mist. */
    ground: 1.6,
    water: 0.7,
    mist: 2.4,
    /** Size of the map that holds this light, and how far it reaches beyond a crown, as a multiple of its radius. */
    mapSize: 224,
    reach: 2.3,
  },

  wildlife: {
    /** How animals judge the player. Calm runs from 0 (restless) to 1 (utterly still). */
    calm: {
      /** Slower than this counts as still, faster than `rushAbove` as rushing. Metres per second. */
      stillBelow: 0.12,
      rushAbove: 2.7,
      /** Seconds until calm is full while sitting, and while standing, where it stops at `standing`. */
      sitSeconds: 20,
      standSeconds: 34,
      standing: 0.62,
      /** A slow walk settles here. Then seconds until calm is lost by walking and by rushing. */
      walking: 0.22,
      lostWalking: 3.5,
      lostRushing: 0.9,
    },
    grazers: {
      size: [1, 0.84],
      /** They start here, and stay within `radius` of home most of the time. */
      start: [{ x: 22, z: 22, yawDeg: 60 }, { x: 27, z: 15, yawDeg: -20 }],
      /** Home drifts toward wherever the player lingers, over about this many seconds. */
      home: { x: 14, z: 16, radius: 22, driftSeconds: 100 },
      stayWithin: 15,
      /** How far away they answer someone who hums. */
      hears: 32,
      /** Half the width of the body with some room to spare, in metres, and the steepest ground they take. */
      girth: 1.25,
      maxSlope: 0.66,
      walkSpeed: 0.55,
      leaveSpeed: 0.95,
      /** How they walk. Lengths are for an animal of size 1. */
      gait: {
        /** Radians per second, seconds to start and end a turn, change of speed in m/s per second, and how much slopes slow down its walk and its turns. */
        turnRate: 0.36, turnSoft: 0.5, change: 0.42, climb: [1.1, 0],
        /** Shortest and longest time a foot is in the air, and how long one quiet step takes when it stands. */
        step: [0.42, 1.15], tidy: 0.85,
        /** Metres from one step of a foot to the next: at a crawl, more per m/s, and how that grows less again. */
        stride: [0.66, 0.8, -0.03],
        /** How far the feet are from the middle when it turns. More than that makes shorter, quicker steps in a turn. */
        pivot: 1.7,
        /** Share of the time that a foot is in the air. */
        air: 0.27,
        /** How high it lifts its feet: at a crawl, and more for each m/s. */
        lift: [0.11, 0.05],
        /** How far a foot rolls over its toes before it leaves the ground, and how far it folds in the air. Radians. */
        heel: 0.55, fold: 0.5,
        /** How much closer together the feet come when it walks. */
        narrow: 0.2,
        /** How far a leg may reach back before it steps in any case, and how much further up the slope the feet stand on a hillside. */
        latest: 1.25, uphill: 0.5,
        /** Seconds the body takes to follow the ground, to sink before a leg has to reach far, and to rise again. */
        ride: 0.2, sink: [0.065, 2.5],
        /** Hips and shoulders rock in turn, the trunk rolls and the spine bends, the head nods and the tail swings. Radians, the nod in metres. */
        rock: 0.016, roll: 0.035, bend: 0.045, nod: 0.03, wag: 0.12,
      },
      /** How far a head can go. Angles in radians about the root of the neck, distances in lengths of the neck. */
      neck: {
        /** The neck bends this far to a side, down and up, and never draws in or stretches out more than this. */
        aside: 1.2, pitch: [-1.15, 1.05], span: [0.74, 0.95],
        /** The head turns this far to a side on the neck, and nods this far down and up. */
        look: 0.75, nod: [1.15, 0.8],
        /** How much the neck gives way to the directions of shoulders and skull, and how uneven that may make its bend. 0: always an even arc. */
        ease: 0.6, uneven: 0.3,
      },
      /** Heads keep out of terrace walls, trunks and boulders. Lengths are for an animal of size 1. */
      headroom: {
        /** Seconds between two looks around, how many seconds it looks ahead on its way, and how long there has to be room before the head goes back. */
        every: 0.12, ahead: [0.7, 1.5], patience: 0.7,
        /** How far to one side the head aims at once, in radians. */
        swing: 0.9,
        /** What it tries: turning the head this far to each side (radians) in so many steps, lifting it, and drawing it in. */
        widest: 1.5, turns: 6, lifts: [0, 0.35, 0.7], lengths: [1, 0.88, 0.78],
        /** How much it dislikes each of these, and doing something else than a moment ago. */
        cost: { turn: 0.8, eyes: 0.2, lift: 0.7, shorten: 1.2, change: 0.35, through: 0.8, across: 3 },
        /** Ground that is higher than this is a wall. */
        climbs: 0.6,
      },
      /** Seconds from one call to the next. The other one always answers. */
      humEvery: [32, 58],
      /** They look up when the player passes this close, at most every so many seconds. */
      lookWithin: 14,
      lookEvery: 22,
      /** They move off when someone rushes about within this distance. */
      shyWithin: 9,
      /** They come to see a player this calm, from this far away, and stop with their body at the first distance, or at the second for someone they trust. */
      visitCalm: 0.5,
      visitWithin: 42,
      visitDistance: [6.4, 3.7],
      /** Finds no way to someone who sits out of reach: it looks for one again after this many seconds. */
      askEvery: 4,
      /** Lips never come closer to the eyes than this. */
      nearestTouch: 0.75,
      /** Distances in metres at which simpler bodies take over. */
      lod: [11, 40],
      /** With another one in its way it stays where it is after the first number of seconds, and tries again after the second. */
      patience: [3, 9],
      /** Metres that they keep from the back of the other grown one when they choose a way. */
      passes: 1.9,
      /** Two large ones side by side: from how close on they look out for each other, how much room they leave if they can, and how far ahead they see that they will touch. When they turn, their moss may touch, that deep. In metres. If they have been in each other's way so many times in one place, one of them squeezes past for some seconds. */
      room: { within: 5, least: 0.2, ahead: 1.5, brush: 0.2, times: 2, squeezes: 6 },
      /** Metres between the flanks of a grown one on its way and the young one: here the grown one stops, here it begins to slow down, and within this the young one steps aside. */
      child: { stop: 0.15, slow: 0.5, clear: 0.55 },
      /** The young one. It is shy at first, and gets to know someone who sits still and hums. */
      young: {
        size: 0.5,
        /** How much larger its head is for its size. */
        head: 1.2,
        girth: 0.6,
        /** Its walk is light, and it trots when it is quick. See the values of the grown ones above. */
        gait: {
          turnRate: 2.1, turnSoft: 0.2, change: 2.2, climb: [0.4, 1.7], step: [0.18, 0.7], tidy: 0.5,
          stride: [0.62, 0.8, -0.03], pivot: 0.95, air: 0.34, lift: [0.15, 0.0375],
          heel: 0.72, fold: 0.7, narrow: 0.2, latest: 1.2, uphill: 0.5,
          ride: 0.14, sink: [0.045, 0.6], rock: 0.02, roll: 0.03, bend: 0.05, nod: 0.03, wag: 0.16,
          trot: {
            /** Speeds between which the walk becomes a trot, and the speed of a full run. */
            from: 1.05, to: 1.7, run: 4,
            /** Share of the time that a foot is in the air: at a trot and at a run. */
            air: [0.5, 0.64],
            /** The body rises and falls by this many metres, and the tail swings. */
            bounce: 0.034, wag: 0.08,
          },
        },
        /** Metres per second: at a walk, at play, and to catch up with someone. */
        walk: 0.8,
        play: 2.1,
        run: 4,
        /** Trust gained per minute of quiet company, by a hum, and by a hand; lost by a fright. From `friend` on it walks along. */
        trust: { sit: 0.13, hum: 0.045, hand: 0.1, scare: 0.03, friend: 0.72 },
        /** Seconds before another hum, hand or fright counts again. */
        rest: { hum: 7, hand: 14, scare: 12 },
        /** How calm someone has to be for it to come, from how far, and how close: when it does not know you, and when it does. */
        calm: 0.42,
        within: 26,
        distance: [8, 1.8],
        /** Within these distances it hides from haste, notices a hum, comes to a friend who hums, and to one with a lamp in the dark. */
        hides: 9,
        hears: 26,
        comes: 70,
        lamp: 15,
        /** Walking along: how near it stays, and when it has lost sight of you. */
        beside: [2.1, 3.9],
        lost: 46,
        /** How far it strays from the bold grazer. */
        stray: 6.5,
        /** Seconds between games. */
        playEvery: [35, 80],
        /** Seconds of walking together until it wants to show you something, how far away that may be, and how far ahead it goes. */
        showEvery: [70, 130],
        showWithin: 130,
        ahead: 8,
        /**
         * Something hidden: a friend has to be this close before it begins to scrape, and it waits so long for them. Seconds that
         * it scrapes, how far it swings its head meanwhile, in body units, and how often per second. Somewhere hidden seems so
         * much closer to it than a place that everybody can find.
         */
        show: { near: 5.2, waits: 40, scrapes: 4.4, swing: 0.3, pace: 1.1, closer: 0.65 },
        /**
         * It grows up while you are away: by `visit` for every visit that begins at least `apart` hours after the last one, and by
         * `find` for everything that it has shown you, up to 1. Then it is `size` large, and its head is no longer so big.
         */
        grow: { visit: 0.12, find: 0.09, apart: 1, size: 0.64, head: 1.08 },
        /**
         * After that it goes on growing, by `dawn` for every morning that it has seen since you became friends, up to 1 more. Then it
         * is a grown grazer of this `size`. It takes so many `seconds` over each step, so nobody sees it happen. In between it is
         * lanky: `slim` is the width of its trunk as a small child, half grown, and grown up.
         */
        older: { dawn: 0.15, size: 0.8, head: 1, slim: [1, 0.9, 0.97] as [number, number, number], seconds: 160 },
        /** What it does differently once it is grown up: how far it strays, how far away the places are that it shows, how far ahead it goes, how much rarer its games are, and how near it stays to a friend. */
        adult: { stray: 13, within: 240, ahead: 10.5, plays: 3, near: 2.75, beside: [2.75, 4.6] as [number, number] },
        /**
         * The little one, which comes out of the great bud. How large it is and how much moss it has, at first, after `dawns[0]` mornings,
         * and after `dawns[1]`; then it stays a child. It turns to someone who sits or stands still within `sees` metres for `after`
         * seconds, as long as its big companion is within `trusts`.
         */
        little: { size: [0.37, 0.5, 0.64], head: [1.34, 1.2, 1.08], moss: [0, 0.12, 0.8], dawns: [3, 14] as [number, number], sees: 12, after: 3, trusts: 17, run: 3.6 },
        /**
         * At night it sleeps between the grown ones. It gets up for a friend who has been sitting this close for so many seconds,
         * and falls asleep beside them after a while. A friend who stands for so many seconds, this close to its bed, brings it back there. `vigil`: the same distance for the night around the great bud.
         */
        night: { near: 7.5, sits: 5, dozes: 11, stands: 6, bed: 14, vigil: 45 },
        /** Share of its back that is green at first, and when it has grown up. */
        moss: [0.12, 1] as [number, number],
        /** Seeds that it carries in its moss: how many, in how many minutes one opens, and how wide its flower is, in body units. */
        flowers: { most: 5, minutes: 3, wide: 0.24 },
      },
    },
    /** What the hour, the rain and distant thunder do to the grazers and the mist-striders. Lengths of bodies are for an animal of size 1. */
    daily: {
      /** The grazers set out for the place where they sleep at the first hour, and begin to wake at the second. */
      night: [19.7, 5.1],
      /** Seconds until the bold one follows the young one out of the nest, and the other one follows her. */
      wakes: [8, 11],
      /** After waking they go to drink, but no later than this hour. */
      drinkUntil: 10.4,
      /** Metres per second on their way there, and when it rains. */
      walk: 0.62, hurry: 0.82,
      /** They lie or stand side by side under a tree, with the young one between them. */
      nest: {
        /** How far they go for it in the evening, and when it rains, in metres. */
        reach: 62, shelter: 32,
        /** Metres from the young one to the bold one on its left and to the other one on its right, and how much further ahead those two and the young one lie. */
        beside: [1.27, 1.16], ahead: [0, 0.3, 0.25],
        /** Straight ways in from behind and out to the front, in metres. */
        behind: 3.2, front: 3.4,
        /** Ground may rise and fall this much below all of them, in metres. Trunks and boulders keep this far away. */
        even: 0.34, room: 0.2,
        /** How much more they like a green place than bare ground. */
        green: 0.9,
        /** Trees that the player has planted are as good as others that are so many metres closer, and so is the tree where they always sleep. */
        own: 40, same: 30,
        /** Metres between two flanks. */
        gap: 0.25,
      },
      /** How far a body sinks to lie, how long it takes to lie down and to get up, how far the front goes first (radians), and how far the forelegs stretch out. */
      lie: { low: 0.74, down: 3.8, up: 3, kneel: 0.17, forelegs: 0.46 },
      /** Asleep: how far the head turns towards the young one (radians), breaths per second, and seconds between two small movements. */
      sleep: { turn: 0.36, breath: 0.12, stirs: [14, 34] },
      /** Someone who walks past a sleeping one, closer and faster than this, makes it lift its head. */
      wary: { within: 5.5, speed: 1.1 },
      /** How hard it has to rain until they look for shelter, and until they leave it. */
      rain: [0.35, 0.1],
      /** They shake themselves dry: seconds, radians and times per second. */
      shake: { seconds: 1.7, roll: 0.1, pace: 3.6 },
      /** At the water: how often the head goes down, how many seconds the lips stay there, and the distance between two who drink. Whoever is with a visitor goes on to the water after `greets` seconds. The young one comes along from within `child` metres. */
      drink: { times: [3, 5], sips: [3.4, 5.6], apart: [3.7, 8], reach: 55, greets: 16, child: 24 },
      /** They look up at anyone large who flies within so many metres of them, for so many seconds, and not again for a while. `thunder`: seconds before they lift their heads for the next one. */
      heed: { within: 58, seconds: 4.5, rests: 80, thunder: 24 },
      /**
       * The mist-striders sleep between these `hours`, in water of this `depth` in metres, and sing when they wake. One leg is drawn up `high`
       * (body lengths), and another one after so many seconds.
       */
      striders: { hours: [20.9, 5.3], depth: [0.05, 0.42], high: 0.52, changes: [40, 75] },
    },
    moths: {
      flocks: 6,
      /** Wingspan in metres, top speed in m/s, and full wing beats per second. */
      span: 0.46,
      speed: 1.9,
      beat: 2.6,
      /** They notice each other within `sight`, and keep `space` between them. */
      sight: 3,
      space: 0.65,
      /** Seconds a flock stays in one place. */
      stay: [26, 55],
      /** Share of the moths that come to look at someone who sits still. */
      curious: 0.3,
      /** How much a lamp in the dark draws them, compared with somebody who has been still for long. */
      lamp: 0.85,
      /** Now and then one of them sits down on the nose of a sleeping grazer: from how far it comes, how many seconds it stays, and how many pass until the next one. */
      visits: { within: 36, stays: [13, 24], every: [30, 65] },
      farthest: 75,
      /** Their own light at night. */
      nightGlow: 0.13,
      amber: '#ff9a1f',
      coral: '#ff4a35',
      teal: '#0fb5a0',
      blue: '#2a5cff',
      violet: '#9a3df0',
      pearl: '#ffe9c4',
    },
    fish: {
      /** How many live in each pool at first, and how many fit in it. */
      living: { main: 9, upper: 3, mirror: 3, step1: 1, step2: 1, step3: 1, lower: 5, basin: 3, eye: 8, west: 3, bay: 7, tarn: 4, mere: 3 } as Record<string, number>,
      most: { main: 11, upper: 4, mirror: 4, step1: 2, step2: 2, step3: 2, lower: 5, basin: 4, eye: 9, west: 4, bay: 8, tarn: 5, mere: 4 } as Record<string, number>,
      length: [0.72, 1.35],
      speed: 0.36,
      /** How far the swimming wave turns from head to tail, in radians. */
      wave: 8,
      /** Seconds between leaps, how high they rise above the water, and how close the player must be. */
      leaps: { wait: [5, 13], height: [0.55, 0.95], within: 42 },
      farthest: 60,
      lift: 2,
      nightGlow: 0.5,
      coral: '#ff5a3c',
      teal: '#12a7a0',
      violet: '#8f68dc',
      amber: '#ffa838',
      pearl: '#fff0da',
    },
    /** Tall waders of the fen. */
    striders: {
      home: { x: -14, z: -138, radius: 50 },
      size: [1.06, 1, 0.82],
      /** Room around the body in metres, steepest ground, and deepest water they walk into. */
      needs: { girth: 0.95, slope: 0.6, depth: 0.88 },
      gait: { turnRate: 0.42, stride: [0.62, 0.95], change: 0.4 },
      walkSpeed: 0.52,
      leaveSpeed: 1.05,
      stayWithin: 16,
      /** They come to see a player this calm, from this far away, and stop at the first distance, or at the second for someone they trust. */
      visitCalm: 0.5,
      visitWithin: 34,
      visitDistance: [4.4, 2.5],
      lookWithin: 17,
      shyWithin: 10,
      /** Seconds from one song to the next, and how far away they hear someone who hums. */
      callEvery: [38, 70],
      hears: 38,
      lod: [13, 38],
      voice: { call: 0.065, drip: 0.05 },
      nightGlow: 0.85,
      back: '#1f6a58',
      dusk: '#123c3a',
      pearl: '#efe2c8',
      plume: '#3f8f4c',
      plumeTip: '#d6cf7a',
      leg: '#25403f',
      coral: '#ff6f4e',
      amber: '#ffb347',
      glow: '#7dffd2',
    },
    /** Snails with shells of glowing glass. */
    snails: {
      home: { x: -14, z: -138, radius: 50 },
      count: 16,
      /** How many of them climb trees, and how high they go, in metres. */
      climbers: 5,
      climb: [0.45, 1.7],
      size: [0.25, 0.45],
      needs: { girth: 0.3, slope: 0.8, depth: 0.015 },
      /** Metres per second. */
      speed: 0.02,
      /** They draw in when someone hurries past within `shyWithin`, or puts a foot down closer than `tooClose`. Then seconds until they peek out. */
      shyWithin: 2.8,
      tooClose: 0.34,
      hideSeconds: [3.2, 6.5],
      /** While it is wet they rest less, creep faster and are less shy, and up to `count` of them come out wherever the visitor walks: from this wetness on, at `near` to `far` metres. Further than `hidden` nobody sees one come, nor behind their back (a cosine). */
      rain: { livelier: 1.7, count: 6, from: 0.22, near: 3, far: 12, hidden: 24, behind: 0.15 },
      /** Light they leave on the ground: size in metres and strength. */
      trail: { radius: 0.24, strength: 0.42 },
      lod: 11,
      farthest: 55,
      nightGlow: 1.15,
      voice: { chime: 0.045 },
      amber: '#ffab3d',
      coral: '#ff6b52',
      teal: '#1fc7a6',
      pearl: '#ffe8c6',
      skin: '#8fa58c',
      skinDark: '#3f5a52',
    },
    /** Gliders over the heath. */
    rays: {
      home: { x: 130, z: 10, radius: 42 },
      count: 8,
      span: [2.2, 3.4],
      /** Lowest and highest flight in metres, counted from the ground in the middle of their home, and least room to the ground and to crowns below. */
      height: [3.5, 15.5],
      clearance: 2.2,
      /** Metres around a crown that is too high for them, in which they turn aside. */
      around: 9,
      /** They also fly out this far over the land beyond the edge, in the direction `towards`. */
      beyond: { x: -1, z: 0, metres: 25 },
      /** Metres per second while gliding, and passing by a player. Then the fastest turn in radians per second. */
      speed: 3.5,
      passSpeed: 2.5,
      turnRate: 0.6,
      /** Full wing beats per second. */
      beat: 0.42,
      /** Seconds from one low pass to the next, how calm the player must be, and how close they come: metres aside, and above the eyes. */
      passEvery: [38, 75],
      passCalm: 0.3,
      passBy: { aside: 1.9, above: 0.55 },
      callEvery: [22, 46],
      hears: 60,
      lod: 13,
      farthest: 190,
      voice: { call: 0.13, wings: 0.06 },
      nightGlow: 0.9,
      top: '#0f5f56',
      leaf: '#3fae6a',
      belly: '#f3e6cf',
      amber: '#ffb54a',
      coral: '#ff7657',
      glow: '#86ffe0',
    },
    /** Round feathery hoppers of the heath, who let the wind carry them. */
    /** White birds over the sea of clouds. */
    cloudwings: {
      /** How large they are: a span of 3.2 metres at 1. */
      size: [1, 1.2],
      /** The round that each of them flies over the clouds: its middle (x and z), radius and height in metres. */
      orbits: [[212, 2, 17, 34], [219, 22, 22, 39.5], [214, -16, 20, 30.5], [226, 6, 19, 43], [220, 40, 18, 35.5]] as [number, number, number, number][],
      /** Metres per second, and beats per second. */
      speed: 5, beat: 0.62,
      /**
       * Where they land: between which z and every how many metres, how far from the edge, how much room they need, and how far out their last glide
       * begins. `away`: how close to somebody and how far from them that is at most.
       */
      perch: { from: -16, to: 44, step: 0.5, back: 2.2, room: 1.5, gate: 15, away: [4.2, 17] as [number, number] },
      /** One comes to somebody who is this calm (0..1) within `reach` metres of the edge for `after` seconds, stays for so many seconds, and none comes again before `pause` is over. After all the rocks have sung, it takes much less, for `invited` seconds. */
      calm: 0.55, reach: 15, after: 9, stays: [55, 95], pause: 70, invited: 60,
      /** It flies off from someone who hurries past this close, or walks up closer than `tooClose`. It comes as close as `nearest` by itself, in leaps of `hop` metres. */
      shy: 9, tooClose: 1.5, nearest: 2, hop: 1.7,
      /** How far away one that stands there hears a voice, and those in the air. Seconds between two calls. */
      hears: 22, calling: 75, calls: [18, 40],
      lod: 26, farthest: 240, nightGlow: 0.75,
      colours: { white: '#e4e9f0', shade: '#a9b6cc', rose: '#f2a9cd', violet: '#a99be8', beak: '#f0a074', legs: '#a98f9c', glow: '#bfe9ff' },
    },
    bloomtail: {
      /** From nose to tail, in metres. */
      size: 0.46,
      needs: { girth: 0.2, slope: 0.7, depth: 0.01 },
      /** Metres per second: on the way to the next plant, and when it runs. */
      speed: [0.55, 2.3],
      /** It runs from someone who hurries past this close, or puts a foot down closer than `tooClose`, and stays hidden for so many seconds. */
      shyWithin: 5,
      tooClose: 0.6,
      hideSeconds: [6, 11],
      /** How far its tail swings while the garden plays, in radians. */
      sways: 0.3,
      /** It comes to a player this calm, before it has a nest and after, from this far away, and sits down this close: after and before. */
      visitCalm: [0.55, 0.35],
      visitWithin: 12,
      visitDistance: [0.95, 1.9],
      /** How far from a plant it sits up to smell it. */
      beside: 0.42,
      hears: 18,
      /** Seconds until it has a seed for a friend, the first time and after that, and how long the seed waits for a hand. */
      gift: { first: 12, every: 240, waits: 90 },
      lod: 7,
      farthest: 60,
      voice: { trill: 0.045, purr: 0.1, rustle: 0.045 },
      nightGlow: 0.42,
      leaf: '#79b56a',
      moss: '#2f7a5c',
      cream: '#f3ead0',
      rose: '#ff7f78',
      pale: '#ffe9dc',
      gold: '#ffbe55',
      glow: '#9dffd6',
    },
    tumblers: {
      home: { x: 130, z: 10, radius: 40 },
      count: 14,
      /** Width of the rolled-up ball in metres. */
      size: [0.3, 0.45],
      needs: { girth: 0.35, slope: 0.62, depth: 0.01 },
      hop: { length: 0.62, height: 0.2, seconds: 0.42 },
      /** A gust this strong makes them curl up. Then how hard it pushes, and how fast they may roll. */
      gust: 0.42,
      push: 3.1,
      rollSpeed: 2.6,
      shyWithin: 5.5,
      /** They come to a player this calm, the bold ones first, from this far away, and sit down around them this close. */
      visitCalm: [0.32, 0.8],
      visitWithin: 24,
      visitDistance: [0.95, 2.3],
      hears: 26,
      lod: 9,
      farthest: 85,
      voice: { chirp: 0.05, purr: 0.12, rustle: 0.05 },
      nightGlow: 0.7,
      cream: '#f4e6cb',
      sage: '#7fae7c',
      teal: '#2c8f83',
      amber: '#ffb257',
      coral: '#ff7d5c',
      glow: '#8dffd0',
    },
    /** Small animals that live only in the crown of the great fan tree. They sail from branch to branch, and beside people who fly. */
    sailkins: {
      count: 7,
      /** Metres from paw to paw, metres per second between two branches, and how much faster than people they can be. */
      size: [0.95, 1.2], speed: 4.6, catchUp: 5,
      /** Where they sit: metres up along the way, and degrees around the landing. */
      perches: [6.2, 8.2, 10.6, 12.4, 14.2, 15.6, 18.2, 19.6, 21, 22.4], ledge: [-62, 112, 212, 252], from: 5,
      /** Seconds that they stay on one branch. They make room for somebody who hurries by this close. */
      stays: [14, 46], room: 1.5,
      /** They join those who fly by: this many of them, from this far away, if there is so much air below. Then they stay for so many seconds, not further away from the tree than this. */
      joins: { most: 3, within: 46, room: 5, seconds: [26, 48], leash: 135 },
      /** Their places beside somebody who flies: to the right, up and ahead. */
      slots: [[2.1, -0.4, 4.1], [-2.5, 0.05, 5], [0.8, 0.65, 7]], /** Never closer to the eyes than this. */ apart: 2.3,
      /** One of them flies out to the seed of a parasol leaf and circles above it: how wide, how high, how fast, and for how many seconds. */
      scouts: { radius: 3.4, high: 3.2, speed: 4.4, seconds: 11 },
      hears: 24, lod: 11, farthest: 105,
      voice: { trill: 0.045, wings: 0.05 },
      nightGlow: 0.75,
      leaf: '#79c95c', deep: '#1f7a4a', rim: '#ffcf6e', fur: '#f1e3c4', back: '#3d8f72', glow: '#8dffcf',
    },
    /** Three young sailkins in a nest on a floating rock, and the one that looks after them. */
    nestlings: {
      size: [0.48, 0.58], nurse: 1.08,
      /** They come out to somebody this close who is at least so calm for so many seconds, and sit down so far in front of them. */
      comes: 4.4, calm: 0.42, after: 3.2, beside: 1.05,
      /** From how far away they look at people, and seconds from one leap or stretch to the next. */
      sees: 11, every: [4, 13],
      /** How the older one circles around the rock: metres from the nest, above it, metres per second, and seconds to come down. */
      circle: { r: 8.5, up: 3.2, speed: 3.6, lands: 3.4 },
    },
    /** Animals that come for one season only, and stay away for the rest of the year. */
    migrants: {
      /** The time of buds. `pool`: where they dance. `above`, `wide` and `high`: where their loops are, in metres. `follow`: how far away from it they go with somebody. `comes`: seconds to arrive or leave. */
      whirlets: {
        pool: 'main', count: 14, size: 0.46, above: 1.1, wide: 6.4, high: 2.3, pace: 0.42, speed: 4.4, follow: 21, hears: 30, gathers: 11, apart: 1.7, comes: 9, lod: 11, farthest: 90,
        colours: { down: '#fff4ee', back: '#f59ac0', wing: '#ffd3e6', edge: '#8fe0b0', ribbon: '#ff9fcb', tip: '#b9f7c8', glow: '#ff9ed2' },
      },
      /** The time of deep green. `homes`: around which places, and how many at each. `roams`: how far their flowers are from there. `stays`: seconds at a flower. `before`: metres between them and a face. */
      thrums: {
        homes: [[-15, 50], [25, 54], [8, -19], [-2, 24]] as [number, number][], each: 2, size: 0.5, roams: 16, speed: 1.7, stays: [5, 11], curious: 8, before: 1.25, hears: 26, comes: 9, lod: 10, farthest: 80,
        colours: { cream: '#fff0cf', band: '#3f9f74', dark: '#2b4a5c', wing: '#cfeee6', vein: '#7fd6c0', leg: '#3a3f4c', glow: '#ffd98a' },
      },
      /** The time of seeds. `colonies`: where they live, `wide`: metres around it, `apart`: from one to the next. `gives`: seconds until a colony gives another seed. `fears`: metres from which they notice somebody who runs. */
      keepers: {
        colonies: [[8, 51.5], [12.5, -6.5], [-48.5, 46]] as [number, number][], each: 6, wide: 1.7, apart: 0.42, size: 0.68, sway: 0.2, fears: 15, fast: 2.6, hides: 5, sees: 11, hears: 20, gives: 45, catches: [5, 16], lod: 9, farthest: 60,
        colours: { skin: '#a9d08a', belly: '#fff2d6', stripe: '#8a5fa8', crest: '#ffb873', tip: '#ff7fae', mound: '#4f8a3c', glow: '#ffc46a' },
      },
      /** Nights in the time of frost. `home`: where it flies while nobody is on the land. `wide`: metres of its circle, `above`: over the crowns. `stands`: height of its body over the ground. `waits`: seconds of stillness until it comes by itself. */
      frostwing: {
        home: [6, 30] as [number, number], size: 1.3, wide: 15, above: 2.4, speed: 3.3, stands: 0.13, hears: 46, waits: 7, again: 50, stays: 45, breath: 0.95, comes: 10, near: 14, farthest: 170,
        colours: { down: '#eef6ff', body: '#c9d8ee', wing: '#a9c9ea', deep: '#4b6fae', vein: '#e9fbff', eye: '#7fe6ff', glow: '#a5e8ff' },
      },
    },
    /** Round, downy ones that sit in a row on their bough. They sleep by day. */
    noddlings: {
      size: 0.39,
      /** Whoever comes as close as `near` is looked at with one eye. They answer a hum from as far away as `hears`: one after the other, so many seconds apart. */
      near: 3.4, hears: 16, every: 0.36,
      /** Seconds that they stay awake after that, and seconds from one of their own songs at night to the next. */
      awake: [5, 9], songs: [38, 80],
      lod: 8, farthest: 55,
      voice: { note: 0.075, purr: 0.1 },
      nightGlow: 0.6,
      down: '#dfe9cf', cap: '#4f9f86', wing: '#2f8a6d', blush: '#ffab86', amber: '#ffbf62', glow: '#a8ffd9',
    },
    look: {
      hide: '#8d7480',
      hideDark: '#5f4d5c',
      belly: '#cfae9b',
      /** Metres covered by one repeat of the scans, and how deep they look. */
      hideTile: 0.85,
      mossTile: 0.8,
      relief: 0.55,
      iris: '#8a4a1c',
      /** Pores along the neck that light up with the voice. */
      pore: '#ffc37a',
      poreGlow: 2.4,
      fanInner: '#8f5f6c',
      fanRim: '#e88b62',
    },
  },

  light: {
    /** 'aces' has more contrast and colour, 'agx' is softer. */
    toneMapping: 'aces' as 'aces' | 'agx',
    /** Strength of the HDR environment baked from the sky. */
    environment: 2.2,
    /** Colour of sunlit rock, used as bounce light from below. */
    bounce: '#6d7a55',
    bounceStrength: 0.85,
    /** Per cascade, near to far. Far cascades use simpler meshes and need more slack. */
    shadowNormalBias: [0.05, 0.12, 0.3],
    shadowBias: -0.0003,
    shadowRadius: 1.6,
  },

  haze: {
    /** General air: density at y = 0, and the height over which it thins out. */
    air: { density: 0.0021, falloff: 60 },
    /** Mist lying in the canyon below the rim. */
    mist: { density: 0.035, level: -36, falloff: 8 },
    /** Beyond the edge of the Windmoor lies more air, from this x on and in full from that one: how much more, and how cool it is. */
    east: { from: 192, to: 300, more: 1.9, cool: 0.5 },
    /** Mist never hides more than this share of the view. */
    maxOpacity: 0.985,
    /**
     * The valley of the Lowfen: from which z to which z it begins. More air lies there, which sets the towers apart in layers, and it is
     * cool in every light: `tint` keeps the brightness of the air and gives it this colour, by `own` far from the sun and by `towards`
     * close to it. The mist above the lake takes `mist` of it and is `thin`, so that the lake can mirror the towers. Sunbeams are
     * `beams` as strong as elsewhere, and all that air lights up the shade by `fill`.
     */
    valley: { from: -68, to: -98, density: 0.0044, level: -14, falloff: 30, tint: [0.54, 1.07, 1.38] as [number, number, number], own: 0.82, towards: 0.3, mist: 0.8, thin: 0.36, beams: 1.45, fill: 0.7 },
  },

  water: {
    /** Light lost per metre of water, for red, green and blue. Red goes first, which makes the depths teal. */
    absorption: [1.75, 0.5, 0.56] as [number, number, number],
    /** Milky minerals that scatter sunlight back out of the water. */
    milk: '#4fc4b4',
    milkiness: 0.34,
    /** Strength of the small wind ripples, and of the rings made by falls, feet and, later, fish and rain. */
    ripples: 0.05,
    rings: 0.075,
    roughness: 0.09,
    refraction: 0.55,
    /** Average colour of the bed. Only Low uses it, where the water can't see the picture behind it. */
    bed: '#b39b7a',
    /** Share of light mirrored when looking straight down, and how fast it grows toward the horizon (real water: 0.02 and 5). */
    mirror: { least: 0.05, falloff: 3.7 },
    /** The lake of the Lowfen lies still: how much of the ripples it has, and its own mirror. */
    lake: { ripples: 0.42, mirror: { least: 0.09, falloff: 2.5 },
      /** What it mirrors where the true mirror image doesn't reach, and everywhere at the lower levels: how high the rocks stand (as the sine of the angle), their share, colour and haze. */
      shores: { turns: 0.33, moves: 420, /** Between these values of the noise, rocks rise from nothing to their full height. */ gaps: [0.4, 0.58], least: -0.1, high: 0.62, rough: 0.16, soft: 0.085, share: 0.92, colour: '#2f5a45', haze: 0.45, air: 0.62 } },
    caustics: 0.75,
    foam: '#fff3e2',
    /** Reflections are drawn once per frame for the nearest pool in view. */
    reflection: { within: 70, fadeSeconds: 0.5, /** Up to which distance small plants and trees show up in it, and the share of that while draw calls run short. */ plants: 34, trees: 110, lean: 0.45, /** The fen mirrors a round patch ahead of the camera, while that is no higher above the water than `below`. */ fen: { ahead: 44, radius: 64, below: 12 } },
    /** Pools hold you up at this depth, so the view always stays above water. */
    wadeDepth: 0.85,
    /** Share of the walking speed that is left when wading at full depth. */
    wadeSpeed: 0.55,
    /** [bake:water] Falls look calmer in slightly weaker gravity. */
    fall: { gravity: 6.4, colour: '#eef8f2', /** Where it bends over the lip. */ clear: '#7ccbb9', drops: 90 },
    /** Drops thrown up by one splash. */
    burstDrops: 26,
    mist: {
      /** [bake:water] Resolution of the map that tells mist where to run. */
      mapSize: 448,
      /** Density of the ground mist and of the spray below falls, per metre. */
      density: 0.075,
      spray: 0.16,
      /** How fast mist drifts down the canyon, in metres per second. */
      drift: 0.55,
      /** Strength of the light shafts between trees, and how far mist and shafts reach. */
      shafts: 0.0095,
      reach: 95,
    },
  },

  post: {
    /** Darkening in corners and under leaves. `radius` in metres. */
    occlusion: { strength: 0.85, radius: 0.55 },
    bloom: { strength: 0.22, radius: 0.55, threshold: 1.1 },
    /** Focus follows what you look at. `near` and `far` are blur strengths, 0 to 1. */
    focus: { near: 0.8, far: 0.35, seconds: 0.55, range: 0.65 },
  },

  ground: {
    /** Snow on the mountains beyond the clouds: from this x on, and between these heights, in metres. */
    snow: { from: 330, heights: [74, 112] as [number, number], colour: '#e9f1f7' },
    /** Metres covered by one texture repeat. */
    scale: { soil: 2.4, moss: 2.8, gravel: 2.6, rock: 3.2, cliff: 5.8, bark: 1.15 },
    /** Rock switches to a scan enlarged this much with distance, which hides the repeats. */
    cliffFarScale: 5.3,
    farScale: 4.7,
    /** Near-field blending of the existing scans. No extra texture samples or geometry. */
    detail: { blendWindow: 0.16, nearWindow: 0.095, edgeCurve: 0.55, contactDark: 0.06, contactAo: 0.13, wetDry: 0.90, wetRecess: 1.16, recessAo: 1.3, recessContact: 0.45 },
    /** Natural rock weathering: bounded, close-range and based on existing packed scans. */
    rockDetail: { colourRetention: 0.18, mineralShare: 0.24, mineralTint: [1.12, 0.95, 0.78] as [number, number, number], lichenShare: 0.22, recessDark: 0.15, reliefBoost: 0.28, mossReliefReduction: 0.3, wetDry: 0.92, wetRecess: 1.18 },
    normalStrength: { ground: 1.0, cliff: 1.15 },
    mossDeep: '#175c3a',
    mossFresh: '#54852f',
    /** Moss and grass in the Lowfen and on the Windmoor. */
    regions: { fenDeep: '#115848', fenFresh: '#3f8a4a', moorDeep: '#2c7443', moorFresh: '#6aa84f' },
    /** How much of the open ground moss and grass cover, 0 to about 0.3. */
    mossCover: 0.29,
    /** Beyond the first grass the ground looks like a meadow: at which distances this begins and is complete, how much of it shows, and its colour. */
    meadow: { from: [7, 26], share: 0.6, bright: 1.1, tint: '#fff0c8', /** How much of the drifts of flowers shows on the moor, far away. */ flowers: 0.6 },
    /** How much moss and grass shine. With 1, a low sun would lay a brown glare over them. Rain gives the shine back, and so does the night. */
    mossShine: 0.12,
    /** How much moss, grass and clover keep their green in the warm light of morning and evening: 0 as in nature, 1 as at noon. */
    evergreen: 0.74,
    /** Moss that clings to the cliffs, 0 for bare stone. */
    cliffMoss: 0.85,
    soilTint: '#968f7c',
    gravelTint: '#b5b2a2',
    cliffStone: '#9c9a8c',
    cliffCream: '#d3d2c0',
    cliffUmber: '#585f5a',
    /** The stone of the valley, blue-grey and softer than up here, and how much more moss grows on it. */
    valley: { stone: '#7f918f', cream: '#aabdb6', umber: '#43555a', moss: 0.075 },
    /** Floating rocks: the roots between them, and how dark it is between the leaves of their bushes. */
    rootWood: '#6d6a50',
    /** Moss on roots aloft that glows faintly at night, so that the way up can be found. */
    rootGlow: 0.55,
    rootGlowColour: '#5dffc4',
    bushShade: 0.2,
    /** How much brighter the moss on top of them is than that on the ground of the canyon, where grass grows over it. */
    crest: 1.7,
    mineral: '#fff0d6',
    /** Green light that reaches the ground through leaves. */
    leafLight: 0.8,
    leafLightColour: '#cfee8c',
    /** 0 = dry. The weather drives this while playing. */
    wetness: 0,
  },

  /** `islands`: as many times the size of a floating rock. `islandLeaves`: share of its leaves kept at the middle level. */
  lod: { terrain: [8.5, 43], rocks: [14, 38], rockCull: 150, islands: [24, 48], islandLeaves: 0.5, stones: 34 },

  quality: {
    default: 'medium' as QualityName,
    presets: {
      /** For phones: a small screen forgives simpler plants, and a warm phone forgives nothing. */
      light: { cloudLayers: 2, maxPixels: 1100 * 510, msaa: false, shadowMapSize: 1024, shadowCascades: 2, shadowDistance: 46, skipMips: 1, anisotropy: 2, lodScale: 0.42, refraction: false, reflection: 0, occlusionSamples: 4, mistSteps: 5, focusBlur: false, bloomScale: 0.25, moths: 36, rainDrops: 360, triangles: 420_000, plainLand: true, leaves: 0.5, skyLight: 64, carving: 256, leafPaint: 512 },
      low: { cloudLayers: 3, maxPixels: 1280 * 720, msaa: false, shadowMapSize: 1024, shadowCascades: 2, shadowDistance: 80, skipMips: 1, anisotropy: 2, lodScale: 0.7, refraction: false, reflection: 0, occlusionSamples: 5, mistSteps: 7, focusBlur: false, bloomScale: 0.25, moths: 56, rainDrops: 600, triangles: 1_500_000, plainLand: false, leaves: 1, skyLight: 128, carving: 256, leafPaint: 512 },
      medium: { cloudLayers: 5, maxPixels: 1920 * 1080, msaa: true, shadowMapSize: 2048, shadowCascades: 3, shadowDistance: 118, skipMips: 0, anisotropy: 4, lodScale: 0.8, refraction: true, reflection: 0.4, occlusionSamples: 8, mistSteps: 9, focusBlur: true, bloomScale: 0.25, moths: 96, rainDrops: 1400, triangles: 1_500_000, plainLand: false, leaves: 1, skyLight: 256, carving: 512, leafPaint: 1024 },
      high: { cloudLayers: 8, maxPixels: 2560 * 1440, msaa: true, shadowMapSize: 3072, shadowCascades: 3, shadowDistance: 190, skipMips: 0, anisotropy: 8, lodScale: 1.5, refraction: true, reflection: 0.55, occlusionSamples: 14, mistSteps: 20, focusBlur: true, bloomScale: 0.5, moths: 160, rainDrops: 2600, triangles: Infinity, plainLand: false, leaves: 1, skyLight: 256, carving: 512, leafPaint: 1024 },
    } satisfies Record<QualityName, QualityPreset>,
  },

  /** Keeps the visible triangles of a frame below the limit of the preset, shadows and mirror images not counted: plants simplify a little sooner from `above` this share on, up to `most` times, and recover below the other. Looked at every so many seconds.
   * `calls`: with more draw calls than this, planted ones leave out distant shadows and mirror images of their own, small plants are not mirrored, and far trees keep to one level, until there are `spare` fewer. That has to be more than all of it saves, or it would go on and off. */
  thrift: { every: 0.2, above: 0.975, below: 0.92, pace: 0.4, back: 0.03, most: 1.6, calls: 284, spare: 40 },

  dynamicResolution: {
    enabled: true,
    targetFps: 60,
    minScale: 0.6,
    step: 0.1,
    /** Seconds between changes. */
    cooldown: 1.5,
    /** After this many smooth seconds, try a sharper picture. The wait doubles each time that fails. */
    retrySeconds: 10,
    /** The smallest picture has to make frames this many times as fast. If not, pixels are not what holds them up: it goes back, and leaves it at that for so many seconds, longer each time. */
    helps: 1.1,
    restSeconds: 60,
  },

  hud: { refreshSeconds: 0.5 },

  startup: { /** Seconds to wait for the browser's graphics before telling the player. */ graphicsPatience: 5 },

  /** Viewpoints measured by ?bench. */
  bench: {
    secondsPerView: 2,
    views: [
      { name: 'arrival', x: 1, z: 39.5, yawDeg: 9, pitchDeg: -5 },
      { name: 'hero-clearing', x: 4, z: 28, yawDeg: -20, pitchDeg: 12 },
      { name: 'under-the-crown', x: 13, z: 21, yawDeg: 60, pitchDeg: 38 },
      { name: 'main-pool', x: -4, z: -12, yawDeg: 78, pitchDeg: -5 },
      { name: 'looking-back', x: 8, z: -52, yawDeg: 172, pitchDeg: 6 },
      { name: 'rim', x: -2, z: -57, yawDeg: 14, pitchDeg: -12 },
      { name: 'left-wall', x: -48, z: 10, yawDeg: 70, pitchDeg: 14 },
      { name: 'across', x: -52, z: -20, yawDeg: -100, pitchDeg: 2 },
      { name: 'ground', x: 24, z: 14, yawDeg: 140, pitchDeg: -42 },
      { name: 'fen', x: 18, z: -92, yawDeg: 24, pitchDeg: -3 },
      { name: 'elder', x: 6, z: -122, yawDeg: 52, pitchDeg: 10 },
      { name: 'fen-looking-back', x: -30, z: -180, yawDeg: 192, pitchDeg: 5 },
      { name: 'bay', x: 92, z: -92, yawDeg: 178, pitchDeg: 12 },
      { name: 'windmoor', x: 93, z: 43.6, yawDeg: -37, pitchDeg: -2 },
      { name: 'moor-lake', x: 124, z: -1.8, yawDeg: 36, pitchDeg: 4 },
      { name: 'moor-edge', x: 171, z: 9.8, yawDeg: -92, pitchDeg: -5 },
      { name: 'moor-island', x: 204, z: 36, yawDeg: 75, pitchDeg: -6, aloft: true },
      { name: 'heath-edge', x: 100, z: -46, yawDeg: 30, pitchDeg: -10 },
      { name: 'root-bridge', x: -43.5, z: 24, yawDeg: -4, pitchDeg: 4, aloft: true },
      { name: 'garden', x: -41, z: -4, yawDeg: -28, pitchDeg: -8, aloft: true },
      { name: 'crown-rest', x: 12.68, z: 8.24, yawDeg: -17, pitchDeg: -6, aloft: true },
      { name: 'crown-top', x: 10.9, z: 16.4, yawDeg: 25, pitchDeg: -14, aloft: true },
      { name: 'rock-pool', x: -67.4, z: -100.4, yawDeg: -70, pitchDeg: -12, aloft: true },
      { name: 'rock-lily', x: -52.6, z: -162.2, yawDeg: -104, pitchDeg: -10, aloft: true },
      { name: 'rock-seat', x: 23.7, z: -160, yawDeg: 160, pitchDeg: -7, aloft: true },
      { name: 'deep-pond', x: -9.2, z: -147.8, yawDeg: 149, pitchDeg: -14 },
      { name: 'well-up', x: -15, y: -23, z: -135.5, yawDeg: 30, pitchDeg: 60 },
      { name: 'deep-hall', x: -7, y: -22, z: -108, yawDeg: 20, pitchDeg: -4 },
      { name: 'deep-gate', x: -4, y: -22.6, z: -113, yawDeg: 80, pitchDeg: -3 },
      { name: 'wide-blue', x: -24, y: -24, z: -110, yawDeg: 90, pitchDeg: -12 },
    ] as { name: string; x: number; /** Height of the eyes, for views in the water. */ y?: number; z: number; yawDeg: number; pitchDeg: number; aloft?: boolean }[],
  },
};
