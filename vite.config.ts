import { mkdir, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Connect, type Plugin } from 'vite';

/** Local only: lets the benchmark page (?bench) save its results into .reports/. */
const reports = (): Plugin => {
  const handler = async (req: IncomingMessage, res: ServerResponse) => {
    const name = new URL(req.url ?? '', 'http://localhost').searchParams.get('name') ?? '';
    if (req.method !== 'POST' || !/^[\w-]+\.(json|jpg)$/.test(name)) return void res.writeHead(400).end();
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    await mkdir('.reports', { recursive: true });
    await writeFile(`.reports/${name}`, Buffer.concat(chunks));
    res.writeHead(204).end();
  };
  const use = (m: Connect.Server) => void m.use('/__report', (req, res) => void handler(req, res));
  return { name: 'virelune-reports', configureServer: (s) => use(s.middlewares), configurePreviewServer: (s) => use(s.middlewares) };
};

export default defineConfig({
  base: './',
  plugins: [reports()],
  build: { target: 'es2023', chunkSizeWarningLimit: 4000, assetsInlineLimit: 0 },
});
