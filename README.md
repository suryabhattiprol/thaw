# THAW

**A daily meltdown, played in reverse.** Every day a new ice sculpture appears. Hidden fires melted part of it overnight. Work backwards from what is left and find where each fire started.

**Play:** https://suryabhattiprol.github.io/thaw/ (phone or desktop, no install, no account needed)

Built for [Meltdown Hacks](https://meltdown-hacks.devpost.com/).

**Demo video (1.5 min):** https://github.com/suryabhattiprol/thaw/releases/download/demo-video/thaw-demo.mp4 · **Screenshots:** [`media/screenshots`](media/screenshots)

## How to play

1. The board shows ice, melted water and rocks. The **dashed line** marks the water the hidden fires melted.
2. Heat spreads one block at a time. Each dot on a block is one hour: thin ice (1 dot) melts in 1 hour, thick ice (3 dots) in 3. Rocks block heat.
3. Tap where you think each fire started, then press **Test fires**. The heat replays hour by hour from your spots.
4. After a test, **red rings** should have melted and **blue rings** should have stayed frozen. Move your fires and test again. You get 4 tests.
5. Stuck? Tap **Clue**, then any water block, to see the exact hour it melted. **0h** means a fire started right there. Each clue costs a point.

**Score = tests + clues. Lower is better.** Every board has exactly one answer.

## The daily is the main event

- **One sculpture a day, the same for everyone.** Puzzle #1 was Dec 1, 2026. A new one arrives at local midnight, with a countdown on the home page.
- **Today's twist.** From Dec 14 every daily has one rule change, shown on the home page, in a card above the board and in a pop-up the first time you open it:
  - **Diagonal Heat:** heat also spreads diagonally.
  - **East / West / North / South Wind:** heat moving with the wind is 1 hour faster, against it 1 hour slower. Wind streaks drift across the board.
  - **Cracked Rocks:** heat can pass through rocks in 4 hours (rocks still never melt).
  - **Flash Freeze:** thick ice blocks heat like rock, and fires cannot start on it.
  - **Two Tests:** only 2 tests instead of 4.
  - **No Clues:** clues are switched off.

  The generator, solver and replay all obey the twist, so every twisted board is still proven to have exactly one answer.
- **Weekly themes.** Each week has a theme (Gale Week, Deep Freeze Week, Wildfire Week, Aurora Week) that sets the week's line-up of twists, with a 7-dot tracker on the home page.
- **The daily pays the most.** A daily solve earns 3x points plus a Daily challenge bonus and a twist bonus, on top of streak multipliers.
- **Come back tomorrow:** win streaks, a score histogram, a spoiler-free share card (it includes the twist), an archive of every past day, and a daily leaderboard.
- Difficulty ramps through the week: Monday is gentle (2 fires, short burn), Saturday is the hardest (3 fires, long burn).

## More ways to play

- **The Journey:** 200 levels across 10 towns on one living, scrolling map (Frostford to The Frozen Crown), each town with its own animated scene and landmark. Pick a level on the map, read its details in the side panel, press Play. Clearing a level plays an unlock animation into the next one.
- **Endless:** back-to-back sculptures that keep getting harder. One frozen board ends the run.
- **Interactive intro:** the first visit teaches the rules in 7 short hands-on steps (skippable, replayable from the home page).
- **Leaderboards:** today's daily (lowest score), total level stars, and longest endless run. While a board has fewer than 5 real entries it shows a few clearly labelled sample rows, which are never ranked with real players and disappear once real scores come in.
- **Sign up with just a username.** No email or password: the device keeps a secret key you can copy to another device.

## How every puzzle is guaranteed fair

Puzzles are generated in the browser from the date, so there is no puzzle file. A block melts when some fire's weighted distance to it is at most the hour count, so the melted area of any guess is the bitwise OR of each fire's own area. Each area fits in a 49-bit mask, which lets the generator test every possible placement in milliseconds and keep only boards with **exactly one** solution, where every fire matters and several near misses exist. Twists change the distance rules (diagonal steps, wind costs, passable rocks, blocking thick ice) before this check runs. `npm run validate` checks the first 730 days and all 200 levels, and a golden test freezes puzzles #1 to #60 so published days cannot change by accident.

## Smooth on slow devices

A frame-time probe watches the first seconds of play. If frames stay slow, THAW switches to a lighter mode: the ocean background renders smaller and at half the frame rate, the journey map drops resolution, snow and particles, confetti is reduced and heavy blur effects are turned off. Add `?lowfx` or `?hifx` to the URL to force either mode.

## Tech

Vite and strict TypeScript, no framework. Every texture is procedural (ice, rock, a 24-frame fire), the background is a WebGL ocean shader, the board is a layered DOM grid animated with the Web Animations API, and the journey map is a single Canvas 2D world. Only `transform` and `opacity` animate on the board, and `prefers-reduced-motion` is respected.

Accounts and leaderboards use Supabase. The tables have row level security with no policies; everything goes through five `SECURITY DEFINER` functions, device keys are stored only as SHA-256 hashes, and submitted scores are range-checked. Scores are reported by the browser, so the leaderboard is for fun, not proof.

```bash
npm ci
npm run dev        # local dev server
npm test           # engine, rules, share text, stats, golden freeze
npm run validate   # generate and verify every daily, level and endless board
npm run solve 16   # print a puzzle and its answer (spoilers)
npx tsx scripts/smoke-town.ts 3   # headless check of one journey town scene
```

## Credits

- **Design and development:** Surya ([@suryabhattiprol](https://github.com/suryabhattiprol)).
- **AI assistance:** much of the code, art scenes and copy was written with Anthropic's Claude (Claude Code), including parallel Claude Haiku agents that drew the nine journey towns from a shared brief, all reviewed and directed by the author.
- **Font:** [Fredoka](https://github.com/hafontia/Fredoka-One), Copyright 2016 The Fredoka Project Authors, SIL Open Font License 1.1, self-hosted via [Fontsource](https://fontsource.org/).
- **Libraries and services:** [Vite](https://vitejs.dev/) (MIT), [TypeScript](https://www.typescriptlang.org/) (Apache 2.0), [Vitest](https://vitest.dev/) (MIT), [Supabase](https://supabase.com/) for accounts and leaderboards, GitHub Pages for hosting.
- **Art and sound:** all textures, scenes and sound effects are generated in code at runtime; no third-party images or audio. The demo video soundtrack is an original piece made for this project.

## Devpost description

**Inspiration.** The theme was Meltdown, so we asked what a meltdown looks like played backwards. You do not cause the melt. You arrive after it, look at what survived, and work out where the heat came from.

**What it does.** THAW is a daily deduction puzzle. Each day shows an ice sculpture after hidden fires burned for a few hours. Heat spreads block by block, slowed by thicker ice and blocked by rock. You place fires where you think they started and press Test fires to replay the heat hour by hour; red and blue rings show exactly which blocks were wrong. Clues reveal the hour a block melted, at a cost. Every day also has **today's twist**, one rule change such as wind that speeds heat one way, diagonal spread or cracked rocks, inside a weekly theme. The daily pays triple points, keeps your streak, and gives a spoiler-free share card. Beyond the daily there is a 200-level journey across 10 animated towns and an endless mode.

**How we built it.** A TypeScript engine runs weighted shortest paths over the grid. Because a guess's melted area is the union of each fire's own area, areas are stored as bitmasks and every placement is brute-forced, so the generator can prove each day (twist included) has exactly one answer, with no server. The front end is hand-built: a layered DOM board with Web Animations choreography, procedural textures, a WebGL ocean, and a Canvas 2D journey map. Supabase stores usernames and scores behind security-definer functions.

**Challenges.** Keeping every twisted puzzle fair and uniquely solvable. Teaching a new rule fast, which is why the game opens with a hands-on intro and every twist is explained on the board. Staying smooth on low-end laptops, which led to an automatic quality drop.

**What we learned.** A daily game lives or dies on the first minute and on fairness. Proving uniqueness up front made every board, and every twist, trustworthy.

**What is next.** A global "solved today" counter, a hard mode without clues, and themed sculpture shapes for each week.

**How to try it.** Open https://suryabhattiprol.github.io/thaw/ on a phone or desktop. The intro takes about a minute (or skip it), then press Play today on the home page. Read today's twist, place your fires, and press Test fires. Past dailies, the journey and endless mode are on the home page too. Source: https://github.com/suryabhattiprol/thaw

**Built with AI assistance.** See Credits above.
