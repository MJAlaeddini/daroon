/**
 * Feelings said the way people say them: «هم آروم بودی، هم یه کم نگران», not «آرامش، نگرانی».
 * Every sentence in the app about how someone was is built here, so they all speak alike (docs/voice.md).
 */
import { labelOf } from './lexicon';

interface Said {
  /** what goes before «بودی»; a few feelings have no such word */
  adj?: string;
  /** those say it as a whole clause, the feeling between braces … */
  did?: string;
  /** … and another way when they come after something else */
  also?: string;
}
const SAID: Record<string, Said> = {
  آرامش: { adj: 'آروم' },
  آسودگی: { did: '{خیالت راحت} بود', also: '{خیالت} هم {راحت} بود' },
  سبکی: { adj: 'سبک' },
  رهایی: { adj: 'رها' },
  امید: { adj: 'امیدوار' },
  خوش‌بینی: { adj: 'خوش‌بین' },
  انتظار: { adj: 'چشم‌به‌راه' },
  انگیزه: { did: '{انگیزه} داشتی', also: '{انگیزه} هم داشتی' },
  خوشحالی: { adj: 'خوشحال' },
  شادی: { adj: 'شاد' },
  رضایت: { adj: 'راضی' },
  سرخوشی: { adj: 'سرخوش' },
  اشتیاق: { did: '{ذوق} داشتی', also: '{ذوق} هم داشتی' },
  هیجان: { did: '{هیجان} داشتی', also: '{هیجان} هم داشتی' },
  کنجکاوی: { adj: 'کنجکاو' },
  بی‌تابی: { adj: 'بی‌تاب' },
  صمیمیت: { adj: 'دلگرم' },
  نزدیکی: { did: 'حس {نزدیکی} داشتی', also: 'حس {نزدیکی} هم داشتی' },
  قدردانی: { adj: 'قدردان' },
  محبت: { did: 'دلت پر از {محبت} بود', also: 'دلت پر از {محبت} هم بود' },
  دلتنگی: { adj: 'دلتنگ' },
  حسرت: { did: '{حسرت} می‌خوردی', also: '{حسرت} هم می‌خوردی' },
  دلگیری: { adj: 'دلگیر' },
  تنهایی: { did: 'احساس {تنهایی} می‌کردی', also: 'احساس {تنهایی} هم می‌کردی' },
  غم: { adj: 'غمگین' },
  اندوه: { did: '{اندوه} داشتی', also: '{اندوه} هم داشتی' },
  دلشکستگی: { adj: 'دلشکسته' },
  بی‌حوصلگی: { adj: 'بی‌حوصله' },
  پشیمانی: { adj: 'پشیمون' },
  دلخوری: { adj: 'دلخور' },
  رنجش: { adj: 'رنجیده' },
  کلافگی: { adj: 'کلافه' },
  ناامیدی: { adj: 'ناامید' },
  خشم: { adj: 'عصبانی' },
  عصبانیت: { adj: 'عصبانی' },
  حرص: { did: '{حرص} می‌خوردی', also: '{حرص} هم می‌خوردی' },
  بیزاری: { adj: 'بیزار' },
  نگرانی: { adj: 'نگران' },
  دلشوره: { did: '{دلشوره} داشتی', also: '{دلشوره} هم داشتی' },
  دلهره: { did: '{دلهره} داشتی', also: '{دلهره} هم داشتی' },
  بلاتکلیفی: { adj: 'بلاتکلیف' },
  ترس: { did: '{می‌ترسیدی}', also: 'یه {ترسی} هم ته دلت بود' },
  هراس: { did: '{هراس} داشتی', also: '{هراس} هم داشتی' },
  ناامنی: { did: 'احساس {ناامنی} می‌کردی', also: 'احساس {ناامنی} هم می‌کردی' },
  بی‌پناهی: { adj: 'بی‌پناه' },
  سردرگمی: { adj: 'سردرگم' },
  گیجی: { adj: 'گیج' },
  دوگانگی: { adj: 'دودل' },
  پریشانی: { adj: 'پریشون' },
};

/** Puts the word of the feeling in its dress (a colour on the page, «» in a story); the rest of the sentence is ours. */
export type Dress = (word: string, key: string) => string;
const plain: Dress = (w) => w;

/** A word of one's own has no «… بودی»: it is quoted as it was written. */
const CUSTOM: Said = { did: 'حالت {*} بود', also: 'حالت {*} هم بود' };
const saidOf = (key: string): Said => SAID[key] ?? CUSTOM;
const clause = (text: string, key: string, dress: Dress): string =>
  text.replace(/\{([^}]*)\}/g, (_, w: string) =>
    w === '*' ? (dress === plain ? `«${labelOf(key)}»` : dress(labelOf(key), key)) : dress(w, key),
  );

export interface Felt {
  key: string;
  /** how strong, 1 to 5: the ends are said («یه کم»، «خیلی»), the middle is not */
  level?: number | null;
}
const much = (l?: number | null): string => (l === 1 ? 'یه ذره ' : l === 2 ? 'یه کم ' : l === 5 ? 'خیلی ' : '');

/** One feeling as a whole clause: «آروم بودی», «ذوق داشتی». */
export function sayOne(f: Felt, dress: Dress = plain): string {
  const s = saidOf(f.key);
  return much(f.level) + (s.adj ? `${dress(s.adj, f.key)} بودی` : clause(s.did!, f.key, dress));
}
/** One more feeling after something already said: «نگران هم بودی», «یه کم هم نگران بودی». */
export function sayAlso(f: Felt, dress: Dress = plain): string {
  const s = saidOf(f.key),
    m = much(f.level);
  if (!s.adj) return clause(s.also!, f.key, dress);
  return m ? `${m}هم ${dress(s.adj, f.key)} بودی` : `${dress(s.adj, f.key)} هم بودی`;
}
/** Up to three feelings in one sentence, in the order given, without its full stop. Empty for none. */
export function sayFeelings(list: readonly Felt[], dress: Dress = plain): string {
  // two words may be said alike (خشم and عصبانیت): once is enough
  const seen = new Set<string>(),
    l = list
      .filter((f) => {
        const w = saidOf(f.key).adj ?? f.key;
        return !seen.has(w) && !!seen.add(w);
      })
      .slice(0, 3);
  if (l.length < 2) return l[0] ? sayOne(l[0], dress) : '';
  const adj = (f: Felt) => saidOf(f.key).adj,
    bare = (f: Felt) => much(f.level) + dress(adj(f)!, f.key);
  if (l.length === 2)
    return adj(l[0]) && adj(l[1])
      ? `هم ${bare(l[0])} بودی، هم ${bare(l[1])}`
      : `هم ${sayOne(l[0], dress)}، هم ${sayOne(l[1], dress)}`;
  // the ones that go with «بودی» share it; the others follow with a verb of their own
  const a = l.filter(adj),
    b = l.filter((f) => !adj(f));
  if (a.length === 3) return `${bare(a[0])} بودی و ${bare(a[1])}، ${sayAlso(a[2], dress)}`;
  if (a.length === 2) return `${bare(a[0])} بودی و ${bare(a[1])}، ${sayAlso(b[0], dress)}`;
  const [first, ...rest] = a.length ? [a[0], ...b] : b;
  return [sayOne(first, dress), ...rest.map((f) => sayAlso(f, dress))].join('، ');
}
/** Whether `word` is how the sentences here say this feeling (or its own name). */
export const saysFeeling = (word: string, key: string): boolean => {
  const s = saidOf(key);
  return (
    word === labelOf(key) ||
    word === s.adj ||
    [s.did, s.also].some((t) => !!t && [...t.matchAll(/\{([^}]*)\}/g)].some((m) => m[1] === word))
  );
};

/** A moment of a day, as it is called. */
export function partOfDay(time: string): string {
  const h = +time.slice(0, 2);
  return h < 5 ? 'شب' : h < 11 ? 'صبح' : h < 15 ? 'ظهر' : h < 19 ? 'عصر' : 'شب';
}

export interface Moment {
  time: string;
  emotions: readonly Felt[];
}
/**
 * What a day has held so far, in one sentence: two moments that differ are told one after the other («صبح نگران بودی،
 * عصر آروم»), anything else together. Empty when nothing was named.
 */
export function sayDay(list: readonly Moment[], dress: Dress = plain): string {
  const named = [...list].filter((e) => e.emotions.length).sort((a, b) => (a.time < b.time ? -1 : 1)),
    parts = new Map<string, Felt[]>();
  // after midnight is the same night's word, but not the same moment as the evening before it
  const partKey = (t: string) => (+t.slice(0, 2) < 5 ? 'بعد از نیمه‌شب' : partOfDay(t));
  const gather = (into: Felt[], l: readonly Felt[]) => {
    for (const f of l) {
      const old = into.find((x) => x.key === f.key);
      // said more than once with a different strength: then no strength is said
      if (!old) into.push({ key: f.key, level: f.level });
      else if (much(old.level) !== much(f.level)) old.level = null;
    }
  };
  for (const e of named) {
    const k = partKey(e.time);
    if (!parts.has(k)) parts.set(k, []);
    gather(parts.get(k)!, e.emotions);
  }
  if (parts.size === 2) {
    const [[p1, a], [p2, b]] = [...parts],
      same = a.length === b.length && a.every((f) => b.some((x) => x.key === f.key));
    if (same && a.length === 1) return `${p1} ${sayOne({ key: a[0].key }, dress)}، ${p2} هم همین‌طور`;
    if (!same && a.length + b.length <= 3) {
      const adj = b.length === 1 && a.length === 1 && saidOf(a[0].key).adj && saidOf(b[0].key).adj;
      return `${p1} ${sayFeelings(a, dress)}، ${p2} ${adj ? much(b[0].level) + dress(adj, b[0].key) : sayFeelings(b, dress)}`;
    }
  }
  // the most said first, and among equals the order they came in
  const count = new Map<string, number>(),
    all: Felt[] = [];
  named.forEach((e) => {
    e.emotions.forEach((f) => count.set(f.key, (count.get(f.key) ?? 0) + 1));
    gather(all, e.emotions);
  });
  return sayFeelings(
    all.sort((a, b) => count.get(b.key)! - count.get(a.key)!),
    dress,
  );
}
