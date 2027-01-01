import { describe, expect, it } from 'vitest';
import {
  INTENSITIES,
  LEVELS,
  LEVEL_LABEL,
  MEANING,
  MEANING_QS,
  SCENE_AT,
  SCENE_IDS,
  intensityOf,
  levelFrom,
  pickQuestion,
  storyPrompt,
} from '../src';

describe('how strong', () => {
  it('has five named levels that keep the older three parts, and back', () => {
    expect(new Set(LEVELS.map((l) => LEVEL_LABEL[l])).size).toBe(5);
    expect(LEVELS.map(intensityOf)).toEqual([1, 1, 2, 3, 3]);
    for (const i of INTENSITIES) expect(intensityOf(levelFrom(i))).toBe(i);
    expect(levelFrom(null)).toBe(3);
  });
  it('is told to the writer feeling by feeling, and left out when it was not asked', () => {
    const e = (emotions: { key: string; level?: number }[], level?: number) => ({
      day: '2026-12-22',
      time: '10:00',
      emotions,
      level,
      context: null,
    });
    const p = storyPrompt(
      '2026-12-19',
      [
        e([
          { key: 'غم', level: 5 },
          { key: 'امید', level: 2 },
        ]),
        e([], 4),
        e([{ key: 'خشم' }]),
      ],
      [],
    );
    expect(p).toContain('"شدت":"غم: خیلی زیاد، امید: یه کم"');
    expect(p).toContain('"شدت":"زیاد"');
    expect(p).toContain('"شدت":null');
  });
});

describe('the small question', () => {
  it('asks whether one was heard only when other people were around, and then takes turns', () => {
    expect(pickQuestion([], 0)).toBe('control');
    expect(pickQuestion(['alone'], 0)).toBe('control');
    expect(pickQuestion(['body', 'out'], 1)).toBe('control');
    expect(pickQuestion(['friends'], 0)).toBe('heard');
    expect(pickQuestion(['friends'], 1)).toBe('control');
    expect(pickQuestion(['out', 'family'], 2)).toBe('heard');
  });
  it('has words for every question, answer and setting', () => {
    for (const q of MEANING_QS)
      for (const k of ['ask', 'yes', 'some', 'no'] as const) expect(MEANING[q][k]).toBeTruthy();
    for (const s of SCENE_IDS) expect(SCENE_AT[s]).toBeTruthy();
  });
});
