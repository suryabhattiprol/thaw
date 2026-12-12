# THAW build plan

Hackathon: Meltdown Hacks (Devpost). Prompt: an original daily game with a fresh challenge each day.
Deadline: Wed Dec 16, 2026, 10:45pm CST. Plan written Dec 13 and 14; execution starts Mon Dec 14. Target: live and feature complete by Dec 16, 6:00pm CST, leaving a 4 hour buffer.
Judging weights: Gameplay and daily loop 35, Originality 25, Execution 25, Design and usability 15.
User's top priority: the UI must look premium and the motion must be crisp and smooth. Visual design and motion are built in from step 3 onward, not bolted on at the end.

Environment (checked Dec 13): macOS, 10 cores, Node v24.18.0, npm 11.16.0, gh logged in as `suryabhattiprol` over https. `~/Developer/thaw` contained nothing but this plan.

Standing rules for whoever executes this plan:
- No em dashes anywhere: code comments, UI copy, README, commit messages.
- Never use more than 6 cores. Vitest runs with `maxWorkers: 4`, and the validation script is single-threaded.
- Redirect verbose output to a log file (`> .auton/logs/<step>.log 2>&1`) and surface only the tail or a grep. Run installs with `npm install --silent`.
- Run the dev and preview servers through the Claude Browser pane (`preview_start` with `.claude/launch.json` in the project). Do not start them as raw backgrounded Bash.
- Do not install Playwright or download browser binaries, because they add hundreds of MB on disk. Browser checks go through the Claude Browser pane.
- Commit at the end of every step and push, so each push redeploys and the latest working build is always live.

---

## 1. Decisions and assumptions

### 1.1 Tech stack
- **Vite 6 + TypeScript (strict), vanilla DOM, zero runtime dependencies besides self-hosted fonts.**
  - Why: the app is one screen with a 7x7 grid, a handful of sheets and an animation layer. A framework adds bundle weight and a reconciliation layer between us and the animations, where we need precise control over which element moves and when. Vanilla TS keeps the first load under about 60 KB of JS, gives instant startup on phones, and leaves nothing to break.
  - State lives in one plain store with `getState / dispatch / subscribe`. The UI updates cells in place by toggling classes and data attributes. Cells are never rebuilt after mount, which avoids layout thrash.
- **Animation: WAAPI (`element.animate`) plus CSS transitions. No Motion One.**
  - WAAPI already provides compositor-thread transform and opacity animation, `finished` promises for sequencing, `playbackRate` for fast-forward, and `finish()` for skip. Those are exactly the controls the melt sim needs.
  - Motion One's main extra is spring physics. We get springs by precomputing CSS `linear()` easing strings from a spring solver in about 40 lines of TS (`src/fx/springs.ts`), checked with `CSS.supports('transition-timing-function', 'linear(0, 1)')`. The fallback is `cubic-bezier(0.34, 1.56, 0.64, 1)`. That saves a dependency and about 4 KB.
  - A thin helper `src/fx/motion.ts` wraps `animate()` with design tokens, a global `prefersReducedMotion` switch and a speed multiplier used for skip and fast-forward.
- **Tests: Vitest** for the engine, game reducer, share text and date math. `tsx` (dev dependency) runs the Node scripts in `scripts/`.
- **Fonts: self-hosted through Fontsource npm packages** (latin subset only), so there are no third-party requests, no layout shift (`font-display: swap` plus preloading the two main weights) and offline works.
- **Routing: hash routes** (`#/`, `#/p/12`, `#/archive`, `#/stats`, `#/help`), so GitHub Pages needs no 404 trick.
- **Hosting:** GitHub Pages through GitHub Actions (`actions/upload-pages-artifact` + `actions/deploy-pages`). Vite `base: '/thaw/'`. Live URL: `https://suryabhattiprol.github.io/thaw/`.

### 1.2 Puzzle generation: client-side at runtime, frozen by a golden test
Decision: generate each puzzle in the browser from the puzzle number using the same pure TS module the tests use. Validate the first 730 puzzles at test time, and freeze the published ones with a golden hash test.

Why it is fast enough. Key insight: a cell is melted when min over embers of dist <= N, which is the same as "some ember has dist <= N". So the melted set of a placement is the bitwise OR of each ember's individual melted set.
- Precompute one Dijkstra distance map per non-rock cell: about 45 runs on a 49-node grid, well under 1 ms.
- Store each candidate's melted set as a 49-bit mask held in two uint32 words (lo 32 bits, hi 17 bits).
- Prune: an ember candidate whose solo mask is not a subset of the target can never be in a solution. That usually leaves 8 to 20 candidates.
- Uniqueness then means checking C(candidates, k) ORs against the target, and near-misses mean popcounting `OR xor target` over the full C(45, k) (14,190 combinations at k = 3). Both finish in a few milliseconds even with retries.
- Expected cost is about 5 to 30 ms per puzzle on a phone. The validation script enforces a budget (p95 under 30 ms and max under 150 ms in Node).

Why not precomputed JSON:
- Runtime generation gives unlimited future days with no data file to regenerate or forget to redeploy.
- The code path the tests validate is exactly the one players run.
- The archive costs nothing.

The one real risk is that editing the generator after launch silently changes puzzles people already played. `tests/golden.test.ts` guards against that: it pins a hash of the serialized puzzles #1 to #60. Any generator edit fails the test unless the golden file is deliberately regenerated, which is allowed only before the first public deploy of step 8.

Determinism rules:
- Integer math only in the generator: no `Math.sin`, `Math.exp`, or float noise.
- mulberry32 is seeded with `hash32(puzzleNumber, retryIndex)`, using an integer mix such as `Math.imul`-based splitmix, and not with `seed + 1`. Otherwise retry 1 of day n would collide with retry 0 of day n + 1.

### 1.3 Game rules as implemented (exact)
- Board 7x7, 4-neighbour connectivity. Cell types: `ice` with hardness 1, 2 or 3, or `rock`.
- Ember at cell e: `dist(e) = 0`. Moving into a neighbour c costs `hardness(c)`. Rocks are impassable and are never embers.
- `meltTime(c) = min over embers of dist`. A cell is melted if `meltTime <= N`, where N is the day's hour count and is shown in the HUD ("Heat ran for 5 hours").
- Target: the melted set from the hidden embers. Win: the player's melted set equals the target exactly. Uniqueness makes this equal to finding the hidden placement.
- The player must place exactly k embers (k shown as ember chips) before Melt is enabled. Tap places or removes an ember. Embers cannot go on rocks.
- 4 Melt attempts. Each attempt plays the sim, then the diff overlay.
- Probe mode: tapping a cell melted in the target reveals its `meltTime` (an ember's own cell reads 0). Each probe costs 1 point. Re-probing the same cell is free, since the reading persists as a badge. Ice cells and rocks cannot be probed: a tap gives a gentle shake and a hint toast.
- Score = probes + attempts used (lower is better). The result screen shows it as "Score 4 (3 probes, 1 melt)".
- Loss: 4 attempts without a match reveals the answer. Archive puzzles score the same way but never affect the streak.

### 1.4 Generator recipe (`src/engine/generate.ts`)
1. **Hardness map.**
   - Pick a symmetry axis from the seed: vertical mirror (60%) or horizontal mirror (40%). Fill the half-board including the centre line, then mirror it.
   - Use integer cellular smoothing so hardness forms veins and pockets rather than salt-and-pepper: random 1 to 3, then 2 passes where each cell moves toward the rounded mean of its neighbours with a seeded chance.
2. **Rocks.** Place 2 to 5 as mirrored pairs, plus at most one on the axis. Reject the board if rocks disconnect it, checked with a BFS over non-rock cells.
3. **Embers.** Pick k distinct non-rock cells with pairwise Manhattan distance >= 3.
4. **N.** Pick N from the day profile range. Compute the target and reject unless ice coverage (unmelted share of non-rock cells) is 35 to 65%.
5. **Accept only if all of these hold:**
   - Exactly one k-placement reproduces the target.
   - Every ember is necessary: for each i, the OR of the other k-1 masks differs from the target.
   - At least 3 near-miss placements exist (Hamming distance 1 to 3 from the target).
   - No ember sits on a rock.
6. **Retries.** On failure, retry with `retryIndex + 1`, capped at 400. Past the cap, relax the near-miss rule (still deterministic). The validation script reports how many puzzles needed the relaxation, and the goal is 0 for #1 to #730.

Weekday difficulty ramp (`src/engine/difficulty.ts`, by local weekday of the puzzle date):

| Day | Embers k | N range | Rocks | Feel |
|---|---|---|---|---|
| Mon | 2 | 3 to 4 | 2 to 3 | gentle |
| Tue | 2 | 4 to 5 | 2 to 4 | easy |
| Wed | 2 | 5 to 6 | 3 to 4 | medium |
| Thu | 3 | 3 to 4 | 2 to 4 | medium |
| Fri | 3 | 4 to 5 | 3 to 5 | hard |
| Sat | 3 | 5 to 6 | 3 to 5 | hardest |
| Sun | 3 | 4 to 5 | 2 to 4 | hard, relaxed |

The HUD shows a difficulty label ("Friday, hard") so players understand the ramp.

### 1.5 Daily loop
- **Puzzle number:** `1 + daysBetween(2026-12-01, localToday)`. Compute it as `Date.UTC(y, m, d)` from the local date components, divided by 86,400,000, so DST cannot break it. Dec 1 is #1 and Dec 16 is #16.
- **Countdown** to local midnight on the result sheet and the header chip. If the tab is open across midnight, a toast says "Puzzle #N is ready" with a button to load it.
- **localStorage**, versioned and wrapped in try/catch with an in-memory fallback for private mode:
  - `thaw:v1:game:<n>`: per-puzzle state with placed embers, attempts (with their placements), probes, status and timestamps. It is saved on every action, so reload resumes mid-game.
  - `thaw:v1:stats`: played, wins, current streak, max streak, lastWonDaily, score histogram.
  - `thaw:v1:settings`: reduced-motion override and whether the hour counter is shown.
  - `thaw:v1:onboarded`.
- **Streak:** goes up only when today's daily is won, and continues only if the previous daily was won. Archive play never counts.
- **Archive:** a grid of #1 to today, newest first. Each tile shows its number, date, a weekday difficulty dot and a status glyph (unplayed, in progress, won with score, lost). Future numbers redirect to today.
- **Share** (no spoilers): one glyph per attempt, then the probe count and the URL. Examples:
  ```
  THAW #16 🔥
  🧊🧊💧  3 melts  🌡️ 2 probes
  Score 5
  suryabhattiprol.github.io/thaw
  ```
  - On a loss, the glyph row shows four 🧊 and the score line reads "Score X/4 (frozen)".
  - Use `navigator.share` when it exists and the pointer is coarse, otherwise `navigator.clipboard.writeText`, with a hidden-textarea `execCommand('copy')` fallback. Show a "Copied" toast.
- **Result sheet:** win or loss headline, an answer reveal animation on the board behind it, score, stats count-up, streak flame, share button and countdown.

### 1.6 Onboarding and help
- **Day 0 warm-up** on the first visit, before puzzle #N, at `#/warmup` and replayable from Help.
  - A hand-authored 4x4 board with 1 ember and N = 3. The target sculpture is shown as a glowing outline.
  - While the player drags or taps the ember, a **live melt preview** re-renders the melted set instantly (soft 140 ms crossfade per cell) with no Melt button.
  - Three one-line coach hints appear in sequence:
    1. "Heat spreads from an ember. Harder ice (more dots) slows it."
    2. "Match the outline exactly."
    3. "Tap a melted cell in Probe mode to see when it melted."
  - Success when the melted set matches. It should take about 20 seconds.
  - A test checks that the authored warm-up has exactly one solution, using the same solver.
- **How to Play sheet** from the "?" button: 4 compact illustrated rows (mini SVG cells, not screenshots), the score formula, the weekday ramp and a "Replay warm-up" link.

### 1.7 Rendering approach: hybrid DOM grid plus one canvas for particles
- **DOM grid:** 49 `<button>` cells inside a CSS grid. DOM gives crisp text and dots, accessibility (role grid, aria labels, keyboard), hit testing and hover states for free. Each cell is a fixed stack of layers, so state changes only toggle opacity and transform on existing layers:
  ```
  .cell (button, position: relative, contain: layout paint)
    .cell__well    water / melted basin (always present underneath)
    .cell__ice     ice face: gradient, highlight, frost texture, hardness dots
    .cell__rock    rock face (rock cells only)
    .cell__ember   ember core + glow pseudo-element
    .cell__mark    diff mark icon (SVG <use>)
    .cell__probe   probe reading badge
    .cell__ring    one-shot ripple ring
  ```
- **Target outline:** an inline SVG layer above the grid. It draws the target's melted region as a single path traced along cell edges where membership changes, computed once per puzzle. That gives one smooth contour (rounded joins, dashed glow) instead of 49 per-cell borders, and it costs nothing to show or hide (opacity).
- **Particles:** one `<canvas>` absolutely positioned over the board, with `pointer-events: none` and DPR capped at 2.
  - A pooled particle array (256 max) draws pre-rendered sprites (an offscreen-canvas radial gradient for steam, and a spark sprite with `globalCompositeOperation = 'lighter'`).
  - The rAF loop runs only while particles are alive, so it idles at zero cost.
  - Particles are disabled entirely under reduced motion.
- **Background:** a static layered radial-gradient "night ice cave" plus a 3% SVG noise overlay, painted once.

### 1.8 File and module layout
```
thaw/
  index.html                  meta, theme-color, preload fonts, root
  vite.config.ts              base '/thaw/', build target es2020
  vitest.config.ts            maxWorkers 4
  tsconfig.json               strict, noUncheckedIndexedAccess
  package.json                scripts: dev, build, preview, test, validate, solve, golden
  .github/workflows/deploy.yml
  .claude/launch.json         dev (5173) and preview (4173) configs for the Browser pane
  public/favicon.svg          ember-in-ice mark
  src/
    main.ts                   boot, router, onboarding gate
    engine/                   pure, no DOM, fully tested
      rng.ts                  mulberry32, hash32
      grid.ts                 types, index math, neighbours, 49-bit mask helpers
      dijkstra.ts             weighted distance map (small binary heap or bucket queue)
      sim.ts                  meltTimes(embers), meltMask, hourBuckets for animation
      solve.ts                pruning, uniqueness count, necessity, near-miss count
      generate.ts             generator recipe above
      difficulty.ts           weekday profiles
      date.ts                 puzzle number, local midnight, date for number
      warmup.ts               authored Day 0 board
    game/
      store.ts                tiny store (getState, dispatch, subscribe)
      reducer.ts              phases: placing, simulating, reviewing, won, lost
      storage.ts              versioned localStorage with fallback
      stats.ts                streak and histogram
      share.ts                share text builder
    ui/
      app.ts                  layout shell and header
      board.ts                grid mount, cell updates, outline SVG
      hud.ts                  ember chips, attempt pips, probe counter, hour counter
      controls.ts             Probe toggle, Melt, Clear
      sheet.ts                generic bottom sheet / centered modal
      sheets/result.ts stats.ts archive.ts help.ts
      warmup.ts               Day 0 interactive tutorial
      toast.ts
      icons.svg.ts            SVG symbol sprite (drop, snowflake, thermometer, flame, rock)
    fx/
      motion.ts               animate() wrapper, tokens, reduced-motion, speed multiplier
      springs.ts              spring -> linear() easing generator
      particles.ts            canvas particle system
      meltSequence.ts         hour-by-hour sim choreography
      reveal.ts               win / loss sequences
    styles/
      tokens.css base.css board.css components.css sheets.css
  scripts/
    validate-puzzles.ts       validate #1..#730, timing stats, relax count
    solve.ts                  print answer for a puzzle number (for testing prod builds)
    golden.ts                 regenerate tests/golden.json (pre-launch only)
  tests/
    engine.test.ts solve.test.ts generate.test.ts golden.test.ts
    date.test.ts reducer.test.ts share.test.ts stats.test.ts warmup.test.ts
    golden.json
  README.md                   how to play, dev setup, Devpost description section
```

### 1.9 Visual design spec

**Direction:** "a cold glass sculpture lit by embers". The base is deep night blue, the ice is translucent and glassy with a top-left key light, and the embers are the only warm light source, so every warm pixel means heat. Contrast between cold and warm carries the theme. Dark theme only, which makes the glow read as premium.

**Color tokens (`src/styles/tokens.css`):**

| Token | Hex | Use |
|---|---|---|
| `--bg-0` | `#060A13` | page base |
| `--bg-1` | `#0B1322` | gradient mid |
| `--bg-2` | `#132038` | gradient highlight, board tray |
| `--surface` | `rgba(19, 32, 56, 0.62)` | glass panels, sheets |
| `--surface-line` | `rgba(170, 215, 255, 0.12)` | 1px panel borders |
| `--text` | `#EAF6FF` | primary text |
| `--text-muted` | `#8BA3BF` | secondary text |
| `--ice-1` | `#D6F2FF` | hardness 1 face (thin, brightest) |
| `--ice-1-deep` | `#A9DDF7` | hardness 1 gradient end |
| `--ice-2` | `#8CCFF0` | hardness 2 face |
| `--ice-2-deep` | `#5BA9D6` | hardness 2 gradient end |
| `--ice-3` | `#4F8FC4` | hardness 3 face (dense) |
| `--ice-3-deep` | `#2F66A0` | hardness 3 gradient end |
| `--ice-dot` | `rgba(6, 18, 36, 0.62)` | hardness dots |
| `--rock` | `#2B303B` | rock face |
| `--rock-hi` | `#434A58` | rock bevel highlight |
| `--water` | `#0C2F4D` | melted basin |
| `--water-sheen` | `#1F6C9E` | basin radial sheen |
| `--ember-core` | `#FFE3A3` | ember centre |
| `--ember-mid` | `#FF9A3C` | ember body |
| `--ember-edge` | `#FF4B2B` | ember rim and glow |
| `--accent` | `#FF7A45` | primary button, warm accents |
| `--accent-ink` | `#1C0D06` | text on the accent button |
| `--frost` | `#7CF3FF` | target outline, cool accents |
| `--miss-melt` | `#FF6B6B` | diff: should have melted (ice remains) |
| `--miss-ice` | `#7CF3FF` | diff: should have stayed ice (over-melted) |
| `--success` | `#7CFFB2` | win states |
| `--probe` | `#FFB86B` | probe badge accent |

All body text meets WCAG AA on `--bg-1`. The diff states never rely on color alone (see the icons below).

**Fonts (Fontsource, self-hosted):**
- Display: **Unbounded Variable** (`@fontsource-variable/unbounded`), weights 600 to 800, for the THAW wordmark, the result headline and big numbers.
- UI: **Manrope Variable** (`@fontsource-variable/manrope`), weights 500 to 700, for everything else.
- Numerals: **JetBrains Mono Variable** (`@fontsource-variable/jetbrains-mono`), weight 600, `font-variant-numeric: tabular-nums`, for the hour counter, probe badges and countdown.
- Type scale (rem): 0.75, 0.875, 1, 1.125, 1.375, 1.75, 2.5 (wordmark 2.5 on mobile, 3 on desktop). Letter-spacing on the wordmark is 0.12em.

**Spacing and shape:**
- Spacing on a 4px base: `--s1` 4, `--s2` 8, `--s3` 12, `--s4` 16, `--s5` 24, `--s6` 32, `--s7` 48, `--s8` 64.
- Radii: cell `calc(var(--cell) * 0.2)`, board tray 22px, sheet 24px (top corners on mobile), pill 999px.
- Board size: `--board: min(92vw, 520px, 100dvh - 300px)`. Gap is `clamp(4px, 1.2vw, 7px)`, and `--cell` comes from the board size and gap. At 375px width each cell is about 44.5px, which meets the 44px tap target.
- Layout uses safe-area insets, `touch-action: manipulation` (no double-tap zoom), `-webkit-tap-highlight-color: transparent` and `user-select: none` on the board.

**Cell visual recipes:**
- **Ice h1:**
  - Face: `linear-gradient(160deg, var(--ice-1), var(--ice-1-deep))`.
  - Top-left key light: `inset 1px 1px 0 rgba(255,255,255,.65)`. Bottom inner shade: `inset 0 -3px 6px rgba(10,40,80,.25)`.
  - A 6% frost noise SVG overlay and 1 dot centred near the bottom.
  - It looks slightly translucent, because the well layer shows through at 8% via face opacity .92.
- **Ice h2:** the same recipe with the `--ice-2` gradient, 2 dots, and a faint diagonal facet line (`linear-gradient` 1px stripe at 12% white).
- **Ice h3:** the `--ice-3` gradient, 3 dots, two facet lines, and a slightly stronger inner shadow so it reads as dense and old ice.
- **Rock:**
  - `radial-gradient(circle at 30% 25%, var(--rock-hi), var(--rock) 70%)` with an outer drop shadow `0 2px 0 rgba(0,0,0,.35)`.
  - A matte noise overlay at 10%, and a corner chip made with `clip-path: polygon(...)` that varies by seeded cell index.
  - No dots, plus a tiny rock glyph for aria and legend parity. It sits 2px proud of the ice so it reads as a solid obstacle.
- **Melted water:**
  - The ice layer goes to opacity 0. The well shows `radial-gradient(circle at 35% 30%, var(--water-sheen) 0%, var(--water) 65%)` with `inset 0 2px 8px rgba(0,0,0,.45)`, recessed into the tray.
  - A static caustic highlight crescent (a pseudo-element at 18% white, blurred 1px, painted once).
- **Placed ember:**
  - A 58%-of-cell circle: `radial-gradient(circle, var(--ember-core) 0 22%, var(--ember-mid) 55%, var(--ember-edge) 100%)`.
  - The glow is a pseudo-element at 170% size with a pre-blurred radial gradient. It animates opacity and scale only (never box-shadow).
  - Idle "breathing": glow scale 1 to 1.08 and opacity .75 to 1 on a 2.4s ease-in-out alternate loop, with a seeded phase offset per ember. It is off under reduced motion.
  - The ice under an ember warms slightly via a warm-tinted overlay at 18%.
- **Target overlay:** the SVG contour around the target's melted region, drawn as a 2px `--frost` stroke at 70% with `stroke-dasharray 6 5`, round joins and a soft `drop-shadow(0 0 6px rgba(124,243,255,.45))` filter. The filter is applied once on the SVG and never animated. In the placing phase the board shows the target sculpture itself, so water and ice are the target, and the contour is hidden. During the sim and review the board shows the player's melt, and the contour shows the target.
- **Diff marks (review phase):**
  - Should have melted (target water, player left ice): a `--miss-melt` 2px inner ring plus a small **water-drop icon** in the corner.
  - Should be ice (player melted, target ice): a `--miss-ice` 2px inner ring plus a small **snowflake icon**.
  - Matched cells dim to 85% brightness so the mismatches pop. A count chip reads "4 cells off".
- **Probe reading:** a rounded badge in the top-right corner, `--surface` glass with a `--probe` 1px border, holding the hour digit in JetBrains Mono 600 (for example `3h`). Probed cells keep the badge for the rest of the puzzle.
- **Focus and hover:** keyboard focus is a 2px `--frost` outline at 3px offset. On pointer-fine devices, hover lifts the cell by `translateY(-1px)` and brightens the face by 4% over 120ms.

**Chrome:**
- Header: wordmark THAW (the A rendered with a small ember dot), puzzle # and date, and icon buttons (help, archive, stats) at 40px.
- HUD row: ember chips (filled as placed), 4 attempt pips as droplets, the probe counter, and the hour counter (visible during the sim).
- Primary button: Melt, full width on mobile, pill-shaped, `linear-gradient(180deg, #FFB066, var(--accent))`, `--accent-ink` text and a warm outer glow. Its disabled state is frosted glass with the label "Place 2 more embers".
- Secondary controls: Probe toggle (thermometer; active state uses the warm border) and Clear.
- Sheets: bottom sheets on mobile, centered 440px modals on desktop, with `backdrop-filter: blur(14px) saturate(140%)` on the sheet only and a plain dim backdrop. Backdrop-filter is never animated.

### 1.10 Motion spec
Tokens (`src/fx/motion.ts` and CSS variables):
- Easings:
  - `--ease-out`: `cubic-bezier(0.22, 1, 0.36, 1)` (quint-ish)
  - `--ease-in`: `cubic-bezier(0.55, 0, 1, 0.45)`
  - `--ease-inout`: `cubic-bezier(0.65, 0, 0.35, 1)`
  - `--spring-snappy`: stiffness 420, damping 28, generated as `linear()`
  - `--spring-soft`: stiffness 220, damping 24
- Durations: press 90ms, micro 140ms, small 200ms, medium 300ms, large 450ms, reveal 800ms.
- Only `transform`, `opacity` and (sparingly, on single elements) `filter` are animated. Cells get `will-change: transform, opacity` only while an animation is running, and it is removed after.

Interactions:
- **Cell press:** scale .94 on pointerdown (press, ease-out), spring-snappy back on release.
- **Place ember:** core scale .3 to 1 with spring-snappy (about 320ms), glow opacity 0 to 1 over 240ms, plus 6 spark particles. The ember chip in the HUD fills with a 200ms pop.
- **Remove ember:** scale 1 to .5 and opacity to 0 over 160ms ease-in, plus a small puff of steam (3 particles).
- **Probe:** the thermometer cursor state is shown, then the badge pops in (scale .6 to 1, spring-snappy) and the digit rolls up from 0 (JetBrains Mono, translateY roll, 300ms). The probe counter ticks +1 with a pulse.
- **Invalid tap** (probing ice, ember on rock, Melt while disabled): horizontal shake of 4px, 3 cycles over 260ms, plus a toast.

Melt sequence (`fx/meltSequence.ts`, the centrepiece):
1. **Refreeze (300ms):** the board switches from the target view to an all-ice start. Water cells regain ice with a frost sweep, staggered 14ms per row top to bottom: ice opacity 0 to 1 and scale 1.04 to 1. The target contour fades in (200ms).
2. **Ignite (hour 0):** ember cells flash (glow scale 1 to 1.5 to 1, 350ms) and their own cells melt first.
3. **Hour steps:** `hourStep = clamp(1800 / (N + 1), 170, 320)` ms. Every cell with `meltTime == h` starts at `h * hourStep + jitter`, where jitter is 0 to 45ms, seeded and ordered so that cells closer to the ember start first, which makes the front visibly ripple outward. Each melting cell plays:
   - Ice face: scale 1 to .86, translateY 0 to 2px, opacity 1 to 0, 380ms ease-in.
   - A brief warm rim flash: opacity 0 to .6 to 0 on a warm overlay layer, 260ms.
   - Ripple ring: scale .35 to 1.25 and opacity .55 to 0, 520ms ease-out.
   - Steam: 3 to 5 particles rise 18 to 30px with drift, fading out over 700 to 950ms.
   - The HUD hour counter rolls to h (digit slot translateY, 180ms).
4. **Settle:** 180ms after the last hour, cells that never melted get a cool shimmer: a highlight band sweeps across each ice face via translateX on a pseudo-element, 500ms, staggered 10ms.
5. **Review:** diff marks pop in (scale .6 to 1, spring-snappy) staggered 35ms by distance from the board centre, and a count chip slides in. On a mismatch, the board tray does a soft 3px shake once and one attempt pip drains (water level scaleY 1 to 0, 400ms). A button "Back to sculpture" returns to the target view, reversing the refreeze in 250ms.
- **Skip and fast-forward:** tapping the board or pressing Space during the sim sets `playbackRate = 4` on all running animations and shortens the remaining schedule. A second tap calls `finish()` on everything and jumps to review. A small "Tap to skip" hint fades in after 600ms.

Win sequence (about 2.4s, then the sheet):
1. The diff check passes and the contour turns `--success` and solidifies (dash animates to solid via `stroke-dashoffset`, 400ms).
2. A light sweep: a diagonal warm-to-cool gradient band moves across the board on an overlay (translateX -120% to 120%, 900ms ease-inout).
3. Melted cells "bloom" in meltTime order: scale 1 to 1.05 to 1, staggered 25ms.
4. Embers flare: glow scale 1 to 1.8 and opacity to 0, 600ms.
5. A burst of about 80 mixed steam and spark particles from the embers.
6. The result sheet slides up (translateY 100% to 0, spring-soft, about 450ms). Stats numbers count up over 600ms and the streak flame pops.

Loss sequence (about 2.2s):
1. The board desaturates (`filter: saturate(.55)` on the board wrapper, 400ms, the only filter animation).
2. The hidden embers ignite one by one (staggered 300ms, each with a ring burst).
3. The correct melt replays at 2x speed with the player's diff marks hidden.
4. The result sheet appears with "Frozen" and the answer kept visible on the board behind it.

Sheets and toasts:
- Backdrop opacity 0 to 1 over 200ms. Sheet in with spring-soft, out with translateY 100% over 180ms ease-in.
- Toasts: translateY 12px to 0 and opacity, 200ms in, 2.2s hold, 160ms out.

Reduced motion (`prefers-reduced-motion: reduce` or the settings override):
- No particles, shakes, breathing, bloom or sweep.
- The melt sim advances hour by hour with 120ms opacity crossfades, at 250ms per hour.
- All entrances are opacity fades of 150ms or less, and sheets fade instead of sliding.
- The win and loss state appears directly.

Performance budget: 60fps on a mid-range phone, meaning no frame over 20ms during the melt on desktop and p95 under 20ms with 4x CPU throttling. JS bundle under 60 KB gzipped, fonts under 120 KB total.

---

## 2. Steps

### Step 1. Scaffold, repo, CI deploy skeleton
- **What:**
  - Create the Vite vanilla-ts project in `~/Developer/thaw` (`npm create vite@latest . -- --template vanilla-ts`, then strip the demo).
  - Add `vitest`, `tsx`, the three Fontsource packages, strict tsconfig, `vitest.config.ts` (maxWorkers 4), `vite.config.ts` (`base: '/thaw/'`), `.gitignore`, `.claude/launch.json` (dev 5173, preview 4173) and npm scripts (`dev`, `build`, `preview`, `test`, `validate`, `solve`, `golden`).
  - Add `.github/workflows/deploy.yml`: on push to main, run `npm ci`, `npm test`, `npm run build`, then upload-pages-artifact and deploy-pages, with `permissions: pages: write, id-token: write` and a concurrency group.
  - Placeholder `index.html` showing the THAW wordmark in Unbounded on the night gradient.
  - `git init -b main` and a first commit.
  - Create the public repo `suryabhattiprol/thaw`: GitHub MCP `create_repository` per the user's preference, or `gh repo create thaw --public --source . --push` as the fallback.
  - Push, then enable Pages with workflow builds: `gh api -X POST repos/suryabhattiprol/thaw/pages -f build_type=workflow`. The MCP has no Pages endpoint.
  - Watch the run with `gh run watch --exit-status`.
- **Verify:**
  - `npm run build` exits 0.
  - `gh repo view suryabhattiprol/thaw --json visibility -q .visibility` prints `PUBLIC`.
  - The Actions run concludes success.
  - `curl -s -o /dev/null -w '%{http_code}' https://suryabhattiprol.github.io/thaw/` prints `200`, and the page HTML contains `THAW`.
- **Scope:** `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `src/main.ts`, `.gitignore`, `.github/workflows/deploy.yml`, `.claude/launch.json`.
- **Depends on:** none.
- **Risk:** safe-autonomous. The user explicitly requested the public repo, the push and Pages hosting.
- **Complexity:** standard.

### Step 2. Puzzle engine, generator and validation
- **What:**
  - Implement everything in `src/engine/`: rng and hash32, grid and mask helpers, Dijkstra, sim (meltTimes, meltMask, hourBuckets), solve (pruned uniqueness, necessity, near-miss count), generate (recipe 1.4), difficulty table, date math, and the authored warm-up board.
  - `scripts/validate-puzzles.ts` generates #1 to #730 and asserts the following, then prints a summary line and exits nonzero on any failure:
    - Unique solution, every ember necessary, coverage 35 to 65%, near misses >= 3.
    - Board connected, rocks mirrored, hardness mirrored.
    - Timing: p95, max, and the relax count.
  - `scripts/solve.ts <n>` prints the board as ASCII plus the answer.
  - `scripts/golden.ts` writes `tests/golden.json` (hashes of #1 to #60).
  - Tune the generator parameters until relax count = 0 and the timing budget holds.
- **Verify:**
  - `npm test` exits 0, covering:
    - Dijkstra against a hand-computed 4x4 case.
    - The OR-of-masks equivalence against brute-force min-dist on 200 random placements.
    - Date math for Dec 1 = #1, Dec 16 = #16, and a DST boundary.
    - Same number gives an identical puzzle.
    - The warm-up has a unique solution.
    - The golden test matches.
  - `npm run validate` prints `730/730 valid, unique, relaxed 0, p95 < 30ms, max < 150ms` and exits 0.
  - Spot-check `npm run solve 16` output by eye: the board looks symmetric and the sculpture looks interesting, not a blob.
- **Scope:** `src/engine/*`, `scripts/*`, `tests/engine.test.ts`, `solve.test.ts`, `generate.test.ts`, `golden.test.ts`, `date.test.ts`, `warmup.test.ts`, `tests/golden.json`.
- **Depends on:** 1.
- **Risk:** safe-autonomous.
- **Complexity:** standard.

### Step 3. Visual system and static board
- **What:**
  - Build `tokens.css`, `base.css`, `board.css`, `components.css` and the font imports exactly per 1.9.
  - App shell: header, HUD, board tray, controls, all static.
  - `ui/board.ts` mounts today's puzzle as the 49 layered cells and generates the SVG contour path for the target.
  - SVG icon sprite.
  - A dev-only `#/gallery` route (behind `import.meta.env.DEV`) shows every cell state side by side for visual review: ice h1, h2, h3, rock, water, ember, the two diff marks, probe badge, focus and hover. It also shows the button states and a sample sheet.
  - Get the look right here before any gameplay. Use the `frontend-design` skill guidance if helpful. Contrast is checked against AA.
- **Verify:**
  - `npm run build` exits 0.
  - In the Browser pane, `#/gallery` and `#/` render all states correctly at 1280x800 and at 375x812 (the `resize_window` mobile preset). Hardness is distinguishable in a grayscale check (`filter: grayscale(1)` via `javascript_tool`) because the dot counts survive it.
  - No horizontal scroll at 375 (`document.documentElement.scrollWidth <= 375`). Cells are at least 44px wide at 375 (`getBoundingClientRect`).
  - The console has no errors.
  - Fonts load from the same origin (network panel shows no third-party font requests).
- **Scope:** `src/styles/*`, `src/ui/app.ts`, `board.ts`, `hud.ts`, `controls.ts`, `icons.svg.ts`, `index.html`, `src/main.ts`.
- **Depends on:** 2.
- **Risk:** safe-autonomous.
- **Complexity:** standard.

### Step 4. Playable core loop with full motion
- **What:**
  - `game/store.ts` and `game/reducer.ts`, with phases `placing`, `simulating`, `reviewing`, `won`, `lost` and actions `toggleEmber`, `toggleProbeMode`, `probe`, `melt`, `simDone`, `backToSculpture`, `clear`.
  - Wire the UI to the store with in-place cell updates.
  - Implement `fx/motion.ts`, `fx/springs.ts`, `fx/particles.ts`, `fx/meltSequence.ts` and `fx/reveal.ts` per 1.10, including skip and fast-forward, diff overlay, attempt pips, probe badges, invalid-tap feedback, and the win and loss sequences.
  - Keyboard: arrow keys move focus, Enter or Space toggles an ember (or probes in probe mode), P toggles probe, M melts, Esc closes.
  - An `aria-live` region announces attempt results and probe readings.
- **Verify:**
  - `npm test` exits 0, including the new `reducer.test.ts`:
    - Cannot melt with fewer than k embers.
    - Probes on ice are rejected.
    - The score formula.
    - The attempt-4 loss.
    - The win when the masks match.
  - In the Browser pane on today's puzzle (answer from `npm run solve <today>`):
    - Place wrong embers, melt, see the diff marks, return to the sculpture.
    - Probe 2 cells and check the readings match `solve` output distances.
    - Place the right embers, melt, and see the win sequence play and the sheet open.
    - A separate run loses 4 times and sees the answer reveal.
  - Skip works mid-sim. The console has no errors.
- **Scope:** `src/game/store.ts`, `reducer.ts`, `src/fx/*`, `src/ui/board.ts`, `hud.ts`, `controls.ts`, `toast.ts`, `tests/reducer.test.ts`.
- **Depends on:** 3.
- **Risk:** safe-autonomous.
- **Complexity:** standard.

### Step 5. Daily meta loop: persistence, stats, archive, share, result sheet
- **What:**
  - `game/storage.ts`: versioned, with fallback. Save on every action and restore mid-game on reload, including the review phase: the last attempt's diff is re-rendered without animation.
  - `game/stats.ts`: streak and histogram.
  - `game/share.ts`: text per 1.5, plus `navigator.share` and clipboard fallbacks.
  - Generic `ui/sheet.ts` and the sheets: result (headline, score, count-up stats, streak flame, share, countdown), stats (played, win %, streaks, score histogram bars that animate scaleX), and archive (tile grid and routing to `#/p/<n>`).
  - Hash router.
  - Header countdown chip, with the midnight rollover toast.
  - The archive puzzle header shows "Archive #7 (Dec 7)" and a "Back to today" chip.
- **Verify:**
  - `npm test` exits 0, including `share.test.ts`:
    - The exact text for win and loss.
    - No ember coordinates or board info leak (assert no digits beyond the puzzle number, melts and score).
  - `npm test` also covers `stats.test.ts`: the streak continues across consecutive days, breaks on a gap, and ignores archive wins.
  - Browser pane checks:
    - Reload mid-game restores embers, probes and attempts.
    - Winning today increments the streak.
    - `#/archive` lists #1 to today's number (#14 on Dec 14), and opening #3 plays and records separately.
    - `#/p/99` redirects to today.
    - Share puts the expected text on the clipboard (read back via `javascript_tool` with `navigator.clipboard.readText`, or check the toast).
    - The countdown matches the time to local midnight.
- **Scope:** `src/game/storage.ts`, `stats.ts`, `share.ts`, `src/ui/sheet.ts`, `src/ui/sheets/*`, `src/main.ts` (router), `tests/share.test.ts`, `stats.test.ts`.
- **Depends on:** 4.
- **Risk:** safe-autonomous.
- **Complexity:** standard.

### Step 6. Onboarding warm-up, How to Play, accessibility and reduced motion
- **What:**
  - `ui/warmup.ts`: the Day 0 board with live melt preview, coach hints, a success flourish (a mini version of the win sequence) and a "Play today's THAW" button. It is gated by `thaw:v1:onboarded` and replayable from Help.
  - The How to Play sheet with mini SVG illustrations, the score formula and the weekday ramp.
  - Reduced-motion audit of every sequence per 1.10, plus the settings toggle.
  - aria labels per cell ("Row 3, column 5, ice, hardness 2, ember placed").
  - Focus trap in sheets.
  - Colorblind check: diff marks are distinguishable by icon alone.
- **Verify:**
  - In a fresh profile (`localStorage.clear()` then reload), the warm-up appears and can be solved in under 30 seconds of clicks. Completing it lands on today's puzzle, and reloading does not show it again.
  - With reduced motion emulated (CSS media emulation via `javascript_tool` override, or the settings toggle), a full melt shows no particles or shake and finishes in about N x 250ms.
  - Tab order reaches every control, and Esc closes sheets.
  - The console has no errors.
- **Scope:** `src/ui/warmup.ts`, `src/ui/sheets/help.ts`, `src/fx/motion.ts`, `src/ui/board.ts`, `src/styles/*`.
- **Depends on:** 5.
- **Risk:** safe-autonomous.
- **Complexity:** standard.

### Step 7. Browser verification and polish pass
- **What:**
  - Run a production build through `vite preview` (Browser pane, preview config).
  - Do a full scripted pass on desktop (1280x800) and mobile (375x812 preset), and a tablet (768) glance.
  - Add a `?perf` flag that records rAF frame deltas during the melt and win sequences and exposes `window.__thawPerf = {p50, p95, max, frames}`.
  - Keep the Browser pane in the foreground for timing, since a hidden pane runs as a background page and skews the numbers.
  - Fix every visual rough edge found: alignment, clipping of glows at the board edge (the tray needs padding for the glow bleed), font loading flashes, sheet overscroll on iOS, and tap delay.
  - Add the meta tags: description, theme-color `#060A13`, `apple-mobile-web-app-capable` and favicon.
- **Verify:**
  - `npm run build` exits 0, and `npm test` and `npm run validate` exit 0.
  - On both viewports:
    - The console shows zero errors and zero warnings (`read_console_messages` with `onlyErrors`).
    - No horizontal scroll, and all controls are reachable without scrolling at 375x812.
    - The full win flow and the full loss flow complete.
  - Perf: desktop `__thawPerf.p95 <= 18ms` and `max <= 34ms` during the melt and win sequences.
  - Bundle check: `du -h dist/assets/*.js` shows JS gzip under 60 KB (`gzip -c | wc -c`).
- **Scope:** any `src/**` fixes, `index.html`, `public/favicon.svg`.
- **Depends on:** 6.
- **Risk:** safe-autonomous.
- **Complexity:** standard.

### Step 8. README, Devpost copy, final deploy and live verification
- **What:**
  - Freeze the generator: regenerate `tests/golden.json` one last time if the generator changed since step 2, and add a note in the README that puzzles are frozen from launch.
  - Write `README.md`:
    - Hero line and a link to the live game.
    - How to play: 5 short bullets plus the score formula.
    - The daily loop: puzzle number, streak, archive, share.
    - How puzzles are generated and guaranteed unique (the OR-of-masks trick, in two sentences).
    - Tech stack, and local dev commands (`npm ci`, `npm run dev`, `npm test`, `npm run validate`).
    - A **"Devpost description"** section the user can paste: an inspiration paragraph ("Meltdown played in reverse"), what it does, how we built it, challenges (uniqueness, smooth motion on phones), what is next, plus a "How to play" block. No em dashes.
  - Commit, push, and watch the deploy.
- **Verify:**
  - `gh run watch --exit-status` succeeds.
  - `curl -s https://suryabhattiprol.github.io/thaw/ | grep -c THAW` is at least 1.
  - The live URL in the Browser pane at 375 and 1280 loads today's puzzle (#14 to #16 depending on the date) with no console errors, and the asset requests all return 200 (`read_network_requests`, which catches base-path 404s).
  - The warm-up appears in a fresh profile, and one full game plays through on the live site.
  - Report to the user:
    - Live URL: https://suryabhattiprol.github.io/thaw/
    - Source URL: https://github.com/suryabhattiprol/thaw
    - The README Devpost section.
- **Scope:** `README.md`, `tests/golden.json` (if needed).
- **Depends on:** 7.
- **Risk:** safe-autonomous (pushing to the user-requested public repo). The Devpost submission itself is out of scope, and the user submits it.
- **Complexity:** standard.

Suggested schedule:
- Dec 14: steps 1 to 3.
- Dec 15: steps 4 and 5.
- Dec 16 morning: step 6.
- Dec 16 afternoon: steps 7 and 8, live by 6:00pm CST.

THAW is not yet a ClaudeVault project. After shipping, offer once to record it there. That is not part of this plan.

---

## 3. Risks
- **Generator rejection loops or dull puzzles.** Some day profiles may rarely satisfy uniqueness plus near-misses, or may produce blob-shaped sculptures. Mitigations:
  - The retry cap and deterministic relaxation.
  - `npm run validate` reports the relax count and timing.
  - Eyeball 10 puzzles via `npm run solve`.
  - Tune the N ranges and rock counts in `difficulty.ts` before freezing.
- **Changing published puzzles.** Any generator edit after the first deploy alters days already played. The golden hash test blocks it. Freeze at step 8.
- **Mobile performance.** Backdrop-filter, filters on many cells and too many particles can drop frames on phones. Mitigations:
  - Animate only transform and opacity per cell, with a single filter on the board wrapper for the loss.
  - Cap particles at 256 and DPR at 2.
  - Never animate box-shadow.
  - Measure with `?perf` before step 8.
- **iOS Safari quirks.** `100vh` jumps (use `dvh`), double-tap zoom (`touch-action: manipulation`), clipboard needing a user gesture (share only inside the click handler), and `linear()` easing missing on iOS below 17.2 (`@supports` fallback).
- **GitHub Pages base path.** A wrong `base` leaves a blank page with asset 404s. Step 1 deploys a placeholder early, and step 8 checks network requests on the live URL.
- **Date edge cases.** DST and timezone around midnight. Use date components and `Date.UTC` math only, with tests at the boundaries. Players in different time zones can see different puzzles near midnight, which is expected (Wordle model).
- **localStorage unavailable** (private mode, quota). The try/catch in-memory fallback keeps the game playable.
- **Time.** About 2.5 days from Dec 14. Steps 4 and 3 are the heaviest. If step 4 is not done by midday Dec 15, start the cut list.
- **Hidden Browser pane skews timing.** Bring the pane to the foreground before perf measurement.

## 4. Cut list (drop in this order if time runs short)
1. Tablet-specific layout tuning (mobile and desktop only).
2. Rock corner-chip variation and the facet lines on h2 and h3 ice (keep shades and dots).
3. Loss sequence replay of the correct melt at 2x (keep ember ignition and the final state).
4. Score histogram in the stats sheet (keep played, win %, current and max streak).
5. Settle shimmer on unmelted cells and the win light sweep (keep bloom, ember flare and burst).
6. `navigator.share` path (clipboard only).
7. Spring `linear()` generator (use the cubic-bezier fallbacks everywhere).
8. Keyboard arrow-key grid navigation (keep tabbable buttons and Enter).
9. Midnight rollover toast (keep the countdown).

Never cut, because these carry the judging weights:
- Unique-solution validation and the golden freeze.
- The hour-by-hour melt animation with skip.
- The diff overlay and probes.
- The Day 0 warm-up.
- Streak, countdown, archive and share.
- The result sheet with answer reveal.
- Reduced-motion support.
- The live deploy.

---

## Progress log
- Step 1 done: repo public at github.com/suryabhattiprol/thaw, Pages workflow live.
- Step 2 done: engine, solver, generator, golden freeze. 730/730 valid, unique, relaxed 0, p95 about 3ms.
- Steps 3 to 6 done (merged): visual system, board, melt choreography, probes, diff overlay, daily loop, sheets, warm-up, reduced motion, keyboard, aria. Deviations: toasts moved to the top (they covered controls); archive, stats and help are sheets rather than routes.
- Step 7 partial: desktop and 375px flows verified in the Browser pane (win, loss, skip, share, reduced motion, no overflow). Frame-time measurement NOT verified: the pane renders throttled at about 1 fps when the Claude window is not in front.
- Step 8: README and Devpost copy written; deploy pending verification.
