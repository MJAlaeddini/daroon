import { calledName } from '../features/name';
import { esc } from '../core/util';
import { duo } from '../ui/duo';

/* The welcome page: the stone, one question, one way in. Nobody is asked for an account here, or for a real name:
 * «شروع کنیم» asks what they like to be called (any word will do, and it can be left for later), then opens the app. The
 * name stays on the device; an account is offered after the first check-in (features/account.ts). */
export const welcome = () => `<h1 class="hero" tabindex="-1" data-autofocus>حالت چه شکلیه؟</h1>
    <div class="login-acts">
      <button class="primary auth-main" data-act="loginStart">شروع کنیم</button>
      <button class="quiet" data-act="loginPassword">حساب دارم</button>
    </div>`;
/** The second thing it says, in the place of the first: the stone stays where it is. */
export const askName = () => `<form class="login-name" data-form="callMe" novalidate>
      <h1 class="ed" tabindex="-1" id="callMeQ">دوست داری چی صدات کنم؟</h1>
      <input class="inp" id="callMe" maxlength="24" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" aria-labelledby="callMeQ" aria-describedby="callMeMsg" placeholder="هر اسمی که دوست داری" value="${esc(calledName())}">
      <p class="fine" id="callMeMsg">لازم نیست اسم واقعیت باشه.</p>
      ${duo({ label: 'بعداً می‌گم', act: 'loginSkip', attrs: 'type="button"' }, { label: 'همین خوبه', act: 'callMe', attrs: `type="button"${calledName() ? '' : ' disabled'}` })}
    </form>`;
export function vLogin() {
  return `<div class="login">
    <p class="login-brand r" style="--i:0"><span class="logo" role="img" aria-label="درون"></span></p>
    <div class="login-stage r" style="--i:1"><div class="anchor-login" data-anchor data-scale=".64"></div></div>
    <div class="login-say r" id="loginSay" style="--i:2">${welcome()}</div></div>`;
}
