import { describe, expect, it } from 'vitest';
import { StoneMotion } from '../src/stone/compose';
import { NATURE, type Room } from '../src/stone/give';
import { EMOTION_IDS, type EmotionId } from '../src/stone/presets';

const sel = (ids: EmotionId[]) => ids.map((id) => ({ id }));
const stone = (...ids: EmotionId[]) => {
  const m = new StoneMotion(sel(ids));
  m.update(0.1);
  return m;
};
/** runs for `s` seconds, giving every frame to `see` */
const run = (m: StoneMotion, s: number, see?: (t: ReturnType<StoneMotion['frame']>['touch']) => void) => {
  for (let t = 0; t < s; t += 1 / 60) {
    m.update(1 / 60);
    see?.(m.frame().touch);
  }
};
const far = (m: StoneMotion) => {
  const t = m.frame().touch;
  return t ? Math.hypot(t.dx, t.dy) : 0;
};

describe('emotion stone: under a finger', () => {
  it('is untouched until a hand is on it, and the same stone again once it has come back', () => {
    for (const ids of [[], ['calm'], ['sadness', 'hope'], ['confusion', 'anxiety', 'fear']] as EmotionId[][]) {
      const m = stone(...ids);
      expect(m.frame().touch).toBeUndefined();
      m.give.press(0.3, 0.2);
      run(m, 0.2);
      m.give.pull(1.2, 0.5);
      run(m, 0.6);
      expect(m.frame().touch).toBeDefined();
      m.give.release();
      run(m, 9);
      expect(m.give.moving, ids.join('+')).toBe(false);
      expect(m.frame().touch).toBeUndefined();
    }
  });

  it('draws in under the lightest tap, except the one that comes toward the hand', () => {
    for (const id of EMOTION_IDS) {
      const m = stone(id);
      let most = 0;
      m.give.press(0.2, 0.2);
      m.update(1 / 60);
      m.give.release();
      run(m, 0.5, (t) => (most = Math.abs(t?.press ?? 0) > Math.abs(most) ? t!.press : most));
      if (id === 'intimacy') expect(most, id).toBeLessThan(-0.3);
      else expect(most, id).toBeGreaterThan(0.3);
    }
  });

  it('comes back in its own way: calm swings past, fear does not, longing is home last', () => {
    const back = (id: EmotionId) => {
      const m = stone(id);
      m.give.press(0.3, 0);
      m.give.pull(1.3, 0);
      run(m, 0.8);
      const from = m.frame().touch!.dx;
      m.give.release();
      let past = 0,
        home = 0,
        t = 0;
      run(m, 6, (x) => {
        t += 1 / 60;
        past = Math.min(past, (x?.dx ?? 0) / from);
        if (!home && (x?.dx ?? 0) / from < 0.2) home = t;
      });
      return { past, home };
    };
    expect(back('calm').past).toBeLessThan(-0.2);
    expect(back('fear').past).toBeGreaterThan(-0.05);
    expect(back('missing').home).toBeGreaterThan(5 * back('anger').home);
    expect(new Set(EMOTION_IDS.map((id) => JSON.stringify(NATURE[id]))).size).toBe(12);
  });

  it('comes apart into its feelings when a mix is pulled, never a single stone, and joins again', () => {
    const one = stone('joy');
    one.give.press(0.3, 0);
    one.give.pull(2, 0);
    run(one, 1);
    expect(one.frame().touch!.sep).toBe(0);
    const m = stone('calm', 'anxiety');
    m.give.press(0.3, 0);
    run(m, 0.5);
    expect(m.give.apart).toBe(false);
    m.give.pull(1.8, 0);
    run(m, 1);
    const t = m.frame().touch!;
    expect(m.give.apart).toBe(true);
    expect(t.parts.map((p) => p.art).sort()).toEqual(['anxiety', 'calm']);
    const [a, b] = t.parts;
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(0.62 * (a.size + b.size));
    m.give.release();
    run(m, 9);
    expect(m.frame().touch).toBeUndefined();
  });

  it('stays in the room it is given, however far the finger goes', () => {
    const room: Room = { left: 1.1, right: 1.1, up: 1, down: 1 };
    for (const ids of [['longing'], ['calm', 'joy'], ['confusion', 'anxiety', 'fear']] as EmotionId[][])
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2,
          m = stone(...ids);
        m.give.press(0, 0, room);
        m.give.pull(9 * Math.cos(a), 9 * Math.sin(a));
        run(m, 1);
        const t = m.frame().touch!;
        if (ids.length === 1) {
          expect(Math.abs(t.dx) + 0.62 * Math.abs(Math.cos(a))).toBeLessThan(1.12);
          expect(Math.abs(t.dy) + 0.62 * Math.abs(Math.sin(a))).toBeLessThan(1.02);
        } else {
          expect(m.give.apart, `${ids} ${i}`).toBe(true);
          for (const p of t.parts) {
            expect(Math.abs(p.x) + 0.62 * p.size).toBeLessThan(1.14);
            expect(Math.abs(p.y) + 0.62 * p.size).toBeLessThan(1.04);
          }
        }
      }
  });

  it('moves smoothly when the feelings change under the hand, and holds still with calm motion', () => {
    const m = stone('calm', 'joy');
    m.give.press(0.2, 0);
    m.give.pull(1.5, 0);
    run(m, 0.8);
    m.set(sel(['anger']));
    let last = far(m);
    run(m, 1, (t) => {
      const d = t ? Math.hypot(t.dx, t.dy) : 0;
      expect(Math.abs(d - last)).toBeLessThan(0.12);
      last = d;
    });
    m.reduced = true;
    m.update(1 / 60);
    expect(m.frame().touch).toBeUndefined();
    expect(m.give.moving).toBe(false);
  });
});
