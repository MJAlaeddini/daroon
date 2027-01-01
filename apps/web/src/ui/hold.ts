/**
 * The home page's stone answers the hand: pressed it gives, pulled it stretches, and a mixed one comes apart into its
 * feelings (stone/give.ts says how each of them moves). `.t-hold` lies over the stone and takes the finger; it keeps
 * the gesture from the sideways swipe between the tabs. Where the page is longer than the screen, an up or down
 * movement still scrolls it. With calm motion the stone only dims a little while it is pressed.
 */
import { $ } from '../core/util';
import { reduced } from '../sculpture/engine';
import { engine, Stage, stageEl, stoneSpace } from '../stage/stage';
import type { Room } from '../stone/give';
import { haptic } from './haptics';

const SLOP = 10; // px of travel that turns a tap into a pull
const GLOW = 0.15; // how far a stone's light reaches past its body, in its own units
const MARGIN = 8; // px kept free at the edges of the screen and next to text

let held: { id: number; x: number; y: number; moved: boolean; apart: boolean } | null = null;

/** From the middle of the stone to what it must not cover: the screen's sides, and the text above, below and beside. Its
    glow stays on its canvas too, or it would end there in a straight line. */
function roomFor(anchor: Element, { x: cx, y: cy, unit, edge }: NonNullable<ReturnType<typeof stoneSpace>>): Room {
  const a = anchor.getBoundingClientRect(),
    text = $('.t-copy', anchor.closest('.view'))?.getBoundingClientRect(),
    beside = text && text.top < a.bottom && text.bottom > a.top ? text : null;
  const right = beside && beside.left > cx ? beside.left : innerWidth,
    left = beside && beside.right < cx ? beside.right : 0;
  return {
    left: Math.min((cx - left - MARGIN) / unit, edge - GLOW),
    right: Math.min((right - MARGIN - cx) / unit, edge - GLOW),
    up: (cy - a.top) / unit,
    down: (a.bottom - cy) / unit,
  };
}

function release(tick = false) {
  if (!held) return;
  if (tick && !held.moved) haptic();
  held = null;
  stageEl.classList.remove('held');
  engine.motion.give.release();
}

export function setupHold() {
  const host: HTMLElement | null = $('#views');
  if (!host) return;
  host.addEventListener(
    'pointerdown',
    (e) => {
      const el = (e.target as Element | null)?.closest?.<HTMLElement>('.t-hold');
      if (!el || e.button !== 0 || held || !Stage.shown || !Stage.settled) return;
      const at = stoneSpace();
      if (!at || Stage.anchor !== el.parentElement) return;
      held = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, apart: false };
      if (reduced()) return stageEl.classList.add('held');
      const x = (e.clientX - at.x) / at.unit,
        y = (at.y - e.clientY) / at.unit;
      engine.motion.give.press(x, y, roomFor(Stage.anchor, at));
    },
    { passive: true },
  );
  document.addEventListener(
    'pointermove',
    (e) => {
      if (!held || e.pointerId !== held.id) return;
      if (!held.moved && Math.hypot(e.clientX - held.x, e.clientY - held.y) > SLOP) held.moved = true;
      const at = stoneSpace(),
        give = engine.motion.give;
      if (!at || reduced()) return;
      give.pull((e.clientX - at.x) / at.unit, (at.y - e.clientY) / at.unit);
      if (give.apart && !held.apart) haptic();
      held.apart = give.apart;
    },
    { passive: true },
  );
  document.addEventListener('pointerup', (e) => e.pointerId === held?.id && release(e.pointerType === 'touch'));
  document.addEventListener('pointercancel', (e) => e.pointerId === held?.id && release());
  window.addEventListener('blur', () => release());
  /* a page that fits the screen gives the stone every direction; a longer one keeps up and down for scrolling */
  const fit = () => {
    const root = document.documentElement;
    root.classList.toggle('scrolls', root.scrollHeight > innerHeight + 2);
  };
  new ResizeObserver(fit).observe(host);
  /* a phone answers a touch with things of its own: a tinted box over what was touched, the text nearby selected, a
     magnifier. None of them belongs on the stone (where the page scrolls, the styles of `.t-hold` keep them away) */
  const own = (e: TouchEvent) => {
    if (e.cancelable && !document.documentElement.classList.contains('scrolls')) e.preventDefault();
  };
  const bind = () =>
    host
      .querySelectorAll<HTMLElement>('.t-hold')
      .forEach((el) => el.addEventListener('touchstart', own, { passive: false }));
  new MutationObserver(bind).observe(host, { childList: true });
  bind();
  addEventListener('resize', fit, { passive: true });
}
