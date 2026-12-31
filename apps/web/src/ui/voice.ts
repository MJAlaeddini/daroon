/**
 * Speaking the note instead of writing it (the last step of a check-in). The microphone waits inside the note's field;
 * a tap sends its light down to the capsule, which opens around the sound of the voice while the words are written
 * large in the middle. What was said then goes on from what was written, and a word heard in two ways can be put
 * right with a tap. The textarea holds the note all along; this only adds to it.
 *
 * The first tap opens a sheet that offers the one-time download and shows it arrive; the check-in goes on meanwhile.
 * States on `.r-grid[data-voice]`: none, `listen`, `done`.
 */
import { fa } from '@daroon/shared';
import { $, $$, esc } from '../core/util';
import { reduced } from '../sculpture/engine';
import { engine } from '../stage/stage';
import { S } from '../state/app';
import { downloadMB, getFiles, haveFiles } from '../voice/files';
import { canListen, listen, type Listening } from '../voice/listener';
import { bare, joined, swapReading, type Heard } from '../voice/words';
import { duo } from './duo';
import { haptic } from './haptics';
import { IC } from './icons';
import { openSheet } from './sheets';
import { toast } from './toast';

type State = 'idle' | 'opening' | 'listen' | 'closing' | 'done';
const BARS = 20;
export const NOTE_ASK = 'می‌خوای ازش بگی؟';
const able = canListen();

let state: State = 'idle',
  /** the model is on the device */
  ready = false,
  /** the download, 0 to 1, while it runs */
  progress: number | null = null,
  now: Listening | null = null,
  /** the capsule's own buttons, put back afterwards */
  capsule = '',
  before = '',
  words: Heard[] = [],
  levels: number[] = [],
  loop = 0,
  lock: WakeLockSentinel | null = null;

const grid = () => $('.view:not(.leaving) .r-grid[data-step="note"]') as HTMLElement | null;
const note = () => $('#noteInput') as HTMLTextAreaElement | null;

/* ───────── what the note step writes (views/reflect.ts) ───────── */
/** What the empty field says; the line under the question stays empty until there is something to say. */
export const voiceHint = () => (able ? 'بنویس یا بگو…' : 'هرچی اومد تو ذهنت…');
const micLabel = () => (progress === null ? 'با صدا بگو' : `آماده کردن صدا، ${fa(Math.round(progress * 100))} درصد`);
export function voiceButton(): string {
  if (!able) return '';
  return `<button type="button" class="mic${progress === null ? '' : ' getting'}" data-act="voice" aria-label="${micLabel()}" style="--p:${progress ?? 1}">${IC.mic}</button>`;
}
export const voiceWords = () => (able ? '<div class="say" aria-hidden="true"><div class="say-in"></div></div>' : '');

/* ───────── the field ───────── */
const GROWS = CSS.supports('field-sizing', 'content');
/** Keeps the field as tall as what is in it (older Safari can't by itself), and softens its top edge once it scrolls. */
export function fitNote() {
  const t = note();
  if (!t) return;
  if (!GROWS) {
    t.style.height = 'auto';
    t.style.height = `${t.scrollHeight}px`;
  }
  t.classList.toggle('more', t.scrollTop > 4);
}
function setNote(text: string) {
  const t = note();
  S.draft.note = text;
  if (!t) return;
  t.value = text;
  fitNote();
}

/* ───────── the words over the field and the capsule ───────── */
function title(h: string, p: string) {
  const g = grid(),
    a = g?.querySelector('.r-q'),
    b = g?.querySelector('.r-hint');
  if (!a || !b || (a.textContent === h && b.textContent === p)) return;
  a.textContent = h;
  b.textContent = p;
  if (state === 'listen' || state === 'opening') return;
  for (const el of [a, b])
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reduced() ? 150 : 260, easing: 'ease-out' });
}
function setState(s: State) {
  state = s;
  const g = grid();
  if (!g) return;
  // the step's own entrance is over; its held animations would hide the fades below
  if (s !== 'idle') g.querySelector('.r-body')?.classList.remove('swap');
  if (s === 'idle' || s === 'opening') delete g.dataset.voice;
  else if (s !== 'closing') g.dataset.voice = s;
}
/** Puts another capsule at the foot, or the step's own back. */
function foot(html: string | null) {
  const el = grid()?.querySelector('.r-body > .acts');
  if (!el) return;
  if (html === null) {
    if (capsule) el.innerHTML = capsule;
    capsule = '';
    return;
  }
  capsule ||= el.innerHTML;
  el.innerHTML = html;
}
const liveCapsule = () =>
  `<div class="v-cap"><span class="v-ring" aria-hidden="true"><i><b></b></i><i><b></b></i><i><b></b></i></span>${duo(
    { label: 'بی‌خیال', act: 'voiceCancel' },
    { label: 'تموم شد', act: 'voiceDone' },
  )
    .replace('class="duo"', 'class="duo own live"')
    .replace(
      '</button><button',
      `</button><span class="v-bars" aria-hidden="true">${'<i></i>'.repeat(BARS)}</span><button`,
    )}</div>`;

/** The microphone's light opens from where it was tapped and goes. */
function bloom() {
  const m = $('.mic') as HTMLElement | null,
    body = grid()?.querySelector<HTMLElement>('.r-body');
  if (!m || !body || reduced()) return;
  const a = m.getBoundingClientRect(),
    b = body.getBoundingClientRect(),
    el = document.createElement('span');
  el.className = 'v-bloom';
  el.style.left = `${a.left - b.left + a.width / 2}px`;
  el.style.top = `${a.top - b.top + a.height / 2}px`;
  body.append(el);
  el.addEventListener('animationend', () => el.remove());
}

/* ───────── the words as they are heard: each keeps its place, a changed one turns where it stands ───────── */
let shown = new Map<number, { el: HTMLElement; text: string }>();
function write() {
  const box = grid()?.querySelector<HTMLElement>('.say-in');
  if (!box || !now) return;
  const list = now.said.words,
    seen = new Set(list.map((w) => w.id));
  for (const [id, w] of shown)
    if (!seen.has(id)) {
      w.el.remove();
      shown.delete(id);
    }
  // sentences that are over step back, and the one being said stays bright
  let past = 0;
  for (let i = 0; i < Math.min(now.said.settled, list.length - 1); i++) if (/[.؟!]$/.test(list[i].text)) past = i + 1;
  let at: Element | null = box.firstElementChild;
  list.forEach((w, i) => {
    let s = shown.get(w.id);
    if (!s) {
      const el = document.createElement('span');
      el.className = 'vw';
      el.innerHTML = `<b>${esc(w.text)}</b>`;
      s = { el, text: w.text };
      shown.set(w.id, s);
      box.insertBefore(el, at);
    } else if (s.text !== w.text) {
      const same = bare(s.text) === bare(w.text);
      s.el.innerHTML = `<b>${esc(w.text)}</b>${same ? '' : `<i>${esc(s.text)}</i>`}`;
      s.el.classList.toggle('still', same);
      s.el.classList.toggle('turned', !same);
      s.text = w.text;
    }
    at = s.el.nextElementSibling;
    s.el.classList.toggle('past', i < past);
  });
  // the last line stays in sight; earlier ones rise into the soft edge
  const room = (box.parentElement as HTMLElement).clientHeight;
  box.style.transform = `translateY(${-Math.max(0, box.offsetHeight - room)}px)`;
}

let stirred = 0;
function draw(t: number) {
  if (state !== 'listen' && state !== 'closing') return;
  loop = requestAnimationFrame(draw);
  const g = grid();
  // the step went away by a road that didn't say so (a link, a tab): the microphone never outlives it
  if (!g) return settleVoice();
  const bars = $$('.v-bars i', g) as HTMLElement[],
    calm = reduced(),
    v = levels[levels.length - 1] ?? 0;
  bars.forEach((b, i) => {
    const l = levels[levels.length - bars.length + i] ?? 0;
    if (calm) b.style.opacity = String(0.3 + l * 0.7);
    else b.style.scale = `1 ${(0.12 + l * 0.88).toFixed(2)}`;
  });
  const ring = g.querySelector<HTMLElement>('.v-ring');
  if (ring) ring.style.opacity = calm ? '0.7' : (0.5 + v * 0.5).toFixed(2);
  // the stone answers the voice, softly
  if (v > 0.5 && t - stirred > 900) {
    stirred = t;
    engine.pulse(0.35 * v);
  }
}

/* ───────── the note once it was spoken: a word heard two ways can be put right ───────── */
const said = () => words.map((w) => w.text).join(' ');
const whole = () => before + joined(before, said()) + said();
function shutPop() {
  $('.v-pop')?.remove();
  $$('.n-said .k.on').forEach((e) => e.classList.remove('on'));
}
/** The spoken words lie over the field, exactly where the field has them. */
function lay() {
  const box = $('.n-box') as HTMLElement | null;
  if (!box) return;
  box.querySelector('.n-said')?.remove();
  const el = document.createElement('div');
  el.className = 'n-said';
  el.innerHTML = `${esc(before + joined(before, said()))}${words
    .map((w, i) =>
      w.alts.length ? `<span class="k" role="button" tabindex="0" data-i="${i}">${esc(w.text)}</span>` : esc(w.text),
    )
    .join(' ')}`;
  box.append(el);
  box.classList.add('laid');
  el.scrollTop = el.scrollHeight;
  el.classList.toggle('more', el.scrollTop > 4);
  el.addEventListener('scroll', () => {
    shutPop();
    el.classList.toggle('more', el.scrollTop > 4);
  });
}
function lift() {
  shutPop();
  $('.n-said')?.remove();
  $('.n-box')?.classList.remove('laid');
  words = [];
}
/** Back to plain writing, with the caret (or the chosen word) where it was touched. */
function edit(from: number, to = from) {
  const t = note();
  lift();
  if (state === 'done') setState('idle');
  if (!t) return;
  t.focus();
  t.setSelectionRange(from, to);
}
/** Where in the note a tap on the laid-out words fell. */
function offsetAt(el: HTMLElement, e: MouseEvent): number {
  const d = document as Document & {
      caretPositionFromPoint?(x: number, y: number): { offsetNode: Node; offset: number } | null;
      caretRangeFromPoint?(x: number, y: number): Range | null;
    },
    p = d.caretPositionFromPoint?.(e.clientX, e.clientY),
    c = p ? null : d.caretRangeFromPoint?.(e.clientX, e.clientY),
    node = p?.offsetNode ?? c?.startContainer;
  if (!node || !el.contains(node)) return whole().length;
  const r = document.createRange();
  r.selectNodeContents(el);
  r.setEnd(node, p?.offset ?? c!.startOffset);
  return r.toString().length;
}
function openWord(k: HTMLElement) {
  const was = k.classList.contains('on'),
    i = Number(k.dataset.i),
    w = words[i],
    host = $('.r-note') as HTMLElement | null;
  shutPop();
  if (was || !w || !host) return;
  k.classList.add('on');
  const pop = document.createElement('div');
  pop.className = 'v-pop';
  pop.setAttribute('role', 'group');
  pop.setAttribute('aria-label', `به‌جای «${bare(w.text)}»`);
  const add = (label: string, fn: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      fn();
    });
    pop.append(b);
  };
  for (const a of w.alts.slice(0, 2))
    add(a, () => {
      swapReading(w, a);
      setNote(whole());
      k.textContent = w.text;
      shutPop();
      k.focus({ preventScroll: true });
    });
  add('خودم می‌نویسم', () => {
    const start =
      before.length + joined(before, said()).length + words.slice(0, i).reduce((n, x) => n + x.text.length + 1, 0);
    edit(start, start + bare(w.text).length);
  });
  host.append(pop);
  const a = k.getBoundingClientRect(),
    h = host.getBoundingClientRect(),
    x = a.left - h.left + a.width / 2 - pop.offsetWidth / 2;
  pop.style.left = `${Math.max(4, Math.min(h.width - pop.offsetWidth - 4, x))}px`;
  pop.style.top = `${a.top - h.top - pop.offsetHeight - 8}px`;
}

/* ───────── what the buttons do ───────── */
function closeUp() {
  cancelAnimationFrame(loop);
  void lock?.release().catch(() => {});
  lock = null;
  now = null;
  levels = [];
  shown = new Map();
}
/** After listening: what was said joins the note, laid out for a last look (`show`) or just written down. */
function take(show: boolean) {
  words = (now?.said.words ?? []).map((w) => ({ ...w, alts: [...w.alts] }));
  const any = words.length > 0;
  closeUp();
  foot(null);
  if (any) setNote(whole());
  if (!any || !show) {
    words = [];
    title(NOTE_ASK, '');
    setState('idle');
    return any;
  }
  title('شنیدمت', 'کلمه‌ای اشتباه شده؟ بزن روش.');
  setState('done');
  lay();
  return true;
}

async function start() {
  if (!able || !['idle', 'done'].includes(state)) return;
  if (!ready) {
    // the keyboard goes down first, and closing the sheet comes back to the microphone
    note()?.blur();
    lift();
    if (state === 'done') setState('idle');
    $('.mic')?.focus({ preventScroll: true });
    sheet(progress === null ? 'ask' : 'get');
    return;
  }
  note()?.blur();
  lift();
  setState('opening');
  let heard: Listening;
  try {
    heard = await listen({
      words: () => now === heard && write(),
      loud: (v) => {
        // quick to rise and slower to fall, like a voice in a room
        const was = levels[levels.length - 1] ?? 0;
        levels.push(v > was ? was + (v - was) * 0.7 : was + (v - was) * 0.35);
        if (levels.length > BARS * 2) levels.splice(0, BARS);
      },
      ended: (failed) => {
        if (now !== heard) return;
        take(true);
        if (!failed) return;
        toast('یه مشکلی پیش اومد و شنیدن قطع شد. دوباره بزن.');
        // the browser may have dropped the model: then the next tap offers it again
        void haveFiles().then((y) => (ready = y));
      },
    });
  } catch (e) {
    setState('idle');
    const name = (e as DOMException)?.name;
    toast(
      name === 'NotAllowedError'
        ? 'اجازه‌ی میکروفون داده نشده. از تنظیمات مرورگر بازش کن و دوباره بزن.'
        : name === 'NotFoundError'
          ? 'این دستگاه میکروفون نداره.'
          : 'میکروفون باز نشد. دوباره بزن.',
    );
    return;
  }
  // the step was left while the browser was asking about the microphone
  if (state !== 'opening' || !grid()) {
    heard.drop();
    state = 'idle';
    return;
  }
  now = heard;
  before = note()?.value.replace(/[ \t]+$/, '') ?? '';
  const box = grid()!.querySelector<HTMLElement>('.say-in');
  if (box) {
    box.textContent = '';
    box.style.transform = '';
  }
  bloom();
  setState('listen');
  foot(liveCapsule());
  title('بگو، می‌نویسم', 'هرچی اومد تو ذهنت.');
  (grid()!.querySelector('.duo.live .primary') as HTMLElement | null)?.focus({ preventScroll: true });
  haptic(10);
  loop = requestAnimationFrame(draw);
  navigator.wakeLock?.request('screen').then(
    (l) => (now === heard ? (lock = l) : void l.release()),
    () => {},
  );
}

async function finish() {
  if (state !== 'listen' || !now) return;
  const heard = now;
  setState('closing');
  levels = [];
  const done = $('.duo.live .primary') as HTMLButtonElement | null;
  if (done) done.disabled = true;
  await heard.finish();
  if (now !== heard) return;
  if (!take(true)) toast('چیزی نشنیدم. یه کم نزدیک‌تر بگو.');
  $('.r-q')?.focus({ preventScroll: true });
}

function cancel() {
  if (state !== 'listen' && state !== 'closing') return;
  now?.drop();
  closeUp();
  foot(null);
  title(NOTE_ASK, '');
  setState('idle');
  $('.mic')?.focus({ preventScroll: true });
}

/* ───────── the first time: a sheet for the model's download ───────── */
type Step = 'ask' | 'get' | 'ready' | 'failed';
const amount = () => `${fa(Math.floor((progress ?? 0) * downloadMB()))} از ${fa(downloadMB())} مگابایت`;
const steps: Record<Step, () => { h: string; p: string; acts: string }> = {
  ask: () => ({
    h: 'یه بار آماده می‌شم',
    p: `برای این‌که صدات روی همین دستگاه بمونه، یه فایل ${fa(downloadMB())} مگابایتی لازمه. فقط همین یه بار.`,
    acts: sheetActs('آماده شو', 'voiceGet', 'بعداً'),
  }),
  get: () => ({
    h: 'دارم آماده می‌شم…',
    p: 'لازم نیست این‌جا بمونی؛ خودش ادامه پیدا می‌کنه.',
    acts: `<p class="v-mb">${amount()}</p><button class="quiet" data-act="closeSheet">تا اون موقع می‌نویسم</button>`,
  }),
  ready: () => ({ h: 'آماده‌ام', p: 'هرچی اومد تو ذهنت، بگو.', acts: sheetActs('شروع کن', 'voiceGo', 'بعداً') }),
  failed: () => ({
    h: 'کامل نشد',
    p: 'انگار اینترنت قطع شد. دوباره بزن تا از همون‌جا ادامه بدم.',
    acts: sheetActs('دوباره', 'voiceGet', 'بعداً'),
  }),
};
const sheetActs = (main: string, act: string, later: string) =>
  `<button class="v-main" data-act="${act}">${main}</button><button class="quiet" data-act="closeSheet">${later}</button>`;
/** Opens the sheet at a step, or takes the open one there: its microphone stays, only the words under it change. */
function sheet(step: Step) {
  const { h, p, acts } = steps[step](),
    words = `<h2 class="v-h" tabindex="-1" data-autofocus>${h}</h2><p class="v-p">${p}</p><div class="v-acts">${acts}</div>`;
  const open = S.sheet === 'voice' ? $('#layer .v-first') : null;
  if (!open)
    openSheet(
      'voice',
      `<div class="v-first" data-step="${step}"><span class="mic v-big" aria-hidden="true">${IC.mic}</span><div class="v-words">${words}</div></div>`,
      'آماده کردن صدا',
    );
  else {
    open.dataset.step = step;
    const w = open.querySelector('.v-words') as HTMLElement;
    w.innerHTML = words;
    w.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reduced() ? 150 : 260, easing: 'ease-out' });
    (w.firstElementChild as HTMLElement).focus({ preventScroll: true });
  }
  showProgress();
}
function showProgress() {
  for (const m of $$('.mic') as HTMLElement[]) {
    m.classList.toggle('getting', progress !== null);
    m.style.setProperty('--p', String(progress ?? 1));
    if (m.matches('button')) m.setAttribute('aria-label', micLabel());
  }
  const mb = $('#layer .v-mb');
  if (mb && progress !== null) mb.textContent = amount();
}
function get() {
  if (progress !== null) return;
  progress = 0;
  sheet('get');
  let shownAt = -1;
  const over = (step: Step) => {
    progress = null;
    showProgress();
    if (S.sheet === 'voice') sheet(step);
    return S.sheet !== 'voice';
  };
  getFiles((p) => {
    progress = p;
    if (Math.round(p * 200) !== shownAt) {
      shownAt = Math.round(p * 200);
      showProgress();
    }
  }).then(
    () => {
      ready = true;
      // the sheet was closed to write meanwhile: the line under the question says it
      if (over('ready') && state === 'idle') toast('آماده‌ام؛ بزن روی میکروفون و بگو.');
      haptic(10);
    },
    () => {
      if (over('failed') && grid()) toast('آماده شدن صدا کامل نشد. دوباره بزن روی میکروفون.');
    },
  );
}
export const voiceAct = { start, get, cancel, finish };

/** Leaving the step, saving or closing: the microphone closes now, and what was said is already in the note. */
export function settleVoice() {
  if (state === 'listen' || state === 'closing') {
    now?.drop();
    take(false);
  } else lift();
  state = 'idle';
}

export function setupVoice() {
  if (!able) return;
  void haveFiles().then((y) => (ready = y));
  // an app in the background doesn't go on listening
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void finish();
  });
  document.addEventListener('click', (e) => {
    const el = e.target as HTMLElement,
      over = el.closest<HTMLElement>('.n-said');
    if (!over) {
      if (!el.closest('.v-pop')) shutPop();
      return;
    }
    const k = el.closest<HTMLElement>('.k');
    if (k) openWord(k);
    else edit(offsetAt(over, e));
  });
  document.addEventListener(
    'keydown',
    (e) => {
      const k = (e.target as HTMLElement).closest?.<HTMLElement>('.n-said .k');
      if (e.key === 'Escape' && $('.v-pop')) shutPop();
      else if (k && (e.key === 'Enter' || e.key === ' ')) openWord(k);
      else return;
      e.preventDefault();
      e.stopPropagation();
    },
    true,
  );
  document.addEventListener(
    'scroll',
    (e) => {
      const t = e.target as HTMLElement;
      if (t.id === 'noteInput') t.classList.toggle('more', t.scrollTop > 4);
    },
    true,
  );
}
