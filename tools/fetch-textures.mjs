// Downloads the CC0 source scans listed in textures.config.mjs into assets-src/ (git-ignored)
// and records source, author, licence and checksum of each one. In ASSETS.md it only writes the section
// about the downloads; everything else there is written by hand and stays as it is.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { layers, RESOLUTION } from './textures.config.mjs';

const API = 'https://api.polyhaven.com';
const HEADERS = { 'User-Agent': 'vilaluna-asset-fetch/1.0' };
const MAPS = { Diffuse: 'albedo', nor_gl: 'normal', arm: 'arm', Displacement: 'height' };
const OUT = new URL('../assets-src/', import.meta.url);
const LIST = new URL('../ASSETS.md', import.meta.url), FROM = '## Downloaded (Poly Haven, CC0)', TO = '## Made by this project';

const list = await readFile(LIST, 'utf8'), start = list.indexOf(FROM), end = list.indexOf(TO);
if (start < 0 || end < start) throw new Error(`ASSETS.md needs the headings "${FROM}" and "${TO}", in this order`);

const json = async (url) => {
  const r = await fetch(url, { headers: HEADERS });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
};

await mkdir(OUT, { recursive: true });
const credits = [];

for (const layer of layers) {
  const [info, files] = await Promise.all([json(`${API}/info/${layer.id}`), json(`${API}/files/${layer.id}`)]);
  const record = {
    layer: layer.key, id: layer.id, name: info.name, authors: Object.keys(info.authors ?? {}),
    page: `https://polyhaven.com/a/${layer.id}`, license: 'CC0 1.0', files: [],
  };
  for (const [map, name] of Object.entries(MAPS)) {
    const file = files[map]?.[RESOLUTION]?.jpg;
    if (!file) throw new Error(`${layer.id}: no ${map} at ${RESOLUTION}`);
    const path = new URL(`${layer.key}_${name}.jpg`, OUT);
    let data = existsSync(path) ? await readFile(path) : null;
    if (!data || createHash('md5').update(data).digest('hex') !== file.md5) {
      const r = await fetch(file.url, { headers: HEADERS });
      if (!r.ok) throw new Error(`${r.status} ${file.url}`);
      data = Buffer.from(await r.arrayBuffer());
      if (createHash('md5').update(data).digest('hex') !== file.md5) throw new Error(`checksum mismatch: ${file.url}`);
      await writeFile(path, data);
    }
    record.files.push({ map: name, url: file.url, bytes: data.length, md5: file.md5 });
    console.log(`${layer.key}_${name}.jpg  ${(data.length / 1e6).toFixed(2)} MB`);
  }
  credits.push(record);
}

await writeFile(new URL('../public/assets/credits.json', import.meta.url), JSON.stringify(credits, null, 2));

const rows = credits.map((c) => `| ${c.layer} | [${c.name}](${c.page}) | ${c.authors.join(', ')} | ${c.license} |`);
await writeFile(LIST, `${list.slice(0, start)}${FROM}

Licence: https://polyhaven.com/license. Exact file URLs and checksums: \`public/assets/credits.json\`.
Source maps used per texture: diffuse, OpenGL normal, AO/roughness/metal, displacement (${RESOLUTION} JPG).

| Layer | Texture | Author | Licence |
|---|---|---|---|
${rows.join('\n')}

${list.slice(end)}`);
console.log('ASSETS.md and public/assets/credits.json written');
