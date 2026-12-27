/* The on-screen keyboard covers the bottom of the page without telling the layout (iOS always, Android since 2022).
   The visual viewport knows: `--kb` is how much is covered, and `kb-up` marks the page while it is, so a sheet stands on
   the keyboard with its button in sight (styles/auth.css, styles/app.css). */
const UP = 120;

export function setupKeyboard() {
  const vv = window.visualViewport,
    root = document.documentElement;
  if (!vv) return;
  const measure = () => {
    // a pinch-zoomed page also has a smaller visual viewport; that is not a keyboard
    const kb = vv.scale > 1.01 ? 0 : Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    const up = kb > UP;
    root.style.setProperty('--kb', `${up ? kb : 0}px`);
    root.classList.toggle('kb-up', up);
  };
  vv.addEventListener('resize', measure);
  vv.addEventListener('scroll', measure);
}
