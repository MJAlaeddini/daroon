import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { enter, open, settle } from './helpers';

/** A DOM click: these tests check logic, not hit-testing (the acceptance suite covers that). */
async function tap(page: Page, sel: string) {
  const live = `#views .view:not(.leaving) ${sel}`;
  await page.waitForSelector(live, { state: 'attached' });
  await page.$eval(live, (el) => (el as HTMLElement).click());
}

test.use({ viewport: { width: 390, height: 844 } });

const Q2 = {
  event: ['person', 'expect', 'self', 'change', 'unsure'],
  thoughts: ['past', 'future', 'tasks', 'many', 'unsure'],
  body: ['heavy', 'tense', 'light', 'tired', 'unsure'],
  vague: ['pressure', 'missing', 'changing', 'between', 'neither'],
};

test('every guided path ends in suggestions, or the "no name yet" screen for unsure answers', async ({ page }) => {
  test.setTimeout(240_000);
  await open(page);
  await enter(page);
  for (const [q1, opts] of Object.entries(Q2)) {
    for (const q2 of opts) {
      await page.evaluate("__daroon.go('today', { push: false })");
      await settle(page, 700);
      await tap(page, '[data-act=startB]');
      await settle(page, 900);
      await tap(page, `.stone[data-id=${q1}]`);
      await settle(page, 900);
      await tap(page, `.stone[data-id=${q2}]`);
      await settle(page, 1100);
      const step = await page.evaluate('__daroon.S.guide.step');
      expect(step, `${q1}/${q2}`).toBe(q2 === 'unsure' || q2 === 'neither' ? 'ambig' : 'sug');
    }
  }
});

test("a word is breathed into the stone and shows it in the verse; its finer words and a word of one's own", async ({
  page,
}) => {
  await open(page);
  await enter(page);
  await settle(page, 900);
  await page.click('[data-act=startA]');
  await settle(page, 1300);
  await expect(page.locator('#xbar .primary')).toBeDisabled();
  await page.click('.word[data-key="دلتنگی"]');
  // the word itself shows it is chosen; its name is not repeated anywhere else
  await expect(page.locator('.word[data-key="دلتنگی"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#xfine .rf')).toHaveText(['حسرت', 'دلگیری', 'تنهایی']);
  await expect(page.locator('#views .view:not(.leaving)').getByText('دلتنگی', { exact: true })).toHaveCount(1);
  // the drop of light it gave is gone once it has landed
  await expect(page.locator('.drop')).toHaveCount(0);
  // a finer word takes the word's place in the verse
  await page.click('#xfine .rf >> text=حسرت');
  await expect(page.locator('.word[data-key="دلتنگی"]')).toHaveText('حسرت');
  expect(await page.evaluate('__daroon.S.draft.items[0].key')).toBe('حسرت');
  // three at most: the rest of the verse steps back, and the finer words follow the word touched last
  await page.click('.word[data-key="امید"]');
  await expect(page.locator('#xfine .rf')).toHaveText(['خوش‌بینی', 'انتظار', 'انگیزه']);
  await page.click('.word[data-key="آرامش"]');
  await expect(page.locator('.word[data-key="غم"]')).toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator('#tray [data-act=openCustom]')).toHaveCount(0);
  // touching a chosen word draws it back out, and its finer word goes with it
  await page.click('.word[data-key="آرامش"]');
  await expect(page.locator('.word[data-key="آرامش"]')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#xbar .primary')).toHaveText(/بعدی\s*با ۲ کلمه/);
  await page.click('.word[data-key="دلتنگی"]');
  await expect(page.locator('.word[data-key="دلتنگی"]')).toHaveText('دلتنگی');
  await page.click('.word[data-key="دلتنگی"]');
  // a word of one's own goes in from where it was written and is worn on the line under the verse
  await page.click('[data-act=openCustom]');
  await page.fill('#customInput', 'خستگی');
  await page.click('.addbtn');
  await expect(page.locator('#tray .word')).toHaveText(['خستگی']);
  await expect(page.locator('#tray .word')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate('__daroon.S.draft.items.length')).toBe(3);
  await page.click('#tray .word');
  await expect(page.locator('#tray .word')).toHaveCount(0);
  // «I don't know» leads to the guide and keeps what was chosen
  await page.click('#xbar [data-act=toGuide]');
  await settle(page, 900);
  expect(await page.evaluate('__daroon.S.view')).toBe('guide');
  expect(await page.evaluate('__daroon.S.draft.items.length')).toBe(2);
});

test('a saved entry with a note survives a reload; three words at most', async ({ page }) => {
  await open(page);
  await enter(page);
  await settle(page, 900);
  await page.click('[data-act=startA]');
  await settle(page, 1300);
  for (const k of ['آرامش', 'امید', 'غم', 'خشم']) await tap(page, `.word[data-key="${k}"]`);
  expect(await page.evaluate('__daroon.S.draft.items.length')).toBe(3);
  await page.click('#xbar .primary');
  await settle(page, 1500);
  // strength, where, the small question (skipped), then the line of one's own
  await page.click('[data-act=rNext]');
  await settle(page, 700);
  await page.click('[data-act=rNext]');
  await settle(page, 700);
  await page.click('[data-act=rSkip]');
  await settle(page, 700);
  await page.fill('#noteInput', 'یه روز معمولی');
  await page.click('.r-acts .primary');
  await settle(page, 2800);
  await page.reload();
  await settle(page, 1200);
  const own = await page.evaluate(
    '__daroon.DB.entries.filter(e => !e.demo).map(e => ({ n: e.emotions.length, note: e.note, u: !!e.updatedAt }))',
  );
  expect(own).toEqual([{ n: 3, note: 'یه روز معمولی', u: true }]);
});

test('a check-in goes step by step: strength, where, one small question, a line; it can save at any step', async ({
  page,
}) => {
  await open(page);
  await enter(page);
  await settle(page, 900);
  await page.click('[data-act=startA]');
  await settle(page, 1300);
  await tap(page, '.word[data-key="دلتنگی"]');
  await page.click('#xbar .primary');
  await settle(page, 1500);
  expect(await page.getAttribute('.r-grid', 'data-step')).toBe('strength');
  // pulling the row to the left, the way it fills, reaches «very strong» and goes no further
  const row = (await page.locator('.s-row').boundingBox())!;
  await page.mouse.move(row.x + row.width / 2, row.y + row.height / 2);
  await page.mouse.down();
  await page.mouse.move(row.x - 20, row.y + row.height / 2, { steps: 8 });
  await page.mouse.up();
  expect(await page.evaluate('__daroon.S.draft.items[0].level')).toBe(5);
  await expect(page.locator('.s-row')).toHaveAttribute('aria-valuetext', 'خیلی زیاد');
  await page.click('[data-act=rNext]');
  await settle(page, 700);
  expect(await page.getAttribute('.r-grid', 'data-step')).toBe('where');
  await tap(page, '[data-act=scene][data-s=friends]');
  await page.click('[data-act=rNext]');
  await settle(page, 700);
  // with friends around, the question is whether one was heard; one touch answers and moves on
  expect(await page.getAttribute('[data-act=rAnswer][data-a=no]', 'data-q')).toBe('heard');
  await tap(page, '[data-act=rAnswer][data-a=no]');
  await settle(page, 900);
  expect(await page.getAttribute('.r-grid', 'data-step')).toBe('note');
  // back goes one step back and keeps the answer
  await page.click('[data-act=rBack]');
  await settle(page, 700);
  expect(await page.getAttribute('[data-act=rAnswer][data-a=no]', 'aria-checked')).toBe('true');
  await page.click('.r-acts [data-act=save]');
  await settle(page, 2800);
  expect(
    await page.evaluate(
      '__daroon.DB.entries.filter(e => !e.demo).map(e => ({ i: e.intensity, l: e.emotions[0].level, m: e.meaning, s: e.scenes }))',
    ),
  ).toEqual([{ i: 3, l: 5, m: { q: 'heard', a: 'no' }, s: ['friends'] }]);
});

test('a check-in can say who or what was around (two at most), and patterns take a yes or a no', async ({ page }) => {
  await open(page);
  await enter(page);
  await settle(page, 900);
  await page.click('[data-act=startA]');
  await settle(page, 1300);
  await tap(page, '.word[data-key="امید"]');
  await page.click('#xbar .primary');
  await settle(page, 1500);
  await page.click('[data-act=rNext]');
  await settle(page, 700);
  // a third choice replaces the oldest
  for (const s of ['family', 'out', 'work']) await tap(page, `[data-act=scene][data-s=${s}]`);
  const pressed = () => page.$$eval('[data-act=scene][aria-pressed=true]', (b) => b.map((x) => x.dataset.s).sort());
  expect(await pressed()).toEqual(['out', 'work'].sort());
  await tap(page, '[data-act=scene][data-s=out]');
  expect(await pressed()).toEqual(['work']);
  await page.click('[data-act=save]');
  await settle(page, 2800);
  expect(await page.evaluate('__daroon.DB.entries.filter(e => !e.demo).map(e => e.scenes)')).toEqual([['work']]);

  // the samples lean worry towards work and missing towards being alone, so there is something to answer
  await page.click('[data-act=doneClose]');
  await settle(page, 900);
  await page.evaluate("__daroon.go('patterns', { push: false })");
  await settle(page, 1500);
  // its tile opens what it was counted from and asks whether it rings true
  const id = () => page.evaluate(() => document.querySelector<HTMLElement>('.tile[data-act=pattern]')?.dataset.id);
  const before = [await id()];
  expect(before[0]).toBeTruthy();
  await page.click('.tile[data-act=pattern]');
  await expect(page.locator('#layer .ins-bar')).toHaveCount(2);
  await settle(page, 500);
  await page.click('#layer [data-v=yes]');
  expect(await page.evaluate(`__daroon.DB.insights[${JSON.stringify(before[0])}].verdict`)).toBe('yes');
  await page.click('#layer [data-v=no]');
  await expect(page.locator('#layer .sheet')).toHaveCount(0);
  await expect.poll(id).not.toBe(before[0]);
  const saved = (await page.evaluate(`__daroon.DB.insights[${JSON.stringify(before[0])}]`)) as {
    verdict: string;
    hits: number;
  };
  expect(saved).toMatchObject({ verdict: 'no' });
  expect(saved.hits).toBeGreaterThan(0);
});

test('deleting can be undone, and works without an account', async ({ page }) => {
  await open(page);
  await enter(page);
  await settle(page, 900);
  const id = await page.evaluate('__daroon.DB.entries.find(e => e.demo && e.day === __daroon.todayKey())?.id');
  test.skip(!id, 'no sample entry today');
  // the archive opens in month view after the first week of a month; the day's entries are listed in week view
  await page.evaluate("__daroon.S.arch.mode = 'week'; __daroon.go('archive')");
  await settle(page, 1500);
  await page.click(`[data-act=entMore][data-id="${id}"]`);
  await page.click(`[data-act=askDel][data-id="${id}"]`);
  await page.click(`.ent-tools [data-act=delYes][data-id="${id}"]`);
  // the row folds away first (340 ms, longer on a busy machine), and only then is the entry gone
  const deletedAt = () => page.evaluate(`__daroon.DB.entries.find(e => e.id === '${id}').deletedAt`);
  await expect.poll(deletedAt).toBeTruthy();
  await page.click('[data-act=toastAct]');
  await expect.poll(deletedAt).toBeNull();
});

test('a check-in opens in its own sheet, asks before deleting, and leads to editing', async ({ page }) => {
  await open(page);
  await enter(page);
  await settle(page, 900);
  // the past day with the most sample check-ins
  const day = await page.evaluate(() => {
    const D = (window as any).__daroon,
      c = new Map<string, number>();
    for (const e of D.DB.entries) if (!e.deletedAt && e.day <= D.todayKey()) c.set(e.day, (c.get(e.day) || 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1])[0];
  });
  test.skip(!day || day[1] < 2, 'no day with two sample entries');
  await page.evaluate((d) => {
    const D = (window as any).__daroon;
    D.S.arch.mode = 'week';
    D.S.arch.sel = d;
    D.S.arch.cursor = d;
    D.go('archive', { push: false });
  }, day[0]);
  await settle(page, 1500);
  // the list only says which check-ins have a note; what it says is read inside
  const notes: string[] = await page.evaluate(
    '__daroon.DB.entries.filter((e) => e.day === __daroon.S.arch.sel && !e.deletedAt && e.note).map((e) => e.note)',
  );
  await expect(page.locator('.wk2-list .ent-has')).toHaveCount(notes.length);
  for (const n of notes) await expect(page.locator('.wk2-list')).not.toContainText(n);
  await page.click('.wk2-list .ent-card >> nth=0', { position: { x: 120, y: 20 } });
  await settle(page, 900);
  expect(await page.evaluate('__daroon.S.sheet')).toBe('entry');
  expect(await page.locator('#layer .ed-title').count()).toBe(1);
  // the first touch only asks, and a touch elsewhere takes it back
  await page.click('#layer .ed-del');
  await expect(page.locator('#layer .ed-del')).toContainText('پاکش کنم؟');
  await page.click('#layer .ed-title');
  await expect(page.locator('#layer .ed-del.arm')).toHaveCount(0);
  await page.click('#layer [data-act=edit]');
  await settle(page, 900);
  expect(await page.evaluate('__daroon.S.view')).toBe('reflect');
  expect(await page.evaluate('__daroon.S.sheet')).toBeNull();
});

test('the email sign-in sheet validates the address before asking the server', async ({ page }) => {
  await open(page);
  await page.click('.login-acts [data-act=loginPassword]');
  await settle(page, 600);
  await page.click('.auth-alt [data-act=loginEmail]');
  await settle(page, 300);
  await page.fill('#loginEmailInput', 'نه-ایمیل');
  await page.click('[data-form=loginEmail] .primary');
  await expect(page.locator('#loginEmailInputMsg')).toHaveText('این ایمیل درست نیست. یه نگاه دیگه بنداز.');
});

test('the account fields answer while they are typed, and nothing typed is lost', async ({ page }) => {
  await open(page);
  await page.click('.login-acts [data-act=loginPassword]');
  await settle(page, 600);
  // signing in: two fields that hold Latin, so they read from the left even while empty
  await expect(page.locator('#loginName')).toHaveCount(0);
  expect(await page.locator('#loginUser').evaluate((el) => getComputedStyle(el).direction)).toBe('ltr');
  await page.click('.auth-more [data-act=loginSignup]');
  await settle(page, 300);
  // a Persian keyboard in the username is noticed at once
  await page.locator('#loginUser').pressSequentially('یحیی');
  await expect(page.locator('#loginUserMsg')).toContainText('حروف انگلیسی');
  // what is typed starts at the left edge
  await page.fill('#loginUser', '');
  await page.locator('#loginUser').pressSequentially('yahya_n');
  await expect(page.locator('#loginUserMsg')).toHaveText('هر چی دوست داری، با حروف انگلیسی');
  const box = await page
    .locator('#loginUser')
    .evaluate((el) => [getComputedStyle(el).direction, getComputedStyle(el).textAlign]);
  expect(box).toEqual(['ltr', 'left']);
  // a short password says how much is missing, under its own field, and the form is not drawn again
  await page.locator('#loginPw').pressSequentially('short');
  await expect(page.locator('#loginPwMsg')).toContainText('۳ تا دیگه');
  await page.click('[data-form=loginPassword] .primary');
  await expect(page.locator('#loginPwMsg')).toContainText('رمز حداقل ۸ حرفه');
  await expect(page.locator('#loginPw')).toHaveValue('short');
  await expect(page.locator('#loginPw')).toHaveAttribute('aria-describedby', 'loginPwMsg');
  // the eye shows and hides the password
  await page.click('[data-act=pwToggle]');
  expect(await page.getAttribute('#loginPw', 'type')).toBe('text');
  // back to signing in keeps the username that was typed
  await page.click('.auth-more [data-act=loginPassword]');
  await expect(page.locator('#loginUser')).toHaveValue('yahya_n');
});

test('making an account asks for two things, then for a name; nothing jumps on the way', async ({ page }) => {
  const account = { id: 'a1', name: '', email: null, username: 'yahya', provider: 'password', since: '2026-12-01' };
  await page.route('**/api/**', (r) => {
    const u = r.request().url();
    if (u.includes('/auth/config')) return r.fulfill({ json: { google: null, email: false, password: true } });
    if (u.includes('/auth/username')) return r.fulfill({ json: { available: true, suggestions: [] } });
    if (u.includes('/auth/signup')) return r.fulfill({ json: { account } });
    if (u.endsWith('/api/me'))
      return r.fulfill({ json: { account: { ...account, name: r.request().postDataJSON().name } } });
    if (u.includes('/stories')) return r.fulfill({ json: { stories: [], writer: false } });
    return r.fulfill({ json: { cursor: 0, changes: [], feedback: [] } });
  });
  await open(page);
  await page.click('.login-acts [data-act=loginPassword]');
  await settle(page, 700);
  await page.click('.auth-more [data-act=loginSignup]');
  await settle(page, 300);
  await expect(page.locator('.authform input')).toHaveCount(2);
  const at = () => page.locator('.authform .primary').evaluate((el) => Math.round(el.getBoundingClientRect().top));
  const before = await at();
  await page.locator('#loginUser').pressSequentially('yahya');
  await expect(page.locator('#loginUserMsg')).toHaveText('خوبه، کسی برش نداشته.');
  await page.locator('#loginPw').pressSequentially('a quiet river 7');
  await expect(page.locator('#loginPwMsg')).toHaveClass(/ok/);
  expect(Math.abs((await at()) - before)).toBeLessThanOrEqual(1);
  await page.click('[data-form=loginPassword] .primary');
  await expect(page.locator('.sheet h2')).toHaveText('دوست داری چی صدات کنم؟');
  await settle(page, 900);
  // the app is already there behind the sheet, and the name field has the focus
  expect(await page.evaluate('__daroon.S.view')).toBe('today');
  await expect(page.locator('#loginName')).toBeFocused();
  await page.fill('#loginName', 'یحیی');
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate('__daroon.DB.account.name')).toBe('یحیی');
  expect(await page.evaluate('__daroon.S.sheet')).toBeNull();
});

test('a forgotten password: a code by email where there is mail, the truth where there is none', async ({ page }) => {
  let mail = true;
  await page.route('**/api/auth/config', (r) => r.fulfill({ json: { google: null, email: mail, password: true } }));
  await page.route('**/api/auth/email/request', (r) => r.fulfill({ status: 204 }));
  await page.route('**/api/auth/password/reset', (r) => r.fulfill({ status: 404, json: { error: 'no_account' } }));
  const forgot = async () => {
    await open(page);
    await page.click('.login-acts [data-act=loginPassword]');
    await settle(page, 700);
    await page.click('[data-act=loginForgot]');
    await settle(page, 300);
  };
  await forgot();
  await page.fill('#loginEmailInput', 'yahya@example.com');
  await page.click('[data-form=loginEmail] .primary');
  await page.fill('#loginCode', '۱۲۳۴۵۶');
  // one field, shown in six equal boxes
  await expect(page.locator('.cells i')).toHaveText(['1', '2', '3', '4', '5', '6']);
  await page.fill('#loginPw', 'short');
  await page.click('[data-form=loginCode] .primary');
  await expect(page.locator('#loginPwMsg')).toContainText('۳ تا دیگه');
  await page.fill('#loginPw', 'a new password');
  await page.click('[data-form=loginCode] .primary');
  await expect(page.locator('#authErr')).toHaveText('با این ایمیل حسابی پیدا نکردم.');
  // nothing typed is lost with the answer
  await expect(page.locator('#loginPw')).toHaveValue('a new password');
  mail = false;
  await forgot();
  await expect(page.locator('.auth-lead')).toContainText('فعلاً نمی‌تونم ایمیل بفرستم');
  await expect(page.locator('.authform')).toHaveCount(0);
});

test('after the first check-in a sheet offers to keep the traces, once', async ({ page }) => {
  await page.route('**/api/auth/config', (r) => r.fulfill({ json: { google: null, email: false, password: true } }));
  await page.route('**/api/auth/username**', (r) =>
    r.fulfill({
      json: r.request().url().endsWith('u=yahya')
        ? { available: false, suggestions: ['yahya78', 'yahya_41'] }
        : { available: true, suggestions: [] },
    }),
  );
  await open(page);
  // the welcome page asks for nothing: one touch and the app is open
  await enter(page);
  await settle(page, 900);
  expect(await page.evaluate('__daroon.S.sheet')).toBeNull();
  await page.click('[data-act=startA]');
  await settle(page, 1300);
  await tap(page, '.word[data-key="دلتنگی"]');
  await page.click('#xbar .primary');
  await settle(page, 1500);
  await page.click('.r-acts [data-act=save]');
  await settle(page, 2800);
  await page.click('[data-act=doneClose]');
  await settle(page, 2200);
  expect(await page.evaluate('__daroon.S.sheet')).toBe('login');
  await expect(page.locator('.sheet h2')).toHaveText('اگه گوشیت عوض شد چی؟');
  // a taken username comes with free ones; one touch takes one
  await page.locator('#loginUser').pressSequentially('yahya');
  await expect(page.locator('#userSug .chip')).toHaveCount(2);
  await page.click('#userSug .chip >> nth=0');
  await expect(page.locator('#loginUser')).toHaveValue('yahya78');
  await expect(page.locator('#loginUserMsg')).toHaveText('خوبه، کسی برش نداشته.');
  // «بعداً» closes it, and it does not come back on its own
  await page.click('.auth-more [data-act=closeSheet]');
  await settle(page, 600);
  expect(await page.evaluate('__daroon.DB.keepAsked')).toBe(true);
  expect(await page.evaluate('__daroon.S.sheet')).toBeNull();
});

test('night is the default, from the first frame, and the browser is told not to darken the page itself', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/?e2e');
  // theme-boot.js has run before anything else: the very first look is night
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
  await expect(page.locator('meta[name=color-scheme]')).toHaveAttribute('content', 'dark light');
  await settle(page, 900);
  expect(await page.evaluate('__daroon.DB.settings.direction')).toBe('night');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)).toBe('rgb(17, 14, 24)');
  // someone who had «like the device» stored from before moves to night once; choosing it again later sticks
  await page.evaluate(() =>
    localStorage.setItem('daroon.v1', JSON.stringify({ entries: [], settings: { direction: 'auto' } })),
  );
  await page.reload();
  await settle(page, 900);
  expect(await page.evaluate('__daroon.DB.settings.direction')).toBe('night');
  await page.evaluate(() =>
    localStorage.setItem(
      'daroon.v1',
      JSON.stringify({ entries: [], settings: { direction: 'auto' }, nightDefault: true }),
    ),
  );
  await page.reload();
  await settle(page, 900);
  expect(await page.evaluate('__daroon.DB.settings.direction')).toBe('auto');
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBeUndefined();
});

test('works offline after the first visit', async ({ page, context }) => {
  await open(page, '/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await settle(page, 1200);
  await context.setOffline(true);
  await page.reload();
  await settle(page, 1200);
  await expect(page.locator('.login-acts')).toBeVisible();
});

test.describe('swiping', () => {
  test.use({ hasTouch: true, isMobile: true });
  test('a sideways swipe moves between the tabs; a short one springs back', async ({ page }) => {
    await open(page);
    await enter(page);
    await settle(page, 1500);
    const cdp = await page.context().newCDPSession(page);
    const view = () => page.evaluate('__daroon.S.view');
    const swipe = async (dx: number, ms = 220) => {
      // in the archive the finger starts on the day's stone: the check-ins under it have a swipe of their own
      const x0 = 195 - dx / 2,
        y = (await view()) === 'archive' ? 360 : 560,
        steps = 8;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
      for (let i = 1; i <= steps; i++) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: x0 + (dx * i) / steps, y: y + i }],
        });
        await page.waitForTimeout(ms / steps);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await settle(page, 900);
    };
    // the archive opens in week view here, so the swipe lands on the day, not on the calendar
    await page.evaluate("__daroon.S.arch.mode = 'week'");
    await swipe(160);
    expect(await view()).toBe('archive');
    await swipe(160);
    expect(await view()).toBe('patterns');
    await swipe(160);
    expect(await view()).toBe('patterns');
    await swipe(-160);
    expect(await view()).toBe('archive');
    await swipe(40, 600);
    expect(await view()).toBe('archive');
    expect(await page.$eval('#views .view:not(.leaving)', (v) => (v as HTMLElement).style.transform)).toBe('');
  });

  test('the stone on the home page gives under the finger, and a mix pulled far enough comes apart', async ({
    page,
  }) => {
    const errors = await open(page);
    await enter(page);
    await settle(page, 1500);
    await page.evaluate("__daroon.engine.setSpec({ items: [{ key: 'آرامش' }, { key: 'نگرانی' }] })");
    await settle(page, 1800);
    const cdp = await page.context().newCDPSession(page);
    const box = (await page.locator('.t-hold').boundingBox())!,
      x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    const finger = (type: 'touchStart' | 'touchMove' | 'touchEnd', dx = 0, dy = 0) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx, y: y + dy }],
      });
    const touch = () => page.evaluate('__daroon.engine.motion.give.frame() ?? null') as Promise<any>;
    const back = () =>
      expect.poll(() => page.evaluate('__daroon.engine.motion.give.moving'), { timeout: 15_000 }).toBe(false);

    await finger('touchStart');
    await expect.poll(async () => (await touch())?.press ?? 0).toBeGreaterThan(0.5);
    for (let i = 1; i <= 8; i++) await finger('touchMove', 20 * i, 2 * i);
    await expect.poll(async () => (await touch())?.sep ?? 0).toBeGreaterThan(0.9);
    // it is the stone that follows, not the page: the tab stays
    await finger('touchEnd');
    await back();
    expect(await page.evaluate('__daroon.S.view')).toBe('today');
    expect(await touch()).toBeNull();

    // nothing but the stone is seen: no box of the phone's own over it, and nothing drawn at the edge of its canvas
    expect(
      await page.$eval('.t-hold', (e) => getComputedStyle(e).getPropertyValue('-webkit-tap-highlight-color')),
    ).toBe('rgba(0, 0, 0, 0)');
    for (const key of ['سردرگمی', 'خوشحالی', 'اشتیاق']) {
      await page.evaluate((k) => (window as any).__daroon.engine.setSpec({ items: [{ key: k }] }), key);
      await settle(page, 1600);
      await finger('touchStart');
      for (let i = 1; i <= 8; i++) await finger('touchMove', 20 * i, 2 * i);
      await settle(page, 300);
      const edge = await page.evaluate(async () => {
        const im = new Image();
        im.src = (window as any).__daroon.snapshot();
        await im.decode();
        const c = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height }),
          x = c.getContext('2d')!;
        x.drawImage(im, 0, 0);
        const sides = [
          [0, 0, im.width, 2],
          [0, im.height - 2, im.width, 2],
          [0, 0, 2, im.height],
          [im.width - 2, 0, 2, im.height],
        ] as const;
        return Math.max(...sides.flatMap(([l, t, w, h]) => [...x.getImageData(l, t, w, h).data]));
      });
      expect(edge, key).toBe(0);
      await finger('touchEnd');
      await back();
    }

    // with calm motion it only dims under the finger
    await page.evaluate("__daroon.DB.settings.motion = 'calm'; document.documentElement.dataset.motion = 'reduced'");
    await finger('touchStart');
    await expect(page.locator('#stage')).toHaveClass(/held/);
    for (let i = 1; i <= 8; i++) await finger('touchMove', 20 * i, 2 * i);
    expect(await touch()).toBeNull();
    await finger('touchEnd');
    await expect(page.locator('#stage')).not.toHaveClass(/held/);

    // a page longer than the screen still scrolls from the stone
    await page.evaluate("__daroon.DB.settings.motion = 'full'; document.documentElement.dataset.motion = 'full'");
    await page.addStyleTag({ content: '.t-copy { padding-bottom: 600px }' });
    await expect(page.locator('html')).toHaveClass(/scrolls/);
    await settle(page, 300);
    await finger('touchStart');
    for (let i = 1; i <= 10; i++) {
      await finger('touchMove', 0, -16 * i);
      await page.waitForTimeout(20);
    }
    await finger('touchEnd');
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(40);
    await back();
    expect(errors).toEqual([]);
  });

  test('on the calendar a sideways swipe changes the month instead of the tab', async ({ page }) => {
    await open(page);
    await enter(page);
    await settle(page, 1200);
    await page.evaluate("__daroon.S.arch.mode = 'month'; __daroon.go('archive', { push: false })");
    await settle(page, 1500);
    const box = (await page.$eval('#calGrid', (g) => {
      const r = g.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })) as { x: number; y: number };
    const cdp = await page.context().newCDPSession(page);
    const month = () => page.evaluate('__daroon.S.arch.cursor.slice(0, 7)');
    const before = await month();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + 80, y: box.y }] });
    for (let i = 1; i <= 8; i++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: box.x + 80 - 20 * i, y: box.y + i }],
      });
      await page.waitForTimeout(25);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await settle(page, 900);
    expect(await page.evaluate('__daroon.S.view')).toBe('archive');
    expect(await month()).not.toBe(before);
  });

  test('an entry swiped to the left shows its actions; delete removes it and the tab stays', async ({ page }) => {
    await open(page);
    await enter(page);
    await settle(page, 1200);
    const id = await page.evaluate('__daroon.DB.entries.find(e => e.demo && e.day === __daroon.todayKey())?.id');
    test.skip(!id, 'no sample entry today');
    await page.evaluate("__daroon.S.arch.mode = 'week'; __daroon.go('archive', { push: false })");
    await settle(page, 1500);
    const card = `.ent[data-id="${id}"] .ent-card`;
    await page.$eval(card, (c) => c.scrollIntoView({ block: 'center' }));
    await settle(page, 400);
    const box = (await page.$eval(card, (c) => {
      const r = c.getBoundingClientRect();
      return { x: r.right - 40, y: r.y + r.height / 2 };
    })) as { x: number; y: number };
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x, y: box.y }] });
    for (let i = 1; i <= 10; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x - 19 * i, y: box.y }] });
      await page.waitForTimeout(25);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await settle(page, 700);
    expect(await page.evaluate('__daroon.S.view')).toBe('archive');
    expect(await page.$eval(`.ent[data-id="${id}"]`, (e) => e.classList.contains('open'))).toBe(true);
    await page.tap(`.ent[data-id="${id}"] .sw-del`);
    await settle(page, 700);
    expect(await page.evaluate(`!!__daroon.DB.entries.find(e => e.id === '${id}').deletedAt`)).toBe(true);
  });
});

test('a painted mix is drawn from its own painting on both grounds, and any other choice is mixed', async ({
  page,
}) => {
  const errors = await open(page);
  await enter(page);
  await settle(page, 900);
  await page.click('[data-act=startA]');
  await settle(page, 1300);
  const arts = () => page.evaluate('__daroon.engine.frame().slots.map((s) => s.art)');
  // while a painting loads nothing new is drawn: the screen keeps the last picture, but the canvas reads as empty
  const drawn = () =>
    page.evaluate(() => {
      const c = document.querySelector('#sculpt') as HTMLCanvasElement;
      const t = document.createElement('canvas');
      t.width = t.height = 32;
      const x = t.getContext('2d')!;
      x.drawImage(c, 0, 0, 32, 32);
      return [...x.getImageData(0, 0, 32, 32).data].filter((v, i) => i % 4 === 3 && v > 60).length;
    });
  await tap(page, '.word[data-key="خشم"]');
  await tap(page, '.word[data-key="غم"]');
  await expect.poll(arts, { timeout: 15_000 }).toEqual(['anger-sadness']);
  // the bar takes the colour of the first feeling, as in a mix of singles
  await expect
    .poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue('--nav-c')))
    .toMatch(/^#[0-9a-f]{6}$/i);
  await expect.poll(drawn, { timeout: 15_000 }).toBeGreaterThan(100);
  await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
  await expect.poll(arts, { timeout: 15_000 }).toEqual(['anger-sadness']);
  await expect.poll(drawn, { timeout: 15_000 }).toBeGreaterThan(100);
  await tap(page, '.word[data-key="ترس"]');
  await expect.poll(arts, { timeout: 15_000 }).toEqual(['sadness', 'fear', 'anger']);
  expect(errors).toEqual([]);
});

test.describe('while the other ground is loading', () => {
  // the page's own requests are held back here, so the service worker must not answer them first
  test.use({ serviceWorkers: 'block' });
  test('the stone stays in sight, even when its canvas is resized on the way', async ({ page }) => {
    let arrive = () => {};
    const day = new Promise<void>((r) => (arrive = r));
    let held = false;
    await page.route('**/*.webp', async (route) => {
      if (held) await day;
      await route.continue();
    });
    await open(page);
    await enter(page);
    await settle(page, 1500);
    // the most of the canvas that was painted in any of eight frames in a row
    const seen = () =>
      page.evaluate(async () => {
        const c = document.querySelector('#sculpt') as HTMLCanvasElement,
          t = document.createElement('canvas');
        t.width = t.height = 32;
        const x = t.getContext('2d', { willReadFrequently: true })!;
        let most = 0;
        for (let i = 0; i < 8; i++) {
          await new Promise(requestAnimationFrame);
          x.clearRect(0, 0, 32, 32);
          x.drawImage(c, 0, 0, 32, 32);
          most = Math.max(most, [...x.getImageData(0, 0, 32, 32).data].filter((v, i) => i % 4 === 3 && v > 60).length);
        }
        return most;
      });
    expect(await seen()).toBeGreaterThan(100);
    held = true;
    await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
    await page.evaluate(() => (document.querySelector<HTMLElement>('.view [data-anchor]')!.style.width = '180px'));
    await page.waitForTimeout(300);
    expect(await seen()).toBeGreaterThan(100);
    arrive();
    await page.waitForTimeout(500);
    expect(await seen()).toBeGreaterThan(100);
  });
});

test('a story opened by day shows its stone, though its night painting still has to load', async ({ page }) => {
  // the page's own requests are watched here, so the service worker must not answer them first
  await page.route('**/*', async (route) => {
    const name = decodeURIComponent(route.request().url());
    if (/\/assets\/.*\.webp/.test(name)) await new Promise((r) => setTimeout(r, 400));
    await route.continue();
  });
  await page.addInitScript(() => {
    if (!localStorage.getItem('daroon.v1'))
      localStorage.setItem(
        'daroon.v1',
        JSON.stringify({
          seeded: true,
          entries: ['2026-01-03', '2026-01-05'].map((day) => ({
            id: day,
            day,
            time: '10:00',
            emotions: [{ key: 'آرامش', parent: 'آرامش' }],
            createdAt: day + 'T10:00:00.000Z',
          })),
          settings: { direction: 'light' },
          nightDefault: true,
          loginDone: true,
        }),
      );
  });
  const errors = await open(page);
  await page.evaluate("__daroon.ACT.weekStory({ dataset: { w: '2026-01-03' } })");
  await settle(page, 500);
  await page.evaluate('__daroon.ACT.storyNext()');
  const art = page.locator('.story .st-page.start .st-art');
  await expect(art).toHaveCount(1);
  await expect.poll(() => art.getAttribute('src'), { timeout: 15_000 }).toMatch(/^data:image\/png/);
  expect(errors).toEqual([]);
});

/** The drawn size of the stone on every frame while something happens. */
const sizes = (page: import('@playwright/test').Page, click: string, ms = 1400) =>
  page.evaluate(
    ([sel, ms]) =>
      new Promise<number[]>((res) => {
        const st = (window as any).__daroon.Stage,
          out: number[] = [st.rect.w * st.k],
          t0 = performance.now();
        document.querySelector<HTMLElement>(sel as string)!.click();
        const f = () => {
          out.push(st.rect.w * st.k);
          if (performance.now() - t0 < +ms) requestAnimationFrame(f);
          else res(out);
        };
        requestAnimationFrame(f);
      }),
    [click, ms] as const,
  );

test('the stone changes size smoothly between the steps, both ways', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await open(page);
  await enter(page);
  await settle(page, 1300);
  await page.click('[data-act=startA]');
  await settle(page, 1300);
  await tap(page, '.word[data-key="غم"]');
  await settle(page, 1200);
  for (const [click, step] of [
    ['#xbar .primary', 'strength'],
    ['[data-act=rNext]', 'where'],
    ['[data-act=rBack]', 'strength'],
    ['[data-act=rBack]', null],
  ] as const) {
    const s = await sizes(page, click),
      whole = Math.abs(s[s.length - 1] - s[0]);
    expect(whole, `${click} changes the size`).toBeGreaterThan(20);
    // it starts from the size it had, and never leaps most of the way in one frame
    expect(Math.abs(s[1] - s[0]), `${click} starts where it was`).toBeLessThan(whole * 0.2);
    for (let i = 1; i < s.length; i++) expect(Math.abs(s[i] - s[i - 1])).toBeLessThan(whole * 0.6);
    if (step) expect(await page.getAttribute('.r-grid', 'data-step')).toBe(step);
    else await expect(page.locator('#field')).toBeVisible();
    await settle(page, 400);
  }
});

for (const at of [
  { name: 'a phone', width: 393, height: 852 },
  { name: 'a tablet upright', width: 820, height: 1180 },
  { name: 'a tablet on its side', width: 1180, height: 820 },
  { name: 'a laptop', width: 1440, height: 900 },
  { name: 'a large monitor', width: 1920, height: 1080 },
])
  test(`going on is the same capsule in the same place, from the first word to the saved screen: ${at.name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: at.width, height: at.height });
    await open(page);
    await enter(page);
    await settle(page, 1300);
    await page.click('[data-act=startA]');
    await settle(page, 1500);
    // one bar at a time: the site's own steps aside for the check-in's
    await expect(page.locator('.brand')).toBeHidden();
    await expect(page.locator('.topnav')).toBeHidden();
    await expect(page.locator('.tb-flow .fh-btn').first()).toBeVisible();
    const capsule = () =>
      page.$$eval('.duo, .duo > *', (l) =>
        // the last one on the page: the saved screen opens over the step it came from
        l.slice(l.findLastIndex((e) => e.matches('.duo'))).map((e) => {
          const r = e.getBoundingClientRect(),
            s = getComputedStyle(e);
          return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height), s.backgroundColor];
        }),
      );
    await tap(page, '.word[data-key="غم"]');
    await settle(page, 1200);
    // away from the capsule, so no piece is lit by the pointer
    await page.mouse.move(5, 400);
    await settle(page, 300);
    const first = await capsule();
    expect(first).toHaveLength(3);
    for (const label of ['بعدی', 'بعدی', 'بگذریم', 'ثبتش کن', 'تا بعد']) {
      await page.$$eval('.duo > .primary', (l) => (l[l.length - 1] as HTMLElement).click());
      await settle(page, label === 'تا بعد' ? 3600 : 1700); // the page's own entrance is over
      await expect(page.locator('.duo > .primary').last()).toHaveText(label);
      // on its side the saved screen has no two halves: its capsule keeps the height and stands in the middle
      const now = await capsule(),
        place = (l: typeof now) =>
          l.map(([x, ...rest]) => (label === 'تا بعد' && at.width > at.height ? rest : [x, ...rest]));
      // where there is one way on, its lit piece fills the capsule
      const both = now.length === 3;
      expect(both, label).toBe(label === 'بعدی' || label === 'بگذریم');
      expect(place(both ? now : now.slice(0, 1)), label).toEqual(place(both ? first : first.slice(0, 1)));
    }
  });

test('no stone reaches out of its own space, whatever its shape', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await open(page);
  await enter(page);
  await settle(page, 1300);
  await page.click('[data-act=startA]');
  await settle(page, 1300);
  const words = await page.$$eval('.word[data-key]', (l) => l.map((e) => (e as HTMLElement).dataset.key!));
  expect(words).toHaveLength(12);
  for (const k of words) {
    const past = await page.evaluate(async (k) => {
      const d = (window as any).__daroon,
        c = document.querySelector<HTMLCanvasElement>('#sculpt')!;
      d.engine.setSpec({ items: [{ key: k }] });
      // the shape is measured once it has fully become this feeling
      const t0 = performance.now();
      await new Promise((r) => setTimeout(r, 200));
      while (d.engine.motion.morphing && performance.now() - t0 < 6000) await new Promise((r) => setTimeout(r, 60));
      if (d.engine.motion.morphing) return 999;
      await new Promise((r) => setTimeout(r, 200));
      // the picture is read right after it is drawn: how far its solid part reaches, as a share of the anchor's box
      const t = document.createElement('canvas');
      t.width = t.height = 120;
      const g = t.getContext('2d', { willReadFrequently: true })!;
      const url = d.snapshot(),
        im = new Image();
      im.src = url;
      await im.decode();
      g.drawImage(im, 0, 0, 120, 120);
      const px = g.getImageData(0, 0, 120, 120).data;
      const a = document.querySelector('#views .view:not(.leaving) [data-anchor]')!.getBoundingClientRect(),
        b = c.getBoundingClientRect();
      let out = 0;
      for (let y = 0; y < 120; y++)
        for (let x = 0; x < 120; x++) {
          if (px[(y * 120 + x) * 4 + 3] < 150) continue;
          const X = b.left + ((x + 0.5) / 120) * b.width,
            Y = b.top + ((y + 0.5) / 120) * b.height;
          out = Math.max(out, a.left - X, X - a.right, a.top - Y, Y - a.bottom);
        }
      return out;
    }, k);
    expect(past, k).toBeLessThanOrEqual(0);
  }
});

test('each feeling has its own strength: its row follows the finger and rests on an anchor', async ({ page }) => {
  await open(page);
  await enter(page);
  await settle(page, 900);
  await page.click('[data-act=startA]');
  await settle(page, 1300);
  for (const k of ['امید', 'نگرانی']) await tap(page, `.word[data-key="${k}"]`);
  await page.click('#xbar .primary');
  await settle(page, 1500);
  const rows = page.locator('.s-row'),
    levels = () => page.evaluate('__daroon.S.draft.items.map(i => i.level ?? 3)');
  await expect(rows).toHaveCount(2);
  // the middle of the grip, against the anchors
  const off = (i: number) =>
    rows.nth(i).evaluate((el) => {
      const mid = (r: DOMRect) => r.left + r.width / 2,
        grip = el.querySelector('.s-fill')!.getBoundingClientRect().left + 16.5;
      return Math.min(
        ...Array.from(el.querySelectorAll('.s-dots i')).map((d) => Math.abs(mid(d.getBoundingClientRect()) - grip)),
      );
    });
  expect(await off(0)).toBeLessThan(1);
  const dots = await rows
    .nth(0)
    .locator('.s-dots i')
    .evaluateAll((l) => l.map((d) => d.getBoundingClientRect().left + 3));
  const box = (await rows.nth(0).boundingBox())!,
    y = box.y + box.height / 2,
    step = dots[0] - dots[1];
  // a third of the way past the next anchor: held between the two, then home
  await page.mouse.move(box.x + box.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - step * 1.35, y, { steps: 8 });
  await expect(rows.nth(0)).toHaveClass(/held/);
  expect(await off(0)).toBeGreaterThan(1);
  await page.waitForTimeout(90);
  await page.mouse.up();
  await expect(rows.nth(0)).not.toHaveClass(/held/);
  await expect.poll(() => off(0)).toBeLessThan(1);
  expect(await levels()).toEqual([4, 3]);
  // a tap goes to the anchor under it, the arrows step, and the other row is left alone
  const second = (await rows.nth(1).boundingBox())!;
  await page.mouse.click(dots[1], second.y + second.height / 2);
  await expect.poll(levels).toEqual([4, 2]);
  await rows.nth(1).press('ArrowRight');
  await expect.poll(levels).toEqual([4, 1]);
  await expect(rows.nth(1)).toHaveAttribute('aria-valuetext', 'یه ذره');
  expect(await page.evaluate(() => String(getSelection()))).toBe('');
  // both are still there after a step forward and back
  await page.click('[data-act=rNext]');
  await settle(page, 700);
  await page.click('[data-act=rBack]');
  await settle(page, 700);
  await expect(rows.nth(0)).toHaveAttribute('aria-valuenow', '4');
  expect(await off(1)).toBeLessThan(1);
});

test('a word of one’s own: the field folds back if left empty', async ({ page }) => {
  await open(page);
  await enter(page);
  await settle(page, 900);
  await page.click('[data-act=startA]');
  await settle(page, 1300);
  await page.click('[data-act=openCustom]');
  await expect(page.locator('#customInput')).toBeFocused();
  await page.locator('.x-intro h1').click();
  await expect(page.locator('#customInput')).toHaveCount(0);
  await page.click('[data-act=openCustom]');
  await page.fill('#customInput', 'بی‌قرار');
  await page.click('.custom .addbtn');
  await expect(page.locator('#tray .word')).toHaveText('بی‌قرار');
});

test('the welcome page leaves from where it is: the stone starts its flight without a hop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await page.click('[data-act=loginStart]');
  await page.waitForSelector('#callMe');
  await page.waitForTimeout(400);
  const hop = await page.evaluate(
    () =>
      new Promise<number>((res) => {
        const st = (window as any).__daroon.Stage,
          mid = () => st.rect.y + st.rect.h / 2,
          from = mid(),
          t0 = performance.now();
        let most = 0;
        document.querySelector<HTMLElement>('[data-act=loginSkip]')!.click();
        const f = () => {
          // the first tenth of a second: the flight has hardly begun
          if (performance.now() - t0 > 100) return res(most);
          most = Math.max(most, Math.abs(mid() - from));
          requestAnimationFrame(f);
        };
        requestAnimationFrame(f);
      }),
  );
  expect(hop).toBeLessThan(12);
});

test('on Friday the week’s story waits on the home page; it is read, answered and put on the shelf', async ({
  page,
}) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.clock.setFixedTime(new Date('2026-12-25T18:00:00'));
  await page.addInitScript(() => {
    const en = (day: string, time: string, words: string[], more = {}) => ({
      id: day,
      day,
      time,
      emotions: words.map((key) => ({ key, parent: key })),
      note: '',
      createdAt: `${day}T${time}:00.000Z`,
      ...more,
    });
    if (!localStorage.getItem('daroon.v1'))
      localStorage.setItem(
        'daroon.v1',
        JSON.stringify({
          seeded: true,
          loginDone: true,
          keepAsked: true,
          nightDefault: true,
          settings: { direction: 'night' },
          entries: [
            en('2026-12-19', '10:00', ['نگرانی'], { scenes: ['work'] }),
            en('2026-12-22', '23:10', ['غم'], { note: 'دلم می‌خواست یکی فقط گوش بده.' }),
            en('2026-12-23', '20:00', ['امید'], { scenes: ['friends'] }),
            en('2026-12-25', '09:00', ['آرامش']),
          ],
        }),
      );
  });
  const sent: string[] = [];
  page.on('request', (r) => sent.push(r.postData() ?? ''));
  const errors = await open(page);
  await expect(page.locator('.wk-story')).toContainText('از نگرانی تا آرامش');
  await page.click('.wk-story');
  await settle(page, 700);
  await expect(page.locator('.st-day:not(.none)')).toHaveCount(4);
  // a tap on the left, a swipe to the right and the arrow key each turn exactly one page
  await page.mouse.click(60, 500);
  await expect(page.locator('.st-page.start')).toBeVisible();
  await expect(page.locator('.st-rail .on')).toHaveCount(2);
  await settle(page, 400);
  await page.mouse.move(100, 500);
  await page.mouse.down();
  await page.mouse.move(260, 505, { steps: 5 });
  await page.mouse.up();
  await expect(page.locator('.st-page.moment .st-say')).toHaveText('«دلم می‌خواست یکی فقط گوش بده»');
  await settle(page, 500);
  await expect(page.locator('.st-page.moment')).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.st-page.turn')).toContainText('بعد، چهارشنبه شد.');
  await settle(page, 400);
  await page.keyboard.press('ArrowLeft');
  await settle(page, 400);
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.st-ask')).toHaveText('چهارشنبه چی فرق داشت؟');
  await settle(page, 400);
  await page.fill('#stLine', 'حرف زدن با دوستام');
  await page.click('[data-act=storyKeep]');
  await settle(page, 700);
  // read: the home page has its week back, the shelf keeps the story, and the line is still there
  await expect(page.locator('.wk-story')).toHaveCount(0);
  await expect(page.locator('.week .wk-day')).toHaveCount(7);
  await page.click('.bottomnav [data-go=patterns]');
  await settle(page, 900);
  await page.click('[data-act=shelf]');
  await settle(page, 600);
  await page.click('.book');
  await settle(page, 600);
  for (let i = 0; i < 5; i++) {
    await page.evaluate('__daroon.ACT.storyNext()');
    await settle(page, 260);
  }
  await expect(page.locator('#stLine')).toHaveValue('حرف زدن با دوستام');
  expect(sent.join('')).not.toContain('حرف زدن');
  expect(errors).toEqual([]);
});

test('a month is a few tiles, and the months before it are one tap away', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await enter(page);
  await settle(page, 900);
  await page.click('.bottomnav [data-go=patterns]');
  await settle(page, 900);
  const title = page.locator('#tlTitle'),
    first = await title.textContent();
  expect(first).toMatch(/ِ تو$/);
  await expect(page.locator('#tiles .tile.big')).toHaveCount(1);
  await page.click('[data-act=tm][data-d="1"]');
  await expect(title).not.toHaveText(first!);
  // a pattern is counted over every check-in, so it stays with the latest month
  await expect(page.locator('#tiles [data-act=pattern]')).toHaveCount(0);
  await page.click('[data-act=tm][data-d="-1"]');
  await expect(title).toHaveText(first!);
  // with two written days there is nothing to tell yet, only how far along it is
  await page.evaluate(() => {
    const D = (window as any).__daroon,
      day = D.todayKey();
    D.DB.entries = D.DB.entries
      .slice(0, 1)
      .map((e: any) => ({ ...e, day, emotions: [{ key: 'امید', parent: 'امید' }] }));
    delete D.S.pat.month;
    D.go('today', { push: false });
    D.go('patterns', { push: false });
  });
  await settle(page, 900);
  await expect(page.locator('#tiles .tile')).toHaveCount(1);
  await expect(page.locator('#tiles .dots .on')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('leaving while the stone is still flying does not leave the next page’s stones blank', async ({ page }) => {
  await open(page);
  await enter(page);
  await settle(page, 900);
  // watched from before the tap: on a slow machine the flight can be over by the time the tap returns
  await Promise.all([page.waitForFunction('__daroon.Stage.settled === false'), page.click('[data-act=startA]')]);
  await page.evaluate("__daroon.go('patterns', { push: false })");
  const blank = () => page.$$eval('#tiles img', (l) => l.filter((i) => i.getAttribute('src')!.length < 200).length);
  await expect(page.locator('#tiles img').first()).toBeAttached();
  await expect.poll(blank).toBe(0);
});

test('about is four cards to leaf through, with the research behind the last; every count waits in one sheet', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await enter(page);
  await settle(page, 900);
  await page.click('#avatarBtn');
  await settle(page, 600);
  await page.click('[data-act=aboutPage]');
  await settle(page, 600);
  // the card in the middle of the track, and the dot that says so
  const card = () =>
    page.evaluate(() => {
      const t = document.querySelector('.ab-track')!.getBoundingClientRect(),
        x = (e: Element) => Math.abs(e.getBoundingClientRect().left - t.left) < 2;
      return [
        Array.from(document.querySelectorAll('.ab-card')).findIndex(x),
        Array.from(document.querySelectorAll('.ab-dots i')).findIndex((d) => d.classList.contains('now')),
      ];
    });
  expect(await card()).toEqual([0, 0]);
  for (const i of [1, 2, 3]) {
    await page.click('.ab-foot .primary');
    await expect.poll(card).toEqual([i, i]);
  }
  await expect(page.locator('.ab-foot .primary')).toHaveText('تمام');
  await page.click('[data-act=researchPage]');
  await expect(page.locator('#layer .rs')).toHaveCount(2);
  await expect(page.locator('#layer')).toContainText('Russell, 1980');
  await page.click('#layer .back');
  await expect.poll(card).toEqual([3, 3]);
  await page.click('.ab-foot .quiet');
  await expect.poll(card).toEqual([2, 2]);
  await page.keyboard.press('Escape');
  await expect(page.locator('#layer .sheet')).toHaveCount(0);

  await page.click('.bottomnav [data-go=patterns]');
  await settle(page, 1200);
  // one pattern at a time, and the whole page without scrolling
  await expect(page.locator('.tile[data-act=pattern]')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
  await page.click('[data-act=counts]');
  await settle(page, 600);
  const days = () => page.locator('#layer .p-stat b').first().textContent();
  const ninety = await days();
  await page.click('#layer [data-act=range][data-r="0"]');
  await expect.poll(days).not.toBe(ninety);
  await expect(page.locator('#layer .sheet')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('on a computer a check-in opens beside the calendar, which stays in use', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await enter(page);
  await settle(page, 900);
  // the past day with the most sample check-ins, in the month's view
  const day = await page.evaluate(() => {
    const D = (window as any).__daroon,
      c = new Map<string, number>();
    for (const e of D.DB.entries) if (!e.deletedAt && e.day <= D.todayKey()) c.set(e.day, (c.get(e.day) || 0) + 1);
    const d = [...c.entries()].sort((a, b) => b[1] - a[1])[0][0];
    Object.assign(D.S.arch, { mode: 'month', sel: d, cursor: d });
    D.go('archive', { push: false });
    return d;
  });
  await settle(page, 1500);
  const box = (sel: string) =>
    page.$eval(sel, (e) => {
      const r = e.getBoundingClientRect();
      return [r.x, r.y, r.width, r.height].map(Math.round);
    });
  const panel = await box('#archDetail');
  await page.click('#archDetail .ent-card >> nth=0', { position: { x: 120, y: 20 } });
  await settle(page, 900);
  // it lies exactly over the day's panel, and the calendar is not covered
  expect(await box('#layer .sheet.beside')).toEqual(panel);
  await expect(page.locator('#layer .scrim')).toBeHidden();
  // a click on another day puts it away and chooses that day
  const other = await page.$$eval(
    '#calGrid [data-day]',
    (l, d) => (l.find((x) => (x as HTMLElement).dataset.day !== d) as HTMLElement).dataset.day,
    day,
  );
  await page.click(`#calGrid [data-day="${other}"]`);
  await settle(page, 700);
  expect(await page.evaluate('[__daroon.S.sheet, __daroon.S.arch.sel]')).toEqual([null, other]);
  await expect(page.locator('#layer .sheet')).toHaveCount(0);
  // a sheet opened from the top bar takes its place, and stays
  await page.click(`#calGrid [data-day="${day}"]`);
  await settle(page, 500);
  await page.click('#archDetail .ent-card >> nth=0', { position: { x: 120, y: 20 } });
  await settle(page, 700);
  await page.click('.topbar [data-act=openSettings]');
  await settle(page, 700);
  await expect(page.locator('#layer .sheet:not(.beside) .set')).toBeVisible();
});

test('a check-in can be made from the keyboard: Enter goes on, Esc goes back, a number answers', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await enter(page);
  await settle(page, 1300);
  const at = () => page.evaluate('[__daroon.S.view, __daroon.S.draft.step]');
  const key = async (k: string, ms = 1500) => {
    await page.keyboard.press(k);
    await settle(page, ms);
  };
  await page.click('[data-act=startB]');
  await settle(page, 1500);
  await key('1');
  expect(await page.evaluate('__daroon.S.guide.step')).toBe('q2');
  // a Persian keyboard writes its own digits
  await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: '۱', bubbles: true })));
  await settle(page, 1500);
  expect(await page.evaluate('__daroon.S.guide.step')).toBe('sug');
  await key('Enter'); // nothing chosen yet: nowhere to go
  expect((await at())[0]).toBe('guide');
  await key('2', 600);
  expect(await page.locator('.sug[aria-pressed=true]').count()).toBe(1);
  await key('Enter');
  expect(await at()).toEqual(['reflect', 0]);
  await key('Enter');
  expect(await at()).toEqual(['reflect', 1]);
  await key('Escape');
  expect(await at()).toEqual(['reflect', 0]);
  // two presses in a row are one step, also when a busy device gets round to the second one late
  await page.evaluate(async () => {
    const press = () => new KeyboardEvent('keydown', { key: 'Enter', bubbles: true });
    const [first, second] = [press(), press()];
    document.dispatchEvent(first);
    await new Promise((r) => setTimeout(r, 600));
    document.dispatchEvent(second);
  });
  await settle(page, 1500);
  expect(await at()).toEqual(['reflect', 1]);
  // a button reached with Tab keeps its own Enter
  const chip = page.locator('.r-chips .chip').first();
  for (let i = 0; i < 12 && !(await chip.evaluate((e) => e === document.activeElement)); i++)
    await page.keyboard.press('Tab');
  await key('Enter', 600);
  expect(await at()).toEqual(['reflect', 1]);
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.click(5, 450);
  await key('Enter');
  await key('Enter');
  // the note keeps Enter for a new line, numbers for its text, and Esc only leaves the field
  await page.fill('#noteInput', 'یک');
  await key('Enter', 300);
  await key('1', 300);
  expect(await page.inputValue('#noteInput')).toBe('یک\n1');
  await key('Escape', 300);
  expect(await at()).toEqual(['reflect', 3]);
  // «پاک شه؟» is answered first: Esc takes it back, and nothing is lost
  await page.click('.tb-flow .r-close');
  await expect(page.locator('.r-close.armed')).toHaveCount(1);
  await key('Escape', 500);
  await expect(page.locator('.r-close.armed')).toHaveCount(0);
  expect(await at()).toEqual(['reflect', 3]);
  await key('Enter', 3600);
  await expect(page.locator('.done')).toBeVisible();
  await key('Enter', 1200);
  await expect(page.locator('.done')).toHaveCount(0);
});

test.describe('a large tablet on its side', () => {
  test.use({ viewport: { width: 1366, height: 1024 }, hasTouch: true, isMobile: true });
  test('keeps the tablet’s layout: the computer’s is for a pointer that can hover', async ({ page }) => {
    await open(page);
    expect(await page.$eval('.login', (e) => getComputedStyle(e).gridTemplateColumns.split(' ').length)).toBe(1);
  });
});

test('the welcome asks what to be called: any name will do, it can wait, and it stays on the device', async ({
  page,
}) => {
  const sent: string[] = [];
  page.on('request', (r) => r.method() !== 'GET' && sent.push(r.postData() ?? ''));
  await open(page);
  const stone = () => page.locator('.login-stage').boundingBox();
  // where it rests, once its entrance is over (on a slow start that takes longer than `open` waits)
  await page.$eval('.login-stage', (el) => Promise.all(el.getAnimations().map((x) => x.finished)));
  const before = await stone();
  await page.click('[data-act=loginStart]');
  await expect(page.locator('.login h1')).toHaveText('دوست داری چی صدات کنم؟');
  await expect(page.locator('#callMe')).toBeFocused();
  await page.waitForTimeout(400);
  expect(Math.abs((await stone())!.y - before!.y)).toBeLessThan(1);
  const ok = page.locator('[data-act=callMe]');
  await expect(ok).toBeDisabled();
  await page.fill('#callMe', '  ');
  await expect(ok).toBeDisabled();
  await page.fill('#callMe', 'ماهی');
  await expect(ok).toBeEnabled();
  await page.press('#callMe', 'Enter');
  await expect(page.locator('#views .view:not(.leaving) h1')).toContainText('ماهی');

  // the day is told back to them as a sentence, by name
  await tap(page, '[data-act=startA]');
  await tap(page, '.word[data-key="آرامش"]');
  await tap(page, '.word[data-key="نگرانی"]');
  await tap(page, '[data-act=toReflect]');
  await expect(page.locator('.r-q')).toHaveText('هر کدوم چقدر بود؟');
  await tap(page, '[data-act=save]');
  await expect(page.locator('.done-t')).toHaveText('خوب شد گفتی.');
  await expect(page.locator('p.done-k')).toHaveText('امروز هم آروم بودی، هم نگران.');
  // with a server, a sheet offers an account a moment later; it is not what this is about
  await page.evaluate('__daroon.DB.keepAsked = true');
  await page.click('[data-act=doneClose]');
  await expect(page.locator('.t-said')).toHaveText('ماهی، امروز هم آروم بودی، هم نگران.');
  await expect(page.locator('.t-ask')).toHaveText('الان چطوری؟');

  // and it can be changed without an account
  await page.click('#avatarBtn');
  await page.click('[data-act=editName]');
  await page.fill('#loginName', 'ماه');
  await page.press('#loginName', 'Enter');
  await expect(page.locator('.t-said')).toContainText('ماه، امروز');
  expect(sent.join('')).not.toContain('ماه');
  await page.reload();
  await expect(page.locator('.t-said')).toContainText('ماه، امروز');
});

test("the phone's back undoes one thing at a time, and leaves only from home", async ({ page }) => {
  await open(page);
  const view = () => page.evaluate('__daroon.S.view + (__daroon.S.view === "reflect" ? __daroon.S.draft.step : "")');
  const deep = () => page.evaluate('history.state?.depth ?? 0');
  /* the system's back; then the browser's own history is as deep as the app again */
  const back = async (to: unknown, depth: number) => {
    await page.evaluate(() => history.back());
    await expect.poll(view).toBe(to);
    await expect.poll(deep).toBe(depth);
  };
  const entries = await page.evaluate('history.length');

  await page.click('[data-act=loginStart]');
  await page.waitForSelector('#callMe');
  await expect.poll(deep).toBe(1);
  await back('login', 0);
  await expect(page.locator('.login h1')).toHaveText('حالت چه شکلیه؟');
  await page.waitForTimeout(400);
  await enter(page);
  await expect.poll(deep).toBe(0);

  // a check-in goes back question by question, and keeps what was said
  await tap(page, '[data-act=startB]');
  await tap(page, '.stone[data-id=thoughts]');
  await expect(page.locator('.stone[data-id=future]')).toBeVisible();
  await expect.poll(deep).toBe(2);
  await back('guide', 1);
  await expect(page.locator('.stone[data-id=thoughts]')).toBeVisible();
  await back('today', 0);
  await tap(page, '[data-act=startA]');
  await tap(page, '.word[data-key="امید"]');
  await tap(page, '[data-act=toReflect]');
  await tap(page, '[data-act=rNext]');
  await expect(page.locator('.r-grid')).toHaveAttribute('data-step', 'where');
  await expect.poll(deep).toBe(3);
  await back('reflect0', 2);
  await back('explore', 1);
  expect(await page.evaluate('__daroon.S.draft.items.length')).toBe(1);

  // the saved screen closes onto home
  await tap(page, '[data-act=toReflect]');
  await tap(page, '[data-act=save]');
  await expect(page.locator('.done-t')).toBeVisible();
  await expect.poll(deep).toBe(1);
  await back('today', 0);
  await expect(page.locator('.done')).toHaveCount(0);

  // a page within a sheet, the sheet, the tab
  await page.click('.bottomnav [data-go=patterns]');
  await settle(page, 700);
  await page.click('#avatarBtn');
  await page.click('[data-act=aboutPage]');
  await expect.poll(deep).toBe(3);
  await back('patterns', 2);
  await expect(page.locator('[data-act=aboutPage]')).toBeVisible();
  await back('patterns', 1);
  await expect(page.locator('.sheet')).toHaveCount(0);
  // closed by its own button, the history follows
  await page.click('#avatarBtn');
  await expect.poll(deep).toBe(2);
  await page.click('.sheet [data-act=closeSheet]');
  await expect.poll(deep).toBe(1);
  // a tab is one step from home, whichever way it was reached
  await page.click('.bottomnav [data-go=archive]');
  await expect.poll(view).toBe('archive');
  await expect.poll(deep).toBe(1);
  await back('today', 0);

  // the story
  await tap(page, '.wk-story, [data-act=openStory]');
  await expect(page.locator('.story')).toBeVisible();
  await back('today', 0);
  await expect(page.locator('.story')).toHaveCount(0);
  // nothing of ours is left between home and where the person came from
  expect(await page.evaluate('history.state')).toBeNull();
  expect((await page.evaluate('history.length')) as number).toBeLessThanOrEqual((entries as number) + 3);
});

test('on a phone that is slow to go back, closing something takes one step, not two', async ({ page }) => {
  await page.addInitScript(() => {
    const go = history.go.bind(history);
    history.go = (n) => void setTimeout(() => go(n), 1500);
  });
  await open(page);
  const now = () =>
    page
      .evaluate('[__daroon.S.view, __daroon.S.sheet, history.state?.depth ?? 0].join(" ")')
      .catch(() => 'left the app');
  await enter(page);
  await page.waitForTimeout(3400);
  expect(await now()).toBe('today  0');
  await page.click('.bottomnav [data-go=patterns]');
  await settle(page, 700);
  await page.click('#avatarBtn');
  await expect.poll(now).toBe('patterns settings 2');
  await page.click('.sheet [data-act=closeSheet]');
  // opened again while the browser is still on its way
  await page.waitForTimeout(500);
  await page.click('#avatarBtn');
  await page.waitForTimeout(2200);
  expect(await now()).toBe('patterns settings 2');
  await page.evaluate(() => history.back());
  await expect.poll(now).toBe('patterns  1');
});

test('the light behind the stone comes and changes slowly, without a jump', async ({ page }) => {
  await open(page);
  await enter(page);
  await settle(page, 1300);
  await tap(page, '[data-act=startA]');
  await settle(page, 1500);
  /* every light and how bright it is, frame by frame; the next word is touched while the last light is still coming */
  const seen = await page.evaluate(async () => {
    const word = (k: string) =>
      document.querySelector<HTMLElement>(`.view:not(.leaving) .word[data-key="${k}"]`)!.click();
    const out: [number, number[]][] = [],
      lights: Element[] = [],
      next = ['آرامش', 'خشم', 'خشم'],
      t0 = performance.now();
    while (performance.now() - t0 < 30000) {
      for (const el of document.querySelectorAll('.aura-in')) if (!lights.includes(el)) lights.push(el);
      const bright = lights.map((el) => (el.isConnected ? +getComputedStyle(el).opacity : 0));
      out.push([document.timeline.currentTime as number, bright]);
      const touched = 3 - next.length;
      if (touched === lights.length && (!touched || bright[touched - 1] > 0.3)) {
        if (next.length) word(next.shift()!);
        else if (bright[2] === 1) break;
      }
      await new Promise(requestAnimationFrame);
    }
    return out;
  });
  const last = seen.at(-1)![1];
  expect(last.map((x) => +x.toFixed(3))).toEqual([0, 0, 1]);
  for (let i = 1; i < seen.length; i++) {
    const [t0, a] = seen[i - 1],
      [t1, b] = seen[i];
    last.forEach((_, k) =>
      expect(Math.abs((b[k] ?? 0) - (a[k] ?? 0)), `light ${k} at ${i}`).toBeLessThan(0.02 + (t1 - t0) / 900),
    );
  }
});
