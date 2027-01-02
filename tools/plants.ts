// Grows every plant in Vilaluna: skeletons, wood meshes and leaf lists. Used by bake-forest.ts.
//
// Trees are braids. Each strand is one continuous tube that starts as a root, twists up the trunk
// and ends as a limb, so sap can flow along its whole length. Leaves gather in flat, cloud-like
// pads, which space colonisation fills with twigs.

export type V3 = [number, number, number];
export type Rnd = () => number;

export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const len = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mix3 = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const bezier = (a: V3, b: V3, c: V3, d: V3, t: number): V3 => mix3(mix3(mix3(a, b, t), mix3(b, c, t), t), mix3(mix3(b, c, t), mix3(c, d, t), t), t);

/** One tube. `flow` is the distance from the root tip, `flex` how freely a point moves in the wind. */
export interface Strand { points: V3[]; radii: number[]; flow: number[]; flex: number[]; ao: number[]; phase: number; /** Its points lie close together already, see `fine` in WoodDetail. */ fine?: boolean; /** A hanging thread. */ hangs?: boolean }
/** `keep`: a leaf on thin wood that would look bare without it. Such leaves are the last to go where the game draws only a share of them. `hangs`: it grows on a hanging thread. */
export interface Leaf { at: V3; facing: V3; stem: V3; size: number; random: number; flex: number; phase: number; ao: number; keep?: boolean; hangs?: boolean }
export interface Plant { strands: Strand[]; leaves: Leaf[]; height: number; radius: number; trunk: number }
export interface Pad { c: V3; r: number; h: number }

export interface TreeSpec {
  strands: number;
  /** Where the braid opens into limbs. */
  fork: V3;
  /** Radius of the whole braid at chest height, and twist in radians over its length. */
  braid: number;
  twist: number;
  rootLength: number;
  rootRadius: number;
  pads: Pad[];
  leafSize: [number, number];
  leavesPerTip: number;
  attractorsPerSquareMetre: number;
  /** Weeping strands hanging from the pads. */
  hanging: number;
  /** How much longer they are than usual. */
  threads?: number;
  tipRadius: number;
  /** Where people walk through the crown. Twigs that reach in there are cut off, with all that grows on them. */
  clear?: (p: V3) => boolean;
  /** Branches that have been led by hand, besides those that grow by themselves, and leafy twigs on them. */
  led?: Strand[];
  sprays?: Spray[];
}

/** A twig with leaves all around it. `hangs`: a thread of small leaves hangs from its end, so many metres long. */
export interface Spray { from: V3; towards: V3; long: number; leaves: number; flow: number; phase: number; hangs: number }

interface Node { p: V3; parent: number; children: number; r: number; flow: number; flex: number; phase: number; pad: number }

export const growTree = (s: TreeSpec, rnd: Rnd, ground: (x: number, z: number) => number): Plant => {
  const strands: Strand[] = [], leaves: Leaf[] = [];
  const range = (a: number, b: number) => a + (b - a) * rnd();
  const H = s.fork[1], start = rnd() * Math.PI * 2;
  const wobble: [number, number] = [rnd() * 6, rnd() * 6];
  const axis = (h: number): V3 => {
    const t = clamp(h / H, 0, 1.2), e = t * t * (3 - 2 * Math.min(1, t));
    const bow = Math.sin(t * Math.PI) * s.braid * 0.7;
    return [s.fork[0] * e + bow * Math.cos(wobble[0]), h, s.fork[2] * e + bow * Math.sin(wobble[0])];
  };
  const braidAt = (h: number) => s.braid * (1 - 0.3 * clamp(h / H, 0, 1)) * (1 + 0.9 * Math.exp(-Math.max(0, h) / (s.braid * 1.1)));

  // Pads are shared out by direction, so limbs leave the braid on the side they grow toward.
  const order = s.pads.map((p, i) => ({ i, a: Math.atan2(p.c[2] - s.fork[2], p.c[0] - s.fork[0]) })).sort((a, b) => a.a - b.a);
  const nodes: Node[] = [];
  const covered = new Set<number>(); // nodes that a strand's own tube already runs through
  const limbEnds: number[] = [];

  for (let n = 0; n < s.strands; n++) {
    const angle = start + (n / s.strands) * Math.PI * 2 + range(-0.2, 0.2), phase = rnd();
    const rs = s.strands === 1 ? s.braid : s.braid * (s.strands > 4 ? 0.52 : 0.62) * range(0.86, 1.12);
    const points: V3[] = [], radii: number[] = [];

    // Root: from the tip, along the ground, up to the foot of the braid.
    const foot = add(axis(0), [Math.cos(angle) * braidAt(0) * 0.62, 0, Math.sin(angle) * braidAt(0) * 0.62]);
    const L = s.rootLength * range(0.65, 1.2), bend = range(-0.9, 0.9), K = 11;
    const root: V3[] = [];
    for (let k = 1; k <= K; k++) {
      const t = k / K, a = angle + bend * t * t + 0.28 * Math.sin(t * 7 + phase * 9);
      const x = foot[0] + Math.cos(a) * L * t, z = foot[2] + Math.sin(a) * L * t, r = rs * s.rootRadius * (1 - 0.82 * t) + 0.008;
      const lift = s.braid * 0.9 * (1 - t) ** 3;
      root.push([x, ground(x, z) + lift + r * (0.25 - 1.5 * t * t), z]);
      radii.push(r);
    }
    root.reverse().forEach((p) => points.push(p));
    radii.reverse();

    // Braid.
    const T = Math.max(6, Math.round(H / (s.braid * 0.7)));
    for (let k = 0; k <= T; k++) {
      const h = (k / T) * H, a = angle + s.twist * (h / H), R = braidAt(h) * (s.strands === 1 ? 0 : 0.62);
      const swell = 1 + 0.1 * Math.sin(h / (s.braid * 1.4) + phase * 20);
      points.push(add(axis(h), [Math.cos(a) * R, h === 0 ? s.braid * 0.35 : 0, Math.sin(a) * R]));
      radii.push(rs * (1 - 0.34 * (h / H)) * swell * (1 + 0.45 * Math.exp(-h / (s.braid * 0.9))));
    }

    // Limb, toward the pad on this side. Remaining pads get limbs that split off further along.
    const topAngle = angle + s.twist;
    let own = order[0], bestTurn = 9;
    for (const o of order) {
      const turn = Math.abs(Math.atan2(Math.sin(o.a - topAngle), Math.cos(o.a - topAngle)));
      if (limbEnds[o.i] === undefined && turn < bestTurn) { bestTurn = turn; own = o; }
    }
    if (bestTurn === 9) own = order[Math.floor(rnd() * order.length)];
    const pad = s.pads[own.i];
    const p0 = points[points.length - 1], up = norm(sub(p0, points[points.length - 2])), d = len(sub(pad.c, p0));
    const end = add(pad.c, [0, -pad.h * 0.55, 0]), out = norm([end[0] - p0[0], 0, end[2] - p0[2]]);
    const c1 = add(add(p0, up, d * 0.4), [0, d * 0.04, 0]), c2 = add(add(end, out, -d * 0.34), [0, -d * 0.12, 0]);
    const M = Math.max(9, Math.round(d / 0.5)), r0 = radii[radii.length - 1];
    let flow = 0;
    const flows = points.map((p, i) => (flow += i ? len(sub(p, points[i - 1])) : 0));
    let parent = -1;
    const firstLimb = points.length;
    for (let k = 1; k <= M; k++) {
      const t = k / M, w = 0.045 * d * Math.sin(t * Math.PI);
      const p = add(bezier(p0, c1, c2, end, t), [w * Math.sin(t * 4 + phase * 9), w * 0.6 * Math.sin(t * 3.4 + phase * 4), w * Math.cos(t * 3.7 + phase * 7)]);
      flow += len(sub(p, points[points.length - 1]));
      points.push(p);
      radii.push(r0 * mix(1, 0.34, t ** 0.8));
      flows.push(flow);
      nodes.push({ p, parent, children: 1, r: radii[radii.length - 1], flow, flex: 0.3 * t ** 1.6, phase: own.i / s.pads.length, pad: own.i });
      parent = nodes.length - 1;
      covered.add(parent);
    }
    limbEnds[own.i] ??= parent;
    const flex = points.map((_, i) => (i < firstLimb ? 0 : 0.3 * ((i - firstLimb + 1) / M) ** 1.6));
    const ao = points.map((p, i) => (i < firstLimb ? mix(0.55, 0.95, smooth(0, s.braid * 2.2, p[1] - ground(p[0], p[2]))) : 0.85));
    strands.push({ points, radii, flow: flows, flex, ao, phase: own.i / s.pads.length });
  }

  // Pads without a strand of their own get a limb from the nearest suitable limb.
  s.pads.forEach((pad, i) => {
    if (limbEnds[i] !== undefined) return;
    const end = add(pad.c, [0, -pad.h * 0.55, 0]);
    let from = 0, best = 1e9;
    nodes.forEach((n, k) => {
      if (n.pad === i || n.r < s.braid * 0.1) return;
      const v = sub(end, n.p), cost = len(v) + (v[1] < 0 ? -v[1] * 1.5 : 0) + n.flex * 6;
      if (cost < best) { best = cost; from = k; }
    });
    const a = nodes[from], v = sub(end, a.p), d = len(v), M = Math.max(7, Math.round(d / 0.45)), phase = i / s.pads.length;
    let parent = from;
    for (let k = 1; k <= M; k++) {
      const t = k / M;
      const p = bezier(a.p, add(a.p, [v[0] * 0.3, d * 0.18, v[2] * 0.3]), add(end, [-v[0] * 0.3, -d * 0.14, -v[2] * 0.3]), end, t);
      nodes.push({ p, parent, children: 0, r: a.r * 0.62 * mix(1, 0.4, t), flow: nodes[parent].flow + len(sub(p, nodes[parent].p)), flex: mix(a.flex, 0.34, t), phase, pad: i });
      nodes[parent].children++;
      parent = nodes.length - 1;
    }
    limbEnds[i] = parent;
  });
  const grownFrom = nodes.length;

  // Twigs fill each pad by growing toward scattered points, like roots toward water.
  s.pads.forEach((pad, i) => {
    const count = Math.round(Math.PI * pad.r ** 2 * s.attractorsPerSquareMetre), step = clamp(pad.r * 0.085, 0.13, 0.4), end = nodes[limbEnds[i]].p;
    const lobes = 3 + Math.floor(rnd() * 3), turn = rnd() * 6;
    let goals: V3[] = Array.from({ length: count }, () => {
      const a = rnd() * Math.PI * 2, edge = 1 + 0.16 * Math.sin(a * lobes + turn), q = Math.sqrt(rnd());
      const dome = Math.sqrt(Math.max(0, 1 - q * q));
      return add(pad.c, [Math.cos(a) * q * pad.r * edge, pad.h * (dome * range(0.25, 1) - 0.42 * q * q), Math.sin(a) * q * pad.r * edge]);
    });
    const members: number[] = [];
    for (let k = limbEnds[i], n = 0; k >= 0 && n < 8 && nodes[k].pad === i && len(sub(nodes[k].p, end)) < pad.r * 1.05; k = nodes[k].parent, n++) members.push(k);
    for (let round = 0; round < 90 && goals.length; round++) {
      const pull = new Map<number, V3>();
      for (const g of goals) {
        let b = -1, bd = 1e9;
        for (const m of members) { const d = len(sub(g, nodes[m].p)); if (d < bd) { bd = d; b = m; } }
        const v = norm(sub(g, nodes[b].p)), o = pull.get(b) ?? [0, 0, 0];
        pull.set(b, add(o, v));
      }
      let grew = false;
      for (const [m, v] of pull) {
        const a = nodes[m];
        if (a.children > 3) continue;
        const dir = norm(add(add(norm(v), [range(-0.25, 0.25), range(-0.12, 0.2), range(-0.25, 0.25)]), a.parent >= 0 ? norm(sub(a.p, nodes[a.parent].p)) : [0, 0, 0], 0.35));
        const p = add(a.p, dir, step);
        const away = Math.hypot(p[0] - pad.c[0], p[2] - pad.c[2]) / pad.r;
        nodes.push({ p, parent: m, children: 0, r: 0, flow: a.flow + step, flex: clamp(0.3 + 0.62 * away, a.flex, 1), phase: a.phase, pad: i });
        a.children++;
        members.push(nodes.length - 1);
        grew = true;
      }
      goals = goals.filter((g) => !members.some((m) => len(sub(g, nodes[m].p)) < step * 1.35));
      if (!grew) break;
    }
  });

  // Whatever would grow into the way of people is gone, and so is all that hangs on it.
  const clear = s.clear ?? (() => false), gone = nodes.map(() => false);
  for (let k = grownFrom; k < nodes.length; k++) gone[k] = gone[nodes[k].parent] || clear(nodes[k].p);

  // Pipe model: a branch is as thick as the twigs it feeds.
  const E = 2.3, sum = new Float64Array(nodes.length);
  for (let k = nodes.length - 1; k >= 0; k--) {
    const n = nodes[k];
    if (gone[k]) continue;
    const r = Math.max(k < grownFrom ? n.r : 0, sum[k] > 0 ? sum[k] ** (1 / E) : s.tipRadius);
    n.r = k >= grownFrom && n.parent >= 0 ? Math.min(r, Math.max(nodes[n.parent].r || 9, s.tipRadius)) : r;
    if (n.parent >= 0 && k >= grownFrom) sum[n.parent] += n.r ** E;
  }
  const kids: number[][] = nodes.map(() => []);
  nodes.forEach((n, k) => { if (n.parent >= 0 && !gone[k]) kids[n.parent].push(k); });
  // New tubes begin wherever a branch leaves a strand, and at every fork after that.
  const begin: [number, number][] = [];
  nodes.forEach((n, k) => { if (n.parent >= 0 && !gone[k] && !covered.has(k) && covered.has(n.parent)) begin.push([n.parent, k]); });
  while (begin.length) {
    const [from, first] = begin.pop()!;
    const points: V3[] = [nodes[from].p], radii = [Math.min(nodes[from].r, nodes[first].r * 1.5)], flow = [nodes[from].flow], flex = [nodes[from].flex], ao = [0.8];
    let k = first;
    for (;;) {
      const n = nodes[k];
      points.push(n.p); radii.push(n.r); flow.push(n.flow); flex.push(n.flex); ao.push(0.8);
      if (!kids[k].length) break;
      const next = kids[k].reduce((a, b) => (nodes[b].r > nodes[a].r ? b : a));
      for (const c of kids[k]) if (c !== next) begin.push([k, c]);
      k = next;
    }
    strands.push({ points, radii, flow, flex, ao, phase: nodes[first].phase });
  }

  // Leaves: small fans of fans around every twig tip, thinning out along the twig.
  const whorl = (k: number, count: number, spread: number) => {
    const n = nodes[k], pad = s.pads[n.pad], dir = n.parent >= 0 ? norm(sub(n.p, nodes[n.parent].p)) : ([0, 1, 0] as V3);
    const outward = norm([(n.p[0] - pad.c[0]) / pad.r, 0.35 + (n.p[1] - pad.c[1]) / pad.h, (n.p[2] - pad.c[2]) / pad.r]);
    const a0 = rnd() * Math.PI * 2;
    const [u, v] = basis(dir);
    for (let q = 0; q < count; q++) {
      const a = a0 + q * 2.39996 + range(-0.3, 0.3), open = spread * range(0.65, 1.15);
      const stem = norm(add(add(add([0, 0.12, 0], dir, Math.cos(open)), u, Math.sin(open) * Math.cos(a)), v, Math.sin(open) * Math.sin(a)));
      const facing = norm(add(add([range(-0.35, 0.35), 0.95, range(-0.35, 0.35)], outward, 0.75), stem, -0.2));
      const long = s.leafSize[1] * 0.75;
      if (s.clear && (clear(add(n.p, stem, long)) || clear(add(n.p, stem, long * 0.5)))) { rnd(); rnd(); rnd(); continue; }
      const depth = clamp(0.5 + 0.5 * ((n.p[1] - pad.c[1]) / pad.h) + 0.28 * (Math.hypot(n.p[0] - pad.c[0], n.p[2] - pad.c[2]) / pad.r) ** 2, 0, 1);
      leaves.push({ at: add(n.p, dir, -rnd() * 0.06), facing, stem, size: mix(s.leafSize[0], s.leafSize[1], rnd() ** 1.4), random: rnd(), flex: n.flex, phase: n.phase, ao: mix(0.42, 1, depth) });
    }
  };
  for (let k = grownFrom; k < nodes.length; k++) {
    if (gone[k]) continue;
    if (!kids[k].length) whorl(k, s.leavesPerTip, 1.05);
    else if (nodes[k].r < s.tipRadius * 2.6 && rnd() < 0.6) whorl(k, Math.ceil(s.leavesPerTip * 0.4), 1.35);
  }

  // Weeping strands: thin threads of small leaves that hang from the pads.
  const tips = nodes.map((_, k) => k).filter((k) => k >= grownFrom && !gone[k] && !kids[k].length && nodes[k].p[1] < s.pads[nodes[k].pad].c[1] + 0.2 * s.pads[nodes[k].pad].h);
  for (let n = 0; n < s.hanging && tips.length; n++) {
    const a = nodes[tips.splice(Math.floor(rnd() * tips.length), 1)[0]], L = Math.min(range(0.8, 3.4) * (s.threads ?? (s.braid > 0.8 ? 1.25 : 0.55)), a.p[1] - ground(a.p[0], a.p[2]) - (s.threads ? 1.5 : 2.3));
    // None hangs down into the way.
    if (L < 0.5 || Array.from({ length: 12 }, (_, i) => clear(add(a.p, [0, (-L * (i + 1)) / 12, 0]))).some(Boolean)) continue;
    const t = thread(a.p, L, s.tipRadius * 0.8, s.leafSize[0] * 0.75, a.flex, a.phase, a.flow, rnd);
    strands.push(t.strand);
    leaves.push(...t.leaves);
  }

  strands.push(...(s.led ?? []));
  for (const q of s.sprays ?? []) {
    const M = 5, dir = norm(q.towards), points: V3[] = [], side = norm(cross(dir, [0, 1, 0])), bow = range(-0.22, 0.22);
    for (let k = 0; k <= M; k++) { const t = k / M; points.push(add(add(add(q.from, dir, q.long * t), side, bow * q.long * Math.sin(t * 2.6)), [0, 1, 0], -0.22 * q.long * t * t + 0.1 * q.long * Math.sin(t * Math.PI))); }
    if (points.slice(1).some(clear)) continue;
    const flex = points.map((_, k) => 0.06 + 0.5 * (k / M) ** 1.5), end = points[M];
    strands.push({ points, radii: points.map((_, k) => s.tipRadius * mix(1.7, 0.7, k / M)), flow: points.map((_, k) => q.flow + (q.long * k) / M), flex, ao: points.map(() => 0.8), phase: q.phase });
    for (let n = 0; n < q.leaves; n++) {
      // Most of them sit near its end.
      const t = 1 - 0.75 * ((n + 0.5) / q.leaves) ** 1.3, k = Math.min(M - 1, Math.floor(t * M)), at = mix3(points[k], points[k + 1], t * M - k), a = n * 2.39996 + range(-0.4, 0.4), open = range(0.7, 1.35), [u, v] = basis(dir);
      const stem = norm(add(add(add([0, 0.1, 0], dir, Math.cos(open)), u, Math.sin(open) * Math.cos(a)), v, Math.sin(open) * Math.sin(a) * 0.7)), size = mix(s.leafSize[0], s.leafSize[1], rnd() ** 1.2);
      if (clear(add(at, stem, size * 1.4)) || clear(add(at, stem, size * 0.7))) continue;
      leaves.push({ at, facing: norm(add([range(-0.35, 0.35), 0.95, range(-0.35, 0.35)], dir, 0.45)), stem, size, random: rnd(), flex: mix(0.12, 0.6, t), phase: q.phase, ao: mix(0.6, 1, t), keep: true });
    }
    if (!q.hangs || clear(add(end, [0, -q.hangs, 0])) || clear(add(end, [0, -q.hangs / 2, 0]))) continue;
    const t = thread(end, q.hangs, s.tipRadius * 0.8, s.leafSize[0] * 0.75, flex[M], q.phase, q.flow + q.long, rnd);
    strands.push(t.strand);
    leaves.push(...t.leaves);
  }
  let height = 0, radius = 0;
  for (const l of leaves) { height = Math.max(height, l.at[1]); radius = Math.max(radius, Math.hypot(l.at[0], l.at[2])); }
  return { strands, leaves, height, radius, trunk: s.strands === 1 ? s.braid : s.braid * 1.05 };
};

const basis = (n: V3): [V3, V3] => {
  const u = norm(cross(Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], n));
  return [u, cross(n, u)];
};

/** A hanging thread with leaves on alternating sides. */
const thread = (at: V3, L: number, r: number, leaf: number, flex0: number, phase: number, flow0: number, rnd: Rnd): { strand: Strand; leaves: Leaf[] } => {
  const K = Math.max(3, Math.round(L / 0.45)), drift = rnd() * 6;
  const points: V3[] = [], radii: number[] = [], flow: number[] = [], flex: number[] = [], ao: number[] = [], leaves: Leaf[] = [];
  const pos = (t: number): V3 => add(at, [0.07 * L * t * Math.sin(drift + t * 3), -L * t, 0.07 * L * t * Math.cos(drift + t * 2.4)]);
  for (let k = 0; k <= K; k++) {
    const t = k / K;
    points.push(pos(t)); radii.push(r * (1 - 0.6 * t)); flow.push(flow0 + L * t); flex.push(clamp(flex0 + (1 - flex0) * t, 0, 1)); ao.push(0.9);
  }
  const N = Math.round(L / (leaf * 0.52));
  for (let n = 1; n <= N; n++) {
    const t = n / N, a = n * 2.39996 + drift, side: V3 = [Math.cos(a), -0.55, Math.sin(a)];
    leaves.push({ at: pos(t), stem: norm(side), facing: norm([Math.cos(a) * 0.8, 0.7, Math.sin(a) * 0.8]), size: leaf * (1.05 - 0.5 * t) * (0.8 + 0.4 * rnd()), random: rnd(), flex: clamp(flex0 + (1 - flex0) * t, 0, 1), phase, ao: 0.9, hangs: true });
  }
  return { strand: { points, radii, flow, flex, ao, phase, hangs: true }, leaves };
};

// ---------------------------------------------------------------- undergrowth

/** A low rosette of large fans on arching stalks. */
export const growFern = (rnd: Rnd): Plant => {
  const strands: Strand[] = [], leaves: Leaf[] = [], n = 15 + Math.floor(rnd() * 4), a0 = rnd() * 6;
  for (let k = 0; k < n; k++) {
    const a = a0 + k * 2.39996, inner = k / n, L = mix(0.5, 0.34, inner) * (0.85 + 0.3 * rnd()), rise = mix(0.55, 1.15, inner);
    const dir: V3 = [Math.cos(a), 0, Math.sin(a)], points: V3[] = [], K = 4;
    for (let i = 0; i <= K; i++) { const t = i / K; points.push([dir[0] * L * t * (0.6 + 0.4 * t), L * rise * t * (1.35 - 0.45 * t) - 0.03, dir[2] * L * t * (0.6 + 0.4 * t)]); }
    const tip = points[K];
    strands.push({ points, radii: points.map((_, i) => 0.011 - 0.0015 * i), flow: points.map((_, i) => (L * i) / K), flex: points.map((_, i) => (i / K) ** 1.5), ao: points.map((_, i) => 0.45 + 0.12 * i), phase: k / n });
    leaves.push({ at: tip, stem: norm([dir[0], mix(0.05, 0.75, inner), dir[2]]), facing: norm([-dir[0] * mix(0.15, 0.6, inner), 1, -dir[2] * mix(0.15, 0.6, inner)]), size: mix(0.3, 0.17, inner) * (0.85 + 0.3 * rnd()), random: rnd(), flex: 1, phase: k / n, ao: mix(0.7, 1, inner) });
  }
  return { strands, leaves, height: 0.8, radius: 0.75, trunk: 0 };
};

/** Glass reeds with a few narrow fans, for the edges of pools and streams. */
export const growReed = (rnd: Rnd): Plant => {
  const strands: Strand[] = [], leaves: Leaf[] = [], n = 6 + Math.floor(rnd() * 3);
  for (let k = 0; k < n; k++) {
    const a = rnd() * 6.283, d = 0.05 + 0.16 * Math.sqrt(rnd()), L = 0.75 + 0.75 * rnd(), lean = 0.1 + 0.2 * rnd(), K = 6;
    const base: V3 = [Math.cos(a) * d, -0.05, Math.sin(a) * d], points: V3[] = [];
    for (let i = 0; i <= K; i++) { const t = i / K; points.push(add(base, [Math.cos(a) * lean * L * t * t, L * t, Math.sin(a) * lean * L * t * t])); }
    // A bead of sap swells the tip.
    const radii = points.map((_, i) => [0.013, 0.012, 0.011, 0.009, 0.008, 0.021, 0.004][i]);
    strands.push({ points, radii, flow: points.map((_, i) => (L * i) / K), flex: points.map((_, i) => (i / K) ** 1.6), ao: points.map((_, i) => 0.5 + 0.08 * i), phase: k / n });
    for (let q = 0; q < 2; q++) {
      const i = 1 + Math.floor(rnd() * 3), b = a + 2 + rnd() * 2.4 + q * 2;
      leaves.push({ at: points[i], stem: norm([Math.cos(b), 0.9, Math.sin(b)]), facing: norm([-Math.cos(b) * 0.5, 0.9, -Math.sin(b) * 0.5]), size: 0.1 + 0.07 * rnd(), random: rnd(), flex: (i / K) ** 1.6, phase: k / n, ao: 0.85 });
    }
  }
  return { strands, leaves, height: 1.4, radius: 0.5, trunk: 0 };
};

/** Bell flowers: petals are small fans around a nodding stalk. The hum opens them (humField.ts). */
export const growBell = (rnd: Rnd): Plant => {
  const strands: Strand[] = [], leaves: Leaf[] = [], n = 3 + Math.floor(rnd() * 2);
  for (let k = 0; k < n; k++) {
    const a = rnd() * 6.283, L = 0.32 + 0.3 * rnd(), points: V3[] = [], K = 6, dx = Math.cos(a), dz = Math.sin(a), phase = k / n;
    for (let i = 0; i <= K; i++) { const t = i / K, b = t * t * 0.3 * L, dip = smooth(0.62, 1, t) * 0.17 * L; points.push([dx * (0.04 + b + dip * 0.7), L * t * (1.1 - 0.2 * t) - dip - 0.03, dz * (0.04 + b + dip * 0.7)]); }
    strands.push({ points, radii: points.map((_, i) => 0.008 - 0.0007 * i), flow: points.map((_, i) => (L * i) / K), flex: points.map((_, i) => (i / K) ** 1.5), ao: points.map(() => 0.8), phase });
    const head = points[K], down = norm(sub(points[K], points[K - 1])), [u, v] = basis(down);
    for (let q = 0; q < 6; q++) {
      const b = (q / 6) * Math.PI * 2, side: V3 = add([u[0] * Math.cos(b), u[1] * Math.cos(b), u[2] * Math.cos(b)], v, Math.sin(b));
      leaves.push({ at: head, stem: norm(add(down, side, 0.62)), facing: norm(add(side, down, -0.55)), size: 0.1, random: 0.965 + 0.03 * rnd(), flex: 1, phase, ao: 1 });
    }
    for (let q = 0; q < 3; q++) {
      const b = q * 2.1 + rnd();
      leaves.push({ at: [dx * 0.03, 0, dz * 0.03], stem: norm([Math.cos(b), 0.5, Math.sin(b)]), facing: norm([-Math.cos(b) * 0.3, 1, -Math.sin(b) * 0.3]), size: 0.17 + 0.06 * rnd(), random: rnd() * 0.9, flex: 0.15, phase, ao: 0.7 });
    }
  }
  return { strands, leaves, height: 0.6, radius: 0.4, trunk: 0 };
};

/** A curtain of hanging threads. Its origin is the cliff edge, and +z points away from the rock. */
export const growVine = (rnd: Rnd): Plant => {
  const strands: Strand[] = [], leaves: Leaf[] = [], n = 5 + Math.floor(rnd() * 3);
  for (let k = 0; k < n; k++) {
    const x = (k / (n - 1) - 0.5) * 1.9 + (rnd() - 0.5) * 0.3, L = 1.3 + 2.9 * rnd() ** 1.3, reach = 0.12 + 0.22 * rnd();
    const t = thread([x, 0.02, reach], L, 0.011, 0.17, 0.05, k / n, 0, rnd);
    t.strand.points.unshift([x * 0.9, -0.12, -0.5], [x * 0.95, 0.07, -0.12]);
    t.strand.radii.unshift(0.014, 0.014); t.strand.flow.unshift(-0.6, -0.3); t.strand.flex.unshift(0, 0); t.strand.ao.unshift(0.7, 0.8);
    strands.push(t.strand);
    leaves.push(...t.leaves);
    for (let q = 0; q < 3; q++) {
      const b = rnd() * 6.283;
      leaves.push({ at: [x, 0.05, reach - 0.25 * q], stem: norm([Math.cos(b), 0.4, Math.sin(b)]), facing: norm([0, 1, 0.3]), size: 0.2 + 0.08 * rnd(), random: rnd(), flex: 0.05, phase: k / n, ao: 0.8 });
    }
  }
  return { strands, leaves, height: 3.6, radius: 1.4, trunk: 0 };
};

// ---------------------------------------------------------------- meshing

export interface WoodMesh { position: number[]; normal: number[]; along: number[]; uv: number[]; wood: number[]; sway: number[]; index: number[] }

/** Tubes around the strands. Coarser levels use fewer sides, longer steps and leave out thin twigs. */
/** The same strand with every so many of its points, and with its end. */
const sparse = (s: Strand, every: number): Strand => {
  const some = <T>(list: T[]): T[] => list.filter((_, i) => i % every === 0 || i === list.length - 1);
  return { ...s, points: some(s.points), radii: some(s.radii), flow: some(s.flow), flex: some(s.flex), ao: some(s.ao) };
};

/** How finely wood is drawn. `sides` of a tube 30 cm in radius, and metres from ring to ring. `fine`: for strands whose points lie close together, with only every `skip`-th of them. */
export interface WoodDetail { minRadius: number; sides: number; step: number; fine?: { sides: number; step: number; skip?: number }; /** Hanging threads are drawn however thin they are, but with only half their points. */ threads?: boolean }
export const meshWood = (strands: Strand[], detail: WoodDetail): WoodMesh => {
  const m: WoodMesh = { position: [], normal: [], along: [], uv: [], wood: [], sway: [], index: [] };
  for (const whole of strands) {
    const hangs = whole.hangs && detail.threads, o = whole.fine ? { ...detail, ...detail.fine } : hangs ? { ...detail, minRadius: 0 } : detail, s = whole.fine && detail.fine?.skip ? sparse(whole, detail.fine.skip) : hangs ? sparse(whole, 2) : whole;
    const biggest = Math.max(...s.radii), thickest = s.radii.indexOf(biggest);
    if (biggest < o.minRadius) continue;
    // Resample along the curve: short steps on thick or curved parts.
    const P: V3[] = [], R: number[] = [], F: number[] = [], X: number[] = [], A: number[] = [];
    const n = s.points.length, pt = (i: number) => s.points[clamp(i, 0, n - 1)];
    for (let i = 0; i < n - 1; i++) {
      // Leave out thin ends: root tips before the thickest part, and twigs after it.
      if (s.radii[i] < o.minRadius && s.radii[i + 1] < o.minRadius) { if (i < thickest) continue; if (P.length > 1) break; }
      const d = len(sub(pt(i + 1), pt(i))), bend = 1 - dot(norm(sub(pt(i + 1), pt(i))), norm(sub(pt(i + 2), pt(i + 1))) || [0, 1, 0]);
      const parts = clamp(Math.round((d / o.step) * (0.35 + Math.min(1, bend * 6)) + 0.35), 1, 5);
      for (let q = 0; q < parts; q++) {
        const t = q / parts, t2 = t * t, t3 = t2 * t, a = pt(i - 1), b = pt(i), c = pt(i + 1), e = pt(i + 2);
        P.push([0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * t3)) as V3);
        R.push(mix(s.radii[i], s.radii[i + 1], t)); F.push(mix(s.flow[i], s.flow[i + 1], t)); X.push(mix(s.flex[i], s.flex[i + 1], t)); A.push(mix(s.ao[i], s.ao[i + 1], t));
      }
    }
    if (s.radii[n - 1] >= o.minRadius || P.length < 2) { P.push(pt(n - 1)); R.push(s.radii[n - 1] * 0.5); F.push(s.flow[n - 1]); X.push(s.flex[n - 1]); A.push(s.ao[n - 1]); }
    if (P.length < 2) continue;
    const sides = Math.round(clamp(o.sides * Math.sqrt(biggest / 0.3), 3, 18));
    const around = Math.max(1, Math.round((2 * Math.PI * biggest) / 1.15)); // bark repeats around the tube
    let u = basis(norm(sub(P[1], P[0])))[0], v = 0;
    const base = m.position.length / 3;
    for (let i = 0; i < P.length; i++) {
      const dir = norm(sub(P[Math.min(P.length - 1, i + 1)], P[Math.max(0, i - 1)]));
      u = norm(add(u, dir, -dot(u, dir))); // carry the frame along, so tubes never twist
      const w = cross(dir, u), density = around / (2 * Math.PI * Math.max(R[i], 0.02));
      if (i) v += len(sub(P[i], P[i - 1])) * density;
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), nrm: V3 = [u[0] * c + w[0] * q, u[1] * c + w[1] * q, u[2] * c + w[2] * q];
        // Thick strands are slightly fluted, which catches the light like pulled glass.
        const flute = biggest > 0.12 ? 1 + 0.05 * Math.sin(a * 3 + F[i] * 0.6 + s.phase * 30) + 0.03 * Math.sin(a * 5 - F[i] * 0.9) : 1;
        m.position.push(...add(P[i], nrm, R[i] * flute));
        m.normal.push(...nrm);
        m.along.push(...dir, A[i]);
        m.uv.push((k / sides) * around, v);
        m.wood.push(F[i], R[i], density);
        m.sway.push(X[i], s.phase);
        if (i && k) {
          const e = base + i * (sides + 1) + k, f = e - sides - 1;
          m.index.push(f - 1, f, e - 1, e - 1, f, e);
        }
      }
    }
  }
  return m;
};
