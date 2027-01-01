import { $ } from '../core/util';
import { loginBack, loginDepth } from '../features/account';
import { closeStory } from '../features/stories';
import { ACT } from '../actions';
import { S } from '../state/app';
import { TAB, go } from './render';
import { backToDay, closeSheet, gotoSetPage } from './sheets';
import { shutPop } from './voice';

/* ═════════════════════════ the phone's own back ═════════════════════════
   The app is one page, so without help the back button (or the swipe from the edge) leaves it. The browser's history is
   therefore kept exactly as deep as the app is: one entry for every thing that «back» would undo here. Back then undoes
   the topmost of them, and only from the home page does it leave. Each entry is added right after the touch that went
   deeper; browsers skip entries that a page adds on its own. */

/** How many steps the guide is past its first question. */
const guideDepth = (): number => {
  const g = S.guide;
  if (!g || g.step === 'q1') return 0;
  return g.step === 'q2' || g.q1 === 'none' || !g.q2 ? 1 : 2;
};
/** Steps from a page back to home, through the pages it was reached from. */
function pageDepth(view: string, prev: string[]): number {
  if (view === 'login') return $('#callMe') ? 1 : 0;
  if (view === 'today') return 0;
  if (view === 'archive' || view === 'patterns') return 1;
  const own = view === 'reflect' ? S.draft.step : view === 'guide' ? guideDepth() : 0,
    from = prev[prev.length - 1] ?? (S.editing ? 'archive' : 'today');
  return 1 + own + pageDepth(from, prev.slice(0, -1));
}
const SET_DEPTH: Record<string, number> = { settings: 1, about: 1, research: 2 };
function sheetDepth(): number {
  if (!S.sheet) return 0;
  if (S.sheet === 'settings') return 1 + (SET_DEPTH[S.setPage ?? ''] ?? 0);
  if (S.sheet === 'login') return 1 + loginDepth();
  return S.sheet === 'entry' && S.entFrom === 'day' ? 2 : 1;
}
const listening = () => S.view === 'reflect' && !!$('#views .view:not(.leaving) .duo.own');
const jumping = () => S.view === 'archive' && S.arch.jump;

export const depth = (): number =>
  pageDepth(S.view, S.prev) +
  sheetDepth() +
  [S.story, S.done, $('.v-pop'), listening(), jumping()].filter(Boolean).length;

/** Undoes the topmost thing, the way its own button on the page does. */
function stepBack() {
  if (S.story) closeStory();
  else if (S.done) ACT.doneClose();
  else if (S.sheet === 'settings' && S.setPage === 'research') ACT.aboutBack();
  else if (S.sheet === 'settings' && SET_DEPTH[S.setPage ?? '']) gotoSetPage('account');
  else if (S.sheet === 'login' && loginDepth()) loginBack();
  else if (S.sheet === 'entry' && S.entFrom === 'day') backToDay();
  else if (S.sheet) closeSheet();
  else if ($('.v-pop')) shutPop();
  else if (listening()) ACT.voiceCancel();
  else if (jumping()) ACT.toggleJump();
  else if (S.view === 'login') ACT.loginBack();
  else if (S.view === 'reflect') ACT.rBack();
  else if (S.view === 'guide') ACT.guideBack();
  else if (S.view === 'explore') ACT.back();
  else if (S.view !== 'today') go('today', { push: false, slide: TAB[S.view as keyof typeof TAB] ? 1 : 0 });
}

const entryOf = (state: unknown): number => (state as { depth?: number } | null)?.depth ?? 0;
export function setupBack() {
  // the entry the browser is on; after a reload it may be one from before
  let at = entryOf(history.state),
    // the app closed something itself and the history is on its way back to match
    moving = 0;
  history.scrollRestoration = 'manual';

  const match = () => {
    if (moving) return;
    const d = depth();
    if (d < at) {
      moving = window.setTimeout(() => {
        moving = 0;
        match();
      }, 1000);
      history.go(d - at);
      return;
    }
    try {
      for (; at < d; at++) history.pushState({ depth: at + 1 }, '');
    } catch {
      // too many in a short while (Safari): the next change tries again
    }
  };
  addEventListener('popstate', (e) => {
    const was = at;
    at = entryOf(e.state);
    if (moving) {
      clearTimeout(moving);
      moving = 0;
    } else if (at < was) {
      let n = was - at;
      do stepBack();
      while (--n > 0 && depth() > at);
    }
    match();
  });

  // whatever opens or closes changes the page; how deep the app is now is read once it has
  const seen = new MutationObserver(match);
  for (const el of [$('#views'), $('#layer')]) seen.observe(el, { childList: true, subtree: true });
  seen.observe(document.body, { childList: true });
  match();
}
