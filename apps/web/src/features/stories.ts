import {
  WD,
  WD_S,
  fa,
  familyOf,
  keyAdd,
  labelOf,
  quoteOf,
  saysFeeling,
  tellWeek,
  todayKey,
  wdIndex,
  weekDays,
  weekRange,
  weekStart,
  type WeekPage,
} from '@daroon/shared';
import { api } from '../net/api';
import { isSignedIn } from './sync';
import { hey } from './name';
import { clamp, esc } from '../core/util';
import { aggregate, daySpec, entrySpec } from '../domain/specs';
import { isDark, reduced } from '../sculpture/engine';
import { BLANK, TR, drawLater, renderTraceNow, traceImg, traceKey } from '../sculpture/traces';
import { stageEl } from '../stage/stage';
import { S } from '../state/app';
import { DB, dayList, persist } from '../state/store';
import { IC } from '../ui/icons';
import { renderView } from '../ui/render';
import { toast } from '../ui/toast';
import { wordVars } from '../views/explore';

/* ═════════════════════════ the week's story ═════════════════════════
   Seven days as one road. The cover lays the week's stones along it; each page lights the days it speaks of in the row
   at the top; the last one gives the week its own stone and asks one question.
   The story is told on the device from the week's entries (`tellWeek`), so it is always up to date and is not stored.
   Where the server has a writer, signed-in people get that one instead (kept in DB.stories and on the server).
   DB.weeks holds what is the person's own: whether it was read, and the line they wrote. It never leaves the device. */

export interface Tale {
  week: string;
  title: string;
  pages: WeekPage[];
  written: boolean;
}
type Spec = ReturnType<typeof aggregate>;

const listOf = (ws: string) => weekDays(ws).flatMap(dayList);
const weekSpec = (ws: string): Spec => aggregate(listOf(ws), 'w' + ws);
const single = (key: string): Spec => ({ items: [{ key, color: null }], neutral: 0, seed: 0.4 });
const writtenOf = (ws: string) => DB.stories.find((x: any) => x.week === ws && x.source !== 'local');
const own = (ws: string): { seen?: boolean; line?: string } => (DB.weeks ??= {})[ws] ?? {};
function setOwn(ws: string, v: { seen?: boolean; line?: string }) {
  DB.weeks = { ...DB.weeks, [ws]: { ...own(ws), ...v } };
  persist({ quiet: true });
}
export const canTell = (ws: string): boolean => listOf(ws).length > 1;

/** A week's story: the written one if there is one, else told from its entries. */
export function taleOf(ws: string): Tale {
  const st = writtenOf(ws);
  if (!st) {
    const t = tellWeek(listOf(ws)),
      [first, ...rest] = t.pages;
    // the story is told to them by name, once, as it begins
    return { week: ws, written: false, title: t.title, pages: [{ ...first, text: hey(first.text) }, ...rest] };
  }
  const n = st.pages.length,
    pages: WeekPage[] = st.pages.map((p: { key: string | null; text: string }, i: number) => ({
      kind: i === n - 1 && n > 1 ? 'end' : 'page',
      days: p.key
        ? weekDays(ws).filter((d) => dayList(d).some((e: any) => e.emotions.some((x: any) => x.key === p.key)))
        : [],
      key: p.key,
      text: p.text,
    }));
  return { week: ws, written: true, title: st.title, pages };
}
/** The story waiting on the home page: this week's on Friday, last week's until Sunday, until it has been read. */
export function storyDue(): string | null {
  const tk = todayKey(),
    wd = wdIndex(tk),
    ws = wd === 6 ? weekStart(tk) : wd < 2 ? keyAdd(weekStart(tk), -7) : null;
  return ws && canTell(ws) && !own(ws).seen ? ws : null;
}
/** Weeks that have a story, newest first. */
export function toldWeeks(max: number): string[] {
  const first = DB.entries.reduce((m: string, e: any) => (!e.deletedAt && e.day < m ? e.day : m), todayKey()),
    out: string[] = [];
  for (let w = weekStart(todayKey()); w >= weekStart(first) && out.length < max; w = keyAdd(w, -7))
    if (canTell(w)) out.push(w);
  return out;
}

/* ───────── drawing ───────── */

/** A stone drawn large for a page. Its painting may still be loading: it is put in as soon as it can be drawn. */
export function stone(spec: Spec, cls = '', size = 560): string {
  const k = 'S' + size + traceKey(spec),
    dark = isDark();
  if (!TR.has(k)) drawLater(k, () => renderTraceNow(spec, size, 0.62, dark));
  return `<img class="st-art ${cls}" alt="" data-tk="${k}" src="${TR.get(k) ?? BLANK}">`;
}
export const weekStone = (ws: string): string => stone(weekSpec(ws), 'small', 360);

/** Text with its feelings (words in «» that this week holds) in their own colours, without the quotation marks. */
function coloured(text: string, ws: string): string {
  const keys: string[] = listOf(ws).flatMap((e: any) => e.emotions.map((x: any) => x.key));
  return esc(text).replace(/«([^»]{1,40})»/g, (all, w: string) => {
    const k = keys.find((x) => saysFeeling(w, x) || esc(labelOf(x)) === w);
    return k ? `<b class="fw" style="${wordVars(k)}">${w}</b>` : all;
  });
}
const light = (key: string | null): string => (key && familyOf(key) ? `fw" style="${wordVars(key)}` : '');

/** Where the seven days stand on the road, in percent of its box, and how wide their stones are. */
const ROAD: [x: number, y: number, w: number][] = [
  [75, 9, 25],
  [45, 17, 25],
  [21, 34, 23],
  [35, 53, 25],
  [69, 60, 27],
  [77, 83, 27],
  [43, 91, 30],
];
const ROAD_PATH = 'M75 9C63 9 58 14 45 17S21 26 21 34 23 50 35 53 57 55 69 60 81 74 77 83 58 90 43 91';
function cover(t: Tale): string {
  const days = weekDays(t.week)
    .map((d, i) => {
      const [x, y, w] = ROAD[i],
        has = dayList(d).length;
      return `<span class="st-day${has ? '' : ' none'}" style="left:${x}%;top:${y}%;width:${w}%;--i:${i}">${has ? traceImg(daySpec(d)) : '<i></i>'}</span>`;
    })
    .join('');
  return `<div class="st-road" role="img" aria-label="سنگ‌های هفت روز هفته، از شنبه تا جمعه">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" aria-hidden="true"><path d="${ROAD_PATH}"/></svg>${days}</div>
    <div class="st-txt"><p class="st-k">${weekRange(t.week)}</p><h2 class="st-h" tabindex="-1">${esc(t.title)}</h2><p class="st-note">بزن تا ورق بخوره.</p></div>`;
}
function pageHTML(t: Tale, p: WeekPage): string {
  const e = p.entry ? listOf(t.week).find((x: any) => x.id === p.entry) : null;
  if (p.kind === 'end')
    return `<div class="st-art-box">${stone(weekSpec(t.week))}</div>
      <div class="st-txt st-end"><p class="st-k">این شد سنگ هفته‌ات</p><p class="st-ask" tabindex="-1">${coloured(p.text, t.week)}</p>
        <input class="st-line" id="stLine" maxlength="200" enterkeyhint="done" autocomplete="off" aria-label="یه خط برای خودت" placeholder="یه خط برای خودت بنویس" value="${esc(own(t.week).line ?? '')}">
        <p class="st-note">پیش خودت می‌مونه، روی همین دستگاه.</p>
        <button class="primary" data-act="storyKeep">بذارش توی قفسه</button>
        ${t.written ? '<button class="quiet" data-act="storyRegen">یه جور دیگه بنویس</button>' : ''}</div>`;
  const last = p.days[p.days.length - 1],
    spec = e
      ? entrySpec(e)
      : (p.kind === 'turn' || p.kind === 'after') && last
        ? daySpec(last)
        : p.key
          ? single(p.key)
          : weekSpec(t.week),
    text = e
      ? `<p class="st-k">${esc(p.text)}</p><p class="st-say" tabindex="-1">«${esc(quoteOf(e.note) ?? '')}»</p>`
      : `${p.say ? `<p class="st-say">${esc(p.say)}</p>` : ''}<p class="st-text" tabindex="-1">${coloured(p.text, t.week)}</p>`;
  return `<div class="st-art-box${p.from ? ' two' : ''}">${stone(spec)}${p.from ? stone(single(p.from), 'was') : ''}</div><div class="st-txt">${text}</div>`;
}
/** The seven days as the story's progress: the ones a page speaks of are lit, the ones before them half. */
const railHTML = (ws: string): string =>
  `<div class="st-rail" aria-hidden="true">${weekDays(ws)
    .map((d, i) => `<span>${dayList(d).length ? traceImg(daySpec(d)) : '<i></i>'}${WD_S[i]}</span>`)
    .join('')}</div>`;

/* ───────── opening, turning, closing ───────── */

function openShell(): HTMLElement {
  closeStory(true);
  const el = document.createElement('div');
  el.className = 'story';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', 'داستان هفته');
  el.innerHTML = `<div class="st-frame"><button class="st-x" data-act="storyClose" aria-label="بستن">${IC.close}</button><div class="st-body"></div></div>`;
  document.body.appendChild(el);
  stageEl.style.visibility = 'hidden';
  S.story = { el, st: null, i: 0 };
  return el;
}
export async function weekStory(ws: string, regen = false) {
  if (!canTell(ws)) {
    toast('یه بار دیگه که بنویسی، داستان این هفته رو می‌گم.');
    return;
  }
  if (DB.storyWriter && isSignedIn() && (regen || !writtenOf(ws))) {
    const el = openShell();
    el.querySelector('.st-body')!.innerHTML =
      `<div class="st-page loading"><div class="st-art-box">${stone(weekSpec(ws), 'breathe')}</div>
      <div class="st-txt"><p class="st-k">${weekRange(ws)}</p><p class="st-text" role="status">دارم هفته‌ات رو می‌خونم…</p><p class="st-note">فقط نوشته‌های همین هفته رو.</p></div></div>`;
    el.querySelector<HTMLElement>('.st-x')!.focus();
    const mine = await write(ws, el);
    if (!mine) return;
  }
  openTale(taleOf(ws));
}
/** Has the server's writer tell the week (its notes go along for this one request only). False when it was closed. */
async function write(ws: string, el: HTMLElement): Promise<boolean> {
  const ctl = new AbortController();
  S.story.ctl = ctl;
  try {
    const entries = listOf(ws).map((e: any) => ({
      day: e.day,
      time: e.time,
      emotions: e.emotions.map((x: any) => ({
        key: x.key,
        parent: x.parent ?? null,
        custom: !!x.custom,
        color: x.color ?? null,
        level: x.level ?? null,
      })),
      context: e.context ?? null,
      scenes: e.scenes || [],
      intensity: e.intensity ?? null,
      level: e.level ?? null,
      meaning: e.meaning ?? null,
      note: (e.note || '').slice(0, 2000),
    }));
    const weekKeys = weekSpec(ws).items.map((x) => x.key);
    const { story } = await api.writeStory({ week: ws, entries, weekKeys }, ctl.signal);
    DB.stories = DB.stories.filter((x: any) => x.week !== ws).concat(story);
    persist();
  } catch (e) {
    /* closed meanwhile, or the writer failed: then the week is told here */
  }
  return S.story?.el === el;
}
function openTale(t: Tale) {
  const el = openShell();
  S.story.st = t;
  el.querySelector('.st-frame')!.insertAdjacentHTML(
    'beforeend',
    `${railHTML(t.week)}<button class="st-tap prev" data-act="storyPrev" data-nopress aria-label="صفحه‌ی قبل"></button><button class="st-tap next" data-act="storyNext" data-nopress aria-label="صفحه‌ی بعد"></button><p class="vh st-where" role="status"></p>`,
  );
  setupTurning(el);
  show(0, 0);
  // the next stones are drawn while the cover is read
  setTimeout(() => S.story?.el === el && t.pages.forEach((p) => pageHTML(t, p)), 900);
}
/** Turns `by` pages. The page leaves to the side it came from, then the next arrives from the other (--dir). */
export function turnStory(by: 1 | -1) {
  const s = S.story;
  if (!s?.st || s.turning) return;
  const to = clamp(s.i + by, 0, s.st.pages.length);
  if (to === s.i) return;
  keepLine();
  const old = s.el.querySelector('.st-page') as HTMLElement | null;
  if (!old || reduced()) return show(to, by);
  s.turning = true;
  old.style.setProperty('--dir', String(by));
  old.classList.add('out');
  setTimeout(() => {
    s.turning = false;
    if (S.story === s) show(to, by);
  }, 170);
}
function show(i: number, dir: number) {
  const s = S.story,
    t: Tale = s.st,
    p = i ? t.pages[i - 1] : null,
    el: HTMLElement = s.el;
  s.i = i;
  const kind = p?.kind ?? 'cover';
  el.querySelector('.st-body')!.innerHTML =
    `<div class="st-page ${kind} ${light(p?.key ?? null)}" ><div class="st-in" style="--dir:${dir}">${p ? pageHTML(t, p) : cover(t)}</div></div>`;
  const rail = el.querySelector<HTMLElement>('.st-rail')!,
    days = weekDays(t.week),
    from = p?.days[0];
  rail.classList.toggle('off', !p || p.kind === 'end');
  rail.querySelectorAll('span').forEach((x, d) => {
    x.classList.toggle('on', !!p?.days.includes(days[d]));
    x.classList.toggle('was', !!from && days[d] < from);
  });
  el.querySelector<HTMLButtonElement>('.st-tap.prev')!.disabled = !i;
  el.querySelector<HTMLButtonElement>('.st-tap.next')!.disabled = i === t.pages.length;
  el.querySelector('.st-where')!.textContent =
    `${fa(i + 1)} از ${fa(t.pages.length + 1)}${p?.days.length ? `، ${p.days.map((d) => WD[wdIndex(d)]).join('، ')}` : ''}`;
  if (kind === 'end') setOwn(t.week, { seen: true });
  el.querySelector<HTMLElement>('.st-page [tabindex]')?.focus({ preventScroll: true });
}
/** A sideways swipe turns the page too: like the text, what comes next lies to the left. */
function setupTurning(el: HTMLElement) {
  let x = 0,
    y = 0,
    id = -1;
  el.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || (e.target as HTMLElement).closest('input')) return;
    ((x = e.clientX), (y = e.clientY), (id = e.pointerId));
  });
  el.addEventListener('pointerup', (e) => {
    if (e.pointerId !== id) return;
    id = -1;
    const dx = e.clientX - x;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(e.clientY - y) * 1.4) return;
    // the swipe has turned the page: the click that follows it must not turn another
    el.addEventListener('click', (c) => c.stopPropagation(), { capture: true, once: true });
    setTimeout(() => el.dispatchEvent(new MouseEvent('click')), 60);
    turnStory(dx > 0 ? 1 : -1);
  });
}
function keepLine() {
  const f = S.story?.el.querySelector('#stLine') as HTMLInputElement | null;
  if (f && f.value.trim() !== (own(S.story.st.week).line ?? '')) setOwn(S.story.st.week, { line: f.value.trim() });
}
/** «بذارش توی قفسه»: the story closes; away from the shelf, a line says where it went. */
export function keepStory() {
  closeStory();
  if (S.view !== 'patterns') toast('گذاشتمش توی قفسه. توی «الگوها» پیداش می‌کنی.');
}
export function closeStory(instant = false) {
  const s = S.story;
  if (!s) return;
  if (s.st) keepLine();
  S.story = null;
  s.ctl?.abort();
  stageEl.style.visibility = '';
  if (instant || reduced()) s.el.remove();
  else {
    s.el.classList.add('out');
    setTimeout(() => s.el.remove(), 220);
  }
  if (!instant && ['today', 'patterns', 'archive'].includes(S.view)) renderView({ quiet: true });
}
