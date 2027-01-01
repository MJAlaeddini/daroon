/**
 * The layer of meaning in a check-in, after the sociologist's draft: «حال، فقط از درون ما نمی‌آد». Besides the words,
 * a check-in can say how strong the feeling was and answer one small question about what was going on around it
 * (were you heard? was it in your hands?). One question at a time, so a check-in stays light; over weeks the answers
 * add up to a picture the counts alone can't give.
 */
import type { SceneId } from './insights';

/** How strong it was: 1 = a little, 2 = medium, 3 = a lot. */
export const INTENSITIES = [1, 2, 3] as const;
export type Intensity = (typeof INTENSITIES)[number];
export const INTENSITY_LABEL: Record<Intensity, string> = { 1: 'یه کم', 2: 'نه کم نه زیاد', 3: 'زیاد' };

/**
 * How strong each feeling was, asked per feeling in five levels. The check-in as a whole keeps `intensity` (1..3) beside
 * it, for what reads one strength per check-in and for app versions from before the levels.
 */
export const LEVELS = [1, 2, 3, 4, 5] as const;
export type Level = (typeof LEVELS)[number];
export const LEVEL_LABEL: Record<Level, string> = {
  1: 'یه ذره',
  2: 'یه کم',
  3: 'نه کم نه زیاد',
  4: 'زیاد',
  5: 'خیلی زیاد',
};
export const DEFAULT_LEVEL: Level = 3;
export const isLevel = (x: unknown): x is Level => LEVELS.includes(x as Level);
export const intensityOf = (l: Level): Intensity => (l < 3 ? 1 : l === 3 ? 2 : 3);
/** The nearest level to a check-in's older three-part strength (medium when it wasn't asked). */
export const levelFrom = (intensity: unknown): Level => (intensity === 1 ? 2 : intensity === 3 ? 4 : DEFAULT_LEVEL);

export const MEANING_QS = ['heard', 'control'] as const;
export type MeaningQ = (typeof MEANING_QS)[number];
export const MEANING_AS = ['yes', 'some', 'no'] as const;
export type MeaningA = (typeof MEANING_AS)[number];

/** Each question: how it is asked, and how its answers read inside a sentence («وقتی … ،»). */
export const MEANING: Record<MeaningQ, { ask: string; yes: string; some: string; no: string }> = {
  heard: {
    ask: 'به حرفت گوش می‌دادن؟',
    yes: 'به حرفت گوش می‌دادن',
    some: 'یه کم به حرفت گوش می‌دادن',
    no: 'به حرفت گوش نمی‌دادن',
  },
  control: {
    ask: 'اوضاع دست خودت بود؟',
    yes: 'اوضاع دست خودت بود',
    some: 'اوضاع یه کم دست خودت بود',
    no: 'اوضاع دست خودت نبود',
  },
};
export const ANSWER_LABEL: Record<MeaningA, string> = { yes: 'آره', some: 'یه کم', no: 'نه' };

/** Settings with other people in them, where «were you heard?» makes sense. */
export const SOCIAL_SCENES: readonly SceneId[] = ['family', 'friends', 'partner', 'work', 'online'];
/** How a setting opens the question: «پیش دوستات که بودی، به حرفت گوش می‌دادن؟». */
export const SCENE_AT: Record<SceneId, string> = {
  family: 'با خانواده که بودی',
  friends: 'پیش دوستات که بودی',
  partner: 'توی رابطه‌ات',
  work: 'سر کار یا درس',
  alone: 'تنها که بودی',
  out: 'بیرون که بودی',
  online: 'توی فضای مجازی',
  body: 'با این حال بدن',
};

/**
 * Which question to ask: «were you heard?» needs other people, so it comes only when a social setting was chosen,
 * and then takes turns with «was it in your hands?» (by how many questions were answered before).
 */
export function pickQuestion(scenes: readonly string[], answeredBefore: number): MeaningQ {
  const social = scenes.some((s) => (SOCIAL_SCENES as readonly string[]).includes(s));
  if (!social) return 'control';
  return answeredBefore % 2 === 0 ? 'heard' : 'control';
}
