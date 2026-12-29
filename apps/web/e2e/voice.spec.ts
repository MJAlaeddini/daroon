import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { layout, open, settle, watch } from './helpers';

/* Speaking the note. The microphone is Chromium's test one, and a stand-in takes the recogniser's place: it hears a
   fixed sentence, so these check the app around it. The words' own logic is in test/words.test.ts. */
const { commit, files } = JSON.parse(readFileSync(new URL('../voice-files.json', import.meta.url), 'utf8'));
const V = commit.slice(0, 7);

test.use({
  viewport: { width: 390, height: 844 },
  permissions: ['microphone'],
  launchOptions: {
    args: ['--disable-gpu', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  },
});

/** A recogniser that says the same sentence each time: one word turns into another on the way. */
function standIn() {
  const w = (t: string) => t.split(' ').map((text) => ({ text }));
  const passes = ['صبح با مامان', 'صبح با مامانم شروع زدم و دلم', 'صبح با مامانم حرف زدم و دلم براش تنگ شد'];
  const Real = window.Worker;
  (window as any).Worker = class {
    onmessage: ((e: { data: unknown }) => void) | null = null;
    onerror = null;
    id = 0;
    timers: number[] = [];
    constructor(url: URL, o?: WorkerOptions) {
      if (!String(url).includes('worker')) return new Real(url, o) as any;
    }
    say(events: unknown[], last = false) {
      this.onmessage?.({ data: { type: 'events', id: this.id, events, last } });
    }
    postMessage(m: any) {
      if (m.type === 'start') {
        this.id = m.id;
        this.timers = passes.map((p, i) =>
          window.setTimeout(() => this.say([{ type: 'partial', open: w(p), tail: [] }]), 300 * (i + 1)),
        );
      } else if (m.type === 'finish' || m.type === 'drop') {
        this.timers.forEach(clearTimeout);
        if (m.type === 'finish') this.say([{ type: 'commit', words: w(`${passes[2]}.`) }], true);
      }
    }
    terminate() {}
  };
  const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  (window as any).__mics = [];
  navigator.mediaDevices.getUserMedia = async (c) => {
    const s = await real(c);
    (window as any).__mics.push(s.getAudioTracks()[0]);
    return s;
  };
}
/** To the note step, with or without the model on the device. */
async function toNote(page: Page, model = true) {
  await page.addInitScript(standIn);
  const errors = await open(page);
  if (model) {
    await page.evaluate(
      async ([v, names]) => {
        const c = await caches.open(`daroon-voice-${v}`);
        for (const n of names) await c.put(`/voice/${v}/${n}`, new Response('x'));
      },
      [V, Object.keys(files)] as const,
    );
    await page.reload();
    await settle(page, 900);
  }
  await page.evaluate(`(() => { const d = __daroon; d.DB.loginDone = true;
    d.S.draft.items = [{ key: 'آرامش', parent: null }]; d.go('reflect'); })()`);
  await settle(page, 1300);
  for (let i = 0; i < 3; i++) {
    await page.evaluate('__daroon.ACT.rNext()');
    await settle(page, 700);
  }
  return errors;
}
const note = (page: Page) => page.inputValue('#noteInput');
const mics = (page: Page) => page.evaluate(() => (window as any).__mics.map((t: MediaStreamTrack) => t.readyState));
const SAID = 'صبح با مامانم حرف زدم و دلم براش تنگ شد.';

test('the note can be spoken: words live, then joined to what was written, and a word put right', async ({ page }) => {
  const away: string[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'GET' || !/^(http:\/\/localhost:4173|blob:|data:)/.test(r.url())) away.push(r.url());
  });
  const errors = await toNote(page);
  await page.fill('#noteInput', 'امروز خسته‌ام.');
  // «بی‌خیال» keeps only what was written, and closes the microphone
  await page.click('.mic');
  await expect(page.locator('.duo.live')).toBeVisible();
  await expect(page.locator('.say .vw')).not.toHaveCount(0);
  await page.click('[data-act=voiceCancel]');
  await expect(page.locator('.duo.live')).toHaveCount(0);
  expect(await note(page)).toBe('امروز خسته‌ام.');
  expect(await mics(page)).toEqual(['ended']);
  // while it listens nothing is written over the stone, and the stone doesn't jump
  const seen = await watch(page, () => page.click('.mic'), 1500);
  expect([seen.overlaps, seen.jumps]).toEqual([[], []]);
  await expect(page.locator('.say .vw > b').nth(3)).toHaveText('حرف');
  await page.click('[data-act=voiceDone]');
  await expect(page.locator('.r-q')).toHaveText('شنیدمت');
  expect(await note(page)).toBe(`امروز خسته‌ام. ${SAID}`);
  expect(await mics(page)).toEqual(['ended', 'ended']);
  // the word heard two ways
  const k = page.locator('.n-said .k');
  await expect(k).toHaveText(['حرف']);
  await k.click();
  await page.click('.v-pop button:first-child');
  expect(await note(page)).toBe(`امروز خسته‌ام. ${SAID.replace('حرف', 'شروع')}`);
  await k.click();
  await page.click('.v-pop button:last-child');
  await expect(page.locator('.n-said')).toHaveCount(0);
  expect(
    await page.$eval('#noteInput', (t: HTMLTextAreaElement) => t.value.slice(t.selectionStart, t.selectionEnd)),
  ).toBe('شروع');
  await page.keyboard.type('گپ');
  await page.click('.r-acts .primary');
  await settle(page, 1500);
  expect(await page.evaluate('__daroon.DB.entries.filter(e => !e.demo).map(e => e.note)')).toEqual([
    `امروز خسته‌ام. ${SAID.replace('حرف', 'گپ')}`,
  ]);
  expect(away.filter((u) => !/\/api\//.test(u))).toEqual([]);
  expect(errors).toEqual([]);
});

test('going back or saving while it listens closes the microphone and keeps what was heard', async ({ page }) => {
  await toNote(page);
  await page.click('.mic');
  await expect(page.locator('.say .vw')).toHaveCount(10);
  await page.keyboard.press('Escape'); // «بی‌خیال»
  await expect(page.locator('.duo.live')).toHaveCount(0);
  expect(await note(page)).toBe('');
  await settle(page, 450);
  await page.click('.mic');
  await expect(page.locator('.duo.live')).toBeVisible();
  await expect(page.locator('.say .vw')).toHaveCount(10);
  await page.click('.tb-flow [data-act=rBack]');
  await settle(page, 800);
  expect(await page.evaluate('__daroon.S.draft.note')).toBe(SAID.slice(0, -1));
  expect(await mics(page)).toEqual(['ended', 'ended']);
});

/** Answers for the model's files with empty bytes of the right size that pass the check, once `open` is called. */
async function fakeFiles(page: Page) {
  let open = () => {};
  const gate = new Promise<void>((ok) => (open = ok));
  await page.addInitScript((list: Record<string, { size: number; sha256: string }>) => {
    const real = crypto.subtle.digest.bind(crypto.subtle);
    crypto.subtle.digest = async (a, d) => {
      const f = Object.values(list).find((x) => x.size === d.byteLength);
      return f ? Uint8Array.from(f.sha256.match(/../g)!, (h) => parseInt(h, 16)).buffer : real(a, d);
    };
  }, files);
  await page.route('**/voice/**', async (r) => {
    await gate;
    const name = r.request().url().split('/').pop()!;
    await r.fulfill({ contentType: 'application/octet-stream', body: Buffer.alloc(files[name].size) });
  });
  return open;
}

test('the first tap opens a sheet: what it needs, how far it is, and then the voice', async ({ page }) => {
  const arrive = await fakeFiles(page);
  await toNote(page, false);
  const sheet = page.locator('#layer .sheet'),
    title = sheet.locator('h2');
  await page.click('.mic');
  await expect(title).toHaveText('یه بار آماده می‌شم');
  await expect(sheet).toContainText('۳۹ مگابایت');
  await settle(page, 600);
  const tall = await sheet.evaluate((e: HTMLElement) => e.offsetHeight);
  // «بعداً» leaves everything as it was
  await sheet.getByText('بعداً').click();
  await expect(sheet).toHaveCount(0);
  await expect(page.locator('button.mic')).toBeFocused();
  // it goes on while the note is written, and the microphone brings it back
  await page.click('button.mic');
  await sheet.getByText('آماده شو').click();
  await expect(title).toHaveText('دارم آماده می‌شم…');
  await expect(sheet).toContainText('۰ از ۳۹ مگابایت');
  await sheet.getByText('تا اون موقع می‌نویسم').click();
  await expect(sheet).toHaveCount(0);
  await expect(page.locator('button.mic.getting')).toBeVisible();
  await page.fill('#noteInput', 'امروز خسته‌ام.');
  await page.click('button.mic');
  await expect(title).toHaveText('دارم آماده می‌شم…');
  arrive();
  await expect(title).toHaveText('آماده‌ام');
  expect(await sheet.evaluate((e: HTMLElement) => e.offsetHeight)).toBe(tall);
  await sheet.getByText('شروع کن').click();
  await expect(page.locator('.duo.live')).toBeVisible();
  await expect(sheet).toHaveCount(0);
  await expect(page.locator('.say .vw')).toHaveCount(10);
  await page.click('[data-act=voiceDone]');
  expect(await note(page)).toBe(`امروز خسته‌ام. ${SAID}`);
});

test('the voice gets ready while the note is written, and the line under the question says so', async ({ page }) => {
  const arrive = await fakeFiles(page);
  await toNote(page, false);
  await page.click('.mic');
  await page.click('[data-act=voiceGet]');
  await page.keyboard.press('Escape');
  await expect(page.locator('#layer .sheet')).toHaveCount(0);
  arrive();
  await expect(page.locator('.r-hint')).toHaveText('آماده‌ام؛ بزن روی میکروفون و بگو.');
  await expect(page.locator('.mic.getting')).toHaveCount(0);
  await page.click('.mic');
  await expect(page.locator('.duo.live')).toBeVisible();
});

test('a download that fails says so in the sheet, and the note is written as ever', async ({ page }) => {
  await page.route('**/voice/**', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await toNote(page, false);
  await page.click('.mic');
  await page.click('[data-act=voiceGet]');
  await expect(page.locator('#layer h2')).toHaveText('کامل نشد');
  await expect(page.locator('#layer [data-act=voiceGet]')).toHaveText('دوباره');
  await page.locator('#layer').getByText('بعداً').click();
  await expect(page.locator('#layer .sheet')).toHaveCount(0);
  await expect(page.locator('.r-q')).toHaveText('می‌خوای ازش بگی؟');
  await page.fill('#noteInput', 'یه خط');
  await page.click('.r-acts .primary');
  await settle(page, 1200);
  expect(await page.evaluate('__daroon.DB.entries.filter(e => !e.demo).map(e => e.note)')).toEqual(['یه خط']);
});

test('a long note grows to nine lines and then scrolls; calm motion only fades; no microphone, no button', async ({
  page,
}) => {
  await toNote(page);
  const height = () => page.$eval('.n-box', (e) => Math.round(e.getBoundingClientRect().height));
  expect(await height()).toBe(64);
  await page.fill('#noteInput', 'یه روز بلند بود. '.repeat(60));
  expect(await height()).toBe(346);
  expect((await layout(page)).hscroll).toBe(false);
  // on a short screen it stops above the capsule
  await page.setViewportSize({ width: 360, height: 640 });
  await settle(page, 700);
  const gap = await page.evaluate(
    () =>
      document.querySelector('.duo')!.getBoundingClientRect().top -
      document.querySelector('.n-box')!.getBoundingClientRect().bottom,
  );
  expect(gap).toBeGreaterThan(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate('__daroon.ACT.toggleMotion()');
  await page.click('.mic');
  await expect(page.locator('.duo.live')).toBeVisible();
  await expect(page.locator('.v-bloom')).toHaveCount(0);
  expect(await page.$eval('.v-ring b', (e) => getComputedStyle(e, '::before').animationName)).toBe('none');
  await page.click('[data-act=voiceCancel]');
  // an insecure address or an old browser has no microphone to offer
  await page.addInitScript(() => Object.defineProperty(navigator, 'mediaDevices', { value: undefined }));
  await page.reload();
  await settle(page, 900);
  await page.evaluate(`(() => { const d = __daroon; d.S.draft.items = [{ key: 'آرامش', parent: null }];
    d.S.draft.step = 3; d.go('reflect'); })()`);
  await settle(page, 900);
  await expect(page.locator('#noteInput')).toBeVisible();
  await expect(page.locator('.mic')).toHaveCount(0);
  await expect(page.locator('.r-hint')).toHaveText('هرچی اومد تو ذهنت؛ یه کلمه هم کافیه.');
});
