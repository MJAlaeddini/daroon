/**
 * The speech engine and its Persian model: fetched once from our own server, checked, and kept on the device, so voice
 * works offline after that.
 */
import list from '../../voice-files.json';

/* the models are gzip files under plain names: a server that knows «.gz» would unpack them on the way */
type Name = keyof typeof list.files;
const VERSION = list.commit.slice(0, 7);
export const CACHE = `daroon-voice-${VERSION}`;
export const fileUrl = (n: Name) => `/voice/${VERSION}/${n}`;

/* a module with one relaxed-SIMD instruction: the faster build runs only where the browser knows it */
const RELAXED = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 15, 1, 13, 0, 65, 1, 253, 15, 65, 2, 253, 15,
  253, 128, 2, 11,
]);
export const wasmName = (): Name => (WebAssembly.validate(RELAXED) ? 'tinyasr-relaxed.wasm' : 'tinyasr.wasm');
const needed = (): Name[] => [wasmName(), 'vad.model', 'fa.model'];

/** What the first use downloads, in whole megabytes. */
export const downloadMB = () => Math.round(needed().reduce((n, f) => n + list.files[f].size, 0) / 1e6);

export async function haveFiles(): Promise<boolean> {
  try {
    if (!(await caches.has(CACHE))) return false;
    const c = await caches.open(CACHE);
    return (await Promise.all(needed().map((n) => c.match(fileUrl(n))))).every(Boolean);
  } catch {
    return false;
  }
}

const GIVE_UP = 99;
/** What has arrived of a file so far: a download that gave up goes on from there the next time. */
const held = new Map<Name, Uint8Array<ArrayBuffer>[]>();
/** One file, going on from where it stopped when the connection drops. */
async function fetchFile(name: Name, got: (bytes: number) => void): Promise<Blob> {
  const { size, sha256 } = list.files[name];
  let parts = held.get(name) ?? [],
    n = parts.reduce((x, p) => x + p.length, 0);
  held.set(name, parts);
  for (let tries = 0; n < size; tries++) {
    try {
      const r = await fetch(fileUrl(name), n ? { headers: { range: `bytes=${n}-` } } : {});
      if (!r.ok || !r.body) throw new Error(`voice file ${r.status}`);
      // a server without the files answers with the app's page: trying again won't help
      if (/html/.test(r.headers.get('content-type') ?? '')) tries = GIVE_UP;
      if (tries === GIVE_UP) throw new Error('no voice files on this server');
      if (n && r.status !== 206) {
        held.set(name, (parts = []));
        n = 0;
      }
      const reader = r.body.getReader();
      for (let c = await reader.read(); !c.done; c = await reader.read()) {
        parts.push(c.value);
        n += c.value.length;
        got(Math.min(n, size));
      }
      if (n !== size) throw new Error('voice file cut short');
    } catch (e) {
      // a page in place of the file (a server without it) is longer or shorter for good; a dropped line is not
      if (n > size) held.delete(name);
      if (tries >= 4 || n > size) throw e;
      await new Promise((ok) => setTimeout(ok, 800 * 2 ** tries));
    }
  }
  held.delete(name);
  const blob = new Blob(parts),
    hash = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())),
    hex = [...hash].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (hex !== sha256) throw new Error('voice file is damaged');
  return blob;
}

/** Downloads whatever is missing. `progress` goes from 0 to 1. */
export async function getFiles(progress: (p: number) => void): Promise<void> {
  const c = await caches.open(CACHE),
    names = needed(),
    total = names.reduce((n, f) => n + list.files[f].size, 0);
  let done = 0;
  for (const name of names) {
    if (!(await c.match(fileUrl(name)))) {
      const blob = await fetchFile(name, (n) => progress((done + n) / total));
      await c.put(fileUrl(name), new Response(blob));
    }
    done += list.files[name].size;
    progress(done / total);
  }
  // files of an older version of the engine
  for (const k of await caches.keys()) if (k.startsWith('daroon-voice-') && k !== CACHE) await caches.delete(k);
  // without this a browser short of space may drop the model; a refusal changes nothing
  void navigator.storage?.persist?.().catch(() => false);
}
