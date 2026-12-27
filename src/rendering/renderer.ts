import { ACESFilmicToneMapping, AgXToneMapping, PCFShadowMap, WebGPURenderer } from 'three/webgpu';
import { CONFIG } from '../config.ts';
import { flags } from '../core/flags.ts';
import { quality } from '../core/quality.ts';

/** Neither WebGPU nor WebGL 2 could be started. */
export class NoGraphics extends Error {}

/** WebGPU where available, otherwise Three's own WebGL 2 backend. `?webgl` forces the fallback. */
export const createRenderer = async (canvas: HTMLCanvasElement): Promise<{ renderer: WebGPURenderer; backend: string }> => {
  const renderer = new WebGPURenderer({ canvas, antialias: quality.msaa, alpha: false, powerPreference: 'high-performance', forceWebGL: flags.webgl });
  renderer.toneMapping = CONFIG.light.toneMapping === 'aces' ? ACESFilmicToneMapping : AgXToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap; // soft in r182 and later
  try { await renderer.init(); } catch (cause) { throw new NoGraphics('no graphics', { cause }); }
  renderer.info.autoReset = false; // Stats resets it, so shadow passes are counted too
  const webgpu = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend === true;
  return { renderer, backend: webgpu ? 'WebGPU' : 'WebGL 2' };
};

/** Draws one frame outside the main loop and waits until the graphics chip has finished it. */
export const drawOnce = async (renderer: WebGPURenderer, draw: () => void): Promise<void> => {
  await new Promise<void>((done, fail) => {
    void renderer.setAnimationLoop(() => {
      void renderer.setAnimationLoop(null);
      try { draw(); done(); } catch (e) { fail(e); }
    });
  });
  await (renderer.backend as { device?: GPUDevice }).device?.queue.onSubmittedWorkDone();
};
