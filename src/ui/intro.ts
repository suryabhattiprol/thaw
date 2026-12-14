import { allDistanceMaps } from '../engine/dijkstra';
import { generateEndless } from '../engine/generate';
import { type Board, type Hardness, EMPTY, maskEq, maskHas } from '../engine/grid';
import { maskFromTimes, meltTimes } from '../engine/sim';
import { WARMUP } from '../engine/warmup';
import { EASE_IN, EASE_OUT, anim, reducedMotion, wait } from '../fx/motion';
import { sfx } from '../fx/sound';
import { getMe } from '../game/account';
import { openAccount } from './account-sheets';
import { BoardView } from './board';
import { GameScreen } from './game-screen';
import { ICON } from './icons';
import { hourColor, hourInk } from './hours';

const el = (html: string): HTMLElement => {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  return d.firstElementChild as HTMLElement;
};

const board5 = (rows: number[][]): Board => ({ size: 5, hardness: rows.flat() as Hardness[] });

type Step =
  | { kind: 'sandbox'; kicker: string; title: string; text: string; after: string; board: Board; hours: number }
  | { kind: 'match'; kicker: string; title: string; text: string; after: string; retry: string }
  | { kind: 'clue'; kicker: string; title: string; text: string; board: Board; fire: number; hours: number }
  | { kind: 'game'; kicker: string; title: string; text: string }
  | { kind: 'finish'; kicker: string; title: string; text: string };

const STEPS: Step[] = [
  {
    kind: 'sandbox',
    kicker: 'Step 1 · Heat',
    title: 'Fire melts ice',
    text: 'Tap any block to light a fire, then watch the heat spread one block per hour. Tap the fire again to pick it up.',
    after: 'Heat ran for 2 hours, so it melted everything up to 2 blocks away. Tap the fire to pick it up and try another spot, or go on.',
    board: board5([
      [1, 1, 1, 1, 1],
      [1, 1, 1, 1, 1],
      [1, 1, 1, 1, 1],
      [1, 1, 1, 1, 1],
      [1, 1, 1, 1, 1],
    ]),
    hours: 2,
  },
  {
    kind: 'sandbox',
    kicker: 'Step 2 · Thickness',
    title: 'Thick ice is slow',
    text: 'Dots show how thick a block is. Heat needs one hour per dot to get through. Light a fire beside the thick wall.',
    after: 'See how the 3-dot wall held the heat back? Thick ice shapes every sculpture.',
    board: board5([
      [1, 1, 3, 1, 1],
      [1, 1, 3, 1, 1],
      [1, 2, 3, 2, 1],
      [1, 1, 3, 1, 1],
      [1, 1, 3, 1, 1],
    ]),
    hours: 3,
  },
  {
    kind: 'sandbox',
    kicker: 'Step 3 · Rocks',
    title: 'Rocks block heat',
    text: 'Dark rocks never melt, and heat cannot pass through them. Light a fire and watch it flow around.',
    after: 'Heat has to go the long way around rocks, so they leave sharp edges in the ice.',
    board: board5([
      [1, 1, 1, 1, 1],
      [1, 0, 0, 0, 1],
      [1, 1, 2, 1, 1],
      [1, 0, 0, 0, 1],
      [1, 1, 1, 1, 1],
    ]),
    hours: 3,
  },
  {
    kind: 'match',
    kicker: 'Step 4 · Work backwards',
    title: 'Now play detective',
    text: 'In the real game you only see the result. A hidden fire burned for 3 hours and melted the dashed area. Tap where you think it started. Tap your fire again to pick it up.',
    after: "That's the whole idea: you see the meltdown, you find the source.",
    retry: 'Not quite. Thick blocks hold heat back, so look for where the melt reaches furthest.',
  },
  {
    kind: 'clue',
    kicker: 'Step 5 · Clues',
    title: 'Read the heat',
    text: 'Clues tell you WHEN a water spot melted. Tap any water spot inside the dashed line. The number is the hour it melted: the smaller the number, the closer the fire. Find the 0h spot.',
    board: board5([
      [1, 1, 2, 1, 1],
      [2, 1, 1, 1, 1],
      [1, 1, 1, 1, 2],
      [1, 2, 1, 1, 1],
      [1, 1, 1, 2, 1],
    ]),
    fire: 7,
    hours: 3,
  },
  {
    kind: 'game',
    kicker: 'Step 6 · The real thing',
    title: 'Clue, then test',
    text: 'A real puzzle. Tap Clue, then a water spot, to read its hour. Follow the numbers down to 0h, place your fire there, and press Test fires.',
  },
  {
    kind: 'finish',
    kicker: "You're ready",
    title: 'Go thaw something',
    text: 'Every puzzle: find the hidden fires that melted the dashed area. You get 4 tests, and clues cost a point, so trust your eyes when you can.',
  },
];

export class IntroScreen {
  readonly root: HTMLElement;
  private stageHost: HTMLElement;
  private dots: HTMLElement[] = [];
  private back: HTMLButtonElement;
  private next: HTMLButtonElement;
  private i = 0;
  private done = false;
  private current: { destroy(): void } | null = null;
  private keyHandler = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && this.done && !document.querySelector('.sheet-root') && document.activeElement?.tagName !== 'BUTTON') void this.go(1);
  };

  constructor(private finish: () => void) {
    this.root = el(`<main class="intro">
      <div class="intro__top">
        <div class="intro__dots" role="progressbar" aria-valuemin="1" aria-valuemax="${STEPS.length}"></div>
        <button class="pill pill--skip" data-act="skip"><span>Skip intro</span>${ICON.back.replace('<svg', '<svg style="transform:scaleX(-1)"')}</button>
      </div>
      <div class="intro__stage"></div>
      <div class="intro__nav">
        <button class="btn" data-act="back">${ICON.back}<span>Back</span></button>
        <button class="btn btn-primary" data-act="next"><span>Next</span></button>
      </div>
    </main>`);
    const dotWrap = this.root.querySelector('.intro__dots')!;
    STEPS.forEach(() => {
      const d = el(`<i></i>`);
      this.dots.push(d);
      dotWrap.appendChild(d);
    });
    this.stageHost = this.root.querySelector('.intro__stage')!;
    this.back = this.root.querySelector('[data-act="back"]')!;
    this.next = this.root.querySelector('[data-act="next"]')!;
    this.back.addEventListener('click', () => void this.go(-1));
    this.next.addEventListener('click', () => void this.go(1));
    this.root.querySelector('[data-act="skip"]')!.addEventListener('click', () => this.finish());
    document.addEventListener('keydown', this.keyHandler);
    this.show(0, 0);
  }

  destroy(): void {
    this.current?.destroy();
    document.removeEventListener('keydown', this.keyHandler);
  }

  private setDone(v: boolean): void {
    this.done = v;
    this.next.disabled = !v;
    if (v && !reducedMotion()) anim(this.next, [{ transform: 'scale(.96)' }, { transform: 'scale(1.03)' }, { transform: 'none' }], { duration: 420, easing: EASE_OUT });
  }

  private async go(dir: number): Promise<void> {
    const to = this.i + dir;
    if (to < 0) return;
    if (to >= STEPS.length) return this.finish();
    if (dir > 0 && !this.done) return;
    sfx.whoosh();
    const old = this.stageHost.firstElementChild as HTMLElement | null;
    if (old && !reducedMotion()) {
      await anim(old, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${dir > 0 ? -28 : 28}px)` }], { duration: 180, easing: EASE_IN, fill: 'forwards' })?.finished.catch(() => {});
    }
    this.show(to, dir);
  }

  private show(i: number, dir: number): void {
    this.current?.destroy();
    this.current = null;
    this.i = i;
    this.dots.forEach((d, k) => {
      d.classList.toggle('is-on', k === i);
      d.classList.toggle('is-done', k < i);
    });
    this.root.querySelector('.intro__dots')!.setAttribute('aria-valuenow', String(i + 1));
    const step = STEPS[i]!;
    this.back.style.display = i === 0 ? 'none' : '';
    (this.root.querySelector('.intro__nav') as HTMLElement).style.display = step.kind === 'game' ? 'none' : '';
    this.next.innerHTML = step.kind === 'finish' ? `${ICON.play}<span>Let's go</span>` : '<span>Next</span>';
    const card = el(`<section class="lesson">
      <div class="lesson__kicker"></div>
      <h2 class="lesson__title"></h2>
      <p class="lesson__text"></p>
      <div class="lesson__body"></div>
    </section>`);
    card.querySelector('.lesson__kicker')!.textContent = step.kicker;
    card.querySelector('.lesson__title')!.textContent = step.title;
    const text = card.querySelector<HTMLElement>('.lesson__text')!;
    text.textContent = step.text;
    const body = card.querySelector<HTMLElement>('.lesson__body')!;
    this.stageHost.replaceChildren(card);
    if (!reducedMotion())
      anim(card, [{ opacity: 0, transform: `translateX(${dir >= 0 ? 28 : -28}px)` }, { opacity: 1, transform: 'none' }], { duration: 320, easing: EASE_OUT });

    const say = (t: string) => {
      text.textContent = t;
      anim(text, [{ opacity: 0.2 }, { opacity: 1 }], { duration: 260 });
    };

    if (step.kind === 'sandbox') {
      this.setDone(false);
      const b = new BoardView(step.board);
      b.setMode('placing');
      const chip = el(`<div class="chips lesson__chips"><span class="chip">Heat runs <b>${step.hours}h</b></span></div>`);
      body.append(chip, b.stage);
      const maps = allDistanceMaps(step.board);
      let fire: number | null = null;
      b.onCell = async (c) => {
        if (step.board.hardness[c] === 0) {
          b.nudge(c);
          sfx.invalid();
          say('Fires cannot go on rock. Pick an ice block.');
          return;
        }
        if (c === fire) {
          fire = null;
          b.setEmbers([]);
          b.setWater(EMPTY, { stagger: (k) => Math.floor(k / 5) * 30 });
          say('Picked up! The ice freezes back. Tap any block to light the fire somewhere else.');
          return;
        }
        fire = c;
        b.setEmbers([c]);
        await b.playMelt([c], meltTimes(step.board, [c], maps), step.hours);
        say(step.after);
        this.setDone(true);
      };
      this.current = b;
    } else if (step.kind === 'match') {
      this.setDone(false);
      const b = new BoardView(WARMUP.board);
      b.setMode('placing');
      const maps = allDistanceMaps(WARMUP.board);
      const target = maskFromTimes(maps[WARMUP.ember]!, WARMUP.hours);
      const chip = el(`<div class="chips lesson__chips"><span class="chip">1 hidden fire</span><span class="chip">Heat ran <b>${WARMUP.hours}h</b></span></div>`);
      body.append(chip, b.stage);
      b.drawContour(target);
      requestAnimationFrame(() => {
        b.drawContour(target);
        b.showContour(true);
      });
      let tries = 0;
      let solved = false;
      let fire: number | null = null;
      b.onCell = async (c) => {
        if (solved) return;
        if (c === fire) {
          fire = null;
          b.setEmbers([]);
          b.setWater(EMPTY, { stagger: (k) => Math.floor(k / 4) * 30 });
          say('Picked up. Tap where you think the fire started.');
          return;
        }
        fire = c;
        tries++;
        b.setEmbers([c]);
        const times = meltTimes(WARMUP.board, [c], maps);
        const mask = maskFromTimes(times, WARMUP.hours);
        b.setWater(mask, { stagger: (k) => (maskHas(mask, k) ? 40 + times[k]! * 80 : 0) });
        if (maskEq(mask, target)) {
          solved = true;
          await wait(reducedMotion() ? 50 : 420);
          sfx.win();
          say(step.after);
          await b.winFx([c], times, WARMUP.hours);
          this.setDone(true);
        } else if (tries >= 2) {
          say(step.retry);
        }
      };
      this.current = b;
    } else if (step.kind === 'clue') {
      this.setDone(false);
      const b = new BoardView(step.board);
      b.setMode('probing');
      const maps = allDistanceMaps(step.board);
      const times = maps[step.fire]!;
      const target = maskFromTimes(times, step.hours);
      b.setWater(target);
      const scale = el(`<div class="clue-scale" aria-hidden="true"><span>closer</span></div>`);
      for (let h = 0; h <= step.hours; h++) {
        const t = el(`<i>${h}h</i>`);
        t.style.setProperty('--hc', hourColor(h));
        t.style.setProperty('--hi', hourInk(h));
        scale.appendChild(t);
      }
      scale.appendChild(el(`<span>farther</span>`));
      body.append(scale, b.stage);
      b.drawContour(target);
      requestAnimationFrame(() => {
        b.drawContour(target);
        b.showContour(true);
      });
      let found = false;
      let clues = 0;
      b.onCell = (c) => {
        if (found) return;
        if (!maskHas(target, c)) {
          b.nudge(c);
          sfx.invalid();
          say('Clues only work on melted water. Tap a dark water spot inside the dashed line.');
          return;
        }
        clues++;
        const v = times[c]!;
        b.setProbe(c, v, true);
        if (v === 0) {
          found = true;
          b.setEmbers([c]);
          sfx.win();
          say(`Found it in ${clues} clue${clues === 1 ? '' : 's'}! 0h means the fire started right here. Every block of heat adds 1, so numbers always count down toward the fire.`);
          void b.winFx([c], times, step.hours);
          this.setDone(true);
        } else {
          say(`This spot melted at hour ${v}, so it is ${v} hour${v === 1 ? '' : 's'} of heat away from the fire. Try a neighbouring spot with a smaller number.`);
        }
      };
      this.current = b;
    } else if (step.kind === 'game') {
      this.setDone(false);
      const puzzle = generateEndless(0x7e57ab1e, 0);
      let state: import('../game/game').GameState | null = null;
      const g = new GameScreen({
        puzzle,
        load: () => state,
        save: (s) => (state = s),
        title: 'Practice',
        subtitle: `${puzzle.board.size}×${puzzle.board.size} · 1 fire`,
        onFinish: (s) => {
          say(
            s.status === 'won'
              ? `Solved with score ${s.probes.length + s.attempts.length}. Fewer clues and tests means a better score.`
              : 'Out of tests, so the answer is shown. You will get the hang of it. On to the last step.',
          );
          this.setDone(true);
        },
        onResults: () => void this.go(1),
        doneLabel: () => 'Continue',
      });
      g.root.classList.add('lesson__game');
      body.appendChild(g.root);
      this.current = g;
    } else {
      this.setDone(true);
      const modes = el(`<div class="finish">
        <div class="finish__row">${ICON.flame}<div><b>Daily challenge</b><span>One sculpture a day, the same for everyone. Keep your streak alive.</span></div></div>
        <div class="finish__row">${ICON.grid}<div><b>200 levels, 10 towns</b><span>Journey from little Frostford to The Frozen Crown. Boards grow and fires multiply as you travel.</span></div></div>
        <div class="finish__row">${ICON.infinity}<div><b>Endless</b><span>Back-to-back sculptures that keep getting harder. How far can you go?</span></div></div>
        <div class="finish__row">${ICON.trophy}<div><b>Leaderboards</b><span>Pick a username and see how you stack up.</span></div></div>
      </div>`);
      body.appendChild(modes);
      if (!getMe()) {
        const s = el(`<button class="nudge">${ICON.user}<span><b>Sign up now</b> to save your progress. Username only.</span></button>`);
        s.addEventListener('click', openAccount);
        body.appendChild(s);
      }
      if (!reducedMotion())
        modes.querySelectorAll<HTMLElement>('.finish__row').forEach((r, k) =>
          anim(r, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: 120 + k * 90, easing: EASE_OUT, fill: 'backwards' }),
        );
    }
  }
}
