import { ACESFilmicToneMapping, AgXToneMapping, PCFShadowMap, WebGPURenderer } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { flags } from '../core/flags.ts';
import { quality } from '../core/quality.ts';
import { Holdings, writeTogether } from './holdings.ts';

/** Neither WebGPU nor WebGL 2 could be started. */
export class NoGraphics extends Error {}

/** WebGPU where available, otherwise Three's own WebGL 2 backend. `?webgl` forces the fallback. `release` gives all graphics memory back, and nothing can be drawn after it. */
export const createRenderer = async (canvas: HTMLCanvasElement): Promise<{ renderer: WebGPURenderer; backend: string; release: () => void }> => {
  const renderer = new WebGPURenderer({ canvas, antialias: quality.msaa, alpha: false, powerPreference: 'high-performance', forceWebGL: flags.webgl });
  renderer.toneMapping = CONFIG.light.toneMapping === 'aces' ? ACESFilmicToneMapping : AgXToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap; // soft in r182 and later
  try { await renderer.init(); } catch (cause) { throw new NoGraphics('no graphics', { cause }); }
  renderer.info.autoReset = false; // Stats resets it, so shadow passes are counted too
  writeTogether(renderer.backend as unknown as Parameters<typeof writeTogether>[0]);
  const { isWebGPUBackend: webgpu, device, gl } = renderer.backend as { isWebGPUBackend?: boolean; device?: GPUDevice; gl?: WebGL2RenderingContext }, holdings = webgpu && device ? new Holdings(device) : null;
  const release = (): void => {
    renderer.onDeviceLost = () => {}; // nobody has taken it away
    void renderer.setAnimationLoop(null);
    if (holdings) holdings.release(); else gl?.getExtension('WEBGL_lose_context')?.loseContext();
  };
  return { renderer, backend: webgpu ? 'WebGPU' : 'WebGL 2', release };
};

/** Waits until the graphics chip has done everything that it was given. */
export const finished = async (renderer: WebGPURenderer): Promise<void> => {
  const { device } = renderer.backend as { device?: GPUDevice };
  await (device ? device.queue.onSubmittedWorkDone() : new Promise((done) => { setTimeout(done); }));
};

/** Draws one frame outside the main loop and waits until the graphics chip has finished it. */
export const drawOnce = async (renderer: WebGPURenderer, draw: () => void): Promise<void> => {
  await new Promise<void>((done, fail) => {
    void renderer.setAnimationLoop(() => {
      void renderer.setAnimationLoop(null);
      try { draw(); done(); } catch (e) { fail(e); }
    });
  });
  await finished(renderer);
};
