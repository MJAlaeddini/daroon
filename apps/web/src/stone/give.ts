/* The give of a stone under a finger. A press draws it in and dents it where it is touched; a pull stretches it; let
 * go, it comes back the way its feeling would: calm in slow waves, worry shivering, anger with a snap, grief heavily.
 * A stone mixed of several feelings comes apart when it is pulled far enough, and each part goes home in its own way.
 * Lengths are the stone's own (its art is a square from -1 to 1, its body about 0.62 of that), y up. */
import { ART, outlineAt, type ArtId } from './art';
import { EMOTION_IDS, type EmotionId } from './presets';

/** How a stone answers a hand. */
export interface Nature {
  /** the way back: how quick (rad/s) and how damped (1 = without swinging past) */
  quick: number;
  damp: number;
  /** how far it can be drawn */
  far: number;
  /** how much a press draws it in (negative: it swells toward the finger) */
  shrink: number;
  /** how readily it follows the finger, 0..1 */
  willing: number;
  /* and what else it does while it is held and on its way back */
  shiver: number;
  turn: number;
  lift: number;
  glow: number;
}
const nature = (quick: number, damp: number, far: number, shrink: number, more: Partial<Nature> = {}): Nature => ({
  ...{ quick, damp, far, shrink, willing: 1, shiver: 0, turn: 0, lift: 0, glow: 0 },
  ...more,
});
export const NATURE: Record<EmotionId, Nature> = {
  calm: nature(8.5, 0.26, 0.85, 0.9),
  hope: nature(7.5, 0.34, 0.85, 0.8, { lift: 0.13, glow: 0.15 }),
  joy: nature(17, 0.13, 0.95, 1.1, { lift: 0.06, glow: 0.12 }),
  longing: nature(13, 0.2, 1.05, 0.8, { glow: 0.45, lift: 0.08 }),
  confusion: nature(8, 0.24, 0.8, 0.9, { turn: 1.5 }),
  anxiety: nature(15, 0.42, 0.7, 1.2, { shiver: 0.05 }),
  fear: nature(5, 0.95, 0.36, 2, { shiver: 0.024, glow: -0.25 }),
  anger: nature(25, 0.2, 0.34, 0.6, { glow: 0.6, shiver: 0.012, willing: 0.7 }),
  hurt: nature(3.4, 1, 0.55, 1.5, { glow: -0.2, willing: 0.6 }),
  sadness: nature(4.4, 0.62, 0.9, 0.9, { lift: -0.14, glow: -0.15, willing: 0.45 }),
  missing: nature(2.9, 0.9, 0.95, 0.7, { willing: 0.55 }),
  intimacy: nature(8, 0.4, 0.7, -0.9, { glow: 0.3 }),
};
function blend(all: Nature[]): Nature {
  const out = { ...all[0] };
  for (const k of Object.keys(out) as (keyof Nature)[]) out[k] = all.reduce((s, n) => s + n[k], 0) / all.length;
  return out;
}

/** One feeling of a mix while it is on its own. */
export interface PartFrame {
  art: ArtId;
  row: number;
  center: [number, number];
  x: number;
  y: number;
  size: number;
  /** how much of a tail still ties it to the middle */
  tail: number;
  shiver: number;
  phase: number;
  turn: number;
  glow: number;
}
export interface TouchFrame {
  /** where it is held, and how far that place has been drawn */
  gx: number;
  gy: number;
  dx: number;
  dy: number;
  /** how far the whole is drawn in, and the dent under the finger */
  press: number;
  dent: number;
  /** 0 one body, 1 come apart into its feelings */
  sep: number;
  parts: PartFrame[];
}
/** The space around the stone it may be drawn into: distances from its middle. */
export interface Room {
  left: number;
  right: number;
  up: number;
  down: number;
}
const OPEN: Room = { left: 9, right: 9, up: 9, down: 9 };

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
class Spring {
  x = 0;
  v = 0;
  step(to: number, quick: number, damp: number, dt: number) {
    this.v += (quick * quick * (to - this.x) - 2 * damp * quick * this.v) * dt;
    this.x += this.v * dt;
  }
}
interface Part {
  id: EmotionId;
  x: Spring;
  y: Spring;
}
/** seconds a press lasts at least, so the lightest tap is seen */
const TAP_S = 0.13;
/** the size of a part when there is room for it, and where there is hardly any */
const partSize = (n: number) => (n > 2 ? 0.58 : 0.68);
const SMALL = 0.4;
/** how far past its middle each stone reaches to the right, up, left and down */
const SIDES = Object.fromEntries(
  EMOTION_IDS.map((id) => {
    const side = [0, 0, 0, 0];
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2,
        o = outlineAt(id, a) * 1.04;
      [Math.cos(a), Math.sin(a), -Math.cos(a), -Math.sin(a)].forEach((c, k) => (side[k] = Math.max(side[k], o * c)));
    }
    return [id, side];
  }),
) as Record<EmotionId, number[]>;
const WHOLE = [0.68, 0.68, 0.68, 0.68];
/** of the distance drawn: how far the part under the finger goes, and how far the others lean away */
const LEAD = 0.98;
const AWAY = 0.78;
/** the way part `j` of `n` goes when the stone is drawn toward `a` */
const wayOf = (j: number, n: number, a: number) =>
  j === n - 1 ? a : a + Math.PI + (n > 2 ? (j ? Math.PI / 4 : -Math.PI / 4) : 0);

export class Give {
  private held = false;
  private until = 0;
  private t = 0;
  private grip = { x: 0, y: 0 };
  private to = { x: 0, y: 0 };
  private room = OPEN;
  private dx = new Spring();
  private dy = new Spring();
  private draw = new Spring();
  private dent = new Spring();
  /** how stirred it is: rises under the hand, fades after it */
  private stir = 0;
  private sep = 0;
  private parts: Part[] = [];
  private n: Nature = NATURE.calm;
  /** how far it can be drawn from where it is held, and the size of its parts then */
  private far = 1;
  private size = 1;
  private idle = true;

  /** A finger lands at (x, y); the stone will not be drawn out of `room`. */
  press(x: number, y: number, room: Room = OPEN): void {
    this.idle = false;
    this.held = true;
    this.until = this.t + TAP_S;
    this.grip = { x, y };
    this.to = { x: 0, y: 0 };
    this.room = room;
  }
  /** The finger is at (x, y) now. */
  pull(x: number, y: number): void {
    if (this.held) this.to = { x: x - this.grip.x, y: y - this.grip.y };
  }
  release(): void {
    this.held = false;
  }
  /** Back to rest at once. */
  rest(): void {
    this.held = false;
    this.until = this.stir = this.sep = 0;
    for (const s of [this.dx, this.dy, this.draw, this.dent, ...this.parts.flatMap((p) => [p.x, p.y])]) s.x = s.v = 0;
    this.idle = true;
  }
  /** a hand is on it, or it is still on its way back */
  get moving(): boolean {
    return !this.idle;
  }
  /** its feelings are apart */
  get apart(): boolean {
    return this.sep > 0.5;
  }

  /** How far a body can go along `way` before one of its sides leaves the room. */
  private free(way: number, side: number[], size: number): number {
    const c = Math.cos(way),
      s = Math.sin(way),
      x = c > 0 ? this.room.right - size * side[0] : this.room.left - size * side[2],
      y = s > 0 ? this.room.up - size * side[1] : this.room.down - size * side[3];
    return Math.min(x / Math.max(1e-6, Math.abs(c)), y / Math.max(1e-6, Math.abs(s)));
  }
  /** How far it can be drawn toward `a`: as far as its nature lets it and never out of its room. Where the room is too
      small for the parts of a mix to come clear of each other, they are smaller. */
  private measure(a: number): void {
    const k = this.parts.length;
    if (k < 2) {
      this.far = Math.max(0.1, Math.min(this.n.far, this.free(a, WHOLE, 1)));
      return;
    }
    const at = this.parts.map((q, j) => {
      const way = wayOf(j, k, a),
        go = j === k - 1 ? LEAD : AWAY;
      return { id: q.id, way, go, x: go * Math.cos(way), y: go * Math.sin(way) };
    });
    const clear = () =>
      at.every((p, i) =>
        at.slice(i + 1).every((q) => {
          const x = q.x - p.x,
            y = q.y - p.y,
            to = Math.atan2(y, x);
          return this.far * Math.hypot(x, y) > this.size * (outlineAt(p.id, to) + outlineAt(q.id, to + Math.PI));
        }),
      );
    for (this.size = partSize(k); ; this.size -= 0.02) {
      this.far = Math.max(0.85, this.n.far);
      for (const p of at) this.far = Math.min(this.far, this.free(p.way, SIDES[p.id], this.size) / p.go);
      this.far = Math.max(0.1, this.far);
      if (this.size <= SMALL || clear()) return;
    }
  }

  update(dt: number, ids: EmotionId[]): void {
    if (this.idle) return;
    /* feelings that change under the hand first join again, then the new ones take their place */
    const changed = this.parts.map((p) => p.id).join() !== ids.join(),
      joining = changed && this.sep > 0;
    if (changed && !joining) this.parts = ids.map((id) => ({ id, x: new Spring(), y: new Spring() }));
    const n = (this.n = ids.length ? blend(ids.map((id) => NATURE[id])) : NATURE.calm),
      k = this.parts.length,
      many = k > 1,
      down = this.held || this.t < this.until;
    const pull = Math.hypot(this.to.x, this.to.y),
      toward = Math.atan2(this.to.y, this.to.x);
    if (this.held) this.measure(toward);
    const far = this.far,
      // it follows at once and then ever less, like something stretched
      reach = this.held && pull > 0.03 ? far * (1 - Math.exp((-(many ? 1.7 : 1.3) * pull) / far)) : 0;
    const steps = Math.ceil(dt / 0.004),
      h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.t += h;
      const [quick, damp] = this.held ? [10 + 26 * n.willing, 0.85] : [n.quick, n.damp];
      this.dx.step(reach * Math.cos(toward), quick, damp, h);
      this.dy.step(reach * Math.sin(toward), quick, damp, h);
      const p = down ? 1 - 0.75 * smooth(0.05, 0.4, reach) : 0;
      this.draw.step(p, down ? 30 : n.quick * 1.15, down ? 0.75 : n.damp, h);
      this.dent.step(p, down ? 34 : Math.max(7, n.quick), down ? 0.8 : Math.max(0.55, n.damp), h);
      const d = Math.hypot(this.dx.x, this.dy.x);
      if (down) this.stir = Math.min(1, Math.max(this.stir, 0.45 * Math.max(0, this.draw.x) + 0.8 * d));
      else this.stir *= Math.exp(-h / 0.75);
      if (!many) continue;
      /* apart: one goes with the finger, the others lean the other way; let go, each has its own way home */
      const open = smooth(0.36 * far, 0.65 * far, d),
        a = Math.atan2(this.dy.x, this.dx.x);
      let out = 0;
      this.parts.forEach((q, j) => {
        const me = NATURE[q.id],
          way = wayOf(j, k, a),
          r = this.held ? (j === k - 1 ? LEAD : AWAY) * d * (0.35 + 0.65 * open) : 0,
          w = this.held ? 24 : Math.max(5, me.quick * 0.85),
          z = this.held ? 0.8 : Math.min(0.8, me.damp + 0.12);
        q.x.step(Math.cos(way) * r, w, z, h);
        q.y.step(Math.sin(way) * r, w, z, h);
        out = Math.max(out, Math.hypot(q.x.x, q.y.x));
      });
      this.sep +=
        ((joining ? 0 : this.held ? open : smooth(0.14, 0.42, out / far)) - this.sep) * (1 - Math.exp(-h * 16));
      if (this.sep < 0.002) this.sep = 0;
    }
    const left = [this.dx, this.dy, this.draw, this.dent, ...this.parts.flatMap((p) => [p.x, p.y])];
    if (!down && !this.sep && this.stir < 0.01 && left.every((s) => Math.abs(s.x) < 0.003 && Math.abs(s.v) < 0.02))
      this.rest();
  }

  /** What it adds to the stone's own movement. */
  moves() {
    const { n, stir, held } = this;
    return {
      glow: n.glow * stir * (held ? 0.6 : 1),
      swirl: n.turn * (this.draw.x * 0.5 + this.dx.x * 0.9),
      rise: n.lift * stir * (held ? 0.25 : 1),
      tremor: n.shiver * stir * (held ? 0.55 : 1),
      phase: this.t * 46,
    };
  }
  frame(): TouchFrame | undefined {
    if (this.idle) return undefined;
    const body = 1 - 0.55 * this.sep,
      shrink = this.n.shrink;
    return {
      gx: this.grip.x,
      gy: this.grip.y,
      dx: this.dx.x * body,
      dy: this.dy.x * body,
      press: this.draw.x * shrink,
      dent: this.dent.x * Math.max(-1.2, Math.min(1.2, shrink)),
      sep: this.sep,
      parts: this.parts.map((q, j) => {
        const me = NATURE[q.id],
          d = Math.hypot(q.x.x, q.y.x),
          gone = d / this.far;
        return {
          art: q.id,
          row: EMOTION_IDS.indexOf(q.id),
          center: ART[q.id].center,
          x: q.x.x,
          y: q.y.x,
          size: 1 - (1 - this.size) * smooth(0.02, 0.5, gone),
          tail: 1.05 * (1 - smooth(0.4, 0.72, gone)),
          shiver: 1.5 * me.shiver * this.stir,
          phase: this.t * (40 + 9 * j),
          turn: me.turn * d * (j % 2 ? -0.8 : 0.8),
          glow: me.glow * this.stir,
        };
      }),
    };
  }
}
