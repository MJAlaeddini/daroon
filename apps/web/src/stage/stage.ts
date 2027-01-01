import { hexToLab, labToHex } from '../core/color';
import { $, $$, clamp, lerp } from '../core/util';
import { Engine, habit, isDark, isSpectrum, reduced } from '../sculpture/engine';
import { processTraces } from '../sculpture/traces';
import { artState, loadArt, type Theme } from '../stone/art';
import { outlineOf, type Frame } from '../stone/compose';
import { createRenderer, GLStoneRenderer } from '../stone/renderer';
import { S } from '../state/app';

/* ═════════════════════════ stage: one sculpture that travels between anchors ═════════════════════════ */
export const engine = new Engine();
export const stageEl = $('#stage'),
  canvas = $('#sculpt');
export const renderer = createRenderer(canvas, true);
export const usingGL = renderer instanceof GLStoneRenderer;
const ground = (): Theme => (isDark() ? 'dark' : 'light');
void loadArt(ground());
engine.motion.artOf = (id) => artState(id, ground());
export const BLEED = 1.4; /* the canvas extends past its anchor so the halo can fade out completely */
export const grow = (r) => ({
  left: r.left - (r.width * (BLEED - 1)) / 2,
  top: r.top - (r.height * (BLEED - 1)) / 2,
  width: r.width * BLEED,
  height: r.height * BLEED,
});
/* the stone's art is a square whose body fills about 62% of it; ZOOM sizes it so the body fills the anchor the way the
   anchor's data-scale asks */
const ZOOM = 1 / 0.62;
/* a very faint light of the feelings' own colours behind the stone (none for the resting stone). It is background: it
   follows the stone slowly, without a moment where it can be seen to start. Every colour is a layer of its own that comes
   in while the ones before it leave from as bright as they are, so a word chosen meanwhile never makes it jump;
   the curve is the same backwards, so the light as a whole neither dips nor flares. */
const LIGHT = { duration: 1900, easing: 'cubic-bezier(.45, 0, .55, 1)', fill: 'both' } as const;
const light = (el: HTMLElement, from: number, to: number) =>
  el.animate([{ opacity: from }, { opacity: to }], reduced() ? { ...LIGHT, duration: 150 } : LIGHT);
let aura: HTMLElement | null = null;
let auraOf = '';
export function setAura(colours: string[]) {
  // halfway between the first and the last: the mean of three is mud
  const a = hexToLab(colours[0] ?? '#000000'),
    b = hexToLab(colours[colours.length - 1] ?? '#000000'),
    c = colours.length ? labToHex(a.map((x, k) => (x + b[k]) / 2)) : '';
  if (c === auraOf) return;
  auraOf = c;
  const old = aura;
  if (old) {
    const now = +getComputedStyle(old).opacity;
    old.getAnimations().forEach((a) => a.cancel());
    light(old, now, 0).onfinish = () => old.remove();
  }
  aura = null;
  if (!c) return;
  aura = document.createElement('i');
  aura.className = 'aura-in';
  aura.style.setProperty('--au', c);
  stageEl.prepend(aura);
  light(aura, 0, 1);
}
/* the safe zone: a stone is centred by its own shape in its anchor's box and never reaches past this part of it, however
   wide, tall or lopsided it is, so the air the layout leaves around the box stays free. The outline moves smoothly while
   a stone changes, and so does this. */
const SAFE = 0.92;
const DIRS = Array.from({ length: 48 }, (_, i) => {
  const a = (i / 48) * Math.PI * 2;
  return [a, Math.cos(a), Math.sin(a)] as const;
});
/** The zoom that keeps a frame's stone inside the safe zone, and the middle of its shape (in half images, y up). */
function fitted(fr: Frame, scale: number) {
  let l = 0,
    r = 0,
    t = 0,
    b = 0;
  for (const [a, cx, cy] of DIRS) {
    const o = outlineOf(fr, a);
    r = Math.max(r, o * cx);
    l = Math.min(l, o * cx);
    t = Math.max(t, o * cy);
    b = Math.min(b, o * cy);
  }
  const half = Math.max(r - l, t - b) / 2;
  return { zoom: (ZOOM * Math.min(scale, SAFE / (ZOOM * half))) / BLEED, x: (l + r) / 2, y: (t + b) / 2 };
}
/* the ground whose paintings were last on the canvas */
let drawnOn = ground();
export function drawStage() {
  const fr = engine.frame(),
    f = fitted(fr, Stage.k);
  /* after a change of ground the stone goes on as it was until the new paintings arrive: a canvas resized meanwhile
     (a flight, a lower quality on a slow phone) is blank, and would stay so */
  let drawn = false;
  for (const theme of new Set([ground(), drawnOn])) {
    drawn = renderer.draw(fr, { theme, zoom: f.zoom });
    if (drawn) {
      drawnOn = theme;
      break;
    }
  }
  // parts of the canvas's own size
  Stage.ox = (-f.x * f.zoom) / 2;
  Stage.oy = (f.y * f.zoom) / 2;
  Stage.zoom = f.zoom;
  canvas.style.translate = `${(Stage.ox * 100).toFixed(2)}% ${(Stage.oy * 100).toFixed(2)}%`;
  if (drawn) Stage.dirty = false;
}
/** Where the drawn picture is on the screen now (the stage's box, moved by what centres the stone in it). */
export function drawnRect() {
  const r = Stage.rect;
  return r ? { ...r, x: r.x + Stage.ox * r.w, y: r.y + Stage.oy * r.h } : null;
}
/** The stone's own space on the screen: where its middle is, and how many px its unit takes (stone/give.ts),
    and how many of them its canvas reaches. */
export function stoneSpace(): { x: number; y: number; unit: number; edge: number } | null {
  const r = drawnRect();
  if (!r || !Stage.zoom) return null;
  return { x: r.x + r.w / 2, y: r.y + r.h / 2, unit: (Math.min(r.w, r.h) / 2) * Stage.zoom, edge: 1 / Stage.zoom };
}
export const Stage: any = {
  anchor: null,
  from: null,
  t0: 0,
  dur: 900,
  rect: null,
  cssW: 0,
  cssH: 0,
  q: 1,
  shown: false,
  settled: true,
  /* the anchor's data-scale, and the scale being drawn, which travels to it along with the box */
  scale: 0.56,
  k: 0.56,
  ox: 0,
  oy: 0,
  zoom: 0,
  /* the canvas was resized and is blank until the next draw */
  dirty: false,
};
export function sizeCanvas(w, h) {
  Stage.cssW = w;
  Stage.cssH = h;
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  const dpr = Math.min(window.devicePixelRatio || 1, 2) * Stage.q;
  let pw = Math.round(w * dpr),
    ph = Math.round(h * dpr);
  /* enough for a sharp stone on a phone; on a large screen the canvas is capped so every frame of a flight stays cheap */
  const max = 960 * 960;
  if (pw * ph > max) {
    const s = Math.sqrt(max / (pw * ph));
    pw = Math.round(pw * s);
    ph = Math.round(ph * s);
  }
  canvas.width = Math.max(2, pw);
  canvas.height = Math.max(2, ph);
  Stage.dirty = true;
}
/** The canvas for a flight: as large as the larger end, so the stone stays sharp all the way. */
function sizeForFlight(to: { width: number; height: number }) {
  const f = Stage.from;
  sizeCanvas(Math.max(to.width, f ? f.w : 0), Math.max(to.height, f ? f.h : 0));
}
/** The anchor has just changed its size or place (the next step of a check-in): the stone flies to it from where it is. */
export function flyToAnchor(ms: number) {
  const a = Stage.anchor;
  if (!a || !Stage.shown || !Stage.rect || reduced()) return;
  Stage.from = { ...Stage.rect, k: Stage.k };
  Stage.t0 = performance.now();
  Stage.dur = ms;
  sizeForFlight(grow(a.getBoundingClientRect()));
  positionStage(Stage.t0, true);
  drawStage();
}
export function setShown(v) {
  if (Stage.shown === v) return;
  Stage.shown = v;
  stageEl.style.opacity = v ? 1 : 0;
}
export function pickAnchor() {
  const now = performance.now();
  /* during a tab hand-off the old sculpture leaves with its own page first; the new anchor is taken afterwards */
  if (now < (Stage.hold || 0)) {
    clearTimeout(Stage.holdT);
    Stage.holdT = setTimeout(pickAnchor, Stage.hold - now + 16);
    return;
  }
  /* a sheet with its own place for the sculpture takes it; one without (the account, settings) leaves it standing
     where it was on the page, dimmed behind the sheet, instead of making it vanish */
  const sheet = $('#layer .sheet'),
    view = $('#views .view:not(.leaving)');
  const inSheet = sheet ? $$('[data-anchor]', sheet) : [];
  const cands = inSheet.length ? inSheet : view ? $$('[data-anchor]', view) : [];
  const a = cands.find((el) => el.getBoundingClientRect().width > 8) || null;
  if (a === Stage.anchor) return;
  const r = a ? grow(a.getBoundingClientRect()) : null;
  /* on a tab change a sculpture whose page is already sliding away does not fly over to the new one: the new one
     arrives in place, riding with its own page */
  const leaving = Stage.anchor && Stage.anchor.closest('.view.sliding');
  Stage.from = Stage.shown && Stage.rect && !leaving ? { ...Stage.rect, k: Stage.k } : null;
  Stage.anchor = a;
  Stage.t0 = now;
  Stage.dur = reduced() ? 0 : 950 * (1 - 0.25 * habit());
  stageEl.classList.toggle('over', !!(a && a.hasAttribute('data-over')));
  Stage.scale = a && a.dataset.scale ? +a.dataset.scale : 0.56;
  if (r && r.width > 8) sizeForFlight(r);
  if (!Stage.from) {
    stageEl.style.opacity = 0;
    Stage.shown = false;
  }
  /* re-apply position and scale for the new canvas size in this same frame, and redraw, so no frame shows a wrong size */
  if (a) {
    positionStage(now, true);
    if (Stage.shown && Stage.cssW && !S.done && !S.story) {
      try {
        drawStage();
      } catch (e) {}
    }
  }
}
export const easeIO = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
export function positionStage(now: number, noShow?: boolean) {
  const holding = now < (Stage.hold || 0);
  const a = Stage.anchor;
  /* a page without a place for the stone ends its flight, or the page's marks would wait for it for ever */
  const r0 = a?.isConnected ? a.getBoundingClientRect() : null;
  if (!r0 || r0.width < 8) {
    Stage.settled = true;
    setShown(false);
    return;
  }
  const r = grow(r0);
  const p = Stage.dur > 0 ? clamp((now - Stage.t0) / Stage.dur) : 1;
  let x = r.left,
    y = r.top,
    w = r.width,
    h = r.height;
  if (Stage.from && p < 1) {
    const e = easeIO(p);
    x = lerp(Stage.from.x, x, e);
    y = lerp(Stage.from.y, y, e);
    w = lerp(Stage.from.w, w, e);
    h = lerp(Stage.from.h, h, e);
    Stage.k = lerp(Stage.from.k ?? Stage.scale, Stage.scale, e);
    Stage.settled = false;
  } else {
    Stage.settled = true;
    Stage.k = Stage.scale;
    if (!holding && (Math.abs(r.width - Stage.cssW) > 1.5 || Math.abs(r.height - Stage.cssH) > 1.5))
      sizeCanvas(r.width, r.height);
  }
  Stage.rect = { x, y, w, h };
  stageEl.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) scale(${(w / Stage.cssW).toFixed(4)},${(h / Stage.cssH).toFixed(4)})`;
  if (!noShow) setShown(!holding && y < innerHeight && y + h > 0);
}
export let perfAcc = 0,
  perfN = 0;
export function perfWatch(dt) {
  perfAcc += dt;
  perfN++;
  if (perfN >= 90) {
    const avg = perfAcc / perfN;
    perfAcc = 0;
    perfN = 0;
    if (avg > 0.028 && Stage.q > 0.6) {
      Stage.q = Math.max(0.6, Stage.q - 0.14);
      sizeCanvas(Stage.cssW, Stage.cssH);
    }
  }
}
export let lastT = performance.now(),
  tintT = 0,
  frameN = 0,
  lastDraw = 0,
  traceHold = 0;
/** Pauses background trace rendering for a moment while a view is being built. */
export function holdTraces(ms: number) {
  traceHold = performance.now() + ms;
}
export function busy() {
  return !Stage.settled || engine.busy();
}
export function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  frameN++;
  engine.update(dt);
  positionStage(now);
  /* ambient motion is slow, so when nothing is changing the sculpture is drawn at ~30fps (15 with reduced motion) */
  const every = busy() ? 1 : reduced() ? 4 : 2;
  if (
    Stage.shown &&
    !S.done &&
    !S.story &&
    document.visibilityState === 'visible' &&
    Stage.cssW &&
    (Stage.dirty || frameN % every === 0)
  ) {
    try {
      drawStage();
      if (lastDraw && now - lastDraw < 500) perfWatch((now - lastDraw) / 1000 / every);
      lastDraw = now;
      // a change of quality has just emptied the canvas: fill it again before this frame is shown
      if (Stage.dirty) drawStage();
    } catch (e) {}
  }
  /* marks are drawn only while the sculpture is not flying: a first still can take a moment, never mid-flight */
  if (now > traceHold && Stage.settled) processTraces();
  if (now - tintT > 250) {
    tintT = now;
    const hx = engine.dominantHex();
    const root = document.documentElement.style;
    root.setProperty('--nav-c', hx || '#b3a2dc');
    root.setProperty('--tint', isSpectrum() && hx ? hx + '30' : 'rgba(0,0,0,0)');
  }
  requestAnimationFrame(frame);
}
export function snapshot() {
  try {
    drawStage();
    return canvas.toDataURL('image/png');
  } catch (e) {
    return null;
  }
}
addEventListener(
  'pointermove',
  (e) => {
    if (!Stage.rect || e.pointerType === 'touch') return;
    const r = Stage.rect;
    engine.ptT = [
      clamp((e.clientX - r.x - r.w / 2) / (r.w / 2), -1.5, 1.5),
      clamp(-(e.clientY - r.y - r.h / 2) / (r.h / 2), -1.5, 1.5),
    ];
  },
  { passive: true },
);
document.addEventListener('pointerleave', () => (engine.ptT = [0, 0]));
export function angleToward(el) {
  if (!Stage.rect || !el) return Math.PI / 2;
  const a = el.getBoundingClientRect(),
    r = Stage.rect;
  return Math.atan2(-(a.top + a.height / 2 - (r.y + r.h / 2)), a.left + a.width / 2 - (r.x + r.w / 2));
}
