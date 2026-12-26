# Emotion stone

The stone in Daroon's check-in: twelve single stones, and any two or three of them combine into one new stone
(12 + 66 + 220 = 298 deterministic states). The design handoff is in [`brief.md`](./brief.md) and its tokens in
`apps/web/src/stone/presets.json`. The paintings are the owner's stone pack redrawn at full size for both grounds:
the twelve singles and fifteen **painted mixes**. Every other choice is mixed from the singles in the shader. The first
set of twelve is kept in [`base/`](./base).

Try it at `/stone.html` (`pnpm --filter @daroon/web dev`, then open http://localhost:5173/stone.html).

## How it works

The stones are not re-created procedurally: the paintings are the material, and a shader moves and combines them.

```
the owner's pack ──(scripts/stones, 1–4)──► src/stone/art/night/<id>.webp  light on black, 1024²
                                            src/stone/art/day/<id>.webp    tinted glass, colour | coverage, 2 × 1024²
                                            src/stone/art/outlines.json    the body's reach in 256 directions

art.ts       which paintings there are, and loading them (the ground in use: singles first, then the painted mixes)
resolve.ts   choice → target: a painted mix, or weights, envelope / middle / core and a turn per feeling
choreo.ts    how each stone moves: hand-timed curves over a few motion primitives
compose.ts   time: 1.3 s smoothstep morphs between targets, a clock that never restarts
glsl.ts      one full-screen pass: motion → shared outline → each stone fitted into it → layers → dark or light ground
renderer.ts  WebGL2 (and a plain 2D fallback that shows the strongest stone)
stone.ts     Stone (canvas loop, pauses when hidden or off screen, adapts its resolution) and stills
```

- **A single stone** is drawn exactly as designed: its art, its outline, no turn.
- **A painted mix** (`anger-sadness`: its feelings' ids, sorted) is drawn the same way, from its own painting, when
  exactly those feelings are chosen in equal parts; it moves as the average of its feelings. Until its painting has
  loaded the live stone is mixed from the singles and then eases over; a still waits for it.
- **Any other mix** gets one new outline: a soft maximum of the stones' outlines, (Σ wᵢ·rᵢ(θ)³)^⅓, so points and tips survive.
  Each stone's art is fitted into that outline at the same relative depth. The heaviest feeling (lowest uplift) forms
  the envelope and the lightest the core, the way the brief describes its examples: «a heavy blue envelope, a crimson
  fold inside, an amber core».
- **Motion** is designed per feeling in `choreo.ts`. Examples: the flames of longing sway upward every 3.2 s; anger
  beats every 2.6 s; hurt draws in, holds and lets go; fear recoils now and then. A mix blends the motions by weight.
  Reduced motion holds the stone still but keeps the morph.
- **Ground:** each ground has its own paintings. By night they are light and are added as they are. By day they are
  tinted glass, premultiplied by their coverage. A day file holds the colour on the left and the coverage as grey on
  the right, because WebP's own alpha either bands or weighs three times as much; the renderer joins the halves once.

## Using it

```ts
import { Stone, stillPNG, stoneReady } from './stone/stone';
import { ID_BY_LABEL } from './stone/presets';

await stoneReady('light'); // the twelve single stones for that ground, once
const stone = new Stone(canvas, { theme: 'light' });
stone.set([{ id: 'sadness' }, { id: 'hope' }]); // 0..3 feelings; order does not matter
stone.set([{ id: ID_BY_LABEL['خشم'], intensity: 0.4 }, { id: 'calm' }]); // optional intensities, 0..1
const png = stillPNG([{ id: 'anger' }], 192, 'light'); // transparent data URL
```

The canvas gets an `aria-label` such as «سنگ ترکیبی: غم، خشم، امید».

## Changing a stone

- **Its look:** follow `apps/web/scripts/stones/README.md`; its last step writes the paintings and `outlines.json`.
- **A new painted mix:** the same, with a file named by its feelings; it is picked up by its name.
- **Its motion:** edit its line in `choreo.ts`.

`pnpm --filter @daroon/web test` checks the following:

- the 298 states (counts, order independence, uniqueness)
- that a single stone is drawn untouched
- that each painted mix is used for exactly its feelings, in any order, and what happens while it loads
- the envelope-to-core order
- that mixes keep points
- that morphs never jump
- that motion stays small and starts at rest

## In the app

`src/sculpture/engine.ts` is the app's side: the screens still call `engine.setSpec`, `rippleAt` and `pulse`, and the
engine turns words into feelings. A refined word counts as its core feeling, and a word of the person's own counts as
the nearest core on the ring. The stage (`src/stage/stage.ts`) draws it on the travelling canvas, and
`src/sculpture/traces.ts` makes the day and entry marks as canonical stills, each at the same visual weight. Stories
use the same stills on their dark pages.
