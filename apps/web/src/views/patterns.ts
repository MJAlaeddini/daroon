import {
  J_MONTHS,
  SCENES,
  SCENE_WHEN,
  findPatterns,
  type Pattern,
  WD_S,
  fa,
  fmtDay,
  jMonthLen,
  jOfKey,
  keyAdd,
  keyOfJ,
  labelOf,
  todayKey,
  wdIndex,
  weekRange,
  weekStart,
} from '@daroon/shared';
import { clamp, esc } from '../core/util';
import { cvars, palFor } from '../domain/lexicon';
import { daySpec } from '../domain/specs';
import { S, isWide } from '../state/app';
import { DB, dayList, visible } from '../state/store';
import { traceImg } from '../sculpture/traces';
import { IC } from '../ui/icons';
import { taleOf, toldWeeks, weekStone } from '../features/stories';
import { toFeelings } from '../sculpture/engine';
import { resolveState } from '../stone/resolve';

/* patterns */
export function patternData() {
  const R = S.pat.range,
    tk = todayKey(),
    from = R ? keyAdd(tk, -(R - 1)) : visible().reduce((m, e) => (e.day < m ? e.day : m), tk);
  const list = visible().filter((e) => e.day >= from && e.day <= tk),
    named = list.filter((e) => e.emotions.length);
  const freq = new Map(),
    pairs = new Map(),
    ctx = { situation: 0, thoughts: 0, body: 0, felt: 0 };
  let un = 0;
  list.forEach((e) => {
    if (!e.emotions.length) un++;
    if (e.context) ctx[e.context.kind] = (ctx[e.context.kind] || 0) + 1;
    const ks = [...new Set(e.emotions.map((x) => x.key))];
    ks.forEach((k) => freq.set(k, (freq.get(k) || 0) + 1));
    for (let a = 0; a < ks.length; a++)
      for (let b = a + 1; b < ks.length; b++) {
        const p = [ks[a], ks[b]].sort().join('|');
        pairs.set(p, (pairs.get(p) || 0) + 1);
      }
  });
  const top = [...freq.entries()].sort((a, b) => b[1] - a[1]);
  return {
    from,
    list,
    named,
    top,
    pairs: [...pairs.entries()].sort((a, b) => b[1] - a[1]),
    ctx,
    un,
    spec: { items: top.slice(0, 3).map(([key]) => ({ key })), neutral: top.length ? 0 : 1, seed: 0.31 },
  };
}
export function monthCal(jy, jm) {
  const first = keyOfJ(jy, jm, 1),
    lead = wdIndex(first),
    len = jMonthLen(jy, jm),
    tk = todayKey();
  let c = '';
  for (let i = 0; i < lead; i++) c += '<span class="wv pad"></span>';
  for (let d = 1; d <= len; d++) {
    const k = keyOfJ(jy, jm, d),
      list = dayList(k),
      t = k === tk ? ' today' : '';
    if (k > tk) {
      c += '<span class="wv fut"></span>';
      continue;
    }
    if (!list.length) {
      c += `<span class="wv${t}"></span>`;
      continue;
    }
    const sp = daySpec(k);
    if (!sp.items.length) {
      c += `<span class="wv un${t}"></span>`;
      continue;
    }
    const p1 = palFor(sp.items[0].key, sp.items[0].color),
      p2 = sp.items[1] ? palFor(sp.items[1].key, sp.items[1].color) : null;
    c += `<span class="wv has${t}" title="${fmtDay(k, { weekday: false, year: false })}" style="--a:${p1[0]};--b:${p2 ? p2[1] : p1[1]};--c:${p1[2]}"></span>`;
  }
  return `<div class="mcal"><p class="mcal-t">${J_MONTHS[jm - 1]} <span class="num">${fa(jy)}</span></p><div class="mgrid mwd" aria-hidden="true">${WD_S.map((w) => `<span>${w}</span>`).join('')}</div><div class="mgrid">${c}</div></div>`;
}
export function monthsPage() {
  const n = isWide() ? 3 : 2,
    cur = jOfKey(todayKey()),
    idx = cur.jy * 12 + cur.jm - 1;
  const earliest = visible().reduce((m, e) => (e.day < m ? e.day : m), todayKey()),
    ej = jOfKey(earliest),
    eIdx = ej.jy * 12 + ej.jm - 1;
  const maxOff = Math.max(0, Math.ceil((idx - eIdx + 1) / n) - 1);
  S.pat.mOff = clamp(S.pat.mOff, 0, maxOff);
  const months = [];
  for (let i = n - 1; i >= 0; i--) {
    const m = idx - S.pat.mOff * n - i;
    months.push([Math.floor(m / 12), (m % 12) + 1]);
  }
  if (!isWide()) months.reverse();
  return {
    html: months.map(([y, m]) => monthCal(y, m)).join(''),
    n,
    older: S.pat.mOff < maxOff,
    newer: S.pat.mOff > 0,
  };
}
/** The weeks that were told: each with its stone and its title. On a phone they are one quiet row that scrolls sideways. */
export function storiesRow() {
  const wide = isWide(),
    max = wide ? S.pat.shelf || 4 : 12,
    weeks = toldWeeks(max + 1);
  if (!weeks.length) return '';
  const when = (w: string) => (w === weekStart(todayKey()) ? 'این هفته' : weekRange(w, false));
  if (!wide)
    return `<section class="p-lite"><h2>داستان هفته‌ها</h2><div class="p-weeks">${weeks
      .slice(0, max)
      .map(
        (w) =>
          `<button class="book" data-act="weekStory" data-w="${w}" aria-label="${esc(taleOf(w).title)}، ${when(w)}">${weekStone(w)}<span>${when(w)}</span></button>`,
      )
      .join('')}</div></section>`;
  const books = weeks
    .slice(0, max)
    .map(
      (w) =>
        `<button class="book" data-act="weekStory" data-w="${w}">${weekStone(w)}<b>${esc(taleOf(w).title)}</b><span>${when(w)}</span></button>`,
    )
    .join('');
  return `<section class="p-sec card wide p-stories"><div class="p-sec-h"><h2>قفسه‌ی هفته‌ها</h2>${weeks.length > max && max < 12 ? '<button class="link" data-act="storyShelf">هفته‌های قبل</button>' : ''}</div><div class="shelf">${books}</div></section>`;
}
/* what came up more often in one setting than elsewhere; the person says whether it rings true */
const VERDICTS: [string, string][] = [
  ['yes', 'آره'],
  ['partly', 'تا حدی'],
  ['no', 'نه'],
];
/** Patterns worth showing: answered «نه» ones step aside; two at most, to keep the page quiet. */
export function shownPatterns(): Pattern[] {
  const said = DB.insights || {};
  return findPatterns(visible())
    .filter((p) => said[p.id]?.verdict !== 'no')
    .slice(0, 2);
}
/** What a pattern was counted from: how often the feeling came in that setting, and in all the others. */
function evidence(p: Pattern): string {
  const pct = (a: number, b: number) => `${Math.max(4, (a / b) * 100).toFixed(1)}%`;
  return `<div class="ins-ev">
      <div class="ins-row"><span class="ins-l">${SCENES[p.scene]}</span><span class="n num">${fa(p.hits)} از ${fa(p.group)}</span><span class="ins-bar" aria-hidden="true"><i style="--p:${pct(p.hits, p.group)}"></i></span></div>
      <div class="ins-row dim"><span class="ins-l">بقیه‌ی وقتا</span><span class="n num">${fa(p.elsewhere)} از ${fa(p.others)}</span><span class="ins-bar" aria-hidden="true"><i style="--p:${pct(p.elsewhere, p.others)}"></i></span></div>
    </div>`;
}
/** One pattern: its sentence, with what it was counted from (`ev`) and the question whether it rings true (`ask`). */
export function insightHTML(p: Pattern, { ev = false, ask = true } = {}) {
  const label = esc(labelOf(p.key)),
    v = DB.insights?.[p.id]?.verdict;
  // the feeling's own stone, its colour washing the corner; the word as a capsule
  return `<li class="ins" data-id="${esc(p.id)}" style="${cvars(p.key)}">
    <div class="ins-top"><span class="ins-art" aria-hidden="true">${traceImg({ items: [{ key: p.key, color: null }], neutral: 0, seed: 0.37 })}</span>
      <p class="ins-say">وقتی <b>${SCENE_WHEN[p.scene]}</b>، <span class="ins-w">${label}</span> بیشتر اومده.</p></div>
    ${ev ? evidence(p) : ''}
    ${
      !ask
        ? ''
        : `<div class="ins-ask" role="group" aria-label="با تجربه‌ات جوره؟"><span>با تجربه‌ات جوره؟</span><span class="seg">${VERDICTS.map(
            ([k, l]) =>
              `<button data-act="verdict" data-id="${esc(p.id)}" data-v="${k}" aria-pressed="${v === k}">${l}</button>`,
          ).join('')}</span></div>`
    }
  </li>`;
}
export function insightsCard() {
  const list = shownPatterns();
  if (!list.length) return '';
  // on a phone one at a time: the first one still to be answered
  if (!isWide()) {
    const p = list.find((x) => !DB.insights?.[x.id]) ?? list[0];
    return `<section class="p-ins one"><ul class="ins-list">${insightHTML(p)}</ul></section>`;
  }
  return `<section class="p-sec card wide p-ins"><div class="p-sec-h"><h2>چیزی که تکرار شده</h2></div><ul class="ins-list">${list.map((p, i) => insightHTML(p, { ev: !i })).join('')}</ul></section>`;
}
/** A feeling's own stone, small, beside its word. */
const stoneOf = (...keys: string[]) =>
  `<span class="st" aria-hidden="true">${traceImg({ items: keys.map((key) => ({ key })) })}</span>`;
/** Two feelings that came together: their painted mix where there is one, else their two stones side by side. */
function pairArt(a: string, b: string): string {
  const f = toFeelings({ items: [{ key: a }, { key: b }] });
  return f.length < 2 || resolveState(f).painted ? stoneOf(a, b) : stoneOf(a) + stoneOf(b);
}
const rangeSeg = () =>
  `<div class="seg" role="group" aria-label="بازه">${[
    [30, '۳۰ روز'],
    [90, '۹۰ روز'],
    [0, 'همه'],
  ]
    .map(([v, l]) => `<button data-act="range" data-r="${v}" aria-pressed="${S.pat.range === v}">${l}</button>`)
    .join('')}</div>`;
type Data = ReturnType<typeof patternData>;
function statsHTML(D: Data): string {
  const stat = (n: number, l: string) => `<div class="p-stat"><b class="num">${fa(n)}</b><span>${l}</span></div>`;
  return `<div class="p-stats">${stat(D.list.length, 'ردپا')}${stat(new Set(D.list.map((e) => e.day)).size, 'روز')}${stat(D.top.length, 'کلمه‌ی متفاوت')}</div>`;
}
/** The words chosen most, each with its stone and a line as long as its share of the first. */
function freqHTML(D: Data, max: number): string {
  return `<ul class="freq">${D.top
    .slice(0, max)
    .map(
      ([k, n]) =>
        `<li style="${cvars(k)}"><span class="w">${stoneOf(k)}<span>${esc(labelOf(k))}</span></span><span class="filament" aria-hidden="true"><i style="--p:${Math.max(6, (n / D.top[0][1]) * 100).toFixed(1)}%"></i></span><span class="n num">${fa(n)} بار</span></li>`,
    )
    .join('')}</ul>`;
}
function pairsHTML(D: Data, max: number): string {
  const li = D.pairs
    .slice(0, max)
    .map(([p, n]) => {
      const [a, b] = p.split('|');
      return `<li><span class="pg">${pairArt(a, b)}</span><span class="pr-w">${esc(labelOf(a))} و ${esc(labelOf(b))}</span><span class="n num">${fa(n)} بار</span></li>`;
    })
    .join('');
  return li ? `<ul class="pairs">${li}</ul>` : '<p class="fine">هنوز ردپایی با چند کلمه در این بازه نیست.</p>';
}
const FEW = 'در این بازه هنوز ردپای کافی برای شمردن نیست.';

/** On a phone: one pattern, the told weeks, the three words that came most; every number waits behind one link. */
function phonePatterns(head: string): string {
  const D = patternData();
  const most =
    D.named.length < 3
      ? ''
      : `<div class="p-top">${D.top
          .slice(0, 3)
          .map(([k]) => `<span>${stoneOf(k)}<b>${esc(labelOf(k))}</b></span>`)
          .join('')}</div>`;
  return `${head}<div class="p-grid">${insightsCard()}${storiesRow()}
    <section class="p-lite"><div class="p-sec-h"><h2>بیشتر از همه</h2><button class="link" data-act="counts">همه‌ی شمارش‌ها</button></div>${most || `<p class="fine">${FEW}</p>`}</section></div>`;
}
/** «همه‌ی شمارش‌ها», the sheet behind that link (ui/sheets.ts): the range, the numbers, and what the patterns rest on. */
export function countsHTML(): string {
  const D = patternData(),
    pats = shownPatterns();
  return `<div class="sheet-top"><h2 class="ed" tabindex="-1" data-autofocus>همه‌ی شمارش‌ها</h2><button class="ib" data-act="closeSheet" aria-label="بستن">${IC.close}</button></div>
  <div class="sheet-scroll counts">${rangeSeg()}${statsHTML(D)}
    ${
      D.named.length < 3
        ? `<p class="fine">${FEW}</p>`
        : `<section class="p-sec"><h3>کلمه‌هایی که بیشتر برگزیدی</h3>${freqHTML(D, 5)}</section>
    <section class="p-sec"><h3>احساس‌هایی که کنار هم اومدن</h3>${pairsHTML(D, 3)}</section>`
    }
    ${pats.length ? `<section class="p-sec"><h3>الگوها از کجا اومدن</h3><p class="fine">از همه‌ی ردپاهات؛ نه تحلیل، نه تشخیص.</p><ul class="ins-list">${pats.map((p) => insightHTML(p, { ev: true, ask: false })).join('')}</ul></section>` : ''}
  </div>`;
}
export function vPatterns() {
  if (!isWide())
    return phonePatterns(
      '<div class="p-head"><h1 class="ed r" style="--i:0" tabindex="-1" data-autofocus>الگوها</h1></div>',
    );
  const D = patternData(),
    M = monthsPage();
  const head = `<div class="p-head"><div class="p-head-txt"><h1 class="ed r" style="--i:0" tabindex="-1" data-autofocus>الگوها</h1>
    <p class="lede r" style="--i:1">شمردنِ ردپاهات؛ نه تحلیل، نه تشخیص.</p></div>
    </div>`;
  const months = `<section class="p-sec card wide p-months"><div class="p-sec-h"><h2>ردپای روزها</h2><div class="navbtns"><button class="ib" data-act="pm" data-d="1" ${M.older ? '' : 'disabled'} aria-label="ماه‌های قبل">${IC.prev}</button><button class="ib" data-act="pm" data-d="-1" ${M.newer ? '' : 'disabled'} aria-label="ماه‌های بعد">${IC.next}</button></div></div>
    <div class="mcals" id="mcals" style="--n:${M.n}">${M.html}</div></section>`;
  const range = `<section class="p-sec card wide p-range"><div class="p-sec-h"><h2>شمارش انتخاب‌ها</h2>${rangeSeg()}</div>
    ${statsHTML(D)}</section>`;
  if (D.named.length < 3)
    return (
      head +
      `<div class="p-grid">${insightsCard()}${storiesRow()}${months}${range}<p class="fine p-empty">${FEW}</p></div>`
    );
  return (
    head +
    `<div class="p-grid">${insightsCard()}${storiesRow()}${months}
    ${range}
    <section class="p-sec card"><h2>کلمه‌هایی که بیشتر برگزیدی</h2>${freqHTML(D, 7)}</section>
    <section class="p-sec card"><h2>احساس‌هایی که کنار هم اومدن</h2>${pairsHTML(D, 5)}</section>
  </div>`
  );
}
