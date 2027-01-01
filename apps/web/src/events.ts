import { jOfKey, keyAdd, wdIndex, weekStart } from '@daroon/shared';
import { ACT, reRenderReflect } from './actions';
import { $ } from './core/util';
import { codeTyped, pwTyped, submitCode, submitName, submitEmail, submitPassword, userTyped } from './features/account';
import { addCustom, swapGuide } from './features/draft';
import { closeStory } from './features/stories';
import { breatheIn } from './features/breath';
import { engine } from './stage/stage';
import { isDark, mqDark, mqReduce } from './sculpture/engine';
import { pickAnchor } from './stage/stage';
import { FLOW, S, isWide, newDraft, syncEngine } from './state/app';
import { DB } from './state/store';
import { selectDay } from './ui/day-select';
import { IC } from './ui/icons';
import { flowKey } from './ui/keys';
import { TAB, go, refreshArchive, refreshExplore, refreshStone, renderView } from './ui/render';
import { wordColours } from './views/explore';
import { armDiscard } from './views/reflect';
import { closeSheet, leaveBeside, refreshArchiveSelOnly } from './ui/sheets';
import { applyTheme, themeChanged } from './ui/theme';
import { fitNote } from './ui/voice';

/* ═════════════════════════ events ═════════════════════════ */
document.addEventListener('click', (e: any) => {
  leaveBeside(e.target);
  const a = e.target.closest('[data-act]');
  if (a && !a.disabled) {
    const f = ACT[a.dataset.act];
    if (f) {
      e.preventDefault();
      f(a, e);
      return;
    }
  }
  const g = e.target.closest('[data-go]');
  if (g) {
    e.preventDefault();
    const v = g.dataset.go;
    if (v === S.view && !FLOW.has(v)) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (FLOW.has(S.view) && !S.editing && v !== 'today') {
      /* leaving a flow keeps the draft for later */
    }
    const from = S.editing && S.view === 'reflect' ? 1 : TAB[S.view],
      to = TAB[v],
      slide = from === to ? 0 : to > from ? -1 : 1;
    if (S.editing && v !== 'archive') {
      S.editing = null;
      S.draft = newDraft();
    }
    closeSheet(true);
    go(v, { push: false, slide });
    return;
  }
  const day = e.target.closest('[data-day]');
  if (day) {
    const k = day.dataset.day;
    if (S.view === 'today') {
      S.arch.sel = k;
      S.arch.cursor = k;
      S.arch.mode = 'week';
      go('archive', { push: false });
    } else if (S.view === 'archive') selectDay(k, true);
  }
});
document.addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.id === 'loginUser') userTyped(t.value);
  else if (t.id === 'loginPw') pwTyped(t.value);
  else if (t.id === 'loginCode') codeTyped(t);
  else if (t.id === 'callMe') {
    const ok = t.form?.querySelector<HTMLButtonElement>('[data-act="callMe"]');
    if (ok) ok.disabled = !t.value.trim();
  }
});
document.addEventListener('submit', (e: any) => {
  if (e.target.closest('[data-form="callMe"]')) {
    e.preventDefault();
    ACT.callMe();
    return;
  }
  const le = e.target.closest('[data-form="loginEmail"]');
  if (le) {
    e.preventDefault();
    submitEmail(le.email.value);
    return;
  }
  const lp = e.target.closest('[data-form="loginPassword"]');
  if (lp) {
    e.preventDefault();
    submitPassword(lp.username.value, lp.password.value);
    return;
  }
  const lc = e.target.closest('[data-form="loginCode"]');
  if (lc) {
    e.preventDefault();
    submitCode(lc.code.value, lc.elements.password?.value);
    return;
  }
  const ln = e.target.closest('[data-form="loginName"]');
  if (ln) {
    e.preventDefault();
    submitName(ln.elements.name.value);
    return;
  }
  const f = e.target.closest('[data-form="custom"]');
  if (!f) return;
  e.preventDefault();
  const inp = f.querySelector('input');
  const label = inp.value.trim().replace(/\s+/g, ' ');
  if (addCustom(inp.value, S.view !== 'explore')) {
    inp.value = '';
    S.customOpen = false;
    if (S.view === 'explore') {
      // the word of one's own gives its light to the stone from where it was written
      const key = 'custom:' + label;
      void breatheIn(inp, wordColours(key)[0], () => {
        if (S.view !== 'explore') return;
        refreshStone();
        if (S.draft.items.some((x) => x.key === key)) engine.rippleAt(Math.PI / 2, key, true);
      });
      refreshExplore({ stone: false });
      $('#tray button')?.focus({ preventScroll: true });
    } else {
      syncEngine();
      swapGuide();
    }
  }
});
/* the field for a word of one's own, left empty, goes back to being a line of text */
document.addEventListener('focusout', (e: any) => {
  if (e.target.id !== 'customInput' || e.target.value.trim()) return;
  const form = e.target.closest('form');
  setTimeout(() => {
    if (!form.isConnected || form.contains(document.activeElement) || !S.customOpen || !document.hasFocus()) return;
    S.customOpen = false;
    if (S.view === 'explore') refreshExplore({ stone: false });
    else if (S.view === 'guide') swapGuide();
  }, 120);
});
document.addEventListener('input', (e: any) => {
  if (e.target.id === 'noteInput') {
    S.draft.note = e.target.value;
    fitNote();
    if (S.discardArm) armDiscard(false);
  }
});
document.addEventListener('keydown', (e: any) => {
  if (e.key === 'Escape') {
    if (S.story) {
      closeStory();
      return;
    }
    if (S.done) {
      ACT.doneClose();
      return;
    }
    if (S.sheet) {
      closeSheet();
      return;
    }
    if (S.arch.jump && S.view === 'archive') {
      ACT.toggleJump();
      return;
    }
    if (S.view === 'reflect' && S.draft.palette >= 0) {
      S.draft.palette = -1;
      reRenderReflect();
      return;
    }
  }
  if (flowKey(e)) {
    e.preventDefault();
    return;
  }
  if (S.story && S.story.st) {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      ACT.storyNext();
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      ACT.storyPrev();
      return;
    }
  }
  const cell = e.target.closest && e.target.closest('#calGrid [data-day]');
  if (cell && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
    e.preventDefault();
    leaveBeside(cell);
    const k = cell.dataset.day,
      wk = S.arch.mode === 'week';
    const step = { ArrowLeft: 1, ArrowRight: -1, ArrowUp: -7, ArrowDown: 7, Home: -wdIndex(k), End: 6 - wdIndex(k) }[
      e.key
    ];
    const n = keyAdd(k, step);
    S.arch.sel = n;
    const j = jOfKey(n),
      c = jOfKey(S.arch.cursor);
    if ((!wk && (j.jy !== c.jy || j.jm !== c.jm)) || (wk && weekStart(n) !== weekStart(S.arch.cursor)))
      S.arch.cursor = n;
    if (isWide() || wk) refreshArchive();
    else refreshArchiveSelOnly();
    $(`#calGrid [data-day="${n}"]`)?.focus();
  }
});
export let lastWide = isWide(),
  rT;
addEventListener('resize', () => {
  clearTimeout(rT);
  rT = setTimeout(() => {
    const w = isWide();
    if (w !== lastWide) {
      lastWide = w;
      if (S.sheet === 'day' && w) closeSheet(true);
      renderView({ quiet: true });
    } else requestAnimationFrame(pickAnchor);
  }, 120);
});
mqDark.addEventListener?.('change', () => {
  if (DB.settings.direction === 'auto') themeChanged();
});
mqReduce.addEventListener?.('change', () => applyTheme(false));
new MutationObserver(() => {
  const t = $('#themeBtn');
  if (t) t.innerHTML = isDark() ? IC.sun : IC.moon;
}).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
document.addEventListener(
  'load',
  (e: any) => {
    if (e.target.classList?.contains('tr') && !e.target.hasAttribute('data-hold')) e.target.style.opacity = '';
  },
  true,
);
