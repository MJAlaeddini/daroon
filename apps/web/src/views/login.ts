/* The welcome page: the stone, one question, one way in. Nobody is asked for an account here; «شروع کن» goes
 * straight into the app, and an account is offered after the first check-in (features/account.ts). */
export function vLogin() {
  return `<div class="login">
    <p class="login-brand r" style="--i:0"><span class="logo" role="img" aria-label="درون"></span></p>
    <div class="login-stage r" style="--i:1"><div class="anchor-login" data-anchor data-scale=".64"></div></div>
    <h1 class="hero r" style="--i:2" tabindex="-1" data-autofocus>حالت چه شکلیه؟</h1>
    <div class="login-acts r" style="--i:3">
      <button class="primary auth-main" data-act="loginSkip">شروع کن</button>
      <button class="quiet" data-act="loginPassword">حساب دارم</button>
    </div></div>`;
}
