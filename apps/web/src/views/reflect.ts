import {
  ANSWER_LABEL,
  DEFAULT_LEVEL,
  LEVEL_LABEL,
  MEANING,
  SCENES,
  SCENE_AT,
  SCENE_IDS,
  fa,
  labelOf,
  pickQuestion,
  type Level,
  type MeaningQ,
} from '@daroon/shared';
import { $, esc } from '../core/util';
import { cvars, palFor } from '../domain/lexicon';
import { S } from '../state/app';
import { DB } from '../state/store';
import { IC } from '../ui/icons';
import { wordVars } from './explore';

/* ═════════════════════════ the check-in, step by step ═════════════════════════
   After the words (step 1, views/explore.ts or the guide), one thing per screen: how strong it was, where and with
   whom, one small question about what was going on, a line of one's own. The stone stays with every step. Every
   step after the first can save right there («تا همین‌جا کافیه»); nothing but the words is required. */
export const STEPS = ['strength', 'where', 'ask', 'note'] as const;
export type Step = (typeof STEPS)[number];
export const stepOf = (): Step => STEPS[Math.max(0, Math.min(STEPS.length - 1, S.draft.step || 0))];

/** The question this check-in asks: kept if it was already answered (editing), else chosen by the settings. */
export function askQ(): MeaningQ {
  const d = S.draft;
  if (d.meaning) return d.meaning.q;
  return pickQuestion(d.scenes, DB.entries.filter((e) => e.meaning && !e.deletedAt).length);
}

/** Small dots, the current one longer: the words, then the four steps here (`i` is the current one, 0 = the words). */
export function progressBar(i: number, n = 5): string {
  return `<span class="r-prog" role="img" aria-label="مرحله‌ی ${fa(i + 1)} از ${fa(n)}">${Array.from(
    { length: n },
    (_, k) => k,
  )
    .map((k) => `<i class="${k < i ? 'past' : k === i ? 'now' : ''}"></i>`)
    .join('')}</span>`;
}
const progress = () => progressBar(1 + (S.draft.step || 0));

const nameless = () => (S.draft.context?.kind === 'body' ? 'حسی در بدن' : 'حالی بی‌نام');
/** The chosen words as small capsules: what this check-in is so far. */
function capsules(): string {
  const d = S.draft;
  const words = d.items.length
    ? d.items
        .map((it) => `<span class="r-cap" style="${cvars(it.key, it.color)}">${esc(labelOf(it.key))}</span>`)
        .join('')
    : `<span class="r-cap plain">${nameless()}</span>`;
  return `<div class="r-caps">${words}</div>`;
}

const NOTE_STARTERS = ['چی باعثش شد', 'الان دلم می‌خواد', 'یه لحظه‌ش که یادم مونده'];

/** «How strong?»: one glass row per feeling, filled from the right with its colour and settling on five anchors
    (ui/strength.ts moves it). A check-in without a word has one row for the whole. */
function rowsHTML(): string {
  const d = S.draft,
    row = (name: string, level: Level, colours: string) =>
      `<div class="s-row" role="slider" tabindex="0" aria-label="${esc(name)}" aria-orientation="horizontal" aria-valuemin="1" aria-valuemax="5" aria-valuenow="${level}" aria-valuetext="${LEVEL_LABEL[level]}" style="${colours}">
        <div class="s-dots" aria-hidden="true">${'<i></i>'.repeat(5)}</div>
        <div class="s-clip"><div class="s-fill"></div></div>
        <div class="s-text" aria-hidden="true"><b>${esc(name)}</b><span>${LEVEL_LABEL[level]}</span></div>
      </div>`;
  return `<div class="s-rows">${
    d.items.length
      ? d.items
          .map((it) =>
            row(
              labelOf(it.key),
              it.level ?? DEFAULT_LEVEL,
              it.color ? `--wn:${palFor(it.key, it.color)[1]}` : wordVars(it.key),
            ),
          )
          .join('')
      : row(nameless(), d.level, '')
  }</div>`;
}

/** The step's main choice, and under it the way to save right here. */
function acts(main: string, save = S.editing ? 'ذخیره کن' : 'تا همین‌جا کافیه'): string {
  return `<div class="acts r-acts">${main}<button class="quiet r-save" data-act="save">${save}</button></div>`;
}

function stepBody(step: Step): string {
  const d = S.draft;
  if (step === 'strength') {
    return `<h1 class="r-q" tabindex="-1" data-autofocus>${d.items.length > 1 ? 'هر کدوم چقدر پررنگ بود؟' : 'چقدر پررنگ بود؟'}</h1>
      ${d.context ? `<p class="r-ctx">${esc(d.context.name)}: ${esc(d.context.value)} · از جواب‌های خودت</p>` : ''}
      ${rowsHTML()}
      ${acts('<button class="primary" data-act="rNext">بعدی</button>')}`;
  }
  if (step === 'where')
    return `${capsules()}
      <h1 class="r-q" tabindex="-1" data-autofocus>کجا بودی، با کی؟</h1>
      <p class="r-hint">تا دو تا. اگه نمی‌خوای، رد شو.</p>
      <div class="r-chips" role="group" aria-label="کجا بودی، با کی">${SCENE_IDS.map(
        (s) =>
          `<button class="chip" data-act="scene" data-s="${s}" aria-pressed="${d.scenes.includes(s)}">${SCENES[s]}</button>`,
      ).join('')}</div>
      ${acts('<button class="primary" data-act="rNext">بعدی</button>')}`;
  if (step === 'ask') {
    const q = askQ(),
      lead = d.scenes.length && q === 'heard' ? `${SCENE_AT[d.scenes[0]]}، ` : '';
    return `<p class="r-tag">یه سؤال کوچیک</p>
      <h1 class="r-q big" tabindex="-1" data-autofocus>${lead}${MEANING[q].ask}</h1>
      <div class="r-answers" role="radiogroup" aria-label="جواب">${(['yes', 'some', 'no'] as const)
        .map(
          (a) =>
            `<button role="radio" data-act="rAnswer" data-q="${q}" data-a="${a}" aria-checked="${d.meaning?.a === a}">${ANSWER_LABEL[a]}</button>`,
        )
        .join('')}</div>
      <p class="r-fine">هر بار فقط یه سؤال؛ کم‌کم تصویر کامل‌تر می‌شه.</p>
      ${acts('<button class="quiet" data-act="rSkip">نمی‌خوام بگم</button>')}`;
  }
  return `<h1 class="r-q" tabindex="-1" data-autofocus>یه خط بنویسی؟</h1>
    <p class="r-hint">هرچی اومد تو ذهنت؛ یه کلمه هم کافیه.</p>
    <div class="note r-note"><label class="vh" for="noteInput">یادداشت</label>
      <textarea id="noteInput" rows="5" placeholder="امروز…">${esc(d.note)}</textarea>
      <span class="private">${IC.lock}فقط روی همین دستگاه می‌مونه، جایی فرستاده نمی‌شه.</span></div>
    <div class="r-starters" role="group" aria-label="شروع جمله">${NOTE_STARTERS.map(
      (t) => `<button class="chip" data-act="noteStart" data-t="${t}">${t}…</button>`,
    ).join('')}</div>
    ${acts(`<button class="primary" data-act="save">${S.editing ? 'ذخیره‌ی تغییرات' : 'ثبت در ردپای من'}</button>`, 'نه، همین بسه')}`;
}

/** The round glass button at the start of a check-in's header. */
export const backButton = (act: string, label = 'بازگشت') =>
  `<button class="fh-btn" data-act="${act}" aria-label="${label}">${IC.back}</button>`;

/** Closing with something written asks first: the round button opens into the question, and folds back. */
export function armDiscard(on: boolean) {
  S.discardArm = on;
  const b = $('.r-close[data-act="discard"]');
  if (!b) return;
  b.classList.toggle('armed', on);
  b.innerHTML = on ? 'پاک بشه؟' : IC.close;
  if (on) b.removeAttribute('aria-label');
  else b.setAttribute('aria-label', 'بستن');
}

export function vReflect() {
  const step = stepOf();
  return `<div class="flow-head">${backButton('rBack', S.draft.step ? 'قبلی' : 'کلمه‌ها')}${progress()}<button class="fh-btn r-close" data-act="${S.editing ? 'back' : 'discard'}" aria-label="${S.editing ? 'انصراف' : 'بستن'}">${IC.close}</button></div>
  <div class="r-grid" data-step="${step}" style="--n:${Math.max(1, S.draft.items.length)}">
    <div class="r-stage"><div class="anchor-reflect" data-anchor></div></div>
    <div class="r-body" id="rbody">${stepBody(step)}</div>
  </div>`;
}
/** The body of the current step, for swapping in place (the header and the stone stay). */
export function reflectBody(): string {
  return stepBody(stepOf());
}
export function reflectProgress(): string {
  return progress();
}
