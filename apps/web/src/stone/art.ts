/* The stones as the owner designed them, redrawn at full size for both grounds (scripts/stones):
 *   art/night/<id>.webp  light on black, 1024²
 *   art/day/<id>.webp    the same stone as tinted glass, 2048 × 1024: premultiplied colour | coverage as grey
 *   art/outlines.json    how far each body reaches in 256 directions from its centre (units: half the image)
 * Besides the twelve single stones there are fifteen painted mixes, named by their feelings in alphabetical order
 * («anger-sadness»); every other choice is mixed from the singles in the shader. */
import outlines from './art/outlines.json';
import { EMOTION_IDS, type EmotionId } from './presets';

export type Theme = 'dark' | 'light';
/** a painted mix: its feelings' ids, sorted and joined with «-» */
export type MixId = `${EmotionId}-${string}`;
export type ArtId = EmotionId | MixId;

export const OUTLINE_BINS = 256;
export const ART = outlines as unknown as Record<ArtId, { center: [number, number]; outline: number[] }>;
export const MIX_IDS = (Object.keys(ART) as ArtId[]).filter((id): id is MixId => id.includes('-')).sort();
export const mixMembers = (id: MixId): EmotionId[] => id.split('-') as EmotionId[];

const files = import.meta.glob<string>('./art/*/*.webp', { eager: true, query: '?url', import: 'default' });
export const artUrl = (id: ArtId, theme: Theme): string =>
  files[`./art/${theme === 'dark' ? 'night' : 'day'}/${id}.webp`];

/** The outline of a stone at angle `a` (radians, counter-clockwise from +x), interpolated between samples. */
export function outlineAt(id: ArtId, a: number): number {
  const o = ART[id].outline,
    n = o.length;
  const f = (((a / (2 * Math.PI)) % 1) + 1) % 1;
  const x = f * n,
    i = Math.floor(x),
    t = x - i;
  return o[i % n] * (1 - t) + o[(i + 1) % n] * t;
}

/* ── loading ── */
interface Entry {
  im: HTMLImageElement | null;
  state: 'loading' | 'ready' | 'failed';
  done: Promise<void>;
}
const entries = new Map<string, Entry>();
const RETRIES = 2;

function request(id: ArtId, theme: Theme): Entry {
  const key = `${theme}/${id}`;
  const have = entries.get(key);
  if (have) return have;
  const e: Entry = { im: null, state: 'loading', done: Promise.resolve() };
  entries.set(key, e);
  e.done = new Promise((res) => {
    const attempt = (left: number) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => {
        const ready = () => {
          e.im = im;
          e.state = 'ready';
          res();
        };
        /* decoded before its first use, so uploading it never holds up a frame */
        im.decode().then(ready, ready);
      };
      im.onerror = () => {
        if (left) setTimeout(() => attempt(left - 1), 1200);
        else {
          e.state = 'failed';
          res();
        }
      };
      im.src = artUrl(id, theme);
    };
    attempt(RETRIES);
  });
  return e;
}
/** A stone's painting for a ground, or undefined while it loads (asking for it starts loading it). */
export const artImage = (id: ArtId, theme: Theme): HTMLImageElement | undefined => request(id, theme).im ?? undefined;
export type ArtState = Entry['state'];
export const artState = (id: ArtId, theme: Theme): ArtState => request(id, theme).state;
/* what could not be fetched is asked for again once the connection is back */
if (typeof addEventListener === 'function')
  addEventListener('online', () => {
    for (const [k, e] of entries) if (e.state === 'failed') entries.delete(k);
  });

async function loadMixes(theme: Theme): Promise<void> {
  for (const id of MIX_IDS) await request(id, theme).done;
}
const loads = new Map<Theme, Promise<void>>();
/** Loads the twelve single stones for a ground (once) and resolves when they can be drawn; the painted mixes follow
    in the background, one at a time. */
export function loadArt(theme: Theme): Promise<void> {
  let p = loads.get(theme);
  if (!p) {
    p = Promise.all(EMOTION_IDS.map((id) => request(id, theme).done)).then(() => void loadMixes(theme));
    loads.set(theme, p);
  }
  return p;
}
