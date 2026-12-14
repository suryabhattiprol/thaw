# THAW

**A daily meltdown, played in reverse.** Every midnight a new ice sculpture freezes. Hidden embers melted it this morning. Find where they started.

**Play:** https://suryabhattiprol.github.io/thaw/

Built for [Meltdown Hacks](https://meltdown-hacks.devpost.com/).

## How to play

- The board shows what is left after the heat ran for a few hours: ice, melted water and rocks.
- Heat spreads one cell at a time. Thin ice (1 dot) takes 1 hour to melt, thick ice (3 dots) takes 3. Rocks block heat completely.
- **The goal:** hidden fires burned for a few hours and melted the water inside the dashed outline. Find where each fire started.
- Place your fires (1 to 3) where you think they started, then press **Test fires** to replay the heat from your spots.
- After each test, red rings should have melted and blue rings should have stayed frozen. You get 4 tests.
- Stuck? Use a **Clue** on a water spot to read the exact hour it melted (0h means a fire started there). Each clue costs a point.

**Score = clues + tests.** Lower is better.

## Modes

- **Interactive intro.** The very first visit (remembered with a first-party cookie and local storage, skippable) walks you through heat, thick ice, rocks, working backwards, and one real practice puzzle, then lands on the home page.
- **Daily challenge.** One sculpture a day, the same for everyone, with streaks and an archive.
- **The Journey: 200 levels across 10 towns.** Travel a winding map from Frostford (5x5, one fire) through Snowmere, Icicle Bay, Pinecrest, Glacier Point, Northwind, Aurora Hollow, Polaris and Permafrost Keep to The Frozen Crown (7x7, three fires, six-hour burns). Each town has 20 levels that ramp up, a finale level, and a town-complete celebration that unlocks the next town. Earn up to 3 stars per level: 3 for solving on the first test with at most one clue.
- **Endless.** Back-to-back sculptures that keep getting harder. One frozen board ends the run.
- **Rewards that pop.** Every solve ripples a bright cell-by-cell cascade with rising chimes and floating points, then a full-screen headline (FLAWLESS, PERFECT, CLUTCH) with confetti. Bonuses for a perfect melt, no probes and a quick thaw, a win-streak multiplier up to x3, and XP that levels you up with a fanfare.
- **Leaderboards.** Today's daily (lowest score), total level stars, and longest endless run.
- **Sign up with just a username.** No email or password: the device keeps a secret key, which you can copy to sign in on another device.

## The daily loop

- Puzzle #1 was Dec 1, 2026. Everyone gets the same puzzle on the same date, with a new one at local midnight.
- Difficulty ramps through the week: Monday is 2 embers and a short melt, Saturday is 3 embers and a long one.
- Win streaks, a score histogram, a spoiler-free share card, and an archive of every past day (archive games never touch your streak).
- First visit starts with a 20-second interactive warm-up instead of a rules page.

## How every puzzle is guaranteed fair

Puzzles are generated in the browser from the date, so there is no server and no puzzle file. A cell melts when some ember's weighted distance to it is at most the hour count, so the melted area of any guess is just the bitwise OR of each ember's own melted area. Each cell's area fits in a 49-bit mask, which lets the generator test every possible placement in milliseconds and keep only boards with **exactly one** solution, where every ember matters and several near misses exist. `npm run validate` checks the first 730 days, and a golden-hash test freezes every published puzzle.

## Backend

Accounts and leaderboards live in Supabase. The `thaw_players` and `thaw_scores` tables have row level security on with no policies, so the public key cannot read or write them directly. Everything goes through five `SECURITY DEFINER` functions: `thaw_username_available`, `thaw_register`, `thaw_whoami`, `thaw_submit` and `thaw_leaderboard`. Device keys are stored only as SHA-256 hashes, usernames are filtered for profanity, and score submissions are range-checked and only ever improve a player's best.

## Tech

Vite and strict TypeScript, no framework and no runtime dependencies besides self-hosted fonts (Fredoka). Every texture is procedural: frosty cracked ice, layered ice sides, granite rock and a 24-frame looping fire are painted on canvases at startup, ice floes get seeded jagged outlines, and the background is a live WebGL night ocean that also shows through melted cells. The board is a layered DOM grid. Animation uses the Web Animations API, CSS transitions with spring easings generated as `linear()` curves, and one pooled canvas for steam and sparks. Everything animates only `transform` and `opacity`, and `prefers-reduced-motion` is fully respected.

```bash
npm ci
npm run dev        # local dev server
npm test           # engine, rules, share text, stats, golden freeze
npm run validate   # generate and verify puzzles #1 to #730
npm run solve 16   # print a puzzle and its answer (spoilers)
```

Puzzles are frozen from launch: `tests/golden.json` pins puzzles #1 to #60, so a generator change cannot silently rewrite days people already played.

## Devpost description

**Inspiration.** The theme was Meltdown, so we asked what a meltdown looks like when you play it backwards. You do not cause the melt. You arrive after it, look at what survived, and work out where the heat came from.

**What it does.** THAW is a daily deduction puzzle. Each day shows an ice sculpture left behind after hidden embers burned for a few hours. Heat spreads through the grid, slowed by harder ice and blocked by rock. Players place embers, press Melt to watch their guess replay hour by hour, and read a diff overlay that shows exactly which cells were wrong. Thermal probes reveal when a single cell melted, at a cost. Score is probes plus melts, so every day has a clear, comparable result to share.

**How we built it.** A pure TypeScript engine runs weighted shortest paths over a 7x7 grid. Because a guess's melted area is the union of each ember's own area, we store areas as bitmasks and brute-force every placement, which lets the generator guarantee a unique answer for every day. The front end is a hand-built DOM grid with layered glass ice, a traced SVG outline of the target, Web Animations choreography and a canvas particle layer for steam and sparks.

**Challenges.** Making sure every puzzle is solvable and has exactly one answer, without a server. Making the melt feel physical and smooth on phones, which meant animating only transform and opacity and pooling particles. Teaching a new rule in seconds, which is why the game opens with a playable warm-up instead of instructions.

**What we learned.** A daily game lives or dies on the first minute and on fairness. Proving uniqueness up front changed how confident we could be in every board.

**What is next.** A global "solved today" counter, a hard mode with no probes, and weekly themed sculptures.

**How to try it.** Open https://suryabhattiprol.github.io/thaw/ on a phone or desktop. The warm-up teaches the rule in about 20 seconds, then today's puzzle starts. The archive button lets you play every past day.
