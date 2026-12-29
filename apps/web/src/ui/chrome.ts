/**
 * A flow (the words, the guided questions, the steps of a check-in) has a single header: its back button and steps take
 * the top bar's place instead of sitting in a second row under the logo. The flow's own header element is moved into the
 * top bar while it is showing (moved, not copied, so ids and live updates such as the guide's steps keep working).
 */
import { $ } from '../core/util';

function place() {
  const slot: HTMLElement | null = $('.tb-flow');
  if (!slot) return;
  const own: HTMLElement | null = $('#views .view:not(.leaving) > .flow-head');
  const flow = document.body.dataset.flow === '1';
  if (flow) {
    if (own) slot.replaceChildren(own);
  } else if (slot.firstElementChild) slot.replaceChildren();
  document.body.classList.toggle('tb-flowing', flow && !!slot.firstElementChild);
}

export function setupChrome() {
  const views = $('#views');
  if (!views) return;
  new MutationObserver(place).observe(views, { childList: true, subtree: true });
  new MutationObserver(place).observe(document.body, { attributes: true, attributeFilter: ['data-flow'] });
  place();
}
