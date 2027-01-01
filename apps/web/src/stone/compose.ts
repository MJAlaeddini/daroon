/* The stone over time. Every feeling (and the resting stone) has a track: its weight, its layer (core to envelope)
 * and its turn. A new choice eases every track from where it is to its target over 1.3 s (smoothstep), so a change in
 * the middle of a change is still seamless; the clock never restarts, so each stone keeps moving as it was. */
import { ART, MIX_IDS, outlineAt, type ArtId, type ArtState, type MixId } from './art';
import { movesAt, STILL, type Moves } from './choreo';
import { Give, type TouchFrame } from './give';
import { EMOTION_IDS, RENDERER } from './presets';
import { resolveState, type Feeling, type ResolvedState } from './resolve';

export type StoneId = ArtId | 'neutral';
/* the order of the outline rows in the renderer */
const ALL: StoneId[] = [...EMOTION_IDS, 'neutral', ...MIX_IDS];
const NEUTRAL_I = EMOTION_IDS.length;
/** at most this many stones are drawn at once (three leaving while three arrive) */
export const MAX_SLOTS = 6;

export interface Slot {
  id: StoneId;
  /** the art this slot draws (the resting stone borrows calm's, quietened) */
  art: ArtId;
  /** row of its outline in the outline texture */
  row: number;
  w: number;
  band: number;
  turn: number;
  center: [number, number];
  /** 0 = its own colours, 1 = grey */
  desat: number;
  moves: Moves;
  /** its share before and after the running change (the wave blends between them place by place) */
  wf: number;
  wt: number;
}
/** Where a change enters the stone (art units, y up) and whether it is drawn back out there. */
export interface Entry {
  x: number;
  y: number;
  back: boolean;
}
export interface Frame {
  slots: Slot[];
  wobble: number;
  /** a change travelling through the body from its entry; `p` is how far it has come (0..1) */
  wave?: Entry & { p: number };
  /** a hand is on it, or has just let go */
  touch?: TouchFrame;
}
/** seconds a wave takes to cross the stone */
const WAVE_S = 0.95;

interface Track {
  w: number;
  band: number;
  turn: number;
}
const smoothstep = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const TAU = Math.PI * 2;
const wrapPi = (a: number) => a - TAU * Math.round(a / TAU);

export class StoneMotion {
  /** stillness for people who ask for less motion: no movement, a shorter morph */
  reduced = false;
  /** seconds since the stone was born; never reset */
  clock = 0;
  state: ResolvedState;
  /** how far a painted mix has loaded; until it is ready the choice is mixed from the singles, then eases over */
  artOf: (id: MixId) => ArtState = () => 'ready';
  /** for stills: a painting on its way is waited for instead */
  patient = false;
  /** how it answers a finger that presses or pulls it */
  readonly give = new Give();
  private feelings: Feeling[];
  private painting = false;
  private cur: Track[];
  private from: Track[];
  private to: Track[];
  private wob = { cur: 0, from: 0, to: 0 };
  private t0 = -10;
  private dur = RENDERER.motionTransitionSeconds;
  private entry: Entry | null = null;
  /** how fast time runs: a new touch hurries a change that is still on its way (features/breath.ts) */
  speed = 1;
  private touchAt = -10;
  private touchV = 0;
  /** how strong the feeling is, 1..3 (2 = as designed); the stone eases toward it */
  strength = 2;
  private strengthCur = 2;

  constructor(initial: Feeling[] = []) {
    this.feelings = initial;
    this.state = resolveState(initial);
    this.to = this.targets(this.state);
    this.cur = this.to.map((t) => ({ ...t }));
    this.from = this.to.map((t) => ({ ...t }));
    this.wob = { cur: this.state.wobble, from: this.state.wobble, to: this.state.wobble };
  }

  private targets(s: ResolvedState): Track[] {
    const t: Track[] = ALL.map(() => ({ w: 0, band: 0.5, turn: 0 }));
    if (!s.parts.length) t[NEUTRAL_I] = { w: 1, band: 0.5, turn: 0 };
    const art = s.painted && this.artOf(s.painted);
    this.painting = art === 'ready' || (art === 'loading' && this.patient);
    if (this.painting) t[ALL.indexOf(s.painted!)] = { w: 1, band: 0.5, turn: 0 };
    else for (const p of s.parts) t[ALL.indexOf(p.id)] = { w: p.weight, band: p.band, turn: p.turn };
    return t;
  }

  /** Choose feelings (0..3; none is the resting stone). With an `entry` the change travels through the body from there;
      without one every part changes together. */
  set(feelings: Feeling[], entry: Entry | null = null): void {
    this.feelings = feelings;
    this.state = resolveState(feelings);
    this.from = this.cur.map((t) => ({ ...t }));
    this.to = this.targets(this.state);
    /* a stone that leaves keeps its place while it fades; one that arrives grows in its own place */
    this.to.forEach((t, i) => {
      if (t.w === 0) {
        t.band = this.cur[i].band;
        t.turn = this.cur[i].turn;
      } else if (this.cur[i].w < 1e-3) {
        this.from[i].band = t.band;
        this.from[i].turn = t.turn;
      }
    });
    this.wob.from = this.wob.cur;
    this.wob.to = this.state.wobble;
    this.t0 = this.clock;
    this.entry = this.reduced ? null : entry;
    this.dur = this.reduced ? 0.6 : this.entry ? WAVE_S : RENDERER.motionTransitionSeconds;
  }

  /** A touch: the stone swells a little and its light lifts, then settles (negative draws it in, for a removal). */
  touch(v = 1): void {
    if (this.reduced) return;
    this.touchAt = this.clock;
    this.touchV = v;
  }
  /** whether a touch is still settling */
  get touching(): boolean {
    return this.clock - this.touchAt < 1.4;
  }

  /** Jump straight to a choice, clock at zero and nothing moving: the canonical still of that stone. */
  snap(feelings: Feeling[]): void {
    this.feelings = feelings;
    this.state = resolveState(feelings);
    this.to = this.targets(this.state);
    this.cur = this.to.map((t) => ({ ...t }));
    this.from = this.to.map((t) => ({ ...t }));
    this.wob = { cur: this.state.wobble, from: this.state.wobble, to: this.state.wobble };
    this.clock = 0;
    this.t0 = -10;
    this.entry = null;
    this.touchAt = -10;
    this.give.rest();
  }

  /** its painting is on the way: the stone will still change */
  get waiting(): boolean {
    return !!this.state.painted && !this.painting && this.artOf(this.state.painted) === 'loading';
  }
  get morphing(): boolean {
    return this.clock - this.t0 < this.dur;
  }

  update(dt: number): void {
    /* its painting has just arrived, or (after a change of ground) cannot be had */
    if (this.state.painted && this.artOf(this.state.painted) === (this.painting ? 'failed' : 'ready'))
      this.set(this.feelings);
    this.clock += Math.min(dt, 0.1) * this.speed;
    if (this.reduced) this.give.rest();
    else
      this.give.update(
        Math.min(dt, 0.1),
        this.state.parts.map((p) => p.id),
      );
    const p = smoothstep((this.clock - this.t0) / this.dur);
    this.cur.forEach((c, i) => {
      const a = this.from[i],
        b = this.to[i];
      c.w = lerp(a.w, b.w, p);
      c.band = lerp(a.band, b.band, p);
      c.turn = a.turn + wrapPi(b.turn - a.turn) * p;
    });
    this.wob.cur = this.wob.from + wrapPi(this.wob.to - this.wob.from) * p;
    this.strengthCur += (this.strength - this.strengthCur) * (1 - Math.exp(-Math.min(dt, 0.1) * 4));
  }

  frame(): Frame {
    const wave = this.entry && this.morphing && !this.reduced ? this.entry : null;
    const total = (ts: Track[]) => ts.reduce((s, t) => s + t.w, 0) || 1,
      sf = total(this.from),
      st = total(this.to);
    /* while a wave travels, a stone that is still (or already) somewhere in the body counts, whatever its average */
    const most = (i: number, w: number) => (wave ? Math.max(w, this.from[i].w, this.to[i].w) : w);
    const live = this.cur
      .map((c, i) => ({ c, i, most: most(i, c.w) }))
      .filter((x) => x.most > 1e-3)
      .sort((a, b) => b.most - a.most)
      .slice(0, MAX_SLOTS)
      .sort((a, b) => a.i - b.i);
    const sum = live.reduce((s, x) => s + x.c.w, 0) || 1;
    const still = this.reduced || this.clock === 0,
      touch = still ? undefined : this.give.frame();
    const age = this.clock - this.touchAt;
    const env =
      this.touching && !still
        ? this.touchV * (age < 0.12 ? smoothstep(age / 0.12) : Math.exp(-(age - 0.12) / 0.35))
        : 0;
    const movesOf = (id: StoneId): Moves => {
      if (still) return STILL;
      const m = movesAt(id, this.clock);
      if (touch) {
        const g = this.give.moves();
        m.glow += g.glow;
        m.swirl += g.swirl;
        m.rise += g.rise;
        if (g.tremor) {
          m.tremor = Math.max(m.tremor, g.tremor);
          m.tremorPh = g.phase;
        }
      }
      if (env) {
        m.scale += 0.022 * env;
        m.glow += 0.16 * env;
      }
      /* stronger: a little larger and brighter; fainter: smaller and dimmer */
      const k = this.strengthCur - 2;
      m.scale += 0.045 * k;
      m.glow += 0.14 * k;
      return m;
    };
    return {
      touch,
      wobble: this.wob.cur,
      wave: wave ? { ...wave, p: Math.max(0, Math.min(1, (this.clock - this.t0) / this.dur)) } : undefined,
      slots: live.map(({ c, i }) => {
        const id = ALL[i],
          art: ArtId = id === 'neutral' ? 'calm' : id;
        return {
          id,
          art,
          row: i,
          w: c.w / sum,
          wf: this.from[i].w / sf,
          wt: this.to[i].w / st,
          band: c.band,
          turn: c.turn,
          center: ART[art].center,
          desat: id === 'neutral' ? 0.45 : 0,
          moves: movesOf(id),
        };
      }),
    };
  }
}

/** The outline of a frame at angle `a`: the soft maximum of its stones' outlines, as the shader computes it. */
export function outlineOf(frame: Frame, a: number): number {
  let s = 0;
  for (const sl of frame.slots) s += sl.w * outlineAt(sl.art, a - sl.turn) ** 3;
  return Math.cbrt(Math.max(s, 1e-6));
}
