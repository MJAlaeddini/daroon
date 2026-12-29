import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/* One scale for the whole app: this keeps new styles on it. Alignment nudges (negative margins) and lengths inside
   calc() are not spacing and are left alone. */
const GAPS = new Set([0, 1, 4, 8, 12, 16, 24, 32, 48]);
const read = (f: string) => readFileSync(fileURLToPath(new URL(`../src/styles/${f}`, import.meta.url)), 'utf8');

describe.each(['app.css', 'auth.css', 'web.css'])('the scale in %s', (file) => {
  const decl = [...read(file).matchAll(/^\s+([a-z-]+): ([^;{}]+);$/gm)].map((m) => [m[1], m[2]] as const);
  it('spaces with 4 8 12 16 24 32 48', () => {
    const off = decl
      .filter(([p, v]) => /^((row-|column-)?gap|padding|margin)/.test(p) && !v.includes('('))
      .filter(([, v]) => [...v.matchAll(/(?<![\d.-])(\d+)px/g)].some((m) => !GAPS.has(+m[1])));
    expect(off).toEqual([]);
  });
  it('sets type in seven sizes and three weights', () => {
    const size = decl.filter(([p, v]) => p === 'font-size' && !/^var\(--t-[1-7]\)$|em$|^inherit$/.test(v));
    const weight = decl.filter(([p, v]) => p === 'font-weight' && !['400', '650', '800', 'inherit'].includes(v));
    expect([size, weight]).toEqual([[], []]);
  });
  it('rounds corners with four radii', () => {
    const off = decl.filter(
      ([p, v]) => p === 'border-radius' && !/^((var\(--r-[sml]\)|999px|50%|inherit|0)( |$))+$/.test(v),
    );
    expect(off).toEqual([]);
  });
});
