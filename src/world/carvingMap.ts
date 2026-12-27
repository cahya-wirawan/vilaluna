// Turns the drawings on the carved stones into numbers that a shader can read: how far every point is from the nearest line,
// and when that line is cut. No browser code.
import type { Carving } from './carvings.ts';

/** Points along one side of a drawing, and how far from the edge of a line its distance is still known, in units of the drawing. */
export const CELL = 512, REACH = 2.2;

/**
 * Four numbers for each point. First: 0.5 at the edge of a line, 1 deep inside it, 0 far away. Second: when that line is cut, from the
 * first to the last. Third: whether it shines. Fourth: whether the area is pecked. The first row is the top of the drawing.
 * `cell`: side of the drawing in points.
 */
export const carve = ({ strokes, areas }: Carving, out: Uint8Array, offset: number, rowLength: number, cell = CELL): void => {
  const k = cell / 100, best = new Float32Array(cell * cell).fill(1e9), length = (s: Carving['strokes'][number]) => s.points.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - s.points[i - 1][0], p[1] - s.points[i - 1][1]) : 0), 0);
  const whole = strokes.reduce((sum, s) => sum + length(s), 0) || 1, at = (x: number, y: number) => offset + (y * rowLength + x) * 4;
  let gone = 0;
  for (const { points, wide, light } of strokes) for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1], [bx, by] = points[i], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1e-9, l = Math.sqrt(l2), far = wide + REACH;
    const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - far) * k)), x1 = Math.min(cell - 1, Math.ceil((Math.max(ax, bx) + far) * k)), y0 = Math.max(0, Math.floor((Math.min(ay, by) - far) * k)), y1 = Math.min(cell - 1, Math.ceil((Math.max(ay, by) + far) * k));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = (x + 0.5) / k - ax, py = (y + 0.5) / k - ay, t = Math.min(1, Math.max(0, (px * dx + py * dy) / l2)), d = Math.hypot(px - dx * t, py - dy * t) - wide, j = y * cell + x;
      if (d >= best[j]) continue;
      best[j] = d;
      const o = at(x, y);
      out[o] = Math.round(255 * Math.min(1, Math.max(0, 0.5 - d / (2 * REACH))));
      out[o + 1] = Math.round((255 * (gone + l * t)) / whole);
      out[o + 2] = light ? 255 : 0;
    }
    gone += l;
  }
  // Pecked areas, row by row: a point is inside if an odd number of edges lies to its left.
  for (const area of areas) for (let y = 0; y < cell; y++) {
    const v = (y + 0.5) / k, cuts: number[] = [];
    for (let i = 0; i < area.length; i++) { const [ax, ay] = area[i], [bx, by] = area[(i + 1) % area.length]; if (ay > v !== by > v) cuts.push(ax + ((v - ay) / (by - ay)) * (bx - ax)); }
    cuts.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i += 2) for (let x = Math.max(0, Math.ceil(cuts[i] * k - 0.5)); x <= Math.min(cell - 1, Math.floor(cuts[i + 1] * k - 0.5)); x++) out[at(x, y) + 3] = 255;
  }
};
