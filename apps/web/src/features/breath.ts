import { reduced } from '../sculpture/engine';
import { Stage, engine } from '../stage/stage';

/* A word given to the stone, and taken back (the feeling picker). The word stays where it is; a drop of light in its
   colour leaves it, crosses to the side of the stone that faces the word, and from that very point the feeling spreads
   through the body as a wave (src/stone, `Entry`). Taking a word back runs the wave out the same way first, and the drop
   returns to the word. The drop lives outside #views, on its own layer, so it is never caught in a page change. */

const IN_MS = 340;
/** the drop is at the stone's edge a little before it has faded, and the wave starts there */
const LAND_MS = 295;
/** the drop leaves as the wave closes in on the edge */
const OUT_DELAY = 520;
const OUT_MS = 380;
/** a change still under way when the next word is touched is brought to its end in about this long, gathering speed */
const HURRY_S = 0.45;
const HURRY_MS = 900;

/** the word touched last; an earlier one still on its way leaves the stone to it */
let turn = 0;

interface Path {
  /** the word's middle and the point of the stone that faces it, in px */
  word: [number, number];
  edge: [number, number];
  /** the same direction in the stone's own units, y up, just outside its body */
  x: number;
  y: number;
}
function pathTo(from: HTMLElement): Path | null {
  const s = Stage.rect,
    a = Stage.anchor?.getBoundingClientRect();
  if (!s || !a || !Stage.shown) return null;
  const r = from.getBoundingClientRect(),
    word: [number, number] = [r.left + r.width / 2, r.top + r.height / 2],
    cx = s.x + s.w / 2,
    cy = s.y + s.h / 2,
    d = Math.hypot(word[0] - cx, word[1] - cy) || 1,
    ux = (word[0] - cx) / d,
    uy = (word[1] - cy) / d,
    edge = a.width * Stage.scale * 0.54;
  return { word, edge: [cx + ux * edge, cy + uy * edge], x: ux * 0.8, y: -uy * 0.8 };
}
const at = ([x, y]: [number, number], s: number, dy = 0) =>
  `translate(${x}px, ${y + dy}px) translate(-50%, -50%) scale(${s})`;

function drop(colour: string, frames: Keyframe[], opts: KeyframeAnimationOptions): void {
  const el = document.createElement('span');
  el.className = 'drop';
  el.setAttribute('aria-hidden', 'true');
  el.style.setProperty('--wf', colour);
  document.body.append(el);
  const end = () => el.remove();
  el.animate(frames, { ...opts, fill: 'both' }).finished.then(end, end);
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Lets a change that is still travelling finish, quickly, so two never cross in the middle of the stone. */
async function settle(my: number): Promise<void> {
  const t0 = performance.now();
  while (engine.motion.morphing && my === turn && performance.now() - t0 < HURRY_MS) {
    const m = engine.motion,
      due = Math.max(0.12, HURRY_S - (performance.now() - t0) / 1000);
    m.speed += (Math.max(1, m.left / due) - m.speed) * 0.35;
    await wait(30);
  }
  engine.motion.speed = 1;
}

/** Gives `from`'s word to the stone. `arrive` runs as the drop lands (at once without motion); the stone's next change
    then enters where it landed. */
export async function breatheIn(from: HTMLElement, colour: string, arrive: () => void): Promise<void> {
  const my = ++turn,
    p = pathTo(from);
  if (reduced() || !p) return arrive();
  await settle(my);
  if (my !== turn) return;
  drop(
    colour,
    [
      { transform: at(p.word, 0.4), opacity: 0 },
      { transform: at(p.word, 1, -8), opacity: 1, offset: 0.28, easing: 'cubic-bezier(0.45, 0, 0.75, 0.4)' },
      { transform: at(p.edge, 0.9), opacity: 1, offset: 0.86 },
      { transform: at(p.edge, 2.2), opacity: 0 },
    ],
    { duration: IN_MS },
  );
  await wait(LAND_MS);
  if (my !== turn) return;
  engine.enter = { x: p.x, y: p.y, back: false };
  arrive();
  // the page may have changed meanwhile: then nothing entered, and the next change is an ordinary one
  engine.enter = null;
}
/** Takes `to`'s word back out of the stone: `leave` changes the stone, and the drop returns to the word after it. */
export async function breatheOut(to: HTMLElement, colour: string, leave: () => void): Promise<void> {
  const my = ++turn,
    p = pathTo(to);
  if (reduced() || !p) return leave();
  await settle(my);
  if (my !== turn) return;
  engine.enter = { x: p.x, y: p.y, back: true };
  leave();
  engine.enter = null;
  await wait(OUT_DELAY);
  if (my !== turn || !to.isConnected) return;
  drop(
    colour,
    [
      { transform: at(p.edge, 0.5), opacity: 0 },
      { opacity: 1, offset: 0.3 },
      { transform: at(p.word, 0.8), opacity: 0 },
    ],
    { duration: OUT_MS, easing: 'cubic-bezier(0.22, 0.8, 0.24, 1)' },
  );
}
