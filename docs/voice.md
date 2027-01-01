# How Daroon speaks

Daroon is someone calm who sits beside you: it asks briefly, listens, and says back what it heard. The owner chose this tone
(«آروم و نزدیک») over a livelier and a more poetic one. Every text in the app follows it; code that builds a sentence about
how someone was uses `packages/shared/src/say.ts`, so that all screens speak alike.

## Rules

1. **Say a sentence, not a label.** «امروز هم آروم بودی، هم یه کم نگران.», not «امروز تا این‌جا: آرامش، نگرانی».
2. **A feeling is a verb, not a thing one has.** «نگران بودی», not «نگرانی داشتی». A word of one's own is quoted:
   «حالت «دمغ» بود».
3. **The order of speech.** «رفتی پیش دوستات», not «پیش دوستات رفتی» in an office tone, and no words that are only written:
   no «بازه», «دست‌کم», «بی‌آنکه», «جزئیات», «انصراف», «همگام‌سازی».
4. **Daroon asks; buttons are the person's answer.** «امروز چطوری؟» → «می‌خوام بگم» / «نمی‌دونم». «پاکش کنم؟» → «پاکش کن».
5. **Daroon is «من», never «ما»,** and it has no feelings of its own: no «دلم برات تنگ شده», no cheering, no exclamation marks.
6. **By name, rarely.** Once on the home page, once as a story begins, once on the month (`features/name.ts`). Any name will
   do; it is asked as «دوست داری چی صدات کنم؟» and can wait.
7. **No causes, advice, judgement or diagnosis.** «پیش دوستات بودی» beside «آروم بودی» is fine; «چون» is not. Counts are
   said as counts: «از ۱۴ روزی که نوشتی، ۸ روزش».
8. **Nothing is owed.** An empty day is «این روز ننوشتی. اشکالی هم نداره.»; days away are met with «خوش برگشتی», never counted.
9. **Shorter when it is heavy.** Deleting, errors and sign-in say what happened and what to do next, in one or two short
   sentences, without small talk.
10. Never mention AI, and never call the app's pictures measurements (see the about page).

## Before adding a text

Read it aloud. If you wouldn't say it to a friend across the table, write it again. Then check its neighbours: the same thing
must have the same name everywhere («نوشته‌هات», «سر زدی», «حال»).
