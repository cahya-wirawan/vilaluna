// ?bench: visits fixed viewpoints, measures each one, and shows the results on screen.
// With the local dev or preview server running, results and screenshots are also saved to .reports/.
import { CONFIG } from '../config.ts';
import type { Player } from '../player/player.ts';
import type { Stats } from './stats.ts';

interface Bench {
  /** Call once per frame, right after rendering. */
  frame(now: number): void;
}

export const createBench = (o: {
  stats: Stats; player: Player; canvas: HTMLCanvasElement; root: HTMLElement; tag: string;
  info: () => Record<string, unknown>;
  /** Renders one frame without shadow passes and returns its triangle and draw counts. */
  countView: () => { triangles: number; drawCalls: number };
}): Bench => {
  const views = CONFIG.bench.views, rows: Record<string, unknown>[] = [];
  let index = -1, since = 0, warm = false;
  const post = (name: string, body: BodyInit) => fetch(`/__report?name=${name}`, { method: 'POST', body }).catch(() => { /* static hosting: on-screen results only */ });

  const next = (now: number) => {
    index++;
    since = now;
    warm = false;
    const v = views[index];
    if (v) return v.y === undefined ? o.player.place(v.x, v.z, v.yawDeg, v.pitchDeg, v.aloft) : o.player.plunge(v.x, v.y, v.z, v.yawDeg, v.pitchDeg);
    const report = { tag: o.tag, userAgent: navigator.userAgent, ...o.info(), views: rows };
    const table = rows.map((r) => `${String(r.name).padEnd(15)}${[r.fps, r.low, r.gpuMs ?? 'n/a', r.cpuMs, r.drawCalls, r.triangles, r.viewDrawCalls, r.viewTriangles].map((x) => String(x).padStart(11)).join('')}`);
    const pre = document.createElement('pre');
    pre.className = 'report';
    pre.textContent = [
      JSON.stringify(o.info()), '',
      `${'view'.padEnd(15)}${['FPS', 'slowest 1%', 'GPU ms', 'CPU ms', 'draws', 'triangles', 'no shadow', 'no shadow'].map((x) => x.padStart(11)).join('')}`,
      ...table,
    ].join('\n');
    o.root.append(pre);
    void post(`bench-${o.tag || 'run'}.json`, JSON.stringify(report, null, 2)).then(() => { document.title = 'Vilaluna: bench done'; });
  };

  return {
    frame(now) {
      if (index >= views.length) return;
      if (index < 0) return next(now);
      const t = (now - since) / 1000;
      if (!warm && t > 0.8) { o.stats.take(); warm = true; }
      if (t < 0.8 + CONFIG.bench.secondsPerView) return;
      const s = o.stats.take(), v = views[index], bare = o.countView();
      rows.push({
        name: v.name, fps: +s.fps.toFixed(1), low: +s.low.toFixed(1), gpuMs: s.gpuMs === null ? null : +s.gpuMs.toFixed(2), cpuMs: +s.cpuMs.toFixed(2),
        drawCalls: s.drawCalls, triangles: Math.round(s.triangles), viewDrawCalls: bare.drawCalls, viewTriangles: Math.round(bare.triangles),
      });
      // The canvas can only be read in the same task that drew it.
      o.canvas.toBlob((b) => { if (b) void post(`bench-${o.tag || 'run'}-${v.name}.jpg`, b); }, 'image/jpeg', 0.92);
      next(now);
    },
  };
};
