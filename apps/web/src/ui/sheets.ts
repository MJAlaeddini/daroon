import { authButtonsHTML } from '../features/account';
import { fa, fmtDay, type Pattern } from '@daroon/shared';
import { $, esc } from '../core/util';
import { accountName, authCfg, avatarHTML } from '../features/account';
import { mqReduce, reduced } from '../sculpture/engine';
import { Stage, grow, pickAnchor } from '../stage/stage';
import { S, isDesk, syncEngine } from '../state/app';
import { DB, visible } from '../state/store';
import { IC } from './icons';
import { aboutHTML, mountAbout, researchHTML } from './about';
import { canInstall } from '../features/install';
import { dayDetailHTML, entryDetailHTML, monthHTML, weekHTML } from '../views/archive';
import { countsHTML, patternHTML, shelfHTML } from '../views/patterns';

/* sheets */
const GRAB = '<span class="grab" aria-hidden="true"></span>';
export function openSheet(kind: string, html: string, label?: string) {
  S.sheet = kind;
  const L = $('#layer');
  // on a computer a check-in takes the panel beside the calendar, and the calendar stays in use
  const beside = kind === 'entry' && S.view === 'archive' && isDesk();
  L.classList.remove('out');
  L.innerHTML = `<div class="scrim" data-act="closeSheet"></div><div class="sheet${beside ? ' beside' : ''}" role="dialog" aria-modal="${!beside}" aria-label="${label}"><span class="grab" aria-hidden="true"></span>${html}</div>`;
  S.sheetReturn = document.activeElement;
  syncEngine();
  requestAnimationFrame(() => {
    pickAnchor();
    const f = L.querySelector('[data-autofocus], h2[tabindex], .sheet button');
    f && f.focus({ preventScroll: true });
  });
}
export function fillDaySheet() {
  const L = $('#layer .sheet');
  if (!L) return;
  const { head, body } = dayDetailHTML(S.arch.sel, true);
  L.innerHTML = `<span class="grab" aria-hidden="true"></span><div class="sheet-top"><span></span><button class="ib" data-act="closeSheet" aria-label="بستن">${IC.close}</button></div>${head}<div class="sheet-scroll">${body}</div>`;
  requestAnimationFrame(pickAnchor);
}
export function openDaySheet(k) {
  S.arch.sel = k;
  const { head, body } = dayDetailHTML(k, true);
  openSheet(
    'day',
    `<div class="sheet-top"><span></span><button class="ib" data-act="closeSheet" aria-label="بستن">${IC.close}</button></div>${head}<div class="sheet-scroll">${body}</div>`,
    fmtDay(k),
  );
}
/* «همه‌ی شمارش‌ها»: what the patterns page leaves out on a phone */
export function openCounts() {
  openSheet('counts', countsHTML(), 'همه‌ی شمارش‌ها');
}
/* what waits behind the tiles: where a pattern comes from, and on a phone the told weeks */
export function openPattern(p: Pattern) {
  openSheet('pattern', patternHTML(p), 'از کجا فهمیدیم؟');
}
export function openShelf() {
  openSheet('shelf', shelfHTML(), 'داستان هفته‌ها');
}
export function fillCounts() {
  const L = $('#layer .sheet');
  if (!L) return;
  const at = L.querySelector('.sheet-scroll')?.scrollTop || 0;
  L.innerHTML = GRAB + countsHTML();
  L.querySelector('.sheet-scroll').scrollTop = at;
  L.querySelector('[data-act=range][aria-pressed=true]')?.focus({ preventScroll: true });
}
/* one check-in in a sheet of its own; its living sculpture rises out of the mark that was tapped */
function flyFrom(r?: DOMRect | null) {
  if (!r || r.width < 4 || reduced() || !Stage.anchor?.closest?.('#layer')) return;
  const g = grow(r);
  Stage.from = { x: g.left, y: g.top, w: g.width, h: g.height };
  Stage.t0 = performance.now();
  Stage.dur = 640;
}
export function openEntry(id: string, from?: Element | null) {
  const e = DB.entries.find((x) => x.id === id && !x.deletedAt);
  if (!e) return;
  const r = from?.getBoundingClientRect() || null;
  S.entry = id;
  const label = `ردپای ساعت ${fa(e.time)}`;
  if (S.sheet === 'day' && $('#layer .sheet')) {
    // from the day's sheet: the same sheet goes one level in, with a way back to the day
    S.entFrom = 'day';
    S.sheet = 'entry';
    const L = $('#layer .sheet');
    L.setAttribute('aria-label', label);
    L.innerHTML = GRAB + entryDetailHTML(e, true);
    if (!reduced()) {
      L.classList.add('drill-in');
      setTimeout(() => L.classList.remove('drill-in'), 420);
    }
    syncEngine();
    requestAnimationFrame(() => {
      pickAnchor();
      flyFrom(r);
      L.querySelector('[data-autofocus]')?.focus({ preventScroll: true });
    });
    return;
  }
  S.entFrom = null;
  openSheet('entry', entryDetailHTML(e), label);
  // the tapped mark has gone up into the sheet; the title takes focus, not the first arrow
  from?.closest('.ent')?.classList.add('is-open');
  requestAnimationFrame(() => {
    flyFrom(r);
    ($('#layer .ed-title') as HTMLElement | null)?.focus({ preventScroll: true });
  });
}
/** Back from a check-in to the day's sheet it was opened from. */
export function backToDay() {
  S.entry = null;
  S.entFrom = null;
  S.sheet = 'day';
  const L = $('#layer .sheet');
  L?.setAttribute('aria-label', fmtDay(S.arch.sel));
  fillDaySheet();
  syncEngine();
  // back out to the day: it returns from the right, the way it was left
  if (L && !reduced())
    L.querySelectorAll('.dd-head, .sheet-scroll').forEach((el) =>
      el.animate(
        [
          { opacity: 0, translate: '28px 0' },
          { opacity: 1, translate: '0 0' },
        ],
        { duration: 380, easing: 'cubic-bezier(.32,.72,0,1)' },
      ),
    );
  requestAnimationFrame(() => ($('#layer #ddTitle') as HTMLElement | null)?.focus({ preventScroll: true }));
}
export function closeSheet(instant = false) {
  if (!S.sheet) return;
  const L = $('#layer');
  S.sheet = null;
  S.entry = null;
  S.entFrom = null;
  S.confirmDel = null;
  const leaving = L.querySelector('.sheet');
  const done = () => {
    // another sheet may have opened meanwhile; it stays
    if (leaving && !leaving.isConnected) return;
    L.innerHTML = '';
    L.classList.remove('out');
  };
  document.querySelectorAll('.ent.is-open').forEach((el) => el.classList.remove('is-open'));
  if (instant || reduced()) done();
  else {
    L.classList.add('out');
    L.querySelector('.sheet')?.classList.add('out');
    setTimeout(done, 280);
  }
  syncEngine();
  requestAnimationFrame(pickAnchor);
  if (S.view === 'archive' && !instant) refreshArchiveSelOnly();
  S.sheetReturn && S.sheetReturn.focus && S.sheetReturn.focus({ preventScroll: true });
}
/** A check-in in the panel beside the calendar goes as soon as anything else on the page is used. */
export function leaveBeside(to: Element) {
  if (S.sheet === 'entry' && !to.closest('#layer, #toast') && $('#layer .sheet.beside')) closeSheet();
}
export function refreshArchiveSelOnly() {
  const cal = $('#archCal');
  if (cal) cal.innerHTML = S.arch.mode === 'month' ? monthHTML() : weekHTML();
}
export function settingsHTML() {
  const s = DB.settings,
    dirs = [
      ['auto', 'خودکار', 'linear-gradient(110deg,#f8f6f4 50%,#110e18 50%)', '#c9b8e8', '#c9b8e8'],
      [
        'night',
        'شب',
        'radial-gradient(circle at 50% 40%,#2a2040,#110e18)',
        'radial-gradient(circle at 35% 30%,#fff,#b9a6e3 50%,#5a4a8a)',
        '#b9a6e3',
      ],
      [
        'light',
        'روز',
        'radial-gradient(circle at 80% 0%,#ece7f4,#f8f6f4 60%)',
        'radial-gradient(circle at 35% 30%,#fff,#e9b7a3 55%,#9f8fd0)',
        '#e9b7a3',
      ],
      [
        'spectrum',
        'رنگی',
        'radial-gradient(circle at 40% 40%,#3a1d3c,#0e0b16 70%)',
        'conic-gradient(from 30deg,#f2b083,#cf6a8b,#7e74b2,#5f9693,#f2b083)',
        '#cf6a8b',
      ],
    ];
  const sw = (act, on, title, sub) =>
    `<button class="swrow" role="switch" data-act="${act}" aria-checked="${on}"><span><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span><span class="sw" aria-hidden="true"></span></button>`;
  const all = visible(),
    days = new Set(all.map((e) => e.day)).size,
    words = new Set(all.flatMap((e) => e.emotions.map((x) => x.key))).size;
  const acc = DB.account,
    page = S.setPage || 'account';
  const row = (act, title, sub) =>
    `<button class="navrow" data-act="${act}"><span><b>${title}</b><small>${sub}</small></span>${IC.next}</button>`;
  if (page === 'account')
    return `<div class="sheet-top"><span></span><button class="ib" data-act="closeSheet" aria-label="بستن">${IC.close}</button></div>
  <div class="sheet-scroll set">
    <section class="profile">${avatarHTML(72)}<div><h2 class="ed" tabindex="-1" data-autofocus>${acc ? esc(accountName()) : 'بدون حساب'}</h2>
      <p class="fine">${acc ? `${acc.provider === 'google' ? 'با Google' : acc.provider === 'password' ? `<bdi dir="ltr">@${esc(acc.username || '')}</bdi>` : 'با ایمیل'} · از ${fmtDay(acc.since, { weekday: false })}` : 'ردپاها فقط روی همین دستگاه هستن.'}</p></div>
      <div class="pstats"><div><b class="num">${fa(all.length)}</b><span>ردپا</span></div><div><b class="num">${fa(days)}</b><span>روز</span></div><div><b class="num">${fa(words)}</b><span>کلمه‌ی متفاوت</span></div></div>
      ${acc ? '' : `<div class="auth-btns">${authButtonsHTML()}</div>`}</section>
    <section class="set-sec rows">${acc ? row('editName', 'اسمت', acc.name ? esc(acc.name) : 'چی صدات کنیم؟') : ''}${
      acc?.username && (acc.email || authCfg.email)
        ? row('addEmail', 'ایمیل', acc.email ? `<bdi dir="ltr">${esc(acc.email)}</bdi>` : 'برای وقتی که رمزت یادت بره')
        : ''
    }${canInstall() ? row('installApp', 'نصب روی گوشی', 'از صفحه‌ی اصلی، مثل یه برنامه باز می‌شه') : ''}${row('setPage', 'تنظیمات', 'ظاهر، حرکت، داده‌ها')}${row('aboutPage', 'درباره‌ی درون', 'پژوهش‌ها و این‌که شکل چه چیزی نیست')}</section>
    ${
      acc
        ? `<section class="set-sec"><button class="outline danger" data-act="signOut">خروج از حساب</button><p class="fine">ردپاها روی این دستگاه می‌مونن.</p>
      <button class="link danger-link" data-act="${S.deleteArm ? 'deleteYes' : 'deleteAsk'}">${S.deleteArm ? 'مطمئنی؟ حساب و همه‌ی ردپاهاش از همه‌ی دستگاه‌ها پاک می‌شه' : 'حذف حساب'}</button></section>`
        : ''
    }
  </div>`;
  const top = (label: string, act: string) =>
    `<div class="sheet-top"><button class="back" data-act="${act}">${IC.back}${label}</button><button class="ib" data-act="closeSheet" aria-label="بستن">${IC.close}</button></div>`;
  const head = (t: string, label = 'حساب', act = 'accountPage') =>
    `${top(label, act)}<h2 class="ed sub-h" tabindex="-1" data-autofocus>${t}</h2>`;
  if (page === 'about') return top('حساب', 'accountPage') + aboutHTML();
  if (page === 'research') return head('پشتوانه‌ی علمی', 'درباره', 'aboutBack') + researchHTML();
  return `${head('تنظیمات')}<div class="sheet-scroll set">
    <section class="set-sec"><div class="dirs" role="radiogroup" aria-label="ظاهر">${dirs.map(([id, t, bg, sd, gl]) => `<button class="dir" role="radio" data-act="dir" data-d="${id}" aria-checked="${s.direction === id}"><span class="pv" style="background:${bg};--pvs:${sd};--pvg:${gl}"></span><b>${t}</b></button>`).join('')}</div></section>
    <section class="set-sec">
      ${sw('toggleMotion', reduced(), 'حرکت کمتر', mqReduce.matches && s.motion === 'system' ? 'دستگاهت حرکت کمتر رو خواسته.' : '')}</section>
    <section class="set-sec">
      <div class="btnrow"><button class="outline danger" data-act="${S.wipeArm ? 'wipeYes' : 'wipeAsk'}">${S.wipeArm ? (acc ? 'مطمئنی؟ از همه‌ی دستگاه‌هات پاک می‌شه' : 'مطمئنی؟ همه‌ی ردپاهای خودت پاک می‌شه') : 'پاک کردن ردپاهای خودم'}</button></div>
      <p class="fine">${IC.lock.replace('class="ic"', 'class="ic" style="width:14px;height:14px;vertical-align:-2px"')} ${acc ? 'ردپاها با حسابت روی دستگاه‌هات همگام می‌شن. یادداشت‌ها فقط روی همین دستگاه می‌مونن و به سرور فرستاده نمی‌شن.' : 'همه‌چیز فقط در همین مرورگر ذخیره می‌شه و به هیچ سروری فرستاده نمی‌شه.'}</p></section>
  </div>`;
}
export function openSettings() {
  S.wipeArm = false;
  S.deleteArm = false;
  S.setPage = 'account';
  openSheet('settings', settingsHTML(), 'حساب و تنظیمات');
}
export function gotoSetPage(pg) {
  S.setPage = pg;
  refreshSettings();
  const sh = $('#layer .sheet-scroll');
  if (sh) sh.scrollTop = 0;
  requestAnimationFrame(() => $('#layer [data-autofocus]')?.focus({ preventScroll: true }));
}
export function refreshSettings() {
  const sh = $('#layer .sheet');
  if (sh && S.sheet === 'settings') {
    const sc = sh.querySelector('.sheet-scroll')?.scrollTop || 0;
    sh.innerHTML = `<span class="grab" aria-hidden="true"></span>${settingsHTML()}`;
    const n = sh.querySelector('.sheet-scroll');
    if (n) n.scrollTop = sc;
    mountAbout();
  }
}
