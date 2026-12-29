/* Fetches the speech engine and its Persian model (tinyasr, GPL-3.0-or-later) at the commit pinned in voice-files.json
   and checks every byte. The app downloads them from its own server, never from anywhere else.
   Usage: node scripts/voice-files.mjs [folder]   (default: public/voice, which git ignores) */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const { source, commit, files } = JSON.parse(await readFile(here('../voice-files.json'), 'utf8'));
const dir = `${process.argv[2] ?? here('../public/voice')}/${commit.slice(0, 7)}`;
const sha = (b) => createHash('sha256').update(b).digest('hex');

async function get(url) {
  for (let left = 4; ; left--) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${r.status} for ${url}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (!left) throw e;
      await new Promise((ok) => setTimeout(ok, 2000 * (5 - left)));
    }
  }
}

await mkdir(dir, { recursive: true });
await Promise.all(
  Object.entries(files).map(async ([name, f]) => {
    const have = await readFile(`${dir}/${name}`).catch(() => null);
    if (have && sha(have) === f.sha256) return;
    const body = await get(`${source}/${commit}/${f.from}`);
    if (sha(body) !== f.sha256) throw new Error(`${name} is not the file voice-files.json names`);
    await writeFile(`${dir}/${name}`, body);
  }),
);
await writeFile(`${dir}/LICENSE.txt`, await get(`${source}/${commit}/LICENSE`));
await writeFile(
  `${dir}/SOURCE.txt`,
  `These files are tinyasr, GPL-3.0-or-later (LICENSE.txt), unchanged; the two models have shorter names.\nTheir source: https://github.com/dkaraush/tinyasr/tree/${commit}\n`,
);
console.log(`voice files are in ${dir}`);
