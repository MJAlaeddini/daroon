import { DEFAULT_LEVEL, jMonthLen, jOfKey, keyOfJ, todayKey, type Level, type SceneId } from '@daroon/shared';
import { guideMods } from '../domain/guide';
import { HOME_LABS, NEU_LABS, palFor } from '../domain/lexicon';
import { aggregate, daySpec, entrySpec, todaySoFar } from '../domain/specs';
import { engine, setAura } from '../stage/stage';
import { DB, dayList } from './store';
import { patternData } from '../views/patterns';

/* ═════════════════════════ app state ═════════════════════════ */
/** A chosen word; `level` is how strong it was (medium until it is moved). */
export interface DraftItem {
  key: string;
  parent: string | null;
  custom?: boolean;
  color?: string | null;
  level?: Level;
}
/** What the person is composing right now: up to three words, an optional context and note. */
export interface Draft {
  items: DraftItem[];
  suggested: string[];
  context: any;
  /** Who or what was around (ids from SCENE_IDS), at most two. */
  scenes: SceneId[];
  path: string | null;
  note: string;
  focus: number;
  palette: number;
  /** the step of the check-in after the words (views/reflect.ts) */
  step: number;
  /** how strong it was, for a check-in without a word */
  level: Level;
  /** the one small question asked this time, and its answer (null: not answered) */
  meaning: { q: 'heard' | 'control'; a: 'yes' | 'some' | 'no' } | null;
}
export interface AppState {
  view: string;
  prev: string[];
  draft: Draft;
  guide: { step: string; q1: string | null; q2: string | null } | null;
  editing: string | null;
  arch: { mode: 'week' | 'month'; cursor: string; sel: string; jump: boolean; jy: number | null };
  /** `shelf`: how many weeks the shelf shows, once more were asked for */
  /** `month`: how many months back the tiles look; until one is chosen, the latest month with enough written days */
  pat: { range: number; mOff: number; shelf?: number; month?: number };
  customOpen: boolean;
  story: any;
  done: any;
  sheet: string | null;
  sheetReturn?: any;
  /** The check-in open in its own sheet, and whether it was opened from the day's sheet. */
  entry?: string | null;
  entFrom?: 'day' | null;
  setPage?: string;
  confirmDel: string | null;
  lastDel: any;
  discardArm: boolean;
  wipeArm?: boolean;
  deleteArm?: boolean;
}
export const newDraft = (): Draft => ({
  items: [],
  suggested: [],
  context: null,
  scenes: [],
  path: null,
  note: '',
  focus: -1,
  palette: -1,
  step: 0,
  level: DEFAULT_LEVEL,
  meaning: null,
});
export const S: AppState = {
  customOpen: false,
  story: null,
  done: null,
  view: 'today',
  prev: [],
  draft: newDraft(),
  guide: null,
  editing: null,
  arch: {
    mode: jOfKey(todayKey()).jd <= 7 ? 'week' : 'month',
    cursor: todayKey(),
    sel: todayKey(),
    jump: false,
    jy: null,
  },
  pat: { range: 90, mOff: 0 },
  sheet: null,
  confirmDel: null,
  lastDel: null,
  discardArm: false,
};
export const isWide = () => matchMedia('(min-width: 700px)').matches;
/** A computer's wide window (styles/web.css): a check-in opens beside the calendar. A tablet has no hover. */
export const isDesk = () => matchMedia('(min-width: 1200px) and (orientation: landscape) and (hover: hover)').matches;
export const FLOW = new Set(['explore', 'guide', 'reflect', 'login']);

/** How strong the check-in is as a whole: its strongest feeling, or its own level when it has no word. */
export const draftLevel = (d: Draft): Level =>
  d.items.length ? (Math.max(...d.items.map((i) => i.level ?? DEFAULT_LEVEL)) as Level) : d.level;

export function syncEngine() {
  const v = S.view;
  let spec;
  const open = S.sheet === 'entry' ? DB.entries.find((e) => e.id === S.entry && !e.deletedAt) : null;
  if (open) spec = entrySpec(open);
  else if (v === 'archive') {
    if (isWide() || S.sheet === 'day' || S.arch.mode === 'week')
      spec = dayList(S.arch.sel).length ? daySpec(S.arch.sel) : { items: [], neutral: 1 };
    else {
      const j = jOfKey(S.arch.cursor);
      const list = [];
      for (let d = 1; d <= jMonthLen(j.jy, j.jm); d++) list.push(...dayList(keyOfJ(j.jy, j.jm, d)));
      spec = aggregate(list, 'm' + j.jy + j.jm);
    }
  } else if (v === 'patterns') spec = patternData().spec;
  else if (v === 'today' && !S.draft.items.length && todaySoFar()) spec = todaySoFar();
  else
    spec = {
      items: S.draft.items.map((i) => ({ key: i.key, color: i.color })),
      neutral: 0,
      // the stone moves between calm (1) and lively (3)
      intensity: v === 'reflect' ? (draftLevel(S.draft) + 1) / 2 : 2,
    };
  engine.setSpec(spec);
  setAura(spec.items.map((x) => palFor(x.key, x.color)[1]));
  engine.neuT = v === 'today' || v === 'login' ? HOME_LABS : NEU_LABS;
  engine.mod =
    v === 'guide'
      ? guideMods()
      : v === 'reflect'
        ? Object.assign(guideMods(), { coh: 0.14, sep: -0.12, turb: -0.08 })
        : {};
  if (v !== 'today') engine.hintMod = {};
}
