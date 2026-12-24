// node tools/run-parallel.ts <script> <n>: runs n copies side by side, each with its own --part k/n.
import { spawn } from 'node:child_process';

const [script, count] = [process.argv[2], Number(process.argv[3])];
const codes = await Promise.all(Array.from({ length: count }, (_, i) => new Promise<number>((resolve) => {
  spawn(process.execPath, [script, '--part', `${i + 1}/${count}`], { stdio: 'inherit' }).once('close', (code) => resolve(code ?? 1));
})));
const failed = codes.filter((c) => c !== 0).length;
console.log(failed ? `${failed} of ${count} parts failed` : `all ${count} parts passed`);
process.exit(failed ? 1 : 0);
