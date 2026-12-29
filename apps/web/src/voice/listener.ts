/** One listening: the microphone into the recogniser, words and loudness out. */
import { CACHE, fileUrl, wasmName } from './files';
import { openMic, type Mic } from './mic';
import type { FromWorker, ToWorker } from './worker';
import { Transcript } from './words';

/** Whether this browser can do it at all. A microphone needs HTTPS (or localhost), like the app's offline cache. */
export const canListen = () =>
  window.isSecureContext &&
  !!navigator.mediaDevices?.getUserMedia &&
  typeof AudioWorkletNode !== 'undefined' &&
  typeof DecompressionStream !== 'undefined' &&
  typeof WebAssembly !== 'undefined' &&
  'caches' in window;

/* the model takes about 45 MB of memory: it stays for a second try, not for the rest of the day */
const KEEP = 45_000;
/** the closing pass takes under a second; a slow phone that needs longer than this gives what it has */
const LAST_WAIT = 8000;
let worker: Worker | null = null,
  idle: ReturnType<typeof setTimeout> | undefined,
  count = 0;
const send = (m: ToWorker, move: Transferable[] = []) => worker?.postMessage(m, move);

function wake() {
  clearTimeout(idle);
  if (worker) return;
  worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  send({
    type: 'load',
    cache: CACHE,
    wasm: fileUrl(wasmName()),
    vad: fileUrl('vad.model'),
    model: fileUrl('fa.model'),
  });
}
function sleep(now = false) {
  clearTimeout(idle);
  const end = () => {
    worker?.terminate();
    worker = null;
  };
  if (now) end();
  else idle = setTimeout(end, KEEP);
}

export interface Listening {
  readonly said: Transcript;
  /** Closes the microphone, waits for the last words, and resolves when nothing more will change. */
  finish(): Promise<void>;
  /** Stops at once; the words so far stay in `said`. */
  drop(): void;
}
export interface Hooks {
  words(): void;
  /** how loud a 40 ms piece was, 0 to 1 */
  loud(v: number): void;
  /** it stopped by itself: the microphone went away, or the recogniser failed */
  ended(failed: boolean): void;
}

/** A piece's loudness on the ear's scale: a quiet room is 0, a voice near the phone close to 1. */
export function loudness(x: Float32Array): number {
  let sum = 0;
  for (const v of x) sum += v * v;
  const db = 10 * Math.log10(sum / Math.max(1, x.length) + 1e-10);
  return Math.min(1, Math.max(0, (db + 50) / 42)) ** 1.5;
}

export async function listen(on: Hooks): Promise<Listening> {
  const said = new Transcript(),
    id = ++count;
  let live = true,
    last: (() => void) | null = null;
  const mic: Mic = await openMic(
    (x) => {
      if (!live) return;
      on.loud(loudness(x));
      send({ type: 'audio', x }, [x.buffer]);
    },
    () => live && on.ended(false),
  );
  wake();
  worker!.onmessage = ({ data }: MessageEvent<FromWorker>) => {
    if (data.type === 'error') {
      sleep(true);
      if (last) last();
      else if (live) on.ended(true);
      return;
    }
    if (data.id !== id) return;
    said.hear(data.events);
    if (live || last) on.words();
    if (data.last) last?.();
  };
  worker!.onerror = () => {
    sleep(true);
    if (last) last();
    else if (live) on.ended(true);
  };
  send({ type: 'start', id });
  const close = () => {
    live = false;
    mic.close();
  };
  return {
    said,
    async finish() {
      if (!live) return;
      close();
      await new Promise<void>((ok) => {
        const t = setTimeout(ok, LAST_WAIT);
        last = () => {
          clearTimeout(t);
          ok();
        };
        if (worker) send({ type: 'finish' });
        else last();
      });
      last = null;
      sleep();
    },
    drop() {
      close();
      send({ type: 'drop' });
      // a finish still waiting for its last words is over too
      last?.();
      last = null;
      sleep();
    },
  };
}
