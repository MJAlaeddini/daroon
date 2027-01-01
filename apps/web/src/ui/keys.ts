import { $, $$ } from '../core/util';
import { FLOW, S } from '../state/app';
import { armDiscard } from '../views/reflect';

/* A check-in from the keyboard: Enter goes on, Esc goes back one step, and a number chooses that answer. Fields keep
   their own keys (Ctrl or ⌘ with Enter goes on from the note), and so does a button reached with Tab. */
const ANSWERS = '.stones .stone, .sugs .sug, .r-answers [role=radio], .r-chips .chip';
/** Two steps never go by on one press: the next key counts once the step has changed. What matters is when a key was
    pressed, not when a busy device gets round to it. */
const REST = 400;
let last = 0,
  tabbed = false;
document.addEventListener('pointerdown', () => (tabbed = false), true);

const press = (el: HTMLElement | null | undefined): boolean => {
  if (!el || (el as HTMLButtonElement).disabled) return false;
  el.click();
  last = performance.now();
  return true;
};
/** The digit a key stands for, on a Latin, Persian or Arabic keyboard; 0 for any other key. */
const digit = (key: string): number => {
  if (key.length !== 1) return 0;
  const at = Math.max('0123456789'.indexOf(key), '۰۱۲۳۴۵۶۷۸۹'.indexOf(key), '٠١٢٣٤٥٦٧٨٩'.indexOf(key));
  return Math.max(at, 0);
};

/** Handles a key pressed during a check-in or on its saved screen; true when it was used. */
export function flowKey(e: KeyboardEvent): boolean {
  if (e.key === 'Tab') tabbed = true;
  if (S.story || S.sheet || e.altKey || e.shiftKey || e.isComposing || S.view === 'login') return false;
  if (!S.done && !FLOW.has(S.view)) return false;
  const root = (S.done as HTMLElement | null) ?? ($('#views > .view:not(.leaving)') as HTMLElement | null);
  const at = document.activeElement as HTMLElement | null,
    field = !!at?.matches('input, textarea'),
    mod = e.ctrlKey || e.metaKey,
    n = digit(e.key);
  // «پاک بشه؟» is waiting for its answer: Esc takes the question back, and Enter belongs to the button that asks
  if (S.discardArm && !field && (e.key === 'Escape' || e.key === 'Enter')) {
    if (e.key === 'Enter') return false;
    armDiscard(false);
    return true;
  }
  let act: (() => boolean) | null = null;
  if (e.key === 'Enter') {
    if (field ? !(mod && at?.matches('textarea')) : mod || (tabbed && at?.matches('button, a'))) return false;
    act = () => press(root?.querySelector<HTMLElement>('.duo > .primary'));
  } else if (mod) return false;
  else if (e.key === 'Escape' && !S.done) {
    if (field) {
      at?.blur();
      return true;
    }
    // while it listens (or asks to), Esc is «بی‌خیال»
    act = () => press(root?.querySelector<HTMLElement>('.duo.own > .quiet') ?? ($('.tb-flow .fh-btn') as HTMLElement));
  } else if (n && !field && root) act = () => press(($$(ANSWERS, root) as HTMLElement[])[n - 1]);
  if (!act) return false;
  if (e.repeat || e.timeStamp - last < REST) return true;
  return act();
}
