/** As much of a graphics device as is needed here. */
export interface Device<B extends { destroy(): void }, D> { createBuffer(descriptor: D): B; destroy(): void }

/**
 * Everything that the graphics chip keeps for this page, so that it can be given back at once. Safari holds on to a page that
 * somebody has left, with all its graphics, and a phone has no room for two of them. Ending the device frees the textures, but
 * in Safari not the buffers, and those are the larger part.
 */
export class Holdings<B extends { destroy(): void }, D> {
  private readonly device: Device<B, D>;
  private readonly buffers = new Set<WeakRef<B>>();
  private gone = false;

  constructor(device: Device<B, D>) {
    this.device = device;
    const create = device.createBuffer.bind(device);
    device.createBuffer = (descriptor) => {
      const buffer = create(descriptor), ref = new WeakRef(buffer), destroy = buffer.destroy.bind(buffer);
      this.buffers.add(ref);
      buffer.destroy = () => { this.buffers.delete(ref); destroy(); };
      return buffer;
    };
  }

  /** How many buffers there are. */
  get count(): number {
    return this.buffers.size;
  }

  /** Nothing can be drawn after this. */
  release(): void {
    if (this.gone) return;
    this.gone = true;
    for (const ref of [...this.buffers]) ref.deref()?.destroy();
    this.buffers.clear();
    this.device.destroy();
  }
}

interface Ranges { updateRanges: { start: number; count: number }[] }

/**
 * Three.js writes each uniform that has changed on its own, often only 12 bytes. Safari turns every write into a copy of its own
 * for the graphics chip, and while the canyon loads there are more than 100 000 of them, which take some 300 MB for a moment.
 * What lies between the changed ones is the same on both sides, so one write for all of them does as well.
 */
export const writeTogether = <T extends Ranges>(backend: { updateBinding(binding: T): void }): void => {
  const update = backend.updateBinding.bind(backend);
  backend.updateBinding = (binding) => {
    const all = binding.updateRanges;
    if (all.length > 1) {
      const start = Math.min(...all.map((r) => r.start)), end = Math.max(...all.map((r) => r.start + r.count));
      all.splice(0, all.length, { start, count: end - start });
    }
    update(binding);
  };
};
