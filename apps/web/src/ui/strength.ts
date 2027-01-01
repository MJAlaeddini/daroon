/**
 * «How strong?»: the glass rows of the check-in (views/reflect.ts). A row's fill is a capsule that only slides. Held, it
 * stays under the finger, leans toward the nearest of its five anchors and gives a little past the ends; let go, a
 * spring carries it on with the finger's speed and it rests on an anchor. A tap goes to the anchor nearest to it, and the
 * arrow keys step. Each anchor passed is saved at once, with a light tick and an answer from the stone.
 */
import { DEFAULT_LEVEL, LEVEL_LABEL, isLevel, type Level } from '@daroon/shared';
import { $, $$ } from '../core/util';
import { reduced } from '../sculpture/engine';
import { engine } from '../stage/stage';
import { S, syncEngine } from '../state/app';
import { haptic } from './haptics';

/** The clip's inset inside the row, and the middle of the fill's grip from the fill's edge (styles/app.css). */
const INSET = 4,
  GRIP = 16.5;
const LAST = 4;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const nearest = (v: number) => clamp(Math.round(v * LAST), 0, LAST);

/** Where the fill shows for where the finger is: drawn toward an anchor close by, exactly under the finger halfway
    between two, and slowing past the ends. */
export function lean(v: number): number {
  if (v < 0) return -0.05 * (1 - Math.exp(v * 4));
  if (v > 1) return 1 + 0.05 * (1 - Math.exp((1 - v) * 4));
  const at = nearest(v) / LAST,
    off = v - at,
    half = 0.5 / LAST;
  return at + Math.sign(off) * half * (Math.abs(off) / half) ** 1.7;
}

interface Row {
  el: HTMLElement;
  index: number;
  fill: HTMLElement;
  word: HTMLElement;
  /** how far the fill travels between the first and the last anchor, px */
  span: number;
  /** 0..1, and its speed per second */
  v: number;
  vel: number;
  to: number;
  raf: number;
  /** the anchor being shown */
  at: number;
}
interface Drag {
  row: Row;
  id: number;
  x: number;
  y: number;
  moving: boolean;
  fromX: number;
  fromV: number;
  raw: number;
  trail: [number, number][];
}
let rows: Row[] = [];
let drag: Drag | null = null;

/** What the smallest fill leaves for its words (see `measure`). */
let room = 0;
const levelAt = (i: number): Level => (S.draft.items.length ? S.draft.items[i]?.level : S.draft.level) ?? DEFAULT_LEVEL;

/** The words have the room of the fill they stand on: the middle level is the longest to say, and has room for it. */
function fitText(r: Row) {
  const text = r.word.parentElement as HTMLElement;
  text.style.setProperty('--text', `${Math.round(room + (r.span * r.at) / LAST)}px`);
}

function place(r: Row) {
  r.fill.style.transform = `translateX(${((1 - r.v) * r.span).toFixed(2)}px)`;
  const n = nearest(r.v);
  if (n === r.at) return;
  r.at = n;
  fitText(r);
  const level = n + 1;
  if (!isLevel(level)) return;
  const item = S.draft.items[r.index];
  if (item) item.level = level;
  else S.draft.level = level;
  r.word.textContent = LEVEL_LABEL[level];
  r.el.setAttribute('aria-valuenow', String(level));
  r.el.setAttribute('aria-valuetext', LEVEL_LABEL[level]);
  if (!reduced())
    r.word.animate(
      [
        { opacity: 0, translate: '0 4px' },
        { opacity: 1, translate: '0 0' },
      ],
      { duration: 240, easing: 'cubic-bezier(.22,.8,.24,1)' },
    );
  haptic(8);
  syncEngine();
  engine.pulse(0.12 * level);
}

function stop(r: Row) {
  cancelAnimationFrame(r.raf);
  r.raf = 0;
}
/** Carries the fill to an anchor on a spring that barely overshoots, starting at the speed it was let go with. */
function settle(r: Row, n: number, vel = 0) {
  stop(r);
  r.to = n / LAST;
  r.vel = vel;
  if (reduced()) {
    r.v = r.to;
    place(r);
    return;
  }
  const K = 320,
    C = 2 * 0.92 * Math.sqrt(K);
  let last = performance.now();
  const tick = (t: number) => {
    if (!r.el.isConnected) return;
    const h = clamp((t - last) / 1000, 0.001, 0.032) / 4;
    last = t;
    for (let i = 0; i < 4; i++) {
      r.vel += (K * (r.to - r.v) - C * r.vel) * h;
      r.v += r.vel * h;
    }
    const done = Math.abs(r.to - r.v) < 0.0008 && Math.abs(r.vel) < 0.004;
    if (done) r.v = r.to;
    place(r);
    r.raf = done ? 0 : requestAnimationFrame(tick);
  };
  r.raf = requestAnimationFrame(tick);
}

/** The smallest fill holds the longest wording and the grip, and it is the same for every row, so the anchors line up. */
function measure() {
  if (!rows.length) return;
  const full = rows[0].el.clientWidth - INSET * 2;
  if (full <= 0) return;
  const texts = rows.map((r) => r.word.parentElement as HTMLElement);
  for (const r of rows) r.word.textContent = LEVEL_LABEL[5];
  for (const t of texts) t.style.removeProperty('--text');
  const wanted = Math.max(...texts.map((t) => t.offsetWidth)) + 16 + 40;
  for (const r of rows) r.word.textContent = LEVEL_LABEL[levelAt(r.index)];
  const least = Math.min(wanted, full * 0.62);
  room = least - 56;
  for (const r of rows) {
    r.span = full - least;
    r.el.querySelectorAll<HTMLElement>('.s-dots i').forEach((dot, i) => {
      dot.style.left = `${r.span * (1 - i / LAST) + INSET + GRIP}px`;
    });
    place(r);
    fitText(r);
  }
}
const resized = new ResizeObserver(measure);

function mount() {
  const box = $('.s-rows') as HTMLElement | null;
  if (!box || box.dataset.ready) return;
  box.dataset.ready = '1';
  drag = null;
  rows = ($$('.s-row') as HTMLElement[]).map((el, index) => {
    const at = levelAt(index) - 1;
    return {
      el,
      index,
      fill: el.querySelector('.s-fill') as HTMLElement,
      word: el.querySelector('.s-text span') as HTMLElement,
      span: 0,
      v: at / LAST,
      vel: 0,
      to: at / LAST,
      raf: 0,
      at,
    };
  });
  measure();
  resized.disconnect();
  resized.observe(box);
}

const rowOf = (e: Event) => {
  const el = (e.target as Element | null)?.closest?.('.s-row');
  return el ? rows.find((r) => r.el === el) : undefined;
};
function take(d: Drag, e: PointerEvent) {
  stop(d.row);
  d.moving = true;
  d.fromX = e.clientX;
  d.fromV = d.raw = d.row.v;
  d.row.el.setPointerCapture(e.pointerId);
  d.row.el.classList.add('held');
  d.row.el.parentElement!.classList.add('holding');
}
function release(e: PointerEvent) {
  if (!drag || drag.id !== e.pointerId) return;
  const d = drag,
    r = d.row;
  drag = null;
  if (d.moving) {
    r.el.classList.remove('held');
    r.el.parentElement!.classList.remove('holding');
    const a = d.trail[0],
      b = d.trail[d.trail.length - 1],
      fresh = a && b[0] > a[0] && e.timeStamp - b[0] < 60,
      vel = fresh ? clamp(((b[1] - a[1]) / (b[0] - a[0])) * 1000, -3, 3) : 0;
    settle(r, nearest(d.raw + vel * 0.05), vel);
  } else if (e.type === 'pointerup') {
    const left = r.el.getBoundingClientRect().left + INSET + GRIP;
    settle(r, nearest(1 - (e.clientX - left) / r.span));
  }
}

export function setupStrength() {
  const views = $('#views');
  if (!views) return;
  // runs before the page is painted, so a row never shows unfilled
  new MutationObserver(mount).observe(views, { childList: true, subtree: true });
  void document.fonts?.ready.then(measure);
  document.addEventListener('pointerdown', (e) => {
    const row = rowOf(e);
    if (!row || !e.isPrimary || e.button) return;
    drag = {
      row,
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      moving: false,
      fromX: e.clientX,
      fromV: row.v,
      raw: row.v,
      trail: [],
    };
    // caught while it is still moving, it stops under the finger
    if (row.raf) take(drag, e);
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const d = drag;
    if (!d.moving) {
      const dx = Math.abs(e.clientX - d.x),
        dy = Math.abs(e.clientY - d.y);
      if (Math.max(dx, dy) < 4) return;
      if (dy > dx) {
        drag = null; // the page is being scrolled
        return;
      }
      take(d, e);
    }
    d.raw = d.fromV - (e.clientX - d.fromX) / d.row.span;
    d.trail.push([e.timeStamp, d.raw]);
    if (d.trail.length > 6) d.trail.shift();
    d.row.v = lean(d.raw);
    place(d.row);
  });
  document.addEventListener('pointerup', release);
  document.addEventListener('pointercancel', release);
  document.addEventListener('keydown', (e) => {
    const row = rowOf(e);
    if (!row) return;
    // the row fills toward the left, so the left arrow means more
    const now = Math.round(row.to * LAST),
      to: Record<string, number> = {
        ArrowLeft: now + 1,
        ArrowUp: now + 1,
        ArrowRight: now - 1,
        ArrowDown: now - 1,
        Home: 0,
        End: LAST,
      };
    if (!(e.key in to)) return;
    e.preventDefault();
    settle(row, clamp(to[e.key], 0, LAST));
  });
}
