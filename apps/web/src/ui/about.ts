import { $ } from '../core/util';
import { reduced } from '../sculpture/engine';
import { stone } from '../features/stories';
import { traceImg } from '../sculpture/traces';
import { usingGL } from '../stage/stage';
import { buildLabel } from '../build';
import { progressBar } from '../views/reflect';
import { duo } from './duo';

/* «درباره‌ی درون»: four cards to leaf through, each one stone and one thing said; the research has a page of its own
   behind the last card. The track is an ordinary sideways scroller, so a finger leafs it by itself. */
interface Card {
  /** the feelings whose stone stands on the card */
  stone: string[];
  title: string;
  text: string;
  more?: string;
}
const CARDS: readonly Card[] = [
  {
    stone: ['اشتیاق', 'دلتنگی'],
    title: 'سنگ‌ها فقط تصویرن',
    text: 'از انتخاب‌های خودت ساخته می‌شن. چیزی رو اندازه نمی‌گیرن و تشخیص نمی‌دن.',
  },
  {
    stone: ['اشتیاق', 'امید'],
    title: 'یادداشتت پیش خودته',
    text: 'روی همین دستگاه می‌مونه. فقط برای نوشتن داستان هفته فرستاده می‌شه و جایی نگه داشته نمی‌شه.',
  },
  {
    stone: ['آرامش'],
    title: 'صدات ضبط نمی‌شه',
    text: 'روی همین دستگاه به متن تبدیل می‌شه و جایی فرستاده نمی‌شه.',
  },
  {
    stone: ['امید'],
    title: 'از پژوهش‌ها الهام گرفته',
    text: 'ولی خود اون آزمون‌ها نیست و تأیید علمی جداگونه‌ای نداره.',
    more: '<button class="link" data-act="researchPage">پژوهش‌های پشت هر مرحله</button>',
  },
];
const LAST = CARDS.length - 1;
let at = 0;

const spec = (keys: string[]) => ({ items: keys.map((key) => ({ key, color: null })), neutral: 0, seed: 0.3 });
const foot = () =>
  duo(
    at ? { label: 'قبلی', act: 'aboutTurn', attrs: 'data-d="-1"' } : { label: 'بستن', act: 'closeSheet' },
    at === LAST ? { label: 'تمام', act: 'closeSheet' } : { label: 'بعدی', act: 'aboutTurn', attrs: 'data-d="1"' },
  );

export function aboutHTML(): string {
  return `<h2 class="vh" tabindex="-1" data-autofocus>درباره‌ی درون</h2>
  <div class="sheet-scroll ab">
    <div class="ab-track" role="group" aria-label="درباره‌ی درون">${CARDS.map(
      (c) => `<section class="ab-card">${stone(spec(c.stone))}
      <h3>${c.title}</h3><p>${c.text}</p>${c.more ?? ''}</section>`,
    ).join('')}</div>
    <div class="ab-dots">${progressBar(at, CARDS.length)}</div>
    <div class="ab-foot">${foot()}</div>
  </div>`;
}

const track = () => $('#layer .ab-track') as HTMLElement | null;
/** Which card the next opening starts from. */
export const aboutFrom = (i: number | 'last') => (at = i === 'last' ? LAST : i);
/** Stands the track on its card and keeps the dots and the capsule in step with the finger. */
export function mountAbout() {
  const t = track();
  if (!t) return;
  // right to left: the next card is to the left, so the scroll runs below zero
  t.scrollLeft = -at * t.clientWidth;
  t.addEventListener(
    'scroll',
    () => {
      const i = Math.max(0, Math.min(LAST, Math.round(Math.abs(t.scrollLeft) / t.clientWidth)));
      if (i === at) return;
      at = i;
      const d = $('#layer .ab-dots');
      if (d) d.innerHTML = progressBar(at, CARDS.length);
      const f = $('#layer .ab-foot');
      if (!f) return;
      const side = f.contains(document.activeElement)
        ? (document.activeElement as HTMLElement).classList.contains('primary')
          ? '.primary'
          : '.quiet'
        : '';
      f.innerHTML = foot();
      if (side) (f.querySelector(side) as HTMLElement | null)?.focus({ preventScroll: true });
    },
    { passive: true },
  );
}
export function turnAbout(d: number) {
  const t = track();
  t?.scrollTo({ left: -(at + d) * t.clientWidth, behavior: reduced() ? 'auto' : 'smooth' });
}

/** The parts of the owner's report behind each step of a check-in, with the research each part names. */
const REPORT: readonly (readonly [
  part: string,
  steps: readonly (readonly [stone: string, name: string, from: string[]])[],
])[] = [
  ['بخش ۱ گزارش درون', [['آرامش', 'نگاه کلی به احساس', ['Russell, 1980']]]],
  [
    'بخش ۲، چهار مرحله‌ی ثبت',
    [
      ['دلتنگی', 'انتخاب احساس‌ها', ['Geneva Emotion Wheel (GEW)']],
      ['دلخوری', 'شدت هر احساس', ['GEW', 'PANAS (Watson, Clark &amp; Tellegen, 1988)']],
      ['امید', 'کجا و با کی', ['Day Reconstruction Method (Kahneman et al., 2004)', 'Experience Sampling Method']],
      ['خوشحالی', 'شنیده شدن و اختیار', ['PPRS, PRI, BPNSFS']],
    ],
  ],
];
export function researchHTML(): string {
  return `<div class="sheet-scroll set">
    <section class="set-sec rs">${REPORT.map(
      ([part, steps]) =>
        `<h3 class="sec">${part}</h3><ul>${steps
          .map(
            ([stone, name, from]) =>
              `<li><span class="st">${traceImg(spec([stone]))}</span><span><b>${name}</b>${from.map((x) => `<small dir="ltr">${x}</small>`).join('')}</span></li>`,
          )
          .join('')}</ul>`,
    ).join('')}</section>
    <section class="set-sec rs">
      <p>درون بر پایه‌ی گزارش «طراحی نظام ثبت تجربه عاطفی در اپلیکیشن درون» چیده شده. از این پژوهش‌ها الهام گرفته، ولی خود اون آزمون‌ها نیست و تأیید علمی جداگونه‌ای نداره. شکل‌ها، رنگ‌ها و پیشنهادها هم از این منابع نیومدن.</p>
      ${usingGL ? '' : '<p>مرورگرت WebGL2 نداره؛ نسخه‌ی ساده‌تر شکل نمایش داده می‌شه.</p>'}
      <p class="fine rs-foot"><a href="https://github.com/MJAlaeddini/daroon" target="_blank" rel="noopener">متن کد و مجوزش (<bdi dir="ltr">GPL</bdi>)</a><a href="https://github.com/dkaraush/tinyasr" target="_blank" rel="noopener">تبدیل صدا: <bdi dir="ltr">tinyasr</bdi></a><span>${buildLabel()}</span></p>
    </section>
  </div>`;
}
