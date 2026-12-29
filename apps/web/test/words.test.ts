import { describe, expect, it } from 'vitest';
import { Transcript, bare, joined, swapReading, type SpeechEvent } from '../src/voice/words';

const w = (t: string) => t.split(' ').map((text) => ({ text }));
const partial = (open: string, tail = ''): SpeechEvent => ({
  type: 'partial',
  open: open ? w(open) : [],
  tail: tail ? w(tail) : [],
});
const commit = (t: string): SpeechEvent => ({ type: 'commit', words: w(t) });
const ids = (t: Transcript) => Object.fromEntries(t.words.map((x) => [bare(x.text), x.id]));

describe('the words as they are heard', () => {
  it('keeps a word in its place while the sentence grows and changes around it', () => {
    const t = new Transcript();
    t.hear([partial('صبح با مامان')]);
    t.hear([partial('صبح با مامانم شروع')]);
    const before = ids(t);
    t.hear([partial('صبح با مامانم حرف می‌زنم.')]);
    const after = ids(t);
    for (const k of ['صبح', 'با', 'مامانم']) expect(after[k]).toBe(before[k]);
    // the word that turned stays where it stood
    expect(after['حرف']).toBe(before['شروع']);
    expect(t.text).toBe('صبح با مامانم حرف می‌زنم.');
  });

  it('remembers another reading only of a word that was settled, not of one still being said', () => {
    const t = new Transcript();
    t.hear([partial('صبح با مامان')]);
    t.hear([partial('صبح با مامانم شروع')]);
    t.hear([partial('صبح با مامانم حرف زدم و دلم از')]);
    expect(t.words.flatMap((x) => x.alts)).toEqual([]);
    t.hear([partial('صبح با مامانم حرف زدم و دلت براش تنگ')]);
    expect(t.words.filter((x) => x.alts.length).map((x) => [x.text, x.alts])).toEqual([['دلت', ['دلم']]]);
  });

  it('does not count punctuation as a change', () => {
    const t = new Transcript();
    t.hear([partial('دلم تنگ شد. بعدش سر')]);
    t.hear([partial('دلم تنگ شد بعدش سر کار')]);
    expect(t.text).toBe('دلم تنگ شد بعدش سر کار');
    expect(t.words.every((x) => !x.alts.length)).toBe(true);
  });

  it('a final sentence stays as it is, and the next one goes on after it', () => {
    const t = new Transcript();
    t.hear([partial('حالم خوبه ولی خستم')]);
    t.hear([commit('حالم خوبه.'), partial('ولی خسته‌ام')]);
    expect([t.settled, t.text]).toEqual([2, 'حالم خوبه. ولی خسته‌ام']);
    t.hear([partial('')]);
    expect(t.text).toBe('حالم خوبه.');
    t.hear([partial('امروز')]);
    t.hear([commit('امروز.')]);
    expect([t.settled, t.text]).toEqual([3, 'حالم خوبه. امروز.']);
    t.hear([]);
    expect(t.text).toBe('حالم خوبه. امروز.');
  });

  it('writes the word at the border of the two parts once, and drops «…»', () => {
    const t = new Transcript();
    t.hear([partial('دلم براش تنگ', 'تنگ شده...')]);
    expect(t.text).toBe('دلم براش تنگ شده');
  });

  it('puts a word right with its other reading, keeping its punctuation', () => {
    const x = { id: 0, text: 'نمی‌دونن؟', alts: ['نمی‌تونم', 'نمی‌دونم'] };
    swapReading(x, 'نمی‌دونم');
    expect(x).toEqual({ id: 0, text: 'نمی‌دونم؟', alts: ['نمی‌دونن', 'نمی‌تونم'] });
  });

  it('goes on after what was written with one space', () => {
    expect([joined('', 'الف'), joined('یک', 'دو'), joined('یک\n', 'دو'), joined('یک', '')]).toEqual(['', ' ', '', '']);
  });
});
