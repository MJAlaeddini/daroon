import { WD_S, fa, fmtDay, keyAdd, labelOf, todayKey, weekStart } from '@daroon/shared';
import { esc } from '../core/util';
import { daySpec, todaySoFar } from '../domain/specs';
import { traceImg } from '../sculpture/traces';
import { DB, dayList } from '../state/store';
import { duo } from '../ui/duo';
import { storyDue, taleOf } from '../features/stories';
import { wordVars } from './explore';

export function vToday() {
  const tk = todayKey(),
    ws = weekStart(tk),
    now = todaySoFar(),
    due = storyDue();
  // after a check-in the page remembers it: it asks about now, and says what today has held so far
  const felt = now?.items.map((x) => `<b class="fw" style="${wordVars(x.key)}">${esc(labelOf(x.key))}</b>`).join('، ');
  // the week shows this week's stones; a week whose story waits to be read says so in their place
  const days = [...Array(7)]
    .map((_, i) => {
      const k = keyAdd(ws, i),
        list = dayList(k);
      return `<button class="wk-day ${k === tk ? 'is-today' : ''} ${k > tk ? 'is-future' : ''}" data-day="${k}" aria-label="${fmtDay(k)}، ${list.length ? fa(list.length) + ' ردپا' : 'بدون ردپا'}">
      <span class="wk-tr">${list.length ? traceImg(daySpec(k)) : '<span class="wk-empty"></span>'}</span><span class="wk-wd">${WD_S[i]}</span></button>`;
    })
    .join('');
  const date = `${DB.account?.name ? `سلام ${esc(DB.account.name)} · ` : ''}${fmtDay(tk, { year: false })}`;
  // one line of sight: the week so far, the stone, one question and its two answers
  return `<div class="t-grid">
    <section class="week r" style="--i:0" aria-label="${due ? 'داستان هفته' : 'ردپاهای این هفته'}">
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
      <p class="eyebrow t-felt r" style="--i:2">${now ? `امروز تا این‌جا: ${felt || 'حالی بی‌نام'}` : date}</p>
      <h1 class="hero r" style="--i:2" tabindex="-1" data-autofocus>${now ? 'الان چطوری؟' : 'امروز حالت چطوره؟'}</h1>
      <div class="t-acts r" style="--i:3" role="group" aria-label="دو راه برای شروع">${duo(
        { label: 'نمی‌دونم', act: 'startB', attrs: 'data-hint="B" aria-label="نمی‌دونم چه حسی دارم"' },
        { label: 'می‌خوام بگم', act: 'startA', attrs: 'data-hint="A"' },
      )}</div>
    </div>
  </div>`;
}
