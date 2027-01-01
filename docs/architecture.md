# Architecture

## Principles

1. **Offline-first.** The app keeps everything on the device first and works fully without the server. The server adds three things: sign-in, sync between devices, and weekly stories written by a language model behind any OpenAI-compatible API (`STORY_API_URL`).
2. **One source of truth for shared rules.** The calendar, the allowed words, the data shapes and the story prompt live in `packages/shared`, used by both the web app and the API; the same zod schema validates in the browser and on the server.
3. **One module per feature.** Each new feature gets its own folder and talks to the rest only through its small interface.

## Web (`apps/web`)

The single-file prototype (`docs/prototype/daroon.html`) was split into modules and has since been redesigned for the phone; `e2e/acceptance` guards layout and motion.

| Folder                    | Responsibility                                                                                      |
| ------------------------- | --------------------------------------------------------------------------------------------------- |
| `core/`                   | Small utilities and colour (OKLab)                                                                  |
| `domain/`                 | Vocabulary and each emotion's form parameters, guided-path questions, a day's emotional composition |
| `stone/`                  | The emotion stone: the owner's paintings (12 singles, 15 mixes), how they combine and move, WebGL2  |
| `sculpture/`              | The app's side of the stone: the engine the screens talk to, feelings from words, day/entry marks   |
| `stage/`                  | The single sculpture that travels between views, and the motion choreography                        |
| `state/`                  | App state (`S`) and local storage (`DB` in localStorage)                                            |
| `views/`                  | Screens; each builds its own HTML                                                                   |
| `ui/`                     | Rendering and navigation, sheets, toasts, theme, the save scene                                     |
| `features/`               | Saving, account and sign-in, sync, stories                                                          |
| `net/api.ts`              | The only place that talks to the server                                                             |
| `actions.ts`, `events.ts` | Every click reaches `ACT` through `data-act`                                                        |

The interface layer is typed loosely for now (`strict: false`) because it came straight from the prototype; new code (`net/`, `features/sync.ts`, `packages/shared`, the whole API) is fully `strict`. Suggestion: whenever you work on one of the interface modules, tighten its types.

### Look

- One scale for the whole interface: gaps 4 8 12 16 24 32 48, seven type sizes (`--t-1`…`--t-7`), three weights and four radii. `test/scale.test.ts` fails when a style leaves it.
- Every feeling has one colour for night and one for day (`WORD_COLOUR` in `domain/lexicon.ts`); capsules, bars and marks are made from it. In a view, `wordVars(key)` with the class `fw` gives an element that colour as `--wc`.
- A word chosen in the picker sends a drop of light to the stone (`features/breath.ts`), and the feeling spreads from where it lands (`StoneMotion.set(feelings, entry)`, drawn by `waveAt` in `stone/glsl.ts`). The wave only changes how a mix arrives; what a mix looks like is decided in `stone/resolve.ts`.
- The stone keeps to its own space: `drawStage` centres it by its shape in the anchor's box and shrinks it when the shape would reach past 92% of it. Leave the air around it in the layout; an anchor never needs a negative margin.
- On the home page the stone answers the hand (`ui/hold.ts` takes the finger, `stone/give.ts` moves the stone): pressed it gives, pulled it stretches, and let go it comes back in its feeling's own way (`NATURE`). A mix pulled far enough comes apart into its feelings and joins again; at rest it is drawn exactly as before. It stays within the screen and clear of the text, and keeps the gesture from the swipe between tabs.
- Pages and steps of a check-in lean one way going forward and the other way coming back (`--dir`, set in `renderView` and `goStep`), while the stone flies between its two sizes (`flyToAnchor`).
- The week's story (`features/stories.ts`) is told on the device by `tellWeek` in `packages/shared/src/story.ts`: how the week began, a setting a feeling always came with, a line from a note, the day it changed, what followed, one question. It is worked out each time it opens, never stored; quotes are read from the entry itself. Where the server has a writer, signed-in people get the written one (`DB.stories`). `DB.weeks` keeps whether a story was read and the line written at its end, only on the device.
- How strong it was is asked per feeling, in five levels (`LEVELS` in `packages/shared/src/meaning.ts`), on one glass row each: `views/reflect.ts` writes the rows and `ui/strength.ts` moves them (the fill leans toward its anchors under the finger and rests on one). It is kept on each item of `emotions` as `level`; a check-in without a word has one row, kept as the entry's own `level`, which is otherwise its strongest feeling. `intensity` (1..3) is still written beside it for older versions of the app, and an entry from before the levels opens on the nearest one. The levels don't change how stones are mixed.
- Every step of a check-in, and the saved screen, ends with one glass capsule (`duo` in `ui/duo.ts`): the quiet way out on the right, going on lit on the left. Its size and place never change on one screen, only its words do, and where there is one way on (`solo`) the lit piece fills it (on a wide screen on its side the saved screen centres it); on a short screen it sticks to the foot while the page scrolls under it.
- The home page (`views/today.ts`) is one line of sight: the week's seven stones (or, when a story waits to be read, a pill with its title), the stone, one question, and a `duo` with its two answers. After a check-in the date's place holds what today has held so far. Nothing else goes there; the rest of the week lives in «ردپای من».
- Every page has one thing to do and says nothing twice: no explanation where the question is enough, no chosen words repeated on the next step, and «ثبت کن» wherever a button saves. Details open when they are touched: a check-in in its own sheet (`entryDetailHTML`), and on a phone every number behind the patterns page in «همه‌ی شمارش‌ها» (`countsHTML`), so the page itself is one pattern, the told weeks and the three commonest words.
- A check-in in a list is one glass capsule (`entryHTML`): its stone, its feelings, three short lines when it has a note, the time. The note itself is only read in the check-in's own sheet.
- While the paintings of a ground (day or night) load, the stone goes on as it was on the last one (`drawStage`), so a change of theme or of canvas size never leaves its place empty.
- «درباره‌ی درون» (`ui/about.ts`) is four cards in a sideways scroller (a finger, the capsule and the dots stay in step), and the parts of the owner's report behind each step, with the code and its licence, are one page further in.
- A code by email is one real field under six equal boxes (`cells` in `features/account.ts`), so pasting and filling in from a message work as in any field.
- Three layouts: under 700px the phone; from 700px upright, the stone stands over the question; from 700px on its side (a tablet, a computer), the stone and the question each have a half. The top bar is `--bar` high and holds the pages in a capsule like the phone's bottom one; in a check-in the flow's own header takes its place (`ui/chrome.ts`). Sheets open as a panel in the middle.
- A computer (from 1200px on its side, with a pointer that hovers: `styles/web.css`, `isDesk()`) starts from the tablet's layout. One frame (`--frame`) holds the header and every page, a check-in's capsule stands near its question at one height, and a check-in opens in the panel beside the calendar, which stays in use. From 1600px the type grows one step. Keys (`ui/keys.ts`): Enter goes on, Esc goes back, a number chooses that answer.
- The phone's back (`ui/back.ts`) undoes one thing at a time: a story, the saved screen, a page within a sheet, the sheet, a question of the check-in, the page. Only from home does it leave. The browser's history is kept as deep as the app is (`depth()`); something new that back should undo needs a line in `depth()` and one in `stepBack()`.
- Labels and hints are Persian, on the right. A field that holds Latin (username, password, email, code) is a left-to-right box (`latin: true` in `features/account.ts`).

### Voice

- The note can be spoken (`ui/voice.ts` for the step, `voice/` for the engine). `voice/listener.ts` joins a microphone (`mic.ts` and its worklet: 16 kHz, 40 ms pieces) to a worker (`worker.ts`) that runs tinyasr, a WebAssembly recogniser with a Persian model. Sound goes from the microphone to the worker and is forgotten; nothing about it is stored or sent.
- The engine and model (`voice-files.json`, pinned and checked) are offered on the first tap in a sheet that shows them arrive (closing it to write leaves the download running, and one that broke off goes on from its last byte). They come from our own server and are kept in Cache Storage (`daroon-voice-<commit>`), apart from the app's own offline cache. After that voice works offline. `scripts/voice-files.mjs` puts them in `public/voice` (ignored by git); the Docker image has its own copy.
- The recogniser rewrites its open sentence as it hears more. `Transcript` (`voice/words.ts`) matches each pass with the one before, so a word that stays never moves, and a settled word that turned into another keeps the first reading, which the note offers with a dotted line afterwards.
- `#noteInput` holds the note all along. The spoken words are laid over it for the correction (`.n-said`), and any tap outside a dotted word goes back to plain writing at that place. Leaving the step, saving, or the app going to the background closes the microphone and keeps what was heard (`settleVoice`).
- Without HTTPS, or in a browser that lacks a piece of this, there is no microphone button and the step is only a field.

### Sync

- Every entry has `updatedAt`; `syncedAt` records the version last delivered to the server. Any entry where the two differ still has to travel.
- Deletions are kept as tombstones (`deletedAt`) so they reach other devices too.
- The server stamps every write with an increasing number (`seq`). A device asks for "everything written after N", and the newest edit wins.
- Sync runs shortly after each save, on reconnect, on returning to the app, and every minute.
- Notes and sample entries are never sent.
- Answers to patterns travel with the same request (`feedback`); the server keeps them in `insight_feedback`, apart from the entries, and returns them all on each sync so every device knows them.

### Context and patterns

- A check-in can say who or what was around: up to two of eight settings (`SCENE_IDS` in `packages/shared/src/insights.ts`: family, friends, partner, work, alone, out, online, body). It is the social setting, not a location; it syncs with the entry (`scenes`) so per-person analysis can run on the server too.
- `findPatterns` (shared, so the API can run the same rules) compares how often a feeling family shows up in one setting against all other check-ins. It waits for 20 check-ins over 8 days, needs 5 in the setting and 8 elsewhere, at least 4 hits and a share 25 points higher than elsewhere (after the sociologist's draft). Many pairs are compared, so some would pass by luck: a Benjamini–Hochberg limit over Fisher's exact test (`chanceOf`) keeps those out. A pattern opens in a sheet with both counts, the contrary cases and «آره / تا حدی / نه». A «نه» hides that pattern; an answer never changes the entries.
- The patterns page is a month in a few glass tiles (`apps/web/src/views/tiles.ts`), each one thing in plain words, from the facts `monthFacts` counts (`packages/shared/src/month.ts`): the feeling of most days, how long a hard feeling usually stays (its quickest and slowest), what the day was like when one lifted, a pattern, and whether the second half was lighter. A fact with too little behind it has no tile. The arrows go to earlier months; the told weeks and all the counts wait in sheets on a phone and stand below the tiles on a wide page. The sentences say what was counted, never a cause.

## API (`apps/api`)

```
src/
  config.ts          All settings from env, validated with zod
  app.ts             Builds the app from injected dependencies (tests swap in fakes)
  db/                Drizzle schema, connection, migrations; housekeeping.ts removes expired sessions and login codes
  plugins/           Session (cookie + hash in the database), CSRF
  lib/               Errors, crypto, validation
  modules/
    auth/            Email codes, Google, mail delivery
    account/         Profile, export, account deletion
    entries/         Sync
    stories/         Weekly stories (OpenAI-compatible chat API)
```

Each module has a `routes.ts` (HTTP input and validation) and a `service.ts` (logic and database).

### Adding a feature

1. If it has a new data shape, write its schema in `packages/shared/src/schemas.ts`.
2. Add its table to `apps/api/src/db/schema.ts` and run `pnpm --filter @daroon/api db:generate`.
3. Create `apps/api/src/modules/<name>/` with `routes.ts` and `service.ts` and register it in `app.ts`.
4. Add its function to `apps/web/src/net/api.ts` and call it from a module in `features/`.
5. Add API tests in `apps/api/test` and, if it has UI, browser tests in `apps/web/e2e`.

## Security

- Nobody needs an account to start: the welcome page goes straight into the app, and after the first check-in a sheet offers to keep the traces (once, and only when the server answers). An account is a Latin username and a password (scrypt); a display name (any script) is asked once it is made and can be skipped (`PATCH /me`); `GET /auth/username?u=` says whether a username is free and offers free ones close to it.
- A forgotten password is replaced with an emailed code (`POST /auth/password/reset`, which also signs every device out). This needs SMTP, and an address the person added to their account themselves, proven by a code (`PUT /me/email`). Without SMTP the app says plainly that it cannot be recovered.
- Six-digit login code, ten-minute lifetime, five attempts, at most five codes per hour per address, and per-IP rate limits.
- The database stores only an HMAC of each code and the SHA-256 of each session token.
- Cookie is `httpOnly`, `SameSite=Lax`, `Secure` in production and scoped to `/api`; state-changing requests must come from the app's own origin and carry JSON.
- Caddy: automatic HTTPS, HSTS, and a strict CSP (Google Identity Services is the only external source).
