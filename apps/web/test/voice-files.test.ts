import { afterEach, beforeEach, expect, test, vi } from 'vitest';

/* The download of the speech model: a dropped line, and giving up and trying again, go on from the last byte. */
const body = Uint8Array.from({ length: 10 }, (_, i) => i);
vi.mock('../voice-files.json', async () => {
  const { createHash } = await import('node:crypto');
  const file = {
    size: 10,
    sha256: createHash('sha256')
      .update(Uint8Array.from({ length: 10 }, (_, i) => i))
      .digest('hex'),
  };
  return {
    default: {
      commit: '1234567890',
      files: { 'fa.model': file, 'vad.model': file, 'tinyasr.wasm': file, 'tinyasr-relaxed.wasm': file },
    },
  };
});

const kept = new Map<string, Response>();
let asked: string[] = [],
  /** how many bytes each answer carries before the line drops; none left: the whole rest */
  cuts: number[] = [];
beforeEach(() => {
  vi.useFakeTimers();
  kept.clear();
  asked = [];
  const cache = { match: async (u: string) => kept.get(u), put: async (u: string, r: Response) => void kept.set(u, r) };
  vi.stubGlobal('caches', { open: async () => cache, has: async () => true, keys: async () => [] });
  vi.stubGlobal('fetch', async (_url: string, o: { headers?: { range?: string } }) => {
    const from = Number(o.headers?.range?.match(/\d+/)?.[0] ?? 0),
      cut = cuts.shift();
    asked.push(`${from}`);
    return new Response(body.slice(from, cut === undefined ? 10 : from + cut), { status: from ? 206 : 200 });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('a dropped line goes on from the last byte', async () => {
  const { getFiles, haveFiles } = await import('../src/voice/files');
  cuts = [4];
  const seen: number[] = [],
    all = getFiles((p) => seen.push(p));
  await vi.runAllTimersAsync();
  await all;
  expect(asked).toEqual(['0', '4', '0', '0']);
  expect(seen.at(-1)).toBe(1);
  expect(seen).toEqual([...seen].sort((a, b) => a - b));
  expect(await haveFiles()).toBe(true);
});

test('after giving up, trying again keeps what had arrived', async () => {
  const { getFiles } = await import('../src/voice/files');
  cuts = [3, 1, 1, 1, 1];
  const first = expect(getFiles(() => {})).rejects.toThrow();
  await vi.runAllTimersAsync();
  await first;
  expect(asked).toEqual(['0', '3', '4', '5', '6']);
  asked = [];
  const again = getFiles(() => {});
  await vi.runAllTimersAsync();
  await again;
  expect(asked[0]).toBe('7');
});
