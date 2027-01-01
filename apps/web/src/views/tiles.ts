/**
 * «آذرِ تو»: a month as a few glass tiles, each saying one thing in plain words. The facts are counted in
 * `monthFacts` (packages/shared); here they become sentences. A tile is left out when its fact isn't there.
 */
import {
  J_MONTHS,
  MONTH_RULES,
  SCENE_WHEN,
  fa,
  isCustomEmotion,
  jOfKey,
  labelOf,
  monthFacts,
  sayFeelings,
  todayKey,
  type CoreKey,
  type MonthFacts,
  type Pattern,
  type SceneId,
  type Stay,
} from '@daroon/shared';
import { esc } from '../core/util';
import { cvars } from '../domain/lexicon';
import { stone } from '../features/stories';
import { hey } from '../features/name';
import { S } from '../state/app';
import { DB, visible } from '../state/store';
import { wordVars } from './explore';
import { shownPatterns } from './patterns';

/** How each feeling reads as «when you get …», as «… more» beside a setting, and as something you have. */
const WORDS: Record<CoreKey, { when: string; more: string; yours: string }> = {
  آرامش: { when: 'آروم که می‌شی', more: 'آروم‌تری', yours: 'آرامشت' },
  امید: { when: 'امیدوار که می‌شی', more: 'امیدوارتری', yours: 'امیدت' },
  خوشحالی: { when: 'خوشحال که می‌شی', more: 'خوشحال‌تری', yours: 'خوشحالیت' },
  اشتیاق: { when: 'ذوق که می‌کنی', more: 'ذوقت بیشتره', yours: 'ذوقت' },
  سردرگمی: { when: 'سردرگم که می‌شی', more: 'سردرگم‌تری', yours: 'سردرگمیت' },
  نگرانی: { when: 'نگران که می‌شی', more: 'نگران‌تری', yours: 'نگرانیت' },
  ترس: { when: 'ترس که میاد سراغت', more: 'ترست بیشتره', yours: 'ترست' },
  خشم: { when: 'عصبانی که می‌شی', more: 'عصبانی‌تری', yours: 'خشمت' },
  دلخوری: { when: 'دلخور که می‌شی', more: 'دلخورتری', yours: 'دلخوریت' },
  غم: { when: 'غمگین که می‌شی', more: 'غمگین‌تری', yours: 'غمت' },
  دلتنگی: { when: 'دلتنگ که می‌شی', more: 'دلتنگ‌تری', yours: 'دلتنگیت' },
  صمیمیت: { when: 'دلگرم که می‌شی', more: 'دلت گرم‌تره', yours: 'صمیمیتت' },
};
const wordsOf = (k: string) => WORDS[k as CoreKey] as (typeof WORDS)[CoreKey] | undefined;
const WITH: Record<SceneId, string> = {
  family: 'کنار خانواده',
  friends: 'کنار دوستات',
  partner: 'توی رابطه‌ات',
  work: 'سر کار و درس',
  alone: 'تنها که باشی،',
  out: 'بیرون که بزنی،',
  online: 'توی فضای مجازی',
  body: 'بدنت که خسته باشه،',
};

/** The feeling's wash, and its colour strong enough for a mark on this theme's ground. */
const tint = (key: string) => `${cvars(key)};${wordVars(key)}`;
const num = (n: number) => `<span class="num">${fa(n)}</span>`;
/** Lengths are drawn on one scale, so two bars side by side can be compared. */
const WEEK = 7;
const bar = (days: number) =>
  `<i class="len" aria-hidden="true" style="--l:${Math.min(100, (days / WEEK) * 100).toFixed(1)}%"></i>`;
const art = (key: string) =>
  isCustomEmotion(key) ? '' : stone({ items: [{ key }] } as Parameters<typeof stone>[0], 'small', 360);

/** A month is told once it has enough written days; the latest such month comes first. */
function monthAt(back: number): [jy: number, jm: number] {
  const j = jOfKey(todayKey()),
    m = j.jy * 12 + j.jm - 1 - back;
  return [Math.floor(m / 12), (m % 12) + 1];
}
function monthsBack(): { enough: number[]; first: number } {
  const n = jOfKey(todayKey()),
    now = n.jy * 12 + n.jm - 1,
    days = new Map<number, Set<string>>();
  let first = 0;
  for (const e of visible() as { day: string; emotions: unknown[] }[]) {
    if (e.day > todayKey()) continue;
    const j = jOfKey(e.day),
      back = now - (j.jy * 12 + j.jm - 1);
    first = Math.max(first, back);
    if (e.emotions.length) days.set(back, (days.get(back) ?? new Set()).add(e.day));
  }
  const enough = [...days].filter(([, d]) => d.size >= MONTH_RULES.minDays).map(([b]) => b);
  return { enough: enough.sort((a, b) => a - b), first };
}

/** `beside`: how many rows of tiles stand next to it on a wide page. */
function mostTile(f: MonthFacts, beside: number, month: string): string {
  if (!f.most)
    return `<div class="tile r big plain${beside ? '' : ' only'}" style="--n:${beside}"><div><b>${hey(`${month} همه‌جور حالی داشتی`, esc)}</b><span>از ${num(f.days)} روزی که نوشتی، هیچ حسی خیلی جلوتر از بقیه نبود</span></div></div>`;
  const [a, b] = f.most.keys,
    say = hey(
      `${month} بیشتر ${sayFeelings(
        f.most.keys.map((key) => ({ key })),
        (w) => esc(w),
      )}`,
      esc,
    );
  return `<div class="tile r big${beside ? '' : ' only'}" style="${cvars(a)};--n:${beside}"><div><b>${say}</b><span>از ${num(f.days)} روزی که نوشتی، ${b ? `هرکدوم ${num(f.most.days)} روز` : `${num(f.most.days)} روزش`}</span></div>${art(a)}</div>`;
}
function stayTiles(list: Stay[]): string {
  if (list.length === 1) {
    const s = list[0];
    return `<div class="tile r fw" style="${tint(s.key)}"><div><b>${wordsOf(s.key)?.when}، معمولاً ${num(s.days)} روز می‌مونه</b><span>این ماه ${num(s.runs)} بار اومد و رفت</span></div>${bar(s.days)}</div>`;
  }
  return list
    .map(
      (s) =>
        `<div class="tile r half stay fw" style="${tint(s.key)}"><span>${wordsOf(s.key)?.when}، معمولاً</span><b>${num(s.days)} روز می‌مونه</b>${bar(s.days)}</div>`,
    )
    .join('');
}
function reliefTile(r: NonNullable<MonthFacts['relief']>): string {
  return `<div class="tile r row" style="${cvars(r.key ?? r.hard)}"><div><b>${wordsOf(r.hard)?.yours ?? esc(labelOf(r.hard))} که رفته، بیشتر وقتا ${SCENE_WHEN[r.scene]}</b><span>${num(r.hits)} بار از ${num(r.runs)} باری که رفت</span></div>${r.key ? art(r.key) : ''}</div>`;
}
function patternTile(p: Pattern): string {
  const more = wordsOf(p.key)?.more ?? `«${esc(labelOf(p.key))}» بیشتره`;
  return `<button class="tile r row" data-act="pattern" data-id="${esc(p.id)}" style="${cvars(p.key)}"><span><b>${WITH[p.scene]} ${more}</b><span>${num(p.hits)} بار از ${num(p.group)} باری که ${SCENE_WHEN[p.scene]}</span></span>${art(p.key)}</button>`;
}
function shiftTile(s: NonNullable<MonthFacts['shift']>): string {
  const lighter = s.late.hard / s.late.days < s.early.hard / s.early.days;
  return `<div class="tile r row fw" style="${tint(lighter ? 'آرامش' : 'دلتنگی')}"><div><b>نیمه‌ی دوم ${lighter ? 'سبک‌تر' : 'سنگین‌تر'} گذشت</b><span>اولش ${num(s.early.hard)} روز از ${num(s.early.days)} روز سخت بود، بعدش ${num(s.late.hard)} از ${num(s.late.days)}</span></div><span class="bars" aria-hidden="true">${s.light
    .map((v, i) => `<i class="${i > 1 ? 'late' : ''}" style="--h:${Math.max(0.12, v ?? 0).toFixed(2)}"></i>`)
    .join('')}</span></div>`;
}
/** Before a month can be told: one tile that says how far along it is. */
function waitingTile(days: number, past: boolean): string {
  const need = MONTH_RULES.minDays;
  if (past)
    return `<div class="tile r big plain only"><div><b>از این ماه چیز زیادی نمی‌دونم</b><span>${days ? `فقط ${num(days)} روزش رو نوشتی` : 'چیزی ازش ننوشتی. اشکالی هم نداره'}</span></div></div>`;
  return `<div class="tile r big plain only"><div><b>هنوز اولشه</b><span>${num(need)} روز که بنویسی، ماهت رو برات تعریف می‌کنم</span></div><span class="dots" role="img" aria-label="${fa(days)} روز از ${fa(need)}">${Array.from({ length: need }, (_, i) => `<i class="${i < days ? 'on' : ''}"></i>`).join('')}</span></div>`;
}

/** How many months back the tiles look now. */
export function monthShown(): number {
  const { enough, first } = monthsBack();
  return Math.max(0, Math.min(S.pat.month ?? enough[0] ?? 0, first));
}
export function tilesPage(): { title: string; html: string; older: boolean; newer: boolean } {
  const { enough, first } = monthsBack(),
    back = monthShown(),
    [jy, jm] = monthAt(back),
    f = monthFacts(visible(), jy, jm),
    now = back === (enough[0] ?? 0);
  // a pattern is counted over every check-in, so it stands with the latest month only: the first still to be answered
  const said = DB.insights || {},
    pats = now ? shownPatterns() : [],
    pat = pats.find((p) => !said[p.id]) ?? pats[0];
  const beside = [
      stayTiles(f.stay),
      f.relief ? reliefTile(f.relief) : '',
      pat ? patternTile(pat) : '',
      f.shift ? shiftTile(f.shift) : '',
    ].filter(Boolean),
    html =
      f.days < MONTH_RULES.minDays
        ? waitingTile(f.days, back > 0)
        : mostTile(f, beside.length, back ? J_MONTHS[jm - 1] : 'این ماه') + beside.join('');
  return { title: `${J_MONTHS[jm - 1]}ِ تو`, html, older: back < first, newer: back > 0 };
}
