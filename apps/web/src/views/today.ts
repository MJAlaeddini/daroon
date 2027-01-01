import { WD_S, fa, fmtDay, keyAdd, sayDay, todayKey, weekStart } from '@daroon/shared';
import { esc } from '../core/util';
import { daySpec } from '../domain/specs';
import { calledName, hey } from '../features/name';
import { traceImg } from '../sculpture/traces';
import { dayList, visible } from '../state/store';
import { duo } from '../ui/duo';
import { storyDue, taleOf } from '../features/stories';
import { wordVars } from './explore';

/** What the page says: the day as they told it and a question about now, or before the first word of the day a question
    that suits the moment. Only their own check-ins count (the browser tests have samples). */
function words(): { said: string; ask: string } {
  const tk = todayKey(),
    own = (
      visible() as { day: string; time: string; demo?: boolean; emotions: { key: string; level?: number }[] }[]
    ).filter((e) => !e.demo && e.day <= tk),
    today = own.filter((e) => e.day === tk),
    name = esc(calledName()),
    hi = name ? ` ${name}` : '';
  if (today.length) {
    const day = sayDay(today, (w, k) => `<b class="fw" style="${wordVars(k)}">${esc(w)}</b>`);
    return {
      said: hey(day ? `امروز ${day}.` : 'امروز حالت اسم نداشت. اشکالی هم نداره.', esc),
      ask: 'الان چطوری؟',
    };
  }
  const last = own.reduce((m, e) => (e.day > m ? e.day : m), '');
  // days away are not counted to them: only a welcome
  if (last && keyAdd(last, 3) < tk) return { said: '', ask: `خوش برگشتی${hi}. این روزا چطوری؟` };
  if (new Date().getHours() >= 21) return { said: '', ask: hey('امروز چطور گذشت؟', esc) };
  return { said: '', ask: `سلام${hi}، امروز چطوری؟` };
}

export function vToday() {
  const tk = todayKey(),
    ws = weekStart(tk),
    { said, ask } = words(),
    due = storyDue();
  // the week shows this week's stones; a week whose story waits to be read says so in their place
  const days = [...Array(7)]
    .map((_, i) => {
      const k = keyAdd(ws, i),
        list = dayList(k);
      return `<button class="wk-day ${k === tk ? 'is-today' : ''} ${k > tk ? 'is-future' : ''}" data-day="${k}" aria-label="${fmtDay(k)}، ${list.length ? fa(list.length) + ' بار سر زدی' : 'خالی'}">
      <span class="wk-tr">${list.length ? traceImg(daySpec(k)) : '<span class="wk-empty"></span>'}</span><span class="wk-wd">${WD_S[i]}</span></button>`;
    })
    .join('');
  // one line of sight: the week so far, the stone, one question and its two answers
  return `<div class="t-grid">
    <section class="week r" style="--i:0" aria-label="${due ? 'داستان هفته' : 'این هفته'}">
      ${
        due
          ? `<button class="wk-story" data-act="weekStory" data-w="${due}"><span><small>${due === ws ? 'داستان هفته‌ات' : 'داستان هفته‌ی پیش'}</small><b>${esc(taleOf(due).title)}</b></span><i>بخونش</i></button>`
          : `<div class="wk">${days}</div>`
      }
    </section>
    <div class="t-stage r" style="--i:1">
      <div class="anchor-home" data-anchor data-scale=".6"><i class="t-hold" data-noswipe aria-hidden="true"></i></div>
    </div>
    <div class="t-copy">
      ${
        said
          ? `<h1 class="t-said r" style="--i:2" tabindex="-1" data-autofocus>${said}</h1><p class="t-ask r" style="--i:2">${ask}</p>`
          : `<p class="eyebrow r" style="--i:2">${fmtDay(tk, { year: false })}</p><h1 class="hero r" style="--i:2" tabindex="-1" data-autofocus>${ask}</h1>`
      }
      <div class="t-acts r" style="--i:3" role="group" aria-label="دو راه برای شروع">${duo(
        { label: 'نمی‌دونم', act: 'startB', attrs: 'data-hint="B" aria-label="نمی‌دونم چه حسی دارم"' },
        { label: 'می‌خوام بگم', act: 'startA', attrs: 'data-hint="A"' },
      )}</div>
    </div>
  </div>`;
}
