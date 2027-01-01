import { fa, todayKey } from '@daroon/shared';
import { $, $$, esc } from '../core/util';
import { ApiError, api } from '../net/api';
import { isDark } from '../sculpture/engine';
import { resetSync, syncNow } from './sync';
import { calledName } from './name';
import { S } from '../state/app';
import { DB, persist, reindex, visible } from '../state/store';
import { IC } from '../ui/icons';
import { renderView } from '../ui/render';
import { closeSheet, openSheet } from '../ui/sheets';
import { toast } from '../ui/toast';

/* account */
/** What someone is called: the name they chose, or their username until they do. */
export const accountName = (): string => calledName() || DB.account?.username || DB.account?.email?.split('@')[0] || '';
export function initials(n) {
  n = (n || '').trim();
  return n ? n[0] : '';
}
export function avatarHTML(size = 34) {
  const inner = accountName()
    ? `<span class="av-l">${esc(initials(accountName()))}</span>`
    : '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="9" r="3.6"/><path d="M5.5 19.5c1.3-3.3 3.8-5 6.5-5s5.2 1.7 6.5 5"/></svg>';
  return `<span class="avatar" style="width:${size}px;height:${size}px">${inner}</span>`;
}
export function refreshAvatar() {
  const b = $('#avatarBtn');
  if (b) {
    b.innerHTML = avatarHTML();
    b.setAttribute('aria-label', DB.account ? `حساب ${accountName()} و تنظیمات` : 'حساب و تنظیمات');
  }
}
/* ═════════════════════════ sign-in ═════════════════════════
   Nobody has to make an account to start: the welcome page goes straight into the app, and after the first
   check-in a sheet offers to keep the traces («اگه گوشیت عوض شد چی؟»). An account is a username (Latin) and a password; nothing to
   wait for, no mail server needed. What to be called was asked on the way in (views/login.ts), or is asked after
   the account is made; any name will do, and it can be skipped. A six-digit
   code by email is offered where the server can send one, and Google where it has a client id. A forgotten password is
   replaced with a code to an address the person added to the account themselves.
   Sheet steps: password (sign up / sign in) → name · email → code (to sign in, to reset, or to add the address) · google.
   Every field has a line of its own underneath for what it has to say, so nothing moves when it speaks. */
export const authCfg = { google: null as string | null, email: true, known: false, online: false };
export async function loadAuthConfig() {
  try {
    const c = await api.authConfig();
    authCfg.google = c.google;
    authCfg.email = c.email !== false;
    authCfg.online = true;
  } catch (e) {
    authCfg.google = null;
  }
  authCfg.known = true;
  showAltWays();
}
function showAltWays() {
  $$('[data-act="loginGoogle"]').forEach((b) => {
    b.hidden = !authCfg.google;
  });
  $$('[data-act="loginEmail"]').forEach((b) => {
    b.hidden = !authCfg.email;
  });
  $$('.auth-alt').forEach((p) => {
    p.hidden = !authCfg.google && !authCfg.email;
  });
}
/** The way in on the account page; the other ways to sign in are behind «حساب دارم». */
export function authButtonsHTML() {
  return `<button class="primary auth-main" data-act="loginSignup">ساختن حساب</button>
    <button class="quiet" data-act="loginPassword">حساب دارم</button>`;
}
function altWaysHTML() {
  return `<p class="auth-alt"${authCfg.google || authCfg.email ? '' : ' hidden'}>
    <button class="outline" data-act="loginEmail"${authCfg.email ? '' : ' hidden'}>کد ایمیلی</button>
    <button class="outline" data-act="loginGoogle"${authCfg.google ? '' : ' hidden'}>Google</button></p>`;
}
type Step = 'password' | 'name' | 'email' | 'code' | 'google';
type Purpose = 'login' | 'reset' | 'add';
const login = {
  step: 'password' as Step,
  mode: 'signup' as 'signup' | 'login',
  /** opened on its own after a check-in: «اگه گوشیت عوض شد چی؟» with «بعداً», instead of «ساختن حساب» */
  keep: false,
  /** what a code by email is for */
  purpose: 'login' as Purpose,
  /** the name step comes right after an account is made, or later from the account page */
  fresh: false,
  email: '',
  user: '',
  err: '',
};
const USERNAME = /^[a-z0-9._]{3,24}$/;
const errText = (e, invalid = 'این ایمیل درست نیست. یه نگاه دیگه بنداز.') =>
  !(e instanceof ApiError)
    ? 'نشد. یه بار دیگه بزن.'
    : e.offline
      ? 'اینترنت قطعه. وصل که شد، دوباره بزن.'
      : {
          code_wrong: 'این کد درست نیست.',
          code_expired: 'این کد دیگه کار نمی‌کنه. یه کد تازه بگیر.',
          too_many_codes: 'کد زیاد گرفتی. چند دقیقه دیگه دوباره بیا.',
          too_many_requests: 'زیاد امتحان کردی. چند دقیقه دیگه دوباره بیا.',
          invalid_input: invalid,
          google_invalid: 'با Google نشد. یه بار دیگه بزن.',
          username_taken: 'این یکی رو قبلاً برداشتن. یکی دیگه بنویس.',
          login_wrong: 'نام کاربری و رمز با هم جور نیستن. یه نگاه دیگه بنداز.',
          no_account: 'با این ایمیل حسابی پیدا نکردم.',
          email_taken: 'این ایمیل مال یه حساب دیگه‌ست.',
        }[e.code] || 'نشد. یه بار دیگه بزن.';
interface Field {
  id: string;
  label: string;
  /** everything else the input carries */
  attrs: string;
  /** what its line says while there is nothing to answer */
  hint?: string;
  password?: boolean;
  /** what goes in is Latin: the field reads from the left, like every sign-in page */
  latin?: boolean;
  /** a code: one long number shown in this many equal boxes */
  cells?: number;
  /** beside the label, at the other end of its line */
  aside?: string;
  after?: string;
}
/** A field: its label, itself, and a line kept free underneath for what it has to say (read out with the field). */
const field = (f: Field) => {
  const input = `<input class="inp${f.password || f.latin ? ' latin' : ''}${f.cells ? ' code' : ''}"${f.password || f.latin ? ' dir="ltr"' : ''} id="${f.id}" ${f.attrs} aria-describedby="${f.id}Msg">`;
  const label = `<label for="${f.id}">${f.label}</label>`;
  return `<div class="fld">${f.aside ? `<div class="fld-top">${label}${f.aside}</div>` : label}${
    f.cells
      ? `<div class="cells" dir="ltr">${input}${'<i aria-hidden="true"></i>'.repeat(f.cells)}</div>`
      : f.password
        ? `<div class="pw">${input}<button type="button" class="pw-eye" data-act="pwToggle" aria-label="نمایش رمز" aria-pressed="false">${IC.eye}</button></div>`
        : input
  }<p class="auth-msg" id="${f.id}Msg" aria-live="polite" data-hint="${f.hint ?? ''}">${f.hint ?? ''}</p>${f.after ?? ''}</div>`;
};
const newPasswordField = (label: string) =>
  field({
    id: 'loginPw',
    label,
    password: true,
    attrs: 'name="password" type="password" autocomplete="new-password" enterkeyhint="done" maxlength="128" required',
    hint:
      login.mode === 'signup' && login.step === 'password'
        ? 'حداقل ۸ حرف. یه جا بنویسش؛ بدون ایمیل برنمی‌گرده.'
        : 'حداقل ۸ حرف.',
  });
/** The welcome of each step: a title and one sentence. */
function stepText(): [title: string, lead: string] {
  const mail = `<bdi dir="ltr">${esc(login.email)}</bdi>`;
  switch (login.step) {
    case 'name':
      return login.fresh
        ? ['دوست داری چی صدات کنم؟', 'حسابت ساخته شد. لازم نیست اسم واقعیت باشه؛ فقط خودت می‌بینیش.']
        : ['دوست داری چی صدات کنم؟', 'لازم نیست اسم واقعیت باشه. فقط خودت می‌بینیش.'];
    case 'google':
      return ['ورود با Google', 'Google فقط اسم و ایمیلت رو بهم می‌ده.'];
    case 'code':
      return ['کد رو بنویس', `یه کد شش‌رقمی فرستادم به ${mail}.`];
    case 'email':
      if (login.purpose === 'add') return ['ایمیلت رو اضافه کن', 'اگه رمزت یادت رفت، با همین یه رمز تازه می‌سازی.'];
      if (login.purpose === 'login') return ['ورود با ایمیل', 'یه کد شش‌رقمی برات می‌فرستم. رمز نمی‌خواد.'];
      return authCfg.email
        ? ['رمز تازه', 'ایمیلی که به حسابت اضافه کرده بودی رو بنویس تا یه کد بفرستم.']
        : [
            'رمزت یادت رفته؟',
            'فعلاً نمی‌تونم ایمیل بفرستم، برای همین رمزت رو هم نمی‌تونم برگردونم. ولی نوشته‌هات روی دستگاهی که قبلاً باهاش اومده بودی هست؛ همون‌جا یه حساب تازه بساز تا باهات بیان.',
          ];
    default:
      return login.mode === 'signup'
        ? [login.keep ? 'اگه گوشیت عوض شد چی؟' : 'ساختن حساب', 'یه حساب بساز که حرفات گم نشه.']
        : ['خوش برگشتی', 'همه‌چی همون‌جاست که گذاشته بودی.'];
  }
}
export function loginSheetHTML() {
  const [title, lead] = stepText();
  const err = `<p class="auth-err" id="authErr" role="alert"${login.err ? '' : ' hidden'}>${esc(login.err)}</p>`;
  const go = (label: string) => `${err}<button class="primary" type="submit">${label}</button>`;
  const more = (html: string) => `<div class="auth-more">${html}</div>`;
  const quiet = (act: string, label: string) => `<button class="quiet" data-act="${act}">${label}</button>`;
  const page = (body: string) =>
    `<div class="sheet-top"><h2 class="ed" tabindex="-1" data-autofocus>${title}</h2><button class="ib" data-act="closeSheet" aria-label="بستن">${IC.close}</button></div>
    <div class="sheet-scroll set auth"><p class="auth-lead">${lead}</p>${body}</div>`;

  if (login.step === 'name')
    return page(`<form class="authform" data-form="loginName" novalidate>
      ${field({ id: 'loginName', label: 'اسمت', attrs: `name="name" maxlength="24" autocomplete="nickname" enterkeyhint="done" placeholder="هر اسمی که دوست داری" value="${esc(calledName())}"` })}
      ${go('همین خوبه')}</form>${more(quiet('closeSheet', login.fresh ? 'بعداً می‌گم' : 'ولش کن'))}`);
  if (login.step === 'google')
    return page(`<div id="gsiBtn" class="gsi"></div>${err}${more(quiet('loginPassword', 'با نام کاربری و رمز'))}`);
  if (login.step === 'code')
    return page(`<form class="authform" data-form="loginCode" novalidate>
      ${field({ id: 'loginCode', label: 'کد', latin: true, cells: 6, attrs: `name="code" inputmode="numeric" autocomplete="one-time-code" enterkeyhint="${login.purpose === 'reset' ? 'next' : 'done'}" maxlength="12" pattern="[0-9۰-۹]*" required` })}
      ${login.purpose === 'reset' ? newPasswordField('رمز تازه') : ''}
      ${go(login.purpose === 'reset' ? 'عوض کردن رمز' : login.purpose === 'add' ? 'اضافه کردن' : 'ورود')}</form>
      ${more(quiet('loginResend', 'یه کد دیگه') + quiet('loginEmailBack', 'تغییر ایمیل'))}`);
  if (login.step === 'email') {
    const back =
      login.purpose === 'add' ? quiet('closeSheet', 'فعلاً نه') : quiet('loginPassword', 'با نام کاربری و رمز');
    // no mail from this server: say so, and what can be done instead
    if (login.purpose === 'reset' && !authCfg.email)
      return page(more(quiet('loginSignup', 'ساختن حساب تازه') + quiet('loginPassword', 'برگشت')));
    return page(`<form class="authform" data-form="loginEmail" novalidate>
      ${field({ id: 'loginEmailInput', label: 'ایمیل', latin: true, attrs: `name="email" type="email" inputmode="email" autocomplete="email" enterkeyhint="done" placeholder="name@example.com" value="${esc(login.email)}" required` })}
      ${go('فرستادن کد')}</form>${more(back)}`);
  }
  const up = login.mode === 'signup';
  /* labels and hints are Persian, on the right; the fields themselves hold Latin and read from the left (auth.css) */
  return page(`<form class="authform" data-form="loginPassword" novalidate>
      ${field({
        id: 'loginUser',
        label: 'نام کاربری',
        latin: true,
        hint: up ? 'هر چی دوست داری، با حروف انگلیسی' : '',
        attrs: `name="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="next" maxlength="24" placeholder="yahya" value="${esc(login.user)}" required`,
        after: up ? '<div class="auth-sug" id="userSug" hidden></div>' : '',
      })}
      ${
        up
          ? newPasswordField('رمز')
          : field({
              id: 'loginPw',
              label: 'رمز',
              password: true,
              attrs:
                'name="password" type="password" autocomplete="current-password" enterkeyhint="done" maxlength="128" required',
              aside: '<button type="button" class="link" data-act="loginForgot">رمزم یادم رفته</button>',
            })
      }
      ${go(up ? (login.keep ? 'حساب می‌سازم' : 'ساختن حساب') : 'ورود')}</form>
    ${up ? '' : altWaysHTML()}
    ${more(up ? (login.keep ? quiet('closeSheet', 'بعداً') : '') + quiet('loginPassword', 'حساب دارم') : quiet('loginSignup', 'حساب ندارم، یکی می‌سازم'))}`);
}
function refreshLogin() {
  const sh = $('#layer .sheet');
  if (!sh || S.sheet !== 'login') return;
  sh.innerHTML = `<span class="grab" aria-hidden="true"></span>${loginSheetHTML()}`;
  const f = sh.querySelector('.authform .inp') || sh.querySelector('[data-autofocus]');
  f && f.focus({ preventScroll: true });
  if (login.step === 'google') mountGoogle();
  if (login.step === 'code' && f) codeTyped(f as HTMLInputElement);
  if (login.step === 'password' && login.user) userTyped(login.user);
}
/** What has been typed so far, kept while the sheet changes between making an account and signing in. */
function keepTyped() {
  login.user = ($('#loginUser') as HTMLInputElement | null)?.value ?? login.user;
}
export function openLogin(
  step: Step = 'password',
  mode?: 'signup' | 'login',
  keep = false,
  purpose: Purpose = 'login',
) {
  login.step = step;
  if (mode) login.mode = mode;
  login.keep = keep;
  login.purpose = purpose;
  login.fresh = false;
  login.err = '';
  if (purpose === 'add') login.email = '';
  openSheet('login', loginSheetHTML(), stepText()[0]);
  if (step === 'google') mountGoogle();
}
export function loginStep(step: Step, mode?: 'signup' | 'login', purpose: Purpose = login.purpose) {
  keepTyped();
  login.step = step;
  if (mode) login.mode = mode;
  login.purpose = purpose;
  login.err = '';
  refreshLogin();
}
/** Steps of the sign-in sheet that go back to an earlier one: a code to its email, a forgotten password to the password. */
export const loginDepth = (): number =>
  (login.step === 'code' ? 1 : 0) + (['email', 'code'].includes(login.step) && login.purpose === 'reset' ? 1 : 0);
export function loginBack() {
  if (login.step === 'code') loginStep('email');
  else loginStep('password', 'login', 'login');
}
/** After a check-in, once: offer to keep the traces with an account. Only where the server can be reached, and
    never again on its own; the account page keeps the same offer for later. */
export function offerKeep(): boolean {
  if (DB.account || DB.keepAsked || !authCfg.online || S.sheet || !visible().some((e) => !e.demo)) return false;
  DB.keepAsked = true;
  persist({ quiet: true });
  openLogin('password', 'signup', true);
  return true;
}

/* ── the fields answer while they are typed ── */
/** Says something on a field's own line; nothing to say brings its hint back. */
const say = (input: string, text = '', kind: '' | 'ok' | 'bad' = '') => {
  const p = $(`${input}Msg`);
  if (!p) return;
  p.textContent = text || p.dataset.hint || '';
  p.className = `auth-msg${kind ? ' ' + kind : ''}`;
  if (kind === 'bad') $(input)?.setAttribute('aria-invalid', 'true');
  else $(input)?.removeAttribute('aria-invalid');
};
/** An error said where it belongs: under its field, which takes the focus, or above the button. */
const fail = (text: string, input?: string) => {
  const err = $('#authErr');
  if (input) {
    say(input, text, 'bad');
    $(input)?.focus({ preventScroll: true });
  } else if (err) {
    err.textContent = text;
    err.hidden = false;
  }
};
/** Runs a form's request with its button waiting. The sheet is not drawn again, so nothing typed is lost. */
async function sending(work: () => Promise<void>, failed: (e: unknown) => void) {
  const btn = $('.authform .primary') as HTMLButtonElement | null,
    err = $('#authErr'),
    label = btn?.textContent ?? '';
  if (btn?.disabled) return;
  if (err) err.hidden = true;
  if (btn) {
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    btn.textContent = 'یه لحظه…';
  }
  try {
    await work();
  } catch (e) {
    failed(e);
  } finally {
    if (btn?.isConnected) {
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
      btn.textContent = label;
    }
  }
}
function suggest(list: string[]) {
  const box = $('#userSug');
  if (!box) return;
  box.hidden = !list.length;
  box.innerHTML = list
    .map(
      (u) => `<button type="button" class="chip" dir="ltr" data-act="userPick" data-u="${esc(u)}">${esc(u)}</button>`,
    )
    .join('');
}
let userTimer: ReturnType<typeof setTimeout> | undefined,
  userCtl: AbortController | null = null;
export function userTyped(raw: string) {
  clearTimeout(userTimer);
  userCtl?.abort();
  const v = (raw || '').trim();
  const bad = (m: string) => say('#loginUser', m, 'bad');
  suggest([]);
  if (/[^ -~]/.test(v)) return bad('اینو با حروف انگلیسی بنویس. صفحه‌کلیدت رو عوض کن.');
  if (/[^A-Za-z0-9._]/.test(v)) return bad('فقط حروف انگلیسی، عدد، نقطه و _ ؛ بدون فاصله.');
  say('#loginUser');
  const u = v.toLowerCase();
  if (login.mode !== 'signup' || !USERNAME.test(u)) return;
  /* a moment after the typing stops, ask whether the name is free; with no answer (offline) say nothing */
  userTimer = setTimeout(async () => {
    const ctl = (userCtl = new AbortController());
    try {
      const r = await api.usernameStatus(u, ctl.signal);
      if (ctl.signal.aborted || ($('#loginUser') as HTMLInputElement | null)?.value.trim().toLowerCase() !== u) return;
      if (r.available) return say('#loginUser', 'خوبه، کسی برش نداشته.', 'ok');
      bad(r.suggestions.length ? 'این یکی رو قبلاً برداشتن. اینا آزادن:' : 'این یکی رو قبلاً برداشتن.');
      suggest(r.suggestions);
    } catch (e) {
      /* unknown: signing up will tell */
    }
  }, 450);
}
export function pickUsername(u: string) {
  const inp = $('#loginUser') as HTMLInputElement | null;
  if (!inp) return;
  inp.value = u;
  login.user = u;
  suggest([]);
  say('#loginUser', 'خوبه، کسی برش نداشته.', 'ok');
  ($('#loginPw') as HTMLInputElement | null)?.focus({ preventScroll: true });
}
/** What a new password still lacks, or how good it is, in one sentence. */
export function pwTyped(pw: string) {
  if (!(login.step === 'password' ? login.mode === 'signup' : login.purpose === 'reset') || !pw) return say('#loginPw');
  if (pw.length < 8) return say('#loginPw', `${fa(8 - pw.length)} تا دیگه بنویس تا بشه ۸ تا.`);
  if (/[\u0600-\u06FF]/.test(pw)) return say('#loginPw', 'خوبه؛ فارسی نوشتی، موقع ورود هم فارسی بنویس.', 'ok');
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  const strong = pw.length >= 14 || (pw.length >= 11 && kinds >= 3);
  say('#loginPw', `${strong ? 'رمز خیلی خوبیه' : 'رمز خوبیه'}؛ یه جا نگهش دار.`, 'ok');
}
/** Show or hide the password without losing what was typed or the caret. */
export function togglePassword() {
  const inp = $('#loginPw') as HTMLInputElement | null,
    b = $('[data-act="pwToggle"]');
  if (!inp) return;
  const show = inp.type === 'password';
  inp.type = show ? 'text' : 'password';
  b?.setAttribute('aria-pressed', String(show));
  b?.setAttribute('aria-label', show ? 'پنهان کردن رمز' : 'نمایش رمز');
  inp.focus({ preventScroll: true });
}
/* Errors are said under the field they belong to and the sheet is never drawn again, so nothing typed is lost. */
export async function submitPassword(username: string, password: string) {
  const user = (username || '').trim().toLowerCase(),
    up = login.mode === 'signup';
  login.user = user;
  if (/[^ -~]/.test(user)) return fail('اینو با حروف انگلیسی بنویس. صفحه‌کلیدت رو عوض کن.', '#loginUser');
  if (!user) return fail('نام کاربریت رو بنویس.', '#loginUser');
  if (!USERNAME.test(user))
    return up
      ? fail('سه تا بیست‌وچهار حرف: انگلیسی، عدد، نقطه یا _', '#loginUser')
      : fail('نام کاربری و رمز با هم جور نیستن. یه نگاه دیگه بنداز.');
  if (!password) return fail('رمز رو بنویس.', '#loginPw');
  if (up && password.length < 8) return fail(shortPw(password), '#loginPw');
  await sending(
    async () => {
      const { account } = up
        ? await api.signup(user, password, DB.callMe || undefined)
        : await api.login(user, password);
      login.user = '';
      await signedIn(account, up && !account.name);
    },
    (e) => {
      if (e instanceof ApiError && e.code === 'username_taken') {
        fail('این یکی رو قبلاً برداشتن.', '#loginUser');
        userTyped(user);
      } else
        fail(
          errText(
            e,
            up ? 'این نام کاربری یا رمز نشد. یکی دیگه بنویس.' : 'نام کاربری و رمز با هم جور نیستن. یه نگاه دیگه بنداز.',
          ),
        );
    },
  );
}
const shortPw = (pw: string) => `رمز حداقل ۸ حرفه؛ ${fa(8 - pw.length)} تا دیگه بنویس.`;
/** Keeps what the person wants to be called, on this device; an account made later takes it along. */
export function callMe(name: string) {
  DB.callMe = name.trim().slice(0, 24);
  persist({ quiet: true });
  refreshAvatar();
}
/** The last step after an account is made, if they haven't said it before; an empty name is the same as «not now». */
export async function submitName(name: string) {
  name = (name || '').trim();
  if (!name || name === calledName()) return closeSheet();
  // without an account the name is only kept here
  if (!DB.account) {
    callMe(name);
    closeSheet();
    renderView({ quiet: true });
    toast(`باشه ${esc(name)}، یادم می‌مونه.`);
    return;
  }
  await sending(
    async () => {
      const { account } = await api.rename(name);
      setAccount(account);
      closeSheet();
      toast(login.fresh ? `خوش اومدی ${esc(name)}.` : `باشه ${esc(name)}، یادم می‌مونه.`);
    },
    (e) => fail(errText(e, 'این اسم نشد. یکی دیگه بنویس.')),
  );
}
export async function submitEmail(email: string) {
  email = (email || '').trim();
  login.email = email;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return fail('این ایمیل درست نیست. یه نگاه دیگه بنداز.', '#loginEmailInput');
  await sending(
    async () => {
      await api.requestCode(email);
      loginStep('code');
    },
    (e) => fail(errText(e)),
  );
}
const toLatin = (s) =>
  String(s || '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\D/g, '');
/** The code's six boxes show what its one field holds: a digit each, and where the next one goes. */
export function codeTyped(input: HTMLInputElement) {
  const code = toLatin(input.value).slice(0, 6);
  if (input.value !== code) input.value = code;
  input.parentElement?.querySelectorAll('i').forEach((cell, i) => {
    cell.textContent = code[i] ?? '';
    cell.classList.toggle('next', i === Math.min(code.length, 5));
  });
  if (input.hasAttribute('aria-invalid')) say('#loginCode');
}
export async function submitCode(code: string, password = '') {
  code = toLatin(code);
  if (code.length !== 6) return fail('کد شش رقمه.', '#loginCode');
  if (login.purpose === 'reset' && password.length < 8) return fail(shortPw(password), '#loginPw');
  await sending(
    async () => {
      if (login.purpose === 'add') {
        setAccount((await api.addEmail(login.email, code)).account);
        closeSheet();
        toast('ایمیلت اضافه شد.');
      } else if (login.purpose === 'reset') {
        const { account } = await api.resetPassword(login.email, code, password);
        await signedIn(account);
        if (account.username) toast(`رمزت عوض شد. نام کاربریت: <bdi dir="ltr">${esc(account.username)}</bdi>`);
      } else {
        const { account } = await api.verifyCode(login.email, code);
        await signedIn(account, !account.name && account.since === todayKey());
      }
    },
    (e) =>
      e instanceof ApiError && ['code_wrong', 'code_expired'].includes(e.code)
        ? fail(errText(e), '#loginCode')
        : fail(errText(e)),
  );
}
export async function resendCode() {
  try {
    await api.requestCode(login.email);
    toast('یه کد تازه فرستادم.');
  } catch (e) {
    fail(errText(e));
  }
}

/* Google Identity Services: the official button, rendered into the sheet. */
let gsiLoading: Promise<any> | null = null;
function loadGsi() {
  if ((window as any).google?.accounts?.id) return Promise.resolve((window as any).google);
  if (!gsiLoading)
    gsiLoading = new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = () => ok((window as any).google);
      s.onerror = () => {
        gsiLoading = null;
        fail(new Error('gsi'));
      };
      document.head.appendChild(s);
    });
  return gsiLoading;
}
async function mountGoogle() {
  if (!authCfg.google) return;
  try {
    const g = await loadGsi();
    const host = $('#gsiBtn');
    if (!host) return;
    g.accounts.id.initialize({
      client_id: authCfg.google,
      ux_mode: 'popup',
      callback: async (r) => {
        try {
          const { account } = await api.google(r.credential);
          await signedIn(account);
        } catch (e) {
          login.err = errText(e);
          refreshLogin();
        }
      },
    });
    g.accounts.id.renderButton(host, {
      theme: isDark() ? 'filled_black' : 'outline',
      size: 'large',
      shape: 'pill',
      text: 'continue_with',
      locale: 'fa',
      width: Math.min(320, host.clientWidth || 320),
    });
  } catch (e) {
    login.err = 'Google الان جواب نمی‌ده. با نام کاربری و رمز بیا.';
    refreshLogin();
  }
}

function setAccount(account) {
  DB.account = account;
  // the name goes along with them when they sign out of this device's account
  if (account.name) DB.callMe = account.name;
  persist({ quiet: true });
  refreshAvatar();
}
/** After any successful sign-in: remember the account, push this device's entries, pull the rest. A new account is asked
    for a name on the way; the app is already there behind the sheet, so closing it any way is fine. */
export async function signedIn(account, askName = false) {
  if (!DB.account || DB.account.id !== account.id) resetSync();
  DB.loginDone = true;
  setAccount(account);
  if (askName && S.sheet === 'login') {
    login.fresh = true;
    login.keep = false;
    loginStep('name');
  } else closeSheet(true);
  S.prev = [];
  S.view = 'today';
  renderView();
  if (!askName) toast(accountName() ? `خوش اومدی ${esc(accountName())}.` : 'وارد شدی.');
  void syncNow().then(pullStories);
}
export async function pullStories() {
  try {
    const { stories, writer } = await api.stories();
    DB.storyWriter = writer;
    for (const st of stories) {
      const old = DB.stories.find((x) => x.week === st.week);
      if (!old || old.createdAt < st.createdAt) DB.stories = DB.stories.filter((x) => x.week !== st.week).concat(st);
    }
    persist({ quiet: true });
  } catch (e) {}
}
export async function signOut() {
  try {
    await api.logout();
  } catch (e) {}
  DB.account = null;
  DB.loginDone = false;
  resetSync();
  persist({ quiet: true });
  refreshAvatar();
  closeSheet(true);
  S.prev = [];
  S.view = 'login';
  renderView();
}
export async function deleteAccount() {
  try {
    await api.deleteAccount();
  } catch (e) {
    toast(errText(e));
    return;
  }
  DB.account = null;
  DB.loginDone = false;
  resetSync();
  DB.entries = DB.entries.filter((e) => e.demo);
  DB.stories = [];
  DB.weeks = {};
  DB.callMe = '';
  persist({ quiet: true });
  reindex();
  refreshAvatar();
  closeSheet(true);
  S.prev = [];
  S.view = 'login';
  renderView();
  toast('حسابت و هر چی نوشته بودی پاک شد.');
}
export function sessionExpired() {
  if (!DB.account) return;
  DB.account = null;
  resetSync();
  persist({ quiet: true });
  refreshAvatar();
  toast('از حسابت اومدی بیرون. نوشته‌هات همین‌جان؛ دوباره که وارد شی، روی بقیه‌ی دستگاه‌هات هم میان.');
}
