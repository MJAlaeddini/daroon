/**
 * Weekly story: the prompt the writer receives, the validation of what comes back,
 * and the week told on the device from its entries when no writer is available.
 */
import { fa } from './digits';
import { WD, wdIndex, weekRange } from './jalali';
import { SCENES, SCENE_WHEN, isScene, type SceneId } from './insights';
import { familyOf, labelOf } from './lexicon';
import { LEVEL_LABEL, isLevel, type Level } from './meaning';
import { partOfDay, sayAlso, sayFeelings, sayOne, type Dress } from './say';

export interface StoryEntry {
  day: string;
  time: string;
  emotions: { key: string; level?: number | null }[];
  /** how strong a check-in without a word was */
  level?: number | null;
  context: { name: string; value: string } | null;
  scenes?: readonly string[];
  note?: string;
}
export interface StoryDraft {
  title: string;
  pages: { label: string | null; text: string }[];
}

export function storyPrompt(ws: string, list: StoryEntry[], allowed: string[]): string {
  const rows = list.map((e) => ({
    روز: WD[wdIndex(e.day)],
    ساعت: e.time,
    احساس‌ها: e.emotions.map((x) => labelOf(x.key)),
    شدت:
      e.emotions
        .filter((x) => isLevel(x.level))
        .map((x) => `${labelOf(x.key)}: ${LEVEL_LABEL[x.level as Level]}`)
        .join('، ') || (!e.emotions.length && isLevel(e.level) ? LEVEL_LABEL[e.level] : null),
    بی‌نام: !e.emotions.length,
    زمینه: e.context ? `${e.context.name}: ${e.context.value}` : null,
    'کجا یا با کی':
      (e.scenes || [])
        .filter(isScene)
        .map((x) => SCENES[x])
        .join('، ') || null,
    یادداشت: e.note || null,
  }));
  return `تو برای یک دفترچه‌ی شخصیِ احساس به اسم «درون»، «داستان هفته» می‌نویسی: چند صفحه‌ی کوتاه که آدم بخونه و ببینه هفته‌اش چطور گذشته.
داده‌ها ردپاهای هفته‌ی ${weekRange(ws)} هستن که خود کاربر ثبت کرده.

قواعد نوشتن:
- فارسیِ خودمونی، روان و گرم؛ مثل یه دوست دقیق و مهربون. کاربر رو «تو» خطاب کن. شکسته‌نویسی طبیعی خوبه («می‌شه»، «داشتی»، «اومد»).
- فقط از چیزهایی بگو که در داده‌ها هست. چیزی نساز و اغراق نکن.
- هیچ تشخیص، برچسب روان‌شناختی، اصطلاح بالینی یا توصیه‌ی درمانی نده. نصیحت و قضاوت نکن.
- جمله‌ی کامل بگو، نه برچسب؛ و حال رو با فعل بگو: «شنبه نگران بودی، یکشنبه آروم‌تر»، نه «شنبه: نگرانی» یا «آرامش داشتی».
- ترتیب جمله مثل حرف زدن باشه («رفتی پیش دوستات»)، نه مثل متن اداری یا ترجمه.
- بین دو تا چیز رابطه‌ی علت و معلولی نساز؛ فقط بگو چی با چی یا بعد از چی اومد.
- از همون احساس‌هایی بگو که کاربر انتخاب کرده. حال‌های بی‌نام رو هم محترم بشمار.
- از یادداشت‌ها فقط کوتاه و با احتیاط یاد کن و جمله‌ی کامل یادداشت رو نقل نکن.
- از آمار خشک پرهیز کن؛ عدد فقط وقتی که به روایت کمک کنه.
- ۴ تا ۶ صفحه. هر صفحه حداکثر ۲۰۰ نویسه و حداکثر سه جمله‌ی کوتاه.
- ترتیب: یک صفحه‌ی آغاز درباره‌ی حال‌وهوای کلی هفته؛ چند صفحه درباره‌ی لحظه‌ها یا احساس‌های پررنگ‌تر؛ اگه احساس‌هایی کنار هم اومدن یا چیزی در طول هفته عوض شد، یک صفحه درباره‌اش؛ و یک صفحه‌ی پایانی آروم که با یک سؤال باز و ساده برای فکر کردن تموم بشه.
- برای هر صفحه، اگه درباره‌ی یک احساس مشخصه، "emotion" رو دقیقاً یکی از «کلمه‌های مجاز» بذار؛ وگرنه null.
- عنوان: حداکثر پنج کلمه، ساده و کمی شاعرانه.
- کلمه‌هایی مثل «هوش مصنوعی»، «تحلیل» یا «داده» رو به کار نبر.

فقط JSON برگردون، به این شکل:
{"title":"...","pages":[{"emotion":"... یا null","text":"..."}]}

کلمه‌های مجاز: ${JSON.stringify(allowed)}
ردپاها: ${JSON.stringify(rows)}`;
}

/** Validates and trims the writer's reply. Throws when it is unusable. */
export function normStory(r: unknown, allowed: string[]): StoryDraft {
  const o = r as { title?: unknown; pages?: unknown } | null;
  if (!o || !Array.isArray(o.pages)) throw new Error('shape');
  const pages = (o.pages as { emotion?: unknown; text?: unknown }[])
    .filter((p) => p && typeof p.text === 'string' && p.text.trim())
    .slice(0, 6)
    .map((p) => ({
      label: typeof p.emotion === 'string' && allowed.includes(p.emotion) ? p.emotion : null,
      text: (p.text as string).trim().slice(0, 300),
    }));
  if (pages.length < 2) throw new Error('short');
  return {
    title: String(o.title || 'هفته‌ی تو')
      .trim()
      .slice(0, 48),
    pages,
  };
}

/* ───────── the week told from the entries themselves ─────────
   Counting makes a dull story, so this looks for what a friend would notice: how the week began, a setting a feeling
   always came with, a line the person wrote, the day it changed, how it went on. Nothing is judged or advised, and
   nothing is said that the entries don't hold. It runs on the device; quotes from notes are only pointed at (`entry`),
   never copied into the story. */

export interface WeekEntry extends StoryEntry {
  id?: string;
  intensity?: number | null;
}
export interface WeekPage {
  /** start: how it began · where: a feeling's setting · moment: a line of one's own · turn: the day it changed ·
      after: how it went on · page: anything else · end: a question to close with */
  kind: 'start' | 'where' | 'moment' | 'turn' | 'after' | 'page' | 'end';
  /** the days it speaks of, lit in the week's row */
  days: string[];
  key: string | null;
  /** the feeling a turn leaves behind */
  from?: string | null;
  /** a short line said first, in large type */
  say?: string;
  /** feelings stand in «» */
  text: string;
  /** the entry whose note is quoted */
  entry?: string;
}
export interface WeekTale {
  title: string;
  pages: WeekPage[];
}

const AT: Record<SceneId, string> = {
  family: 'کنار خانواده',
  friends: 'کنار دوستات',
  partner: 'وسط رابطه‌ات',
  work: 'سر کار یا درس',
  alone: 'وقتی تنها بودی',
  out: 'بیرون',
  online: 'توی فضای مجازی',
  body: 'وقتی بدنت یا خوابت درگیر بود',
};
/** Only used to find where a week changed most; never shown. */
const LIGHT = new Set(['آرامش', 'امید', 'خوشحالی', 'اشتیاق', 'صمیمیت']);
const fam = (k: string): string => familyOf(k) ?? k;
const wd = (day: string): string => WD[wdIndex(day)];
/** A feeling's word stands in «»: the page that shows the story gives it its colour instead. */
const q: Dress = (w) => `«${w}»`;
const was = (k: string): string => sayOne({ key: k }, q);
const and = (l: string[]): string =>
  l.length < 2 ? (l[0] ?? '') : `${l.slice(0, -1).join('، ')} و ${l[l.length - 1]}`;
const uniq = <T>(l: T[]): T[] => [...new Set(l)];
const keysOf = (l: WeekEntry[]): string[] => l.flatMap((e) => uniq(e.emotions.map((x) => x.key)));

/** The most frequent of a list; among equals the first, or the last when `late`. */
function most(l: string[], late = false): string | null {
  const n = new Map<string, number>();
  l.forEach((k) => n.set(k, (n.get(k) ?? 0) + 1));
  let best: string | null = null;
  for (const k of late ? uniq([...l].reverse()) : n.keys()) if (best === null || n.get(k)! > n.get(best)!) best = k;
  return best;
}
/** The word a person used most for the family that was there most. */
function mainWord(l: WeekEntry[], late = false): string | null {
  const ks = keysOf(l),
    f = most(ks.map(fam), late);
  return f === null
    ? null
    : most(
        ks.filter((k) => fam(k) === f),
        late,
      );
}
const sceneOf = (l: WeekEntry[]): SceneId | null => {
  const s = most(l.flatMap((e) => (e.scenes ?? []).filter(isScene)));
  return s && isScene(s) ? s : null;
};

/** A line worth reading back from a note: its first sentence, cut at a word if it is long. */
export function quoteOf(note: string | null | undefined): string | null {
  const first = (note ?? '')
    .trim()
    .split(/\n|(?<=[.!؟?…])\s/)[0]
    .replace(/[\s.،؛]+$/, '')
    .trim();
  if (first.length < 6) return null;
  if (first.length <= 90) return first;
  return first.slice(0, 90).replace(/\s+\S*$/, '') + '…';
}

/** The day a week's feelings changed most, if they really did. `strong` when it went from one mood to another. */
function turnOf(list: WeekEntry[]): { day: string; strong: boolean } | null {
  const days = uniq(list.filter((e) => e.emotions.length).map((e) => e.day)).sort();
  let best: { day: string; strong: boolean } | null = null,
    top = 0;
  for (let i = 1; i < days.length; i++) {
    const share = (l: WeekEntry[]) => {
      const f = keysOf(l).map(fam),
        m = new Map<string, number>();
      f.forEach((x) => m.set(x, (m.get(x) ?? 0) + 1 / f.length));
      return { m, light: f.filter((x) => LIGHT.has(x)).length / f.length };
    };
    const a = share(list.filter((e) => e.day < days[i])),
      b = share(list.filter((e) => e.day >= days[i]));
    let same = 0;
    a.m.forEach((v, k) => (same += Math.min(v, b.m.get(k) ?? 0)));
    const mood = Math.abs(a.light - b.light),
      score = 1 - same + mood * 0.8 + (Math.min(i, days.length - i) / days.length) * 0.3;
    if (1 - same >= 0.6 && score > top) {
      top = score;
      best = { day: days[i], strong: mood >= 0.5 };
    }
  }
  return best;
}

export function tellWeek(entries: WeekEntry[]): WeekTale {
  const list = [...entries].sort((a, b) => (a.day + a.time < b.day + b.time ? -1 : 1)),
    named = list.filter((e) => e.emotions.length),
    on = (d: string) => named.filter((e) => e.day === d),
    pages: WeekPage[] = [];
  if (!named.length)
    return {
      title: 'یه هفته‌ی بی‌اسم',
      pages: [
        {
          kind: 'start',
          days: uniq(list.map((e) => e.day)),
          key: null,
          text: `این هفته ${fa(list.length)} بار سر زدی و هیچ‌کدوم اسم نداشت. همون‌جوری هم خوبه.`,
        },
        { kind: 'end', days: [], key: null, text: 'اگه بخوای یه اسم روی این هفته بذاری، چی می‌ذاری؟' },
      ],
    };
  const turn = turnOf(named),
    before = turn ? named.filter((e) => e.day < turn.day) : named;

  /* a feeling that came, every time, in one setting */
  let where: { key: string; scene: SceneId; days: string[] } | null = null;
  for (const k of uniq(keysOf(named))) {
    const l = named.filter((e) => e.emotions.some((x) => x.key === k)),
      days = uniq(l.map((e) => e.day)),
      scene = (l[0].scenes ?? []).filter(isScene).find((s) => l.every((e) => (e.scenes ?? []).includes(s)));
    if (scene && days.length > 1 && days.length > (where?.days.length ?? 1)) where = { key: k, scene, days };
  }

  /* how it began */
  const d0 = named[0].day,
    main = mainWord(before)!,
    first = keysOf(on(d0)).includes(main) ? main : mainWord(on(d0))!,
    s0 = sceneOf(on(d0).filter((e) => e.emotions.some((x) => x.key === first))),
    at = s0 && where?.key !== first ? `، وقتی ${SCENE_WHEN[s0]}` : '',
    rest = uniq(before.filter((e) => e.day !== d0 && e.emotions.some((x) => x.key === first)).map((e) => e.day)),
    others = before.filter((e) => e.emotions.some((x) => fam(x.key) !== fam(first))),
    second = most(keysOf(others).filter((k) => fam(k) !== fam(first))),
    secondDay = second ? others.find((e) => e.emotions.some((x) => x.key === second))!.day : null;
  let text =
    wdIndex(d0) === 0
      ? `هفته‌ات رو با ${q(labelOf(first), first)} شروع کردی${at}.`
      : `این هفته اولین بار ${wd(d0)} نوشتی. ${was(first)}${at}.`;
  if (rest.length === 1 && second && secondDay === rest[0])
    text += ` ${wd(rest[0])} ${sayFeelings([{ key: first }, { key: second }], q)}.`;
  else {
    if (rest.length) text += ` ${and(rest.map(wd))} هم هنوز ${was(first)}.`;
    if (second && secondDay)
      text += ` ${secondDay === d0 ? 'همون روز' : wd(secondDay)} ${sayAlso({ key: second }, q)}.`;
  }
  const setting = where && `هر بار که ${was(where.key)}، ${SCENE_WHEN[where.scene]}.`;
  // about the same feeling, the two belong on one page
  if (setting && where!.key === first) text += ` ${setting}`;
  pages.push({ kind: 'start', days: uniq([d0, ...rest, ...(secondDay ? [secondDay] : [])]).sort(), key: first, text });
  if (setting && where!.key !== first) pages.push({ kind: 'where', days: where!.days, key: where!.key, text: setting });

  /* one line of their own */
  let quoted: WeekEntry | null = null,
    worth = 0;
  for (const e of list) {
    const t = quoteOf(e.note);
    if (!t || !e.id) continue;
    const w =
      1 + (e.intensity ?? 2) + (e.day !== d0 ? 1 : 0) + (t.length >= 15 ? 1 : 0) + (e.day !== turn?.day ? 1 : 0);
    if (w > worth) {
      worth = w;
      quoted = e;
    }
  }
  const middle: WeekPage[] = [];
  if (quoted)
    middle.push({
      kind: 'moment',
      days: [quoted.day],
      key: quoted.emotions[0]?.key ?? null,
      entry: quoted.id,
      text: `${wd(quoted.day)} ${partOfDay(quoted.time)} نوشتی`,
    });

  /* the day it changed, and what followed */
  if (turn) {
    const l = on(turn.day),
      known = new Set(keysOf(before).map(fam)),
      fresh = keysOf(l).find((k) => !known.has(fam(k))),
      key = fresh ?? mainWord(l)!,
      s = sceneOf(l.filter((e) => e.emotions.some((x) => x.key === key)));
    middle.push({
      kind: 'turn',
      days: [turn.day],
      key,
      from: mainWord(on(before[before.length - 1].day)),
      say: `بعد، ${wd(turn.day)} شد.`,
      text: `${s ? SCENE_WHEN[s] + '. ' : ''}${fresh ? 'اولین بار توی این هفته بود که' : 'این بار'} ${was(key)}.`,
    });
    const later = uniq(named.filter((e) => e.day > turn.day).map((e) => e.day)),
      told = later.length > 2 ? [later[0], later[later.length - 1]] : later;
    if (told.length) {
      const part = (d: string) => {
        const l2 = on(d),
          ks = uniq(keysOf(l2)).slice(0, 2),
          sc = sceneOf(l2);
        return `${wd(d)}${sc ? `، ${AT[sc]}،` : ''} ${sayFeelings(
          ks.map((key) => ({ key })),
          q,
        )}.`;
      };
      middle.push({
        kind: 'after',
        days: later,
        key: mainWord(on(told[told.length - 1])),
        text: told.map(part).join(' '),
      });
    }
  }
  pages.push(...middle.sort((a, b) => (a.days[0] < b.days[0] ? -1 : a.days[0] > b.days[0] ? 1 : 0)));

  const un = list.length - named.length;
  if (un && pages.length < 5)
    pages.push({
      kind: 'page',
      days: uniq(list.filter((e) => !e.emotions.length).map((e) => e.day)),
      key: null,
      text: `${un === 1 ? 'یه' : fa(un)} بار هم حالت اسم نداشت. اونم مال همین هفته‌ست.`,
    });
  pages.push({
    kind: 'end',
    days: [],
    key: null,
    text: turn?.strong
      ? `${wd(turn.day)} چی فرق داشت؟`
      : where
        ? `اگه بخوای از ${q(labelOf(where.key), where.key)} فقط یه چیز بگی، چی می‌گی؟`
        : 'اگه بخوای یه اسم روی این هفته بذاری، چی می‌ذاری؟',
  });
  const last = turn
    ? mainWord(
        named.filter((e) => e.day >= turn.day),
        true,
      )
    : null;
  return {
    title:
      last && fam(last) !== fam(main) ? `از ${labelOf(main)} تا ${labelOf(last)}` : `هفته‌ای به رنگ ${labelOf(main)}`,
    pages,
  };
}
