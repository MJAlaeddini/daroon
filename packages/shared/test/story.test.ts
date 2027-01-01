import { describe, expect, it } from 'vitest';
import { normStory, quoteOf, storyPrompt, tellWeek, type WeekEntry } from '../src/story';
import { SyncedEntry, StoryRequest } from '../src/schemas';
import { familyOf, isKnownEmotion } from '../src/lexicon';

const entries = [
  {
    day: '2026-10-17',
    time: '09:10',
    emotions: [{ key: 'امید' }, { key: 'نگرانی' }],
    context: null,
    note: 'یه روز شلوغ',
  },
  { day: '2026-10-18', time: '22:40', emotions: [{ key: 'امید' }], context: { name: 'فکرها', value: 'کارها' } },
  { day: '2026-10-19', time: '13:00', emotions: [], context: null },
];

describe('story', () => {
  it('builds a prompt with the allowed words and the week range', () => {
    const p = storyPrompt('2026-10-17', entries, ['امید', 'نگرانی']);
    expect(p).toContain('["امید","نگرانی"]');
    expect(p).toContain('۲۵ مهر');
  });
  it('validates writer output and drops unknown labels', () => {
    const s = normStory(
      { title: 'هفته', pages: [{ emotion: 'امید', text: ' الف ' }, { emotion: 'x', text: 'ب' }, { text: '' }] },
      ['امید'],
    );
    expect(s.pages).toEqual([
      { label: 'امید', text: 'الف' },
      { label: null, text: 'ب' },
    ]);
    expect(() => normStory({ pages: [{ text: 'a' }] }, [])).toThrow();
  });
});

const e = (day: string, time: string, words: string[], more: Partial<WeekEntry> = {}): WeekEntry => ({
  id: day + time,
  day,
  time,
  emotions: words.map((key) => ({ key })),
  context: null,
  ...more,
});
/** Saturday 28 Azar to Friday 4 Dey 1405; nothing on Monday. */
const week = [
  e('2026-12-19', '10:00', ['نگرانی'], { scenes: ['work'] }),
  e('2026-12-20', '18:00', ['نگرانی', 'دلتنگی'], { scenes: ['work'] }),
  e('2026-12-22', '23:10', ['غم'], { scenes: ['alone'], intensity: 3, note: 'دلم می‌خواست یکی فقط گوش بده. خسته‌ام.' }),
  e('2026-12-23', '20:00', ['امید', 'صمیمیت'], { scenes: ['friends'] }),
  e('2026-12-24', '12:00', ['آرامش']),
  e('2026-12-25', '17:00', ['آرامش', 'خوشحالی'], { scenes: ['family'] }),
];

describe('a week told from its entries', () => {
  const t = tellWeek(week),
    by = (k: string) => t.pages.find((p) => p.kind === k)!;
  it('finds how it began, where, a line of their own, the turn and what followed, in order', () => {
    expect(t.title).toBe('از نگرانی تا آرامش');
    expect(t.pages.map((p) => p.kind)).toEqual(['start', 'moment', 'turn', 'after', 'end']);
    expect(by('start').text).toBe(
      'هفته‌ات رو با «نگرانی» شروع کردی. یکشنبه هم «نگران» بودی، هم «دلتنگ». هر بار که «نگران» بودی، سر کار یا درس بودی.',
    );
    expect(by('turn')).toMatchObject({ days: ['2026-12-23'], key: 'امید', from: 'غم', say: 'بعد، چهارشنبه شد.' });
    expect(by('turn').text).toBe('با دوستات بودی. اولین بار توی این هفته بود که «امیدوار» بودی.');
    expect(by('after').text).toBe('پنجشنبه «آروم» بودی. جمعه، کنار خانواده، هم «آروم» بودی، هم «خوشحال».');
    expect(by('end').text).toBe('چهارشنبه چی فرق داشت؟');
  });
  it('gives a setting its own page when it is about another feeling', () => {
    const o = tellWeek([
      e('2026-12-19', '10:00', ['آرامش']),
      e('2026-12-20', '10:00', ['آرامش', 'نگرانی'], { scenes: ['work'] }),
      e('2026-12-21', '10:00', ['آرامش', 'نگرانی'], { scenes: ['work'] }),
    ]);
    expect(o.pages[1]).toMatchObject({ kind: 'where', key: 'نگرانی', days: ['2026-12-20', '2026-12-21'] });
  });
  it('points at the note and never copies it', () => {
    expect(by('moment')).toMatchObject({ entry: '2026-12-2223:10', text: 'سه‌شنبه شب نوشتی' });
    expect(JSON.stringify(t)).not.toContain('گوش بده');
    expect(quoteOf(week[2].note)).toBe('دلم می‌خواست یکی فقط گوش بده');
    expect(quoteOf('خب')).toBeNull();
    expect(quoteOf('کلمه '.repeat(40))!.length).toBeLessThanOrEqual(91);
  });
  it('claims no change where there was none', () => {
    const same = tellWeek([week[0], week[1], e('2026-12-22', '09:00', ['نگرانی'])]);
    expect(same.pages.map((p) => p.kind)).toEqual(['start', 'end']);
    expect(same.title).toBe('هفته‌ای به رنگ نگرانی');
    expect(same.pages[0].text).toContain('یکشنبه و سه‌شنبه هم هنوز «نگران» بودی.');
  });
  it('tells a change toward heavier feelings in the same plain way', () => {
    const down = tellWeek([e('2026-12-19', '10:00', ['خوشحالی']), e('2026-12-23', '10:00', ['خشم'])]);
    expect(down.title).toBe('از خوشحالی تا خشم');
    expect(down.pages[1].text).toBe('اولین بار توی این هفته بود که «عصبانی» بودی.');
  });
  it('has something to say about unnamed moments and one busy day', () => {
    const none = tellWeek([e('2026-12-19', '10:00', []), e('2026-12-19', '12:00', [])]);
    expect(none.title).toBe('یه هفته‌ی بی‌اسم');
    expect(none.pages).toHaveLength(2);
    const one = tellWeek([e('2026-12-21', '10:00', ['custom:بی‌حس']), e('2026-12-21', '12:00', [])]);
    expect(one.pages[0].text).toBe('این هفته اولین بار دوشنبه نوشتی. حالت «بی‌حس» بود.');
    expect(one.pages[1].text).toContain('یه بار هم حالت اسم نداشت');
  });
});

describe('schemas', () => {
  it('accepts a saved entry and rejects unknown words', () => {
    const e = {
      id: 'mfx1abc23',
      day: '2026-10-23',
      time: '09:15',
      emotions: [{ key: 'رهایی', parent: 'آرامش' }],
      unnamed: false,
      createdAt: '2026-10-23T05:45:00.000Z',
      updatedAt: '2026-10-23T05:45:00.000Z',
    };
    expect(SyncedEntry.parse(e).emotions[0].color).toBeNull();
    expect(() => SyncedEntry.parse({ ...e, emotions: [{ key: 'nonsense' }] })).toThrow();
    expect(SyncedEntry.parse({ ...e, emotions: [{ key: 'custom:بی‌حس', custom: true }] }).emotions[0].custom).toBe(
      true,
    );
  });
  it('limits story requests', () => {
    expect(() => StoryRequest.parse({ week: '2026-10-17', entries: [], weekKeys: [] })).toThrow();
  });
  it('knows word families', () => {
    expect(familyOf('دلهره')).toBe('نگرانی');
    expect(familyOf('پشیمانی')).toBe('غم');
    expect(isKnownEmotion('custom:x')).toBe(false);
  });
});
