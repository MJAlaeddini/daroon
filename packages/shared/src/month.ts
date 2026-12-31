/**
 * What a month of check-ins looked like, as a few facts: which feeling came on most days, which hard feelings pass and
 * which stay, what the day was like when one lifted, and whether the end of the month was lighter than its start. It is
 * counting, not a cause, and each fact is left out when there is too little to count.
 */
import { SCENE_IDS, chanceOf, type PatternEntry, type SceneId } from './insights';
import { dateOfKey, jMonthLen, jOfKey, keyAdd, keyOfJ } from './jalali';
import { familyOf } from './lexicon';

export const HARD_KEYS: readonly string[] = ['سردرگمی', 'نگرانی', 'ترس', 'خشم', 'دلخوری', 'غم', 'دلتنگی'];
const isHard = (k: string) => HARD_KEYS.includes(k);

/**
 * `minDays`: written days before a month says anything. `gap`: a run of days goes on over at most one unwritten day.
 * `runs`: how often a feeling must have come and gone. `reach`: how many days back «what the day was like» looks.
 */
export const MONTH_RULES = {
  minDays: 5,
  gap: 2,
  runs: 3,
  reach: 90,
  reliefShare: 0.65,
  reliefChance: 0.003,
  half: 15,
  shift: 0.35,
};

/** How long a hard feeling usually stayed: the middle length of its runs, in days. */
export interface Stay {
  key: string;
  days: number;
  runs: number;
}
/** A hard feeling that, `hits` times out of `runs`, was gone on a day with this setting. `key` is what came instead. */
export interface Relief {
  hard: string;
  scene: SceneId;
  hits: number;
  runs: number;
  key: string | null;
}
export interface HalfCount {
  hard: number;
  days: number;
}
export interface MonthFacts {
  /** Days with at least one word. */
  days: number;
  /** The feeling (two, when they tie) that came on most days; none when more than two tie. */
  most: { keys: string[]; days: number } | null;
  /** None, one, or the quickest and the slowest to pass. */
  stay: Stay[];
  relief: Relief | null;
  /**
   * Hard days in the first half and in the rest, when they clearly differ; `light` is the share of days without a hard
   * feeling in each quarter of the month (null where nothing was written).
   */
  shift: { early: HalfCount; late: HalfCount; light: (number | null)[] } | null;
}

interface Day {
  day: string;
  f: Set<string>;
  s: Set<string>;
}
const apart = (a: string, b: string) => Math.round((dateOfKey(b).getTime() - dateOfKey(a).getTime()) / 864e5);

function daysOf(list: PatternEntry[]): Day[] {
  const m = new Map<string, Day>();
  for (const e of list) {
    if (e.deletedAt || !e.emotions.length) continue;
    const d = m.get(e.day) ?? { day: e.day, f: new Set<string>(), s: new Set<string>() };
    for (const x of e.emotions) d.f.add(familyOf(x.key) ?? x.key);
    for (const s of e.scenes ?? []) d.s.add(s);
    m.set(e.day, d);
  }
  return [...m.values()].sort((a, b) => (a.day < b.day ? -1 : 1));
}
/** Every time a feeling came and was then seen gone: its first day, how many days it lasted, and the first day without it. */
function runsOf(days: Day[], key: string): { from: string; len: number; end: Day }[] {
  const out: { from: string; len: number; end: Day }[] = [];
  let from: string | null = null;
  days.forEach((d, i) => {
    if (!d.f.has(key)) return;
    from ??= d.day;
    const next = days[i + 1];
    const seen = !!next && apart(d.day, next.day) <= MONTH_RULES.gap;
    if (seen && next.f.has(key)) return;
    if (seen) out.push({ from, len: apart(from, d.day) + 1, end: next });
    from = null;
  });
  return out;
}
function stays(days: Day[], from: string): Stay[] {
  const out: Stay[] = [];
  for (const key of HARD_KEYS) {
    const len = runsOf(days, key)
      .filter((r) => r.from >= from)
      .map((r) => r.len)
      .sort((a, b) => a - b);
    if (len.length < MONTH_RULES.runs) continue;
    const mid = len[(len.length - 1) >> 1];
    // «one day» has to be true of most of them
    if (mid === 1 && len.filter((l) => l === 1).length / len.length < 2 / 3) continue;
    out.push({ key, days: mid, runs: len.length });
  }
  out.sort((a, b) => a.days - b.days || b.runs - a.runs);
  if (out.length < 2) return out;
  const slow = out.filter((s) => s.days === out[out.length - 1].days)[0];
  if (slow.days > out[0].days) return [out[0], slow];
  return [out.reduce((a, b) => (b.runs > a.runs ? b : a))];
}
function relief(days: Day[]): Relief | null {
  const R = MONTH_RULES;
  let best: (Relief & { p: number }) | null = null;
  for (const hard of HARD_KEYS) {
    const runs = runsOf(days, hard);
    if (runs.length < R.runs) continue;
    const ends = new Set(runs.map((r) => r.end)),
      rest = days.filter((d) => !ends.has(d));
    for (const scene of SCENE_IDS) {
      if (scene === 'body') continue;
      const on = runs.filter((r) => r.end.s.has(scene));
      if (on.length < R.runs || on.length / runs.length < R.reliefShare) continue;
      const p = chanceOf(on.length, runs.length, rest.filter((d) => d.s.has(scene)).length, rest.length);
      if (p > R.reliefChance || (best && best.p <= p)) continue;
      const came = new Map<string, number>();
      for (const r of on) for (const k of r.end.f) if (!isHard(k)) came.set(k, (came.get(k) ?? 0) + 1);
      const key = [...came].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
      best = { hard, scene, hits: on.length, runs: runs.length, key, p };
    }
  }
  if (!best) return null;
  const { p: _p, ...found } = best;
  return found;
}

export function monthFacts(list: PatternEntry[], jy: number, jm: number): MonthFacts {
  const R = MONTH_RULES,
    from = keyOfJ(jy, jm, 1),
    to = keyOfJ(jy, jm, jMonthLen(jy, jm)),
    all = daysOf(list),
    month = all.filter((d) => d.day >= from && d.day <= to),
    facts: MonthFacts = { days: month.length, most: null, stay: [], relief: null, shift: null };
  if (month.length < R.minDays) return facts;

  const freq = new Map<string, number>();
  for (const d of month) for (const k of d.f) freq.set(k, (freq.get(k) ?? 0) + 1);
  const top = Math.max(...freq.values()),
    keys = [...freq].filter(([, n]) => n === top).map(([k]) => k);
  if (top >= 3 && keys.length <= 2) facts.most = { keys, days: top };

  // a run may end just after the month does
  const until = all.filter((d) => d.day <= keyAdd(to, R.gap));
  facts.stay = stays(
    until.filter((d) => d.day >= from),
    from,
  );
  facts.relief = relief(until.filter((d) => d.day >= keyAdd(to, -R.reach)));

  const half = (part: Day[]): HalfCount => ({
      hard: part.filter((d) => [...d.f].some(isHard)).length,
      days: part.length,
    }),
    early = half(month.filter((d) => jOfKey(d.day).jd <= R.half)),
    late = half(month.filter((d) => jOfKey(d.day).jd > R.half));
  if (
    Math.min(early.days, late.days) >= R.minDays &&
    Math.abs(early.hard / early.days - late.hard / late.days) >= R.shift
  ) {
    const quarter = [0, 1, 2, 3].map((q) =>
      half(month.filter((d) => Math.min(3, ((jOfKey(d.day).jd - 1) / 7.5) | 0) === q)),
    );
    facts.shift = { early, late, light: quarter.map((q) => (q.days ? 1 - q.hard / q.days : null)) };
  }
  return facts;
}
