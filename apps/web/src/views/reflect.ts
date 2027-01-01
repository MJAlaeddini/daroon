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
  sayOne,
  type Level,
  type MeaningQ,
} from '@daroon/shared';
import { $, esc } from '../core/util';
import { palFor } from '../domain/lexicon';
import { S } from '../state/app';
import { DB } from '../state/store';
import { duo, solo } from '../ui/duo';
import { IC } from '../ui/icons';
import { NOTE_ASK, voiceButton, voiceHint, voiceWords } from '../ui/voice';
import { wordVars } from './explore';

/* ═════════════════════════ the check-in, step by step ═════════════════════════
   After the words (step 1, views/explore.ts or the guide), one thing per screen: how strong it was, where and with
   whom, one small question about what was going on, a line of one's own. The stone stays with every step. Every
   step can save right there («همینو ثبت کن»); nothing but the words is required, and nothing already said is repeated. */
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

const saveLabel = () => (S.editing ? 'همینو ذخیره کن' : 'همینو ثبت کن');
const nameless = () => (S.draft.context?.kind === 'body' ? 'یه حسی توی تنم' : 'حال بی‌اسم');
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

/** The step's main choice, and beside it the way to save right here. */
const acts = (label: string, act: string): string =>
  `<div class="acts r-acts">${duo({ label: saveLabel(), act: 'save' }, { label, act })}</div>`;

/** Asked about the person, not about a colour: «چقدر نگران بودی؟». */
function howMuch(): string {
  const l = S.draft.items;
  return l.length > 1 ? 'هر کدوم چقدر بود؟' : l.length ? `چقدر ${esc(sayOne({ key: l[0].key }))}؟` : 'چقدر بود؟';
}

function stepBody(step: Step): string {
  const d = S.draft;
  if (step === 'strength') {
    return `<h1 class="r-q" tabindex="-1" data-autofocus>${howMuch()}</h1>
      ${d.context ? `<p class="r-ctx">${esc(d.context.name)}: ${esc(d.context.value)}</p>` : ''}
      ${rowsHTML()}
      ${acts('بعدی', 'rNext')}`;
  }
  if (step === 'where')
    return `<h1 class="r-q" tabindex="-1" data-autofocus>کجا بودی، با کی؟</h1>
      <div class="r-chips" role="group" aria-label="کجا بودی، با کی">${SCENE_IDS.map(
        (s) =>
          `<button class="chip" data-act="scene" data-s="${s}" aria-pressed="${d.scenes.includes(s)}">${SCENES[s]}</button>`,
      ).join('')}</div>
      ${acts('بعدی', 'rNext')}`;
  if (step === 'ask') {
    const q = askQ(),
      lead = d.scenes.length && q === 'heard' ? `${SCENE_AT[d.scenes[0]]}، ` : '';
    return `<h1 class="r-q big" tabindex="-1" data-autofocus>${lead}${MEANING[q].ask}</h1>
      <div class="r-answers" role="radiogroup" aria-label="جواب">${(['yes', 'some', 'no'] as const)
        .map(
          (a) =>
            `<button role="radio" data-act="rAnswer" data-q="${q}" data-a="${a}" aria-checked="${d.meaning?.a === a}">${ANSWER_LABEL[a]}</button>`,
        )
        .join('')}</div>
      ${acts('بگذریم', 'rSkip')}`;
  }
  return `<h1 class="r-q" tabindex="-1" data-autofocus>${NOTE_ASK}</h1>
    <p class="r-hint"></p>
    <div class="note r-note"><label class="vh" for="noteInput">یادداشت</label>
      <div class="n-box"><textarea id="noteInput" rows="1" placeholder="${voiceHint()}">${esc(d.note)}</textarea>${voiceButton()}</div>
      <span class="private">${IC.lock}پیش خودت می‌مونه، روی همین دستگاه.</span></div>
    ${voiceWords()}
    <div class="acts r-acts">${solo({ label: S.editing ? 'ذخیره‌ش کن' : 'ثبتش کن', act: 'save' })}</div>`;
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
  b.innerHTML = on ? 'پاک شه؟' : IC.close;
  if (on) b.removeAttribute('aria-label');
  else b.setAttribute('aria-label', 'بستن');
}

export function vReflect() {
  const step = stepOf();
  return `<div class="flow-head">${backButton('rBack', S.draft.step ? 'قبلی' : 'کلمه‌ها')}${progress()}<button class="fh-btn r-close" data-act="${S.editing ? 'back' : 'discard'}" aria-label="${S.editing ? 'ولش کن' : 'بستن'}">${IC.close}</button></div>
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
