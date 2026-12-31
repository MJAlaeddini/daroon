import { describe, expect, it } from 'vitest';
import { CORE_KEYS } from '@daroon/shared';
import { ART, artUrl, MIX_IDS, mixMembers, OUTLINE_BINS, outlineAt, type ArtState } from '../src/stone/art';
import { movesAt, STILL } from '../src/stone/choreo';
import { outlineOf, StoneMotion } from '../src/stone/compose';
import { EMOTIONS, EMOTION_IDS, ID_BY_LABEL, type EmotionId } from '../src/stone/presets';
import { allSelections, describe as describeStone, resolveState } from '../src/stone/resolve';

const sel = (ids: EmotionId[]) => ids.map((id) => ({ id }));
function permutations<T>(a: T[]): T[][] {
  if (a.length <= 1) return [a];
  return a.flatMap((x, i) => permutations([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p]));
}
/** a stone's outline as a profile scaled to mean 1: its shape without its size */
function profile(ids: EmotionId[]): number[] {
  const m = new StoneMotion();
  m.snap(sel(ids));
  const fr = m.frame();
  const r = Array.from({ length: 96 }, (_, i) => outlineOf(fr, (i / 96) * Math.PI * 2));
  const mean = r.reduce((a, b) => a + b, 0) / r.length;
  return r.map((x) => x / mean);
}
const rms = (a: number[], b: number[]) => Math.sqrt(a.reduce((s, x, i) => s + (x - b[i]) ** 2, 0) / a.length);

describe('emotion stone: the twelve stones', () => {
  it('has exactly the twelve feelings the app offers, each with its art and outline', () => {
    expect(EMOTION_IDS).toHaveLength(12);
    expect(Object.keys(ID_BY_LABEL).sort()).toEqual([...CORE_KEYS].sort());
    for (const id of EMOTION_IDS) {
      expect(ART[id].outline).toHaveLength(OUTLINE_BINS);
      expect(Math.min(...ART[id].outline)).toBeGreaterThan(0.3);
      expect(Math.max(...ART[id].outline)).toBeLessThan(Math.SQRT2);
      expect(Math.hypot(...ART[id].center)).toBeLessThan(0.3);
    }
  });

  it('gives every single stone its own outline', () => {
    const P = EMOTION_IDS.map((id) => profile([id]));
    for (let i = 0; i < P.length; i++)
      for (let j = i + 1; j < P.length; j++)
        expect(rms(P[i], P[j]), `${EMOTION_IDS[i]} vs ${EMOTION_IDS[j]}`).toBeGreaterThan(0.02);
  });

  it('draws a single feeling exactly as designed: its own outline, untouched art, nothing moving in the still', () => {
    for (const id of EMOTION_IDS) {
      const m = new StoneMotion();
      m.snap(sel([id]));
      const fr = m.frame();
      expect(fr.slots).toHaveLength(1);
      expect(fr.slots[0]).toMatchObject({ art: id, w: 1, turn: 0, desat: 0, moves: STILL });
      for (let i = 0; i < 16; i++) expect(outlineOf(fr, i * 0.4)).toBeCloseTo(outlineAt(id, i * 0.4), 6);
    }
  });
});

describe('emotion stone: resolving a choice', () => {
  it('knows 12 singles, 66 pairs and 220 triples, 298 in all, each with its own target', () => {
    const all = allSelections();
    expect(all.filter((s) => s.length === 1)).toHaveLength(12);
    expect(all.filter((s) => s.length === 2)).toHaveLength(66);
    expect(all.filter((s) => s.length === 3)).toHaveLength(220);
    expect(new Set(all.map((ids) => resolveState(sel(ids)).seed)).size).toBe(298);
    expect(new Set(all.map((ids) => JSON.stringify(resolveState(sel(ids))))).size).toBe(298);
  });

  it('does not care about the order feelings were chosen in', () => {
    for (const ids of allSelections().filter((s) => s.length > 1)) {
      const ref = JSON.stringify(resolveState(sel(ids)));
      for (const p of permutations(ids)) expect(JSON.stringify(resolveState(sel(p)))).toBe(ref);
    }
  });

  it('puts the heaviest feeling outside and the lightest at the core', () => {
    const band = (ids: EmotionId[], id: EmotionId) => resolveState(sel(ids)).parts.find((p) => p.id === id)!.band;
    const tri: EmotionId[] = ['anger', 'sadness', 'hope'];
    expect(band(tri, 'sadness')).toBeGreaterThan(band(tri, 'anger'));
    expect(band(tri, 'anger')).toBeGreaterThan(band(tri, 'hope'));
    expect(band(['calm', 'joy'], 'calm')).toBeGreaterThan(band(['calm', 'joy'], 'joy'));
    for (const ids of allSelections()) {
      const parts = resolveState(sel(ids)).parts;
      const byUplift = [...parts].sort((a, b) => EMOTIONS[a.id].shape.uplift - EMOTIONS[b.id].shape.uplift);
      for (let i = 1; i < byUplift.length; i++) expect(byUplift[i].band).toBeLessThanOrEqual(byUplift[i - 1].band);
    }
  });

  it('weighs feelings equally unless intensities say otherwise, and keeps weights summing to one', () => {
    expect(resolveState(sel(['anger', 'calm'])).parts.map((p) => p.weight)).toEqual([0.5, 0.5]);
    const w = resolveState([
      { id: 'joy', intensity: 1 },
      { id: 'fear', intensity: 0.25 },
    ]).parts;
    expect(w.find((p) => p.id === 'joy')!.weight).toBeCloseTo(0.8);
    expect(w.reduce((s, p) => s + p.weight, 0)).toBeCloseTo(1);
  });

  it('refuses more than three feelings and the same feeling twice', () => {
    expect(() => resolveState(sel(['joy', 'hope', 'calm', 'fear']))).toThrow();
    expect(() => resolveState(sel(['joy', 'joy']))).toThrow();
  });

  it('describes the stone in words, so colour is never the only cue', () => {
    expect(describeStone(['sadness', 'anger', 'hope'])).toBe('سنگ ترکیبی: غم، خشم، امید');
    expect(describeStone([])).toBe('سنگ آرام، هنوز بی‌نام');
  });
});

describe('emotion stone: combinations', () => {
  it('makes anger + sadness + hope a new outline, not any of its singles or pairs', () => {
    const tri = profile(['anger', 'sadness', 'hope']);
    const parts: EmotionId[][] = [
      ['anger'],
      ['sadness'],
      ['hope'],
      ['anger', 'sadness'],
      ['anger', 'hope'],
      ['sadness', 'hope'],
    ];
    for (const p of parts) expect(rms(tri, profile(p)), p.join('+')).toBeGreaterThan(0.01);
  });

  it('keeps the points of a pointed stone in a mix instead of averaging them away', () => {
    /* the soft maximum never falls below the plain average, and reaches out to the larger outline */
    for (const ids of allSelections().filter((s) => s.length > 1)) {
      const m = new StoneMotion();
      m.snap(sel(ids));
      const fr = m.frame();
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const avg = fr.slots.reduce((s, sl) => s + sl.w * outlineAt(sl.art, a - sl.turn), 0);
        expect(outlineOf(fr, a)).toBeGreaterThanOrEqual(avg - 1e-9);
      }
    }
  });
});

describe('emotion stone: painted mixes', () => {
  it('has fifteen, each named by its feelings in order, with a painting for both grounds', () => {
    expect(MIX_IDS).toHaveLength(15);
    for (const id of [...EMOTION_IDS, ...MIX_IDS])
      for (const theme of ['dark', 'light'] as const) expect(artUrl(id, theme), `${id} ${theme}`).toBeTruthy();
    for (const id of MIX_IDS) {
      const ids = mixMembers(id);
      expect([...ids].sort().join('-')).toBe(id);
      for (const m of ids) expect(EMOTION_IDS).toContain(m);
      expect(ART[id].outline).toHaveLength(OUTLINE_BINS);
    }
  });

  it('draws the painting for exactly those feelings, in any order, and mixes every other choice', () => {
    let painted = 0;
    for (const ids of allSelections().filter((s) => s.length > 1))
      for (const p of permutations(ids)) {
        const m = new StoneMotion(sel(p));
        const slots = m.frame().slots.map((s) => s.art);
        const id = MIX_IDS.find((x) => x === [...ids].sort().join('-'));
        expect(slots).toEqual(id ? [id] : [...EMOTION_IDS].filter((x) => ids.includes(x)));
        if (id) painted++;
      }
    expect(painted).toBe(MIX_IDS.reduce((n, id) => n + (mixMembers(id).length === 2 ? 2 : 6), 0));
  });

  it('mixes when one feeling outweighs another, because the painting is of equals', () => {
    const s = resolveState([
      { id: 'anger', intensity: 1 },
      { id: 'sadness', intensity: 0.4 },
    ]);
    expect(s.painted).toBeNull();
  });

  it('is mixed from the singles while its painting loads, eases over when it arrives, and back if it is lost', () => {
    let state: ArtState = 'loading';
    const m = new StoneMotion();
    m.artOf = () => state;
    m.set(sel(['anger', 'sadness']));
    const run = (secs: number) => {
      for (let t = 0; t < secs; t += 1 / 60) m.update(1 / 60);
      return m.frame().slots.map((s) => s.art);
    };
    expect(run(2)).toEqual(['sadness', 'anger']);
    state = 'ready';
    m.update(1 / 60);
    expect(m.morphing).toBe(true);
    expect(run(2)).toEqual(['anger-sadness']);
    state = 'failed';
    expect(run(2)).toEqual(['sadness', 'anger']);
    /* a still waits for the painting instead, so the same choice never leaves two different marks */
    m.patient = true;
    state = 'loading';
    m.snap(sel(['anger', 'sadness']));
    expect(m.frame().slots.map((s) => s.art)).toEqual(['anger-sadness']);
  });
});

describe('emotion stone: motion', () => {
  it('morphs without a jump when feelings are added, swapped and removed, even mid-morph', () => {
    const m = new StoneMotion(sel(['calm']));
    m.update(0.1);
    let prev = m.frame(),
      worst = 0;
    const run = (secs: number) => {
      for (let t = 0; t < secs; t += 1 / 60) {
        m.update(1 / 60);
        const cur = m.frame();
        for (let i = 0; i < 48; i++) {
          const a = (i / 48) * Math.PI * 2;
          worst = Math.max(worst, Math.abs(outlineOf(cur, a) - outlineOf(prev, a)));
        }
        prev = cur;
      }
    };
    m.set(sel(['calm', 'anger']));
    run(0.6);
    m.set(sel(['fear', 'anxiety', 'confusion']));
    run(2);
    m.set([]);
    run(2);
    expect(worst).toBeLessThan(0.02);
  });

  it('keeps every movement small and starts every stone from its designed pose', () => {
    for (const id of [...EMOTION_IDS, ...MIX_IDS, 'neutral' as const]) {
      for (let t = 0; t < 20; t += 0.05) {
        const m = movesAt(id, t);
        expect(Math.abs(m.scale) + Math.abs(m.inner)).toBeLessThan(0.08);
        expect(Math.abs(m.swirl) + Math.abs(m.counter)).toBeLessThan(0.2);
        expect(Math.abs(m.rise) + Math.abs(m.sway) + Math.abs(m.ripple) + Math.abs(m.tremor)).toBeLessThan(0.06);
        expect(Math.abs(m.glow)).toBeLessThan(0.3);
      }
      const at0 = movesAt(id, 0);
      for (const k of ['scale', 'inner', 'swirl', 'counter', 'rise', 'glow'] as const)
        expect(at0[k] ?? 0).toBeCloseTo(0, 9);
    }
  });

  it('keeps the clock running across changes, and holds still when motion is reduced', () => {
    const m = new StoneMotion(sel(['joy']));
    for (let i = 0; i < 10; i++) m.update(0.1);
    m.set(sel(['joy', 'hope']));
    expect(m.clock).toBeCloseTo(1);
    const r = new StoneMotion(sel(['anxiety']));
    r.reduced = true;
    r.update(0.5);
    const a = JSON.stringify(r.frame());
    r.update(0.5);
    expect(JSON.stringify(r.frame())).toBe(a);
  });

  it('gives the same still for the same choice, every time', () => {
    const a = new StoneMotion(),
      b = new StoneMotion(sel(['fear']));
    b.update(3.3);
    a.snap(sel(['hope', 'anger', 'sadness']));
    b.snap(sel(['sadness', 'hope', 'anger']));
    expect(JSON.stringify(a.frame())).toBe(JSON.stringify(b.frame()));
  });
});

describe('emotion stone: a feeling entering from its side', () => {
  const entry = { x: 0.3, y: -0.7, back: false };
  const run = (m: StoneMotion, s: number) => {
    for (let t = 0; t < s; t += 0.05) m.update(0.05);
  };
  const started = () => {
    const m = new StoneMotion();
    m.snap(sel(['sadness']));
    m.set(sel(['sadness', 'anger']), entry);
    return m;
  };
  it('travels as a wave with both ends of the change in every frame, and is over within two seconds', () => {
    const m = started();
    run(m, 0.7);
    const fr = m.frame();
    expect(fr.wave).toMatchObject(entry);
    expect(fr.wave!.p).toBeGreaterThan(0.2);
    expect(fr.wave!.p).toBeLessThan(0.7);
    for (const k of ['wf', 'wt'] as const) expect(fr.slots.reduce((s, x) => s + x[k], 0)).toBeCloseTo(1, 5);
    run(m, 1.2);
    expect(m.frame().wave).toBeUndefined();
  });
  it('ends as the same stone as any other way to choose it', () => {
    const m = started();
    run(m, 1.9);
    const still = new StoneMotion();
    still.snap(sel(['sadness', 'anger']));
    const shape = (x: StoneMotion) => x.frame().slots.map((s) => [s.art, s.w.toFixed(4), s.turn.toFixed(4)]);
    expect(shape(m)).toEqual(shape(still));
  });
  it('is quicker when hurried, and has no wave without an entry or with less motion', () => {
    const m = started();
    m.speed = m.left / 0.3;
    run(m, 0.4);
    expect(m.morphing).toBe(false);
    // hurrying the change leaves the stone's own breathing at its pace
    const moves = (speed: number) => {
      const x = new StoneMotion(sel(['joy']));
      x.set(sel(['anger']), entry);
      x.speed = speed;
      run(x, 0.4);
      return x.frame().slots.find((k) => k.id === 'anger')!.moves;
    };
    expect(moves(9)).toEqual(moves(1));
    const plain = new StoneMotion();
    plain.set(sel(['anger']));
    plain.update(0.05);
    expect(plain.frame().wave).toBeUndefined();
    const calm = new StoneMotion();
    calm.reduced = true;
    calm.set(sel(['anger']), entry);
    calm.update(0.05);
    expect(calm.frame().wave).toBeUndefined();
  });
});
