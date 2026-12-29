/**
 * The recogniser, off the main thread: tinyasr (Rust in WebAssembly, https://github.com/dkaraush/tinyasr) with its
 * Persian model, read from the device's own cache. Sound comes in as 16 kHz pieces and words go out; neither leaves
 * the device. After tinyasr's demo page.
 */
import type { SpeechEvent } from './words';

export type ToWorker =
  | { type: 'load'; cache: string; wasm: string; vad: string; model: string }
  | { type: 'start'; id: number }
  | { type: 'audio'; x: Float32Array<ArrayBuffer> }
  | { type: 'finish' }
  | { type: 'drop' };
export type FromWorker =
  { type: 'events'; id: number; events: SpeechEvent[]; last?: boolean } | { type: 'error'; text: string };

interface Tinyasr {
  memory: WebAssembly.Memory;
  tinyasr_alloc(n: number): number;
  tinyasr_dealloc(p: number, n: number): void;
  tinyasr_load(asr: number, asrLen: number, vad: number, vadLen: number, err: number, errLen: number): number;
  tinyasr_clock(): number;
  tinyasr_session_new(
    m: number,
    lang: number,
    clock: number,
    beam: number,
    lowCpu: number,
    err: number,
    errLen: number,
  ): number;
  tinyasr_session_push(s: number, pcm: number, n: number): number;
  tinyasr_session_finish(s: number): number;
  tinyasr_session_free(s: number): void;
}

const out = (m: FromWorker) => (self as unknown as Worker).postMessage(m);
/** beam width of the closing pass over a sentence: greedy, which a phone keeps up with */
const BEAM = 1;
let x: Tinyasr,
  models = 0,
  session = 0,
  /** which listening the session belongs to, so words of an earlier one are never taken for this one's */
  id = 0;

const mem = () => new Uint8Array(x.memory.buffer);
function str(p: number): string {
  if (!p) return '';
  const m = mem();
  return new TextDecoder().decode(m.slice(p, m.indexOf(0, p)));
}
function withBytes<T>(b: Uint8Array, f: (p: number, n: number) => T): T {
  const p = x.tinyasr_alloc(b.length);
  mem().set(b, p);
  try {
    return f(p, b.length);
  } finally {
    x.tinyasr_dealloc(p, b.length);
  }
}
/** Calls something that returns 0 and says why on failure. */
function must(f: (err: number, n: number) => number): number {
  return withBytes(new Uint8Array(512), (err, n) => {
    const r = f(err, n);
    if (!r) throw new Error(str(err) || 'tinyasr failed');
    return r;
  });
}
const events = (p: number) => JSON.parse(str(p) || '[]') as SpeechEvent[];

async function load(m: Extract<ToWorker, { type: 'load' }>) {
  const c = await caches.open(m.cache);
  const read = async (url: string, zipped: boolean) => {
    const r = await c.match(url);
    if (!r?.body) throw new Error(`${url} is not on the device`);
    return new Response(zipped ? r.body.pipeThrough(new DecompressionStream('gzip')) : r.body).arrayBuffer();
  };
  const [wasm, vad, model] = await Promise.all([read(m.wasm, false), read(m.vad, true), read(m.model, true)]);
  const made = await WebAssembly.instantiate(wasm, { env: { now: () => performance.now() / 1000 } });
  x = made.instance.exports as unknown as Tinyasr;
  models = withBytes(new Uint8Array(model), (a, an) =>
    withBytes(new Uint8Array(vad), (v, vn) => must((err, n) => x.tinyasr_load(a, an, v, vn, err, n))),
  );
}
function drop() {
  if (session) x.tinyasr_session_free(session);
  session = 0;
}

async function handle(m: ToWorker) {
  if (m.type === 'load') await load(m);
  else if (m.type === 'start') {
    drop();
    id = m.id;
    session = withBytes(new TextEncoder().encode('fa\0'), (l) =>
      must((err, n) => x.tinyasr_session_new(models, l, x.tinyasr_clock(), BEAM, 0, err, n)),
    );
  } else if (m.type === 'audio') {
    if (!session) return;
    const ev = withBytes(new Uint8Array(m.x.buffer, m.x.byteOffset, m.x.byteLength), (p) =>
      events(x.tinyasr_session_push(session, p, m.x.length)),
    );
    if (ev.length) out({ type: 'events', id, events: ev });
  } else if (m.type === 'finish') {
    const ev = session ? events(x.tinyasr_session_finish(session)) : [];
    drop();
    out({ type: 'events', id, events: ev, last: true });
  } else drop();
}
/* one at a time: sound that arrives while the model is loading waits its turn */
let queue = Promise.resolve();
self.onmessage = (e: MessageEvent<ToWorker>) => {
  queue = queue.then(() => handle(e.data)).catch((err) => out({ type: 'error', text: String(err) }));
};
