import { describe, expect, it } from 'vitest';
import {
  CORE_KEYS,
  EXTRA,
  REFINE,
  labelOf,
  sayAlso,
  sayDay,
  sayFeelings,
  sayOne,
  saysFeeling,
  type Felt,
} from '../src';

const f = (...l: (string | [string, number])[]): Felt[] =>
  l.map((x) => (typeof x === 'string' ? { key: x } : { key: x[0], level: x[1] }));
const at = (time: string, ...l: (string | [string, number])[]) => ({ time, emotions: f(...l) });

describe('feelings said as people say them', () => {
  it('knows every word of the app; only a word of one’s own is quoted', () => {
    for (const key of [...CORE_KEYS, ...Object.values(REFINE).flat(), ...Object.keys(EXTRA)])
      for (const s of [sayOne({ key }), sayAlso({ key })]) {
        expect(s, key).not.toMatch(/[«»{}*]|undefined/);
        expect(s, key).toMatch(/(ی|بود)$/);
      }
    expect(sayOne({ key: 'custom:دمغ' })).toBe('حالت «دمغ» بود');
  });
  it('joins two with «هم … هم» and gives three room to breathe', () => {
    expect(sayFeelings([])).toBe('');
    expect(sayFeelings(f('آرامش'))).toBe('آروم بودی');
    expect(sayFeelings(f('آرامش', 'نگرانی'))).toBe('هم آروم بودی، هم نگران');
    expect(sayFeelings(f('ترس', 'اشتیاق'))).toBe('هم می‌ترسیدی، هم ذوق داشتی');
    expect(sayFeelings(f('آرامش', 'امید', 'نگرانی'))).toBe('آروم بودی و امیدوار، نگران هم بودی');
    expect(sayFeelings(f('ترس', 'غم', 'اشتیاق'))).toBe('غمگین بودی، یه ترسی هم ته دلت بود، ذوق هم داشتی');
  });
  it('says only the ends of how strong, and never the same word twice', () => {
    expect(sayFeelings(f(['آرامش', 5], ['نگرانی', 2]))).toBe('هم خیلی آروم بودی، هم یه کم نگران');
    expect(sayFeelings(f(['غم', 3]))).toBe('غمگین بودی');
    expect(sayFeelings(f('خشم', 'عصبانیت'))).toBe('عصبانی بودی');
  });
  it('dresses only the word of the feeling', () => {
    const dress = (w: string, k: string) => `<${labelOf(k)}:${w}>`;
    expect(sayFeelings(f(['آرامش', 2], 'اشتیاق'), dress)).toBe('هم یه کم <آرامش:آروم> بودی، هم <اشتیاق:ذوق> داشتی');
    expect(sayOne({ key: 'custom:دمغ' }, dress)).toBe('حالت <دمغ:دمغ> بود');
    expect(saysFeeling('آروم', 'آرامش') && saysFeeling('ذوق', 'اشتیاق') && !saysFeeling('آروم', 'غم')).toBe(true);
  });
});

describe('a day told back', () => {
  it('tells two different moments one after the other', () => {
    expect(sayDay([at('18:00', 'آرامش'), at('09:00', 'نگرانی')])).toBe('صبح نگران بودی، عصر آروم');
    expect(sayDay([at('09:00', 'نگرانی'), at('18:00', 'نگرانی')])).toBe('صبح نگران بودی، عصر هم همین‌طور');
  });
  it('tells the rest together, the most said first', () => {
    expect(sayDay([at('09:00', 'غم'), at('13:00', 'آرامش'), at('18:00', 'آرامش')])).toBe('هم آروم بودی، هم غمگین');
    expect(sayDay([at('09:00', ['غم', 5]), at('10:00', ['غم', 2])])).toBe('غمگین بودی');
  });
  it('has nothing to say about moments without a name', () => {
    expect(sayDay([at('09:00')])).toBe('');
    expect(sayDay([at('09:00'), at('18:00', 'امید')])).toBe('امیدوار بودی');
  });
});
