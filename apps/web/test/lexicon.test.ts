import { describe, expect, it } from 'vitest';
import { CORE_KEYS, EXTRA, REFINE } from '@daroon/shared';
import { CORE_DEF, LEX, lex, palFor, WORD_COLOUR } from '../src/domain/lexicon';
import { hexToLab, toLin } from '../src/core/color';

const lum = (h: string) =>
  [0.2126, 0.7152, 0.0722].reduce((s, k, i) => s + k * toLin(parseInt(h.slice(1 + i * 2, 3 + i * 2), 16) / 255), 0);
const contrast = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

describe('lexicon', () => {
  it('draws the same twelve core words the server accepts', () => {
    expect(CORE_DEF.map((d) => d[0])).toEqual([...CORE_KEYS]);
  });
  it('gives every known word a form and a three-colour palette', () => {
    for (const k of [...CORE_KEYS, ...Object.values(REFINE).flat(), ...Object.keys(EXTRA)]) {
      expect(LEX[k], k).toBeTruthy();
      expect(palFor(k)).toHaveLength(3);
    }
  });
  it('makes a stable form for a word of the person’s own', () => {
    const a = lex('custom:بی‌حس'),
      b = lex('custom:بی‌حس');
    expect(a).toBe(b);
    expect(a.custom).toBe(true);
  });
  it('gives each feeling a colour of its own, readable on its ground', () => {
    const words = Object.keys(WORD_COLOUR);
    expect(words.sort()).toEqual([...CORE_KEYS].sort());
    for (const [side, ground] of [
      [0, '#110e18'],
      [1, '#f8f6f4'],
    ] as const) {
      const labs = words.map((w) => hexToLab(WORD_COLOUR[w][side]));
      for (const w of words) expect(contrast(WORD_COLOUR[w][side], ground), w).toBeGreaterThan(4.5);
      for (let i = 0; i < labs.length; i++)
        for (let j = i + 1; j < labs.length; j++)
          expect(Math.hypot(...labs[i].map((x, k) => x - labs[j][k])), `${words[i]} / ${words[j]}`).toBeGreaterThan(
            0.045,
          );
    }
  });
});
