import { describe, expect, it } from 'vitest';
import { MONTH_RULES, monthFacts } from '../src/month';
import { chanceOf, findPatterns, type PatternEntry } from '../src/insights';
import { keyOfJ } from '../src/jalali';

/** One check-in on a day of Azar 1405 (30 days); `d` may run into the months around it. */
const at = (d: number, keys: string[], scenes: string[] = []): PatternEntry => ({
  day: d < 1 ? keyOfJ(1405, 8, 30 + d) : d > 30 ? keyOfJ(1405, 10, d - 30) : keyOfJ(1405, 9, d),
  emotions: keys.map((key) => ({ key })),
  scenes,
});
const azar = (l: PatternEntry[]) => monthFacts(l, 1405, 9);

/** Hurt that comes with family, lasts `len` days, and is gone the day friends are there; calm in between. */
function hurtMonths(len: number): PatternEntry[] {
  const l: PatternEntry[] = [];
  for (let d = -29; d <= 30; d++) {
    const p = (d + 29) % 10;
    if (p >= 4 && p < 4 + len) l.push(at(d, ['دلخوری'], ['family']));
    else if (p === 4 + len) l.push(at(d, ['صمیمیت'], ['friends']));
    else l.push(at(d, ['آرامش'], ['alone']));
  }
  return l;
}

describe('a month in facts', () => {
  it('says nothing before there are enough written days', () => {
    const f = azar([1, 2, 3, 4].map((d) => at(d, ['غم'])));
    expect(f).toEqual({ days: 4, most: null, stay: [], relief: null, shift: null });
    // two check-ins in one day are one day, one with no word is none, and a deleted one is gone
    const more = azar([
      at(1, ['غم']),
      at(1, ['غم']),
      at(2, []),
      { ...at(3, ['غم']), deletedAt: '2026-12-01T10:00:00Z' },
    ]);
    expect(more.days).toBe(1);
  });

  it('counts the feeling that came on most days, finer words with their family', () => {
    const l = [1, 2, 3].map((d) => at(d, ['آرامش'])).concat(at(4, ['آسودگی']), at(5, ['غم']), at(31, ['غم']));
    expect(azar(l).most).toEqual({ keys: ['آرامش'], days: 4 });
    const tie = [1, 2, 3].map((d) => at(d, ['آرامش', 'امید'])).concat([4, 5].map((d) => at(d, ['غم'])));
    expect(azar(tie).most).toEqual({ keys: ['آرامش', 'امید'], days: 3 });
    // three in front is no answer
    expect(azar([1, 2, 3, 4, 5].map((d) => at(d, ['آرامش', 'امید', 'غم']))).most).toBeNull();
  });

  it('measures how long a hard feeling stays, and only when it was seen to go', () => {
    expect(azar(hurtMonths(3)).stay).toEqual([{ key: 'دلخوری', days: 3, runs: 3 }]);
    // hurt on scattered days with nothing written after them: nobody knows when it went
    expect(azar([1, 6, 11, 16, 21, 26].map((d) => at(d, ['دلخوری']))).stay).toEqual([]);
  });

  it('puts the quickest and the slowest side by side', () => {
    const l = hurtMonths(3).map((e, i) => (i % 10 === 1 ? { ...e, emotions: [{ key: 'نگرانی' }] } : e));
    expect(azar(l).stay.map((s) => [s.key, s.days])).toEqual([
      ['نگرانی', 1],
      ['دلخوری', 3],
    ]);
  });

  it('finds what the day was like when a feeling lifted, and what came instead', () => {
    expect(azar(hurtMonths(2)).relief).toEqual({
      hard: 'دلخوری',
      scene: 'friends',
      hits: 6,
      runs: 6,
      key: 'صمیمیت',
    });
    // friends every day: they were there when it lifted, but also all the other days
    const always = hurtMonths(2).map((e) => ({ ...e, scenes: ['friends'] }));
    expect(azar(always).relief).toBeNull();
  });

  it('tells a lighter second half from an even month', () => {
    const l = Array.from({ length: 30 }, (_, i) => at(i + 1, [i < 15 && i % 4 ? 'نگرانی' : 'آرامش']));
    const s = azar(l).shift!;
    expect([s.early, s.late]).toEqual([
      { hard: 11, days: 15 },
      { hard: 0, days: 15 },
    ]);
    expect(s.light[3]).toBe(1);
    expect(s.light).toHaveLength(4);
    expect(azar(Array.from({ length: 30 }, (_, i) => at(i + 1, [i % 2 ? 'نگرانی' : 'آرامش']))).shift).toBeNull();
  });
});

describe('chance', () => {
  it('is Fisher’s exact test on one side', () => {
    // all 3 of 3 here and none of 3 there: 1 way out of 20
    expect(chanceOf(3, 3, 0, 3)).toBeCloseTo(0.05, 10);
    expect(chanceOf(0, 5, 3, 9)).toBeCloseTo(1, 10);
  });

  it('keeps most made-up diaries without any pattern quiet', () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
      any = <T>(l: T[]) => l[Math.floor(rnd() * l.length)];
    let spoke = 0;
    for (let n = 0; n < 200; n++) {
      const l = Array.from({ length: 60 }, (_, i) =>
        at(
          (i % 30) + 1,
          [any(['آرامش', 'امید', 'نگرانی', 'غم', 'دلخوری'])],
          [any(['family', 'work', 'alone', 'friends'])],
        ),
      );
      if (findPatterns(l).length) spoke++;
      if (azar(l).relief) spoke++;
    }
    expect(MONTH_RULES.reliefChance).toBeLessThan(0.01);
    expect(spoke).toBeLessThan(200 * 0.1);
  });
});
