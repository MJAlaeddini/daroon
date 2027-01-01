import {
  ANSWER_LABEL,
  INTENSITY_LABEL,
  LEVEL_LABEL,
  isLevel,
  J_MONTHS,
  MEANING,
  SCENES,
  WD,
  WD_S,
  fa,
  fmtDay,
  isScene,
  jMonthLen,
  jOfKey,
  keyAdd,
  keyOfJ,
  labelOf,
  sayDay,
  sayFeelings,
  todayKey,
  wdIndex,
  weekStart,
} from '@daroon/shared';
import { esc } from '../core/util';
import { NEUTRAL_PAL, palFor } from '../domain/lexicon';
import { aggregate, daySpec, entrySpec } from '../domain/specs';
import { traceImg } from '../sculpture/traces';
import { S, isWide } from '../state/app';
import { dayList } from '../state/store';
import { IC } from '../ui/icons';

/* archive */
export function archTitle() {
  const A = S.arch;
  if (A.mode === 'month') {
    const j = jOfKey(A.cursor);
    return { main: J_MONTHS[j.jm - 1], yr: fa(j.jy) };
  }
  const s = weekStart(A.cursor),
    e = keyAdd(s, 6);
  // on a phone the strip below already says which days; the title only says the month
  if (!isWide()) {
    const j = jOfKey(A.sel >= s && A.sel <= e ? A.sel : A.cursor);
    return { main: J_MONTHS[j.jm - 1], yr: fa(j.jy) };
  }
  const js = jOfKey(s),
    je = jOfKey(e);
  return {
    main:
      js.jm === je.jm
        ? `${fa(js.jd)} تا ${fa(je.jd)} ${J_MONTHS[js.jm - 1]}`
        : `${fa(js.jd)} ${J_MONTHS[js.jm - 1]} تا ${fa(je.jd)} ${J_MONTHS[je.jm - 1]}`,
    yr: fa(je.jy),
  };
}
/**
 * Queues the day marks of the shown month and its neighbours, so switching between week and month (or to the
 * next month) finds them drawn already instead of fading them in one by one.
 */
export function warmArchive() {
  const j = jOfKey(S.arch.cursor);
  for (let off = -1; off <= 1; off++) {
    const m = j.jy * 12 + j.jm - 1 + off,
      jy = Math.floor(m / 12),
      jm = (m % 12) + 1;
    for (let d = 1; d <= jMonthLen(jy, jm); d++) {
      const k = keyOfJ(jy, jm, d);
      if (dayList(k).length) traceImg(daySpec(k));
    }
  }
}
export function vArchive() {
  warmArchive();
  const A = S.arch,
    t = archTitle();
  const inPeriod =
    A.mode === 'month'
      ? (() => {
          const a = jOfKey(A.cursor),
            b = jOfKey(todayKey());
          return a.jy === b.jy && a.jm === b.jm;
        })()
      : weekStart(A.cursor) === weekStart(todayKey());
  return `<div class="a-grid">
    <div class="a-main">
      <div class="a-head">
        <h1 class="a-title r" style="--i:0"><span class="vh">ردپای من</span><button class="title-jump" data-act="toggleJump" aria-expanded="${A.jump}" id="archTitle">${t.main} ${isWide() || t.yr !== fa(jOfKey(todayKey()).jy) ? `<span class="yr num">${t.yr}</span>` : ''}${IC.down}</button></h1>
        <span></span>
        <div class="a-ctrls">
          <div class="seg" role="group" aria-label="نمای تقویم"><button data-act="mode" data-m="month" aria-pressed="${A.mode === 'month'}">ماه</button><button data-act="mode" data-m="week" aria-pressed="${A.mode === 'week'}">هفته</button></div>
          <div class="navbtns"><button class="today-btn" data-act="goToday" aria-label="برگشت به امروز" ${inPeriod && A.sel === todayKey() ? 'disabled' : ''}><span class="tb-long">برگشت به </span>امروز</button>
            <button class="ib" data-act="shift" data-d="-1" aria-label="${A.mode === 'month' ? 'ماه قبل' : 'هفته‌ی قبل'}">${IC.prev}</button>
            <button class="ib" data-act="shift" data-d="1" aria-label="${A.mode === 'month' ? 'ماه بعد' : 'هفته‌ی بعد'}">${IC.next}</button></div>
        </div>
      </div>
      ${A.jump ? jumpHTML() : ''}
      <div id="archCal">${A.mode === 'month' ? monthHTML() : weekHTML()}</div>

    </div>
    <aside class="a-detail" id="archDetail" aria-label="این روز">${isWide() ? dayDetailHTML(A.sel, false) : ''}</aside>
  </div>`;
}
export function jumpHTML() {
  const A = S.arch,
    cur = jOfKey(A.cursor),
    y = A.jy ?? cur.jy;
  const counts = J_MONTHS.map((_, i) => {
    let c = 0;
    const len = jMonthLen(y, i + 1);
    for (let d = 1; d <= len; d++) c += dayList(keyOfJ(y, i + 1, d)).length;
    return c;
  });
  return `<div class="jump" role="group" aria-label="رفتن به ماه یا سال">
    <div class="jy"><button class="ib" data-act="jy" data-d="-1" aria-label="سال قبل">${IC.prev}</button><strong class="num">${fa(y)}</strong><button class="ib" data-act="jy" data-d="1" aria-label="سال بعد">${IC.next}</button></div>
    <div class="jm">${J_MONTHS.map((m, i) => `<button data-act="jm" data-m="${i + 1}" aria-pressed="${cur.jy === y && cur.jm === i + 1}">${m}<small class="num">${counts[i] ? fa(counts[i]) + ' بار' : ''}</small></button>`).join('')}</div></div>`;
}
export function dayLabel(k, list) {
  return `${fmtDay(k)}، ${list.length ? fa(list.length) + ' بار سر زدی' : 'خالی'}${k === todayKey() ? '، امروز' : ''}`;
}
export function monthHTML() {
  const A = S.arch,
    j = jOfKey(A.cursor),
    first = keyOfJ(j.jy, j.jm, 1),
    lead = wdIndex(first),
    len = jMonthLen(j.jy, j.jm),
    tk = todayKey();
  let cells = '';
  for (let i = 0; i < lead; i++) cells += '<span aria-hidden="true"></span>';
  for (let d = 1; d <= len; d++) {
    const k = keyOfJ(j.jy, j.jm, d),
      list = dayList(k),
      named = list.some((e) => e.emotions.length);
    cells += `<button class="day ${list.length ? 'has' : ''} ${k === tk ? 'is-today' : ''} ${k === A.sel ? 'is-sel' : ''} ${k > tk ? 'is-future' : ''} ${list.length && !named ? 'is-unnamed' : ''}" data-day="${k}" aria-label="${dayLabel(k, list)}" aria-pressed="${k === A.sel}" ${k === tk ? 'aria-current="date"' : ''} tabindex="${k === A.sel || (d === 1 && !A.sel.startsWith(first.slice(0, 7))) ? 0 : -1}" style="${dayTint(k)}">
      <span class="aura" aria-hidden="true"></span><span class="dn">${fa(d)}</span><span class="trw">${list.length ? traceImg(daySpec(k)) : ''}</span></button>`;
  }
  return `<div class="cal-wd" aria-hidden="true">${WD_S.map((w) => `<span>${w}</span>`).join('')}</div><div class="cal-grid" id="calGrid" role="group" aria-label="روزهای ${J_MONTHS[j.jm - 1]} ${fa(j.jy)}">${cells}</div>${isWide() ? '' : dayCardHTML(A.sel)}`;
}
/** The chosen day under the month: its stone, its date and its feelings; a touch opens the day. */
function dayCardHTML(k: string): string {
  const list = dayList(k),
    tk = todayKey(),
    j = jOfKey(k),
    rel = k === tk ? 'امروز، ' : k === keyAdd(tk, -1) ? 'دیروز، ' : '',
    said = sayDay(list, (w) => esc(w));
  const line = !list.length ? (k > tk ? 'هنوز بهش نرسیدیم.' : 'چیزی ننوشتی.') : said ? `${said}.` : 'حالت اسم نداشت.';
  return `<button class="mday" data-act="openDay" data-k="${k}">
    <span class="trw">${list.length ? traceImg(daySpec(k)) : '<span class="wk-empty"></span>'}</span>
    <span class="mday-t"><b>${rel}${WD[wdIndex(k)]} ${fa(j.jd)} ${J_MONTHS[j.jm - 1]}</b><small>${line}</small></span>${IC.next}</button>`;
}
export function weekHTML() {
  const A = S.arch,
    s0 = weekStart(A.cursor),
    tk = todayKey(),
    days = [...Array(7)].map((_, i) => keyAdd(s0, i));
  const ribbon = days
    .map((k, i) => {
      const j = jOfKey(k),
        list = dayList(k),
        named = list.some((e) => e.emotions.length);
      return `<button class="wpill ${list.length ? 'has' : ''} ${k === A.sel ? 'is-sel' : ''} ${k === tk ? 'is-today' : ''} ${k > tk ? 'is-future' : ''} ${list.length && !named ? 'is-unnamed' : ''}" data-day="${k}" aria-label="${dayLabel(k, list)}" aria-pressed="${k === A.sel}" tabindex="${k === A.sel ? 0 : -1}" style="${dayTint(k)}">
      <span class="aura" aria-hidden="true"></span><span class="wk-wd">${WD_S[i]}</span><span class="wk-dn num">${fa(j.jd)}</span><span class="trw">${list.length ? traceImg(daySpec(k)) : '<span class="wk-empty"></span>'}</span></button>`;
    })
    .join('');
  const all = days.flatMap(dayList),
    withT = days.filter((k) => dayList(k).length).length,
    cnt = new Map();
  all.forEach((e) => e.emotions.forEach((x) => cnt.set(x.key, (cnt.get(x.key) || 0) + 1)));
  const top = [...cnt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const flow = days
    .map((k, i) => {
      const list = dayList(k),
        sp = daySpec(k),
        c = !list.length
          ? 'var(--line)'
          : !sp.items.length
            ? 'var(--ink-3)'
            : palFor(sp.items[0].key, sp.items[0].color)[1];
      return `${c} ${((i / 6) * 100).toFixed(1)}%`;
    })
    .join(',');
  const story =
    all.length >= 2
      ? `<button class="storybtn" data-act="weekStory" data-w="${s0}">${traceImg(aggregate(all, 'w' + s0))}داستان این هفته</button>`
      : '';
  const summary = `<div class="wsum"><div class="wflow" style="background:linear-gradient(to left,${flow})" aria-hidden="true"></div>
      <p class="wsum-t">${
        all.length
          ? `این هفته ${fa(withT)} روز نوشتی.${
              top.length
                ? ` بیشتر از همه ${sayFeelings(
                    top.map(([key]) => ({ key })),
                    (w) => esc(w),
                  )}.`
                : ''
            }`
          : s0 > tk
            ? 'هنوز به این هفته نرسیدیم.'
            : 'این هفته چیزی ننوشتی. اشکالی هم نداره.'
      }</p>
      ${story}</div>`;
  const strip = `<div class="wribbon" id="calGrid" role="group" aria-label="روزهای هفته">${ribbon}</div>`;
  if (isWide()) return strip + summary;
  return `<div class="wk2">${strip}${dayHeroHTML(A.sel)}<div class="wk2-list">${dayEntriesHTML(A.sel)}</div>${story}</div>`;
}
/** The chosen day as one shape (the live sculpture takes this day's feelings), its words and a short count. */
/**
 * How a day reads in one line: how many check-ins. No «·», which in Persian digits reads as a zero.
 */
export function dayMeta(list: { time: string }[]) {
  // each card already shows its own time; the day only says how many
  return list.length ? `${list.length === 1 ? 'یه' : fa(list.length)} بار سر زدی.` : '';
}
/** The colour of a day's first feeling, for the soft light under its stone when it is chosen. */
function dayTint(k: string) {
  const sp = daySpec(k);
  return sp.items[0] ? `--dc:${palFor(sp.items[0].key, sp.items[0].color)[1]}` : '';
}
/**
 * The chosen day on a phone: its shape, then its date as the title and one line of when. The words live in the
 * entries below, said once.
 */
export function dayHeroHTML(k: string) {
  const list = dayList(k),
    tk = todayKey(),
    j = jOfKey(k),
    rel = k === tk ? 'امروز' : k === keyAdd(tk, -1) ? 'دیروز' : '';
  // the rows below are the count; words only when there are none
  const meta = list.length ? '' : k > tk ? 'هنوز بهش نرسیدیم.' : k === tk ? 'امروز هنوز خالیه.' : 'این روز ننوشتی.';
  return `<section class="wk2-day" aria-label="${fmtDay(k)}">
    <div class="wk2-stage"><div class="anchor-day" data-anchor data-scale=".5"></div></div>
    <h2 class="wk2-title" aria-live="polite"><span>${WD[wdIndex(k)]}، ${fa(j.jd)} ${J_MONTHS[j.jm - 1]}</span>${rel ? `<span class="rel">${rel}</span>` : ''}</h2>
    ${meta ? `<p class="wk2-meta">${meta}</p>` : ''}</section>`;
}
/** A check-in's feelings in a row of words. */
const entryWords = (e): string =>
  e.emotions.length ? e.emotions.map((x) => esc(labelOf(x.key))).join('، ') : 'بی‌اسم';
export function ctxLine(c) {
  return c ? `<p class="ent-ctx"><span>${c.name}:</span> ${esc(c.value)}</p>` : '';
}
export const entryColor = (e) =>
  e.emotions.length ? palFor(e.emotions[0].key, e.emotions[0].color)[1] : NEUTRAL_PAL[1];
/**
 * One check-in as a glass capsule: its shape, its feelings, a small sign when it has a note, the time. The rest opens
 * in a sheet of its own with a tap (or from its shape, for the keyboard). On a phone the capsule is swiped to the left
 * to show its actions underneath (delete at the outer edge, as in a mail app); with a mouse or a keyboard the same
 * actions open from a quiet «⋯» that takes the time's place.
 */
export function entryHTML(e) {
  const t = fa(e.time);
  return `<li class="ent" data-id="${e.id}" style="--ec:${entryColor(e)}">
    <div class="ent-swipe" aria-hidden="true">
      <button class="sw-del" data-act="delYes" data-id="${e.id}" tabindex="-1">${IC.trash}</button>
      <button class="sw-edit" data-act="edit" data-id="${e.id}" tabindex="-1">${IC.edit}</button>
    </div>
    <div class="ent-card" data-act="openEnt" data-id="${e.id}">
      <button class="ent-mark ${e.emotions.length ? '' : 'un'}" data-act="openEnt" data-id="${e.id}" aria-label="دیدن نوشته‌ی ساعت ${t}">${traceImg(entrySpec(e))}</button>
      <p class="ent-feels">${entryWords(e)}</p>
      ${e.note ? `<span class="ent-has">${IC.note}<span class="vh">یادداشت داره</span></span>` : ''}
      <span class="ent-when num">${t}</span>
      <div class="ent-tools">
        <button class="tool more" data-act="entMore" data-id="${e.id}" aria-expanded="false" aria-label="عوض کردن یا پاک کردن نوشته‌ی ساعت ${t}">${IC.more}</button>
        <span class="ent-acts"><button class="tool" data-act="edit" data-id="${e.id}" aria-label="عوض کردن نوشته‌ی ساعت ${t}" title="عوض کردن">${IC.edit}</button><button class="tool danger del" data-act="askDel" data-id="${e.id}" aria-label="پاک کردن نوشته‌ی ساعت ${t}" title="پاک کردن">${IC.trash}<span class="del-t" aria-hidden="true">پاک شه؟</span></button></span>
      </div>
    </div></li>`;
}
/**
 * One check-in opened on its own: the living sculpture of that moment, when it was, its feelings, where, the whole
 * note, then what can be done with it. Opened from the day's sheet, it also leads back to the day.
 */
export function entryDetailHTML(e, back = false) {
  const t = fa(e.time),
    j = jOfKey(e.day),
    scenes = (e.scenes || []).filter(isScene).map((s) => SCENES[s]);
  /* each feeling says how strong it was (after a space, or the Persian letters would join); a check-in without a word,
     or from before that was asked, says it once */
  const perFeeling = e.emotions.some((x) => isLevel(x.level)),
    whole = perFeeling ? '' : LEVEL_LABEL[e.level] || INTENSITY_LABEL[e.intensity];
  /* how strong it was, and the small question's answer: quiet lines, only when there is something in them */
  const more = [
    ...(whole ? [`${whole} بود`] : []),
    ...e.emotions
      .filter((x) => isLevel(x.level))
      .map(
        (x) =>
          `${e.emotions.length > 1 ? `${esc(labelOf(x.key))} ${LEVEL_LABEL[x.level]}` : `${LEVEL_LABEL[x.level]} بود`}`,
      ),
  ];
  const said =
    e.meaning && MEANING[e.meaning.q]
      ? `${MEANING[e.meaning.q].ask.replace('؟', '')}؟ ${ANSWER_LABEL[e.meaning.a]}`
      : '';
  const line = (parts: string[]) => `<p class="ed-line">${parts.map((s) => `<span>${s}</span>`).join('')}</p>`;
  return `<div class="sheet-top ed-top">${back ? `<button class="back" data-act="entBack">${IC.back}روز</button>` : '<span></span>'}<button class="ib" data-act="closeSheet" aria-label="بستن">${IC.close}</button></div>
    <div class="sheet-scroll edv">
      <div class="ed-stage"><div class="anchor-ent" data-anchor data-over data-scale=".5"></div></div>
      <div class="ed-info">
        <h2 class="ed-title" tabindex="-1" data-autofocus>${entryWords(e)}</h2>
        ${line([`${WD[wdIndex(e.day)]} ${fa(j.jd)} ${J_MONTHS[j.jm - 1]}، <span class="num">${t}</span>`, ...scenes, ...(e.demo ? ['نمونه'] : [])])}
        ${more.length ? line(more) : ''}
        ${said ? line([said]) : ''}
        ${ctxLine(e.context)}
        ${e.note ? `<p class="ed-note">${esc(e.note)}</p>` : ''}
      </div>
      <div class="ed-acts"><div class="duo">
        <button class="quiet ed-del" data-act="askDel" data-id="${e.id}" aria-label="پاک کردن این نوشته"><span class="ed-del-l">پاکش کن</span><span class="ed-del-q" aria-hidden="true">پاکش کنم؟</span></button>
        <button class="primary" data-act="edit" data-id="${e.id}"><span>عوضش کن</span></button>
      </div></div>
    </div>`;
}
/** The day's entries (or what to say when there are none), shared by the day detail and the phone week view. */
export function dayEntriesHTML(k: string) {
  const list = dayList(k),
    tk = todayKey();
  return list.length
    ? `<ol class="ents">${list.map(entryHTML).join('')}</ol>${k === tk ? '<div class="dd-empty"><button class="link" data-act="newToday">بازم می‌خوام بگم</button></div>' : ''}`
    : `<div class="dd-empty">${k > tk ? '' : k === tk ? '<button class="primary" data-act="newToday">می‌خوام بگم</button>' : '<p>اشکالی هم نداره.</p>'}</div>`;
}
export function dayDetailHTML(k: string, inSheet?: boolean): any {
  const list = dayList(k),
    j = jOfKey(k),
    tk = todayKey();
  const head = `<div class="dd-head">
    <div class="dd-title"><p class="eyebrow">${WD[wdIndex(k)]}${k === tk ? '، امروز' : ''}</p><h2 class="ed" tabindex="-1" id="ddTitle">${fa(j.jd)} ${J_MONTHS[j.jm - 1]} ${fa(j.jy)}</h2>
      <p class="dd-meta">${dayMeta(list)}</p></div></div>`;
  const body = list.length
    ? dayEntriesHTML(k)
    : `<div class="dd-empty">${k > tk ? '<p>هنوز بهش نرسیدیم.</p>' : k === tk ? '<p>امروز هنوز خالیه.</p><button class="primary" data-act="newToday">می‌خوام بگم</button>' : '<p>این روز ننوشتی. اشکالی هم نداره.</p>'}</div>`;
  return inSheet ? { head, body } : `<div class="dd">${head}<div class="dd-body">${body}</div></div>`;
}
