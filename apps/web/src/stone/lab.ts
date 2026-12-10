/* /stone-lab.html: the stones under review. Two live stones side by side, today's mix and the relational mix, for
 * the same choice; a reading of what the relational mix does with that choice; the rules; and the twelve stones with
 * what each feeling is and how its stone shows it. Published as an artifact for the owner to judge before the app
 * changes. */
import { EMOTIONS, EMOTION_IDS, type EmotionId } from './presets';
import { MAX_FEELINGS, resolveState } from './resolve';
import { Stone, stillPNG, stillZoom, stoneReady } from './stone';
import type { Theme } from './renderer';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

const name = (id: EmotionId) => EMOTIONS[id].label;

/** What each feeling is, and how its stone shows it. */
const ABOUT: Record<EmotionId, { is: string; stone: string }> = {
  calm: {
    is: 'وقتی چیزی ازت نمی‌خواد؛ نفس آهسته و جای امن.',
    stone: 'گرد و یکدست؛ آهسته نفس می‌کشه و نورش بی‌عجله‌ست.',
  },
  hope: {
    is: 'باور به اینکه یه چیز خوب ممکنه؛ نوری که هنوز نرسیده.',
    stone: 'هسته‌ش نور جمع می‌کنه و رو به بالا می‌ره، بعد آروم می‌شینه.',
  },
  joy: {
    is: 'سبکی و گرما؛ دلت می‌خواد پخشش کنی.',
    stone: 'شکوفه‌ای باز با لبه‌های چین‌دار؛ ضربانی شاد و موج‌هایی که به بیرون می‌رن.',
  },
  longing: {
    is: 'کششی گرم به سمت چیزی که می‌خوای.',
    stone: 'شعله‌وار و رو به بالا؛ موجی که از پایینِ تنه‌اش بالا می‌ره.',
  },
  intimacy: {
    is: 'نزدیکی و اعتماد؛ کنار کسی بودن بی‌نقاب.',
    stone: 'لایه‌ها همدیگه رو در آغوش می‌گیرن؛ تپشی دوتایی، مثل قلب.',
  },
  missing: {
    is: 'جای خالیِ کسی یا جایی که دیگه نیست.',
    stone: 'پیچشی به درون که برمی‌گرده، مثل فکری که دوباره سر می‌زنه.',
  },
  sadness: {
    is: 'سنگینیِ از دست دادن؛ همه‌چیز آهسته‌تر.',
    stone: 'سنگین و پایین‌نشسته؛ با هر نفس بلند کمی فرو می‌ره و نورش کم می‌شه.',
  },
  hurt: { is: 'زخمی که از رفتار کسی خوردی و هنوز تازه‌ست.', stone: 'جمع می‌شه، نگه می‌داره، آهسته رها می‌کنه.' },
  fear: { is: 'حس خطر؛ بدن آماده‌ی فرار یا پنهان شدن.', stone: 'جمع و نامتقارن؛ لرزشی ریز و گاهی عقب‌کشیدنی ناگهانی.' },
  anxiety: {
    is: 'ذهنی که به آینده گیر کرده و آروم نمی‌گیره.',
    stone: 'چین‌های ریزی که هیچ‌وقت کامل نمی‌خوابن؛ لرزشی بالا و نرم.',
  },
  confusion: { is: 'چند جهت هم‌زمان؛ نمی‌دونی کدوم درسته.', stone: 'درونش یه طرف می‌چرخه و بیرونش طرف دیگه.' },
  anger: { is: 'گرمای ایستادن در برابر چیزی که ناحق به نظر میاد.', stone: 'تیز و پرتپش؛ گرما با هر ضربه شعله می‌کشه.' },
};
/** the brief's reference mixes, and a few more that show each rule */
const PRESETS: { ids: EmotionId[]; say: string }[] = [
  { ids: ['anger', 'sadness'], say: 'خشمِ حبس‌شده توی غم' },
  { ids: ['calm', 'joy'], say: 'شادیِ آروم' },
  { ids: ['anger', 'sadness', 'hope'], say: 'روزنه‌ای رو به بالا' },
  { ids: ['fear', 'anxiety', 'confusion'], say: 'منقبض، بی‌نور چشم‌زن' },
  { ids: ['joy', 'longing', 'hope'], say: 'رو به بالا و باز' },
  { ids: ['missing', 'hope'], say: 'دلتنگی با امید' },
  { ids: ['intimacy', 'hurt'], say: 'نزدیک ولی رنجیده' },
  { ids: ['calm', 'anxiety'], say: 'آرامش وسط نگرانی' },
];

let chosen: EmotionId[] = ['anger', 'sadness', 'hope'];
let theme: Theme = 'dark';

document.querySelector('#app')!.innerHTML = `
<header class="band head">
  <h1>سنگ‌ها، تنها و در ترکیب</h1>
  <p class="lead">راست «فانوس»، ترکیب تازه؛ چپ ترکیبِ الانِ اپ؛ برای همون احساس‌ها. تا سه تا احساس انتخاب کن، یا یکی از نمونه‌ها رو بزن و ببین چطور از یکی به دیگری می‌ره.</p>
</header>
<section class="band mixer" aria-label="مقایسه‌ی دو ترکیب">
  <div class="pair">
    <figure class="pane"><div class="cv"><canvas id="cvNew" role="img"></canvas></div><figcaption><b>فانوس</b><span>یه شیشه، با نورِ بقیه توش</span></figcaption></figure>
    <figure class="pane"><div class="cv"><canvas id="cvNow" role="img"></canvas></div><figcaption><b>ترکیب الان</b><span>همه توی یه پوسته محو می‌شن</span></figcaption></figure>
  </div>
  <div class="reading" id="reading" aria-live="polite"></div>
  <div class="controls">
    <div class="chips" id="chips" role="group" aria-label="احساس‌ها، تا سه تا"></div>
    <div class="presets" id="presets" role="group" aria-label="ترکیب‌های نمونه"></div>
    <div class="tools">
      <button class="ghost" id="theme" type="button" aria-pressed="false">زمینه‌ی روشن</button>
      <button class="ghost" id="clear" type="button">پاک کردن</button>
    </div>
  </div>
</section>
<section class="band rules" aria-labelledby="rulesT">
  <h2 id="rulesT">فانوس چطور کار می‌کنه</h2>
  <ol class="rule-list">
    <li><b>یه شیشه.</b> سنگین‌ترین احساس بدنه‌ی سنگه: همون نقاشیِ خودش، کامل و دست‌نخورده. برای همین هر ترکیب یه شکلِ تمیز و یکپارچه داره.</li>
    <li><b>نورِ درون.</b> بقیه‌ی احساس‌ها نورِ داخل این شیشه‌ان؛ شکلشون فقط به‌شکل یه درخشش نرم پیداست و رنگ خودشون رو دارن.</li>
    <li><b>هیچ‌وقت سفید نمی‌شه.</b> نورهای داخل روی هم جمع نمی‌شن؛ پررنگ‌ترشون دیده می‌شه، هر کدوم به رنگ خودش.</li>
    <li><b>بالا یا پایین.</b> نورِ احساسِ سبک‌تر بالاتر می‌شینه و سنگین‌تر پایین‌تر. اگه با شیشه ناهمسو باشه (خوشایند توی ناخوشایند، یا برعکس)، یه حلقه‌ی نازک نور دورش می‌مونه.</li>
    <li><b>مهار.</b> نورِ پرجنب‌وجوش‌تر توی شیشه‌ی آروم‌تر، آروم‌تر می‌تپه.</li>
    <li><b>بی‌پرش.</b> وقتی احساسی اضافه یا کم می‌شه، آروم از شیشه به نور یا از نور به شیشه می‌لغزه؛ هیچ تکه‌ای یهو جابه‌جا نمی‌شه.</li>
  </ol>
  <p class="note">یه احساسِ تنها توی هر دو ترکیب دقیقاً همون سنگیه که طراحی شده.</p>
</section>
<section class="band singles" aria-labelledby="singlesT">
  <h2 id="singlesT">دوازده سنگ: هر احساس چیه و سنگش چطور نشونش می‌ده</h2>
  <div class="grid" id="grid"></div>
</section>
<footer class="band foot"><p>این صفحه برای بررسیه؛ اپ تا تأیید تو همون ترکیب الان رو داره.</p></footer>`;

const cvNow = $<HTMLCanvasElement>('#cvNow'),
  cvNew = $<HTMLCanvasElement>('#cvNew');
const stoneNow = new Stone(cvNow, { theme, mix: 0, zoom: 0.98 }),
  stoneNew = new Stone(cvNew, { theme, mix: 2, zoom: 0.98 });

$('#chips').innerHTML = EMOTION_IDS.map(
  (id) =>
    `<button class="chip" type="button" data-id="${id}" style="--c:${EMOTIONS[id].palette.middle}">${name(id)}</button>`,
).join('');
$('#presets').innerHTML = PRESETS.map(
  (p, i) =>
    `<button class="preset" type="button" data-i="${i}"><b>${p.ids.map(name).join(' + ')}</b><span>${p.say}</span></button>`,
).join('');

/** In words, what the relational mix does with this choice. */
function reading(ids: EmotionId[]): string {
  if (!ids.length) return '<p>هیچی انتخاب نشده: سنگ آرومِ بی‌نام.</p>';
  if (ids.length === 1) return `<p><b>${name(ids[0])}</b> تنهاست، پس دقیقاً همون سنگیه که طراحی شده.</p>`;
  const s = resolveState(ids.map((id) => ({ id })));
  const env = [...s.parts].sort((a, b) => b.band - a.band)[0];
  const rows = s.parts
    .filter((p) => p !== env)
    .sort((a, b) => b.band - a.band)
    .map((p) => {
      const rel =
        p.tension > 0.55
          ? 'با شیشه ناهمسوئه، پس حلقه‌ی نازکی از نور دورش می‌مونه'
          : 'با شیشه هم‌نواست و نرم توش حل می‌شه';
      const pos = p.off[1] > 0.01 ? 'بالاتر می‌شینه' : p.off[1] < -0.01 ? 'پایین‌تر می‌شینه' : 'وسط می‌مونه';
      const con = p.contain > 0.25 ? '؛ از شیشه پرجنب‌وجوش‌تره، پس آروم‌تر می‌تپه' : '';
      return `<li><b>${name(p.id)}</b> نورِ درونه: ${pos}، ${rel}${con}.</li>`;
    })
    .join('');
  return `<p><b>${name(env.id)}</b> شیشه‌ست، چون از همه سنگین‌تره.</p><ul>${rows}</ul>`;
}

function render(): void {
  const f = chosen.map((id) => ({ id }));
  stoneNow.set(f);
  stoneNew.set(f);
  document.querySelectorAll<HTMLButtonElement>('.chip').forEach((b) => {
    const on = chosen.includes(b.dataset.id as EmotionId);
    b.setAttribute('aria-pressed', String(on));
    b.disabled = !on && chosen.length >= MAX_FEELINGS;
  });
  document.querySelectorAll<HTMLButtonElement>('.preset').forEach((b) => {
    const p = PRESETS[+b.dataset.i!].ids;
    b.setAttribute('aria-pressed', String(p.length === chosen.length && p.every((id) => chosen.includes(id))));
  });
  $('#reading').innerHTML = reading(chosen);
}

$('#chips').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.chip');
  if (!b) return;
  const id = b.dataset.id as EmotionId;
  chosen = chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id].slice(0, MAX_FEELINGS);
  render();
});
$('#presets').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.preset');
  if (!b) return;
  chosen = [...PRESETS[+b.dataset.i!].ids];
  render();
});
$('#clear').addEventListener('click', () => {
  chosen = [];
  render();
});
$('#theme').addEventListener('click', () => {
  theme = theme === 'dark' ? 'light' : 'dark';
  document.body.dataset.ground = theme;
  $('#theme').setAttribute('aria-pressed', String(theme === 'light'));
  $('#theme').textContent = theme === 'light' ? 'زمینه‌ی شب' : 'زمینه‌ی روشن';
  stoneNow.setTheme(theme);
  stoneNew.setTheme(theme);
  void drawSingles();
});

async function drawSingles(): Promise<void> {
  await stoneReady();
  $('#grid').innerHTML = EMOTION_IDS.map((id) => {
    const f = [{ id }];
    const src = stillPNG(f, 320, theme, stillZoom(f, 0.62));
    return `<article class="one"><button class="one-pic" type="button" data-id="${id}" aria-label="${name(id)} رو توی مقایسه بذار"><img src="${src}" alt="" width="160" height="160"></button>
      <div class="one-txt"><h3 style="--c:${EMOTIONS[id].palette.middle}">${name(id)}</h3><p class="is">${ABOUT[id].is}</p><p class="how">${ABOUT[id].stone}</p></div></article>`;
  }).join('');
}
$('#grid').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.one-pic');
  if (!b) return;
  chosen = [b.dataset.id as EmotionId];
  render();
  $('.mixer').scrollIntoView({ behavior: 'smooth' });
});

document.body.dataset.ground = theme;
render();
void drawSingles();
