// Bakes the masks for one slice of vertices. Started by bake-terrain.ts.
import { parentPort, workerData } from 'node:worker_threads';
import { bakeMasks, createOccupancy, HeightGrid, Volume } from './density.ts';

interface Job { inner: Volume[]; middle: Volume; farGrid: HeightGrid; position: Float32Array; normal: Float32Array }
const job = workerData as Job;
// Class instances arrive as plain objects, so give them their methods back.
const revive = <T extends object>(type: { prototype: T }, value: T): T => Object.assign(Object.create(type.prototype) as T, value);
const occupied = createOccupancy(job.inner.map((v) => revive(Volume, v)), revive(Volume, job.middle), revive(HeightGrid, job.farGrid));
parentPort!.postMessage(bakeMasks(occupied, job.position, job.normal));
