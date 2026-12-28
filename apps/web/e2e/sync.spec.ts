import { expect, test, type Page } from '@playwright/test';
import { open, settle } from './helpers';

/** Signs up (with a Persian display name) or signs in with a username and password, from the welcome page. */
async function enter(page: Page, user: string, password: string, name = '') {
  await page.click('.login-acts [data-act=loginPassword]');
  await settle(page, 600);
  if (name) {
    await page.click('.auth-more [data-act=loginSignup]');
    await settle(page, 300);
  }
  await page.fill('#loginUser', user);
  await page.fill('#loginPw', password);
  await page.click('[data-form=loginPassword] .primary');
  // a new account is asked for a name once it is made
  if (name) {
    await page.fill('#loginName', name);
    await page.click('[data-form=loginName] .primary');
    await expect(page.locator('#layer .sheet')).toHaveCount(0);
  }
  await expect.poll(() => page.evaluate('__daroon.DB.account?.username ?? null'), { timeout: 15_000 }).toBe(user);
  await expect.poll(() => page.evaluate('__daroon.S.view')).toBe('today');
}

test('an entry travels between two devices without its note, and so does its deletion', async ({ browser }) => {
  const user = `e2e_${Date.now().toString(36)}`,
    password = 'a quiet river 7';
  const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const tablet = await (await browser.newContext({ viewport: { width: 1024, height: 768 } })).newPage();

  await open(phone);
  await enter(phone, user, password, 'سارا');
  await phone.click('[data-act=startA]');
  await settle(phone, 1300);
  await phone.click('.word[data-key="امید"]');
  await phone.click('#xbar .primary');
  await settle(phone, 1400);
  await phone.locator('.s-row').press('Home');
  await phone.click('[data-act=rNext]');
  await settle(phone, 700);
  await phone.click('[data-act=rNext]');
  await settle(phone, 700);
  await phone.click('[data-act=rAnswer][data-a=some]');
  await settle(phone, 900);
  await phone.fill('#noteInput', 'فقط برای همین گوشی');
  await phone.click('.r-acts .primary');
  await expect
    .poll(() => phone.evaluate('__daroon.DB.entries.filter(e => !e.demo && e.syncedAt === e.updatedAt).length'), {
      timeout: 15_000,
    })
    .toBe(1);

  await open(tablet);
  await enter(tablet, user, password);
  await expect
    .poll(() => tablet.evaluate('__daroon.DB.entries.filter(e => !e.demo && !e.deletedAt).length'), { timeout: 15_000 })
    .toBe(1);
  const got: any = await tablet.evaluate('__daroon.DB.entries.find(e => !e.demo)');
  expect(got.emotions[0].key).toBe('امید');
  expect(got.note).toBe('');
  // strength and the small question travel with the entry; the note does not
  expect([got.intensity, got.level, got.emotions[0].level]).toEqual([1, 1, 1]);
  expect(got.meaning).toEqual({ q: 'control', a: 'some' });
  expect(await tablet.evaluate('__daroon.DB.account.name')).toBe('سارا');

  await tablet.evaluate("__daroon.go('archive')");
  await settle(tablet, 1400);
  await tablet.click(`[data-act=entMore][data-id="${got.id}"]`);
  await tablet.click(`[data-act=askDel][data-id="${got.id}"]`);
  await tablet.click(`.ent-tools [data-act=delYes][data-id="${got.id}"]`);
  await settle(tablet, 2500);
  await phone.evaluate("document.dispatchEvent(new Event('visibilitychange'))");
  await expect
    .poll(() => phone.evaluate(`!!__daroon.DB.entries.find(e => e.id === '${got.id}').deletedAt`), { timeout: 15_000 })
    .toBe(true);
});
