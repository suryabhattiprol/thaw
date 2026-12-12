import { allDistanceMaps } from '../engine/dijkstra';
import { maskEq, maskHas } from '../engine/grid';
import { maskFromTimes, meltTimes } from '../engine/sim';
import { WARMUP } from '../engine/warmup';
import { EASE_OUT, anim, reducedMotion, wait } from '../fx/motion';
import { BoardView } from './board';
import { sfx } from '../fx/sound';
import { ICON } from './icons';

const HINTS = [
  'Heat spreads from an ember. Thicker ice (more dots) slows it down.',
  'Match the dashed outline exactly. Tap another cell to move the ember.',
  'Close. Thick ice holds the heat back, so look where it melted far.',
];

export class WarmupScreen {
  readonly root: HTMLElement;
  private board: BoardView;
  private coach: HTMLElement;
  private cta: HTMLButtonElement;
  private tries = 0;
  private solved = false;
  private maps = allDistanceMaps(WARMUP.board);
  private target = maskFromTimes(this.maps[WARMUP.ember]!, WARMUP.hours);

  constructor(private done: () => void) {
    this.board = new BoardView(WARMUP.board);
    this.board.setMode('preview');
    this.root = document.createElement('main');
    this.root.className = 'warmup';
    this.root.innerHTML = `
      <div><div class="warmup__kicker">Day 0 · Warm-up</div><h2>Where did the ember start?</h2></div>
      <div class="chips"><span class="chip">1 ember</span><span class="chip">Heat ran <b>${WARMUP.hours}h</b></span></div>`;
    this.coach = document.createElement('div');
    this.coach.className = 'coach';
    this.coach.innerHTML = `<span>${HINTS[0]}</span>`;
    const foot = document.createElement('div');
    foot.className = 'warmup__foot';
    foot.innerHTML = `<button class="btn btn-primary" disabled><span>Tap a cell to place the ember</span></button><button class="linkbtn" data-act="skip">Skip to today's puzzle</button>`;
    this.cta = foot.querySelector('button')!;
    this.cta.addEventListener('click', () => this.solved && this.done());
    foot.querySelector('[data-act="skip"]')!.addEventListener('click', () => this.done());
    this.root.append(this.board.stage, this.coach, foot);
    this.board.onCell = (i) => void this.place(i);
    this.board.drawContour(this.target);
    requestAnimationFrame(() => {
      this.board.drawContour(this.target);
      this.board.showContour(true);
    });
  }

  destroy(): void {
    this.board.destroy();
  }

  private hint(text: string): void {
    const span = document.createElement('span');
    span.textContent = text;
    this.coach.replaceChildren(span);
    anim(span, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: EASE_OUT });
  }

  private async place(i: number): Promise<void> {
    if (this.solved) return;
    this.tries++;
    this.board.setEmbers([i]);
    const times = meltTimes(WARMUP.board, [i], this.maps);
    const mask = maskFromTimes(times, WARMUP.hours);
    // live preview: melt in time order, refreeze instantly
    this.board.setWater(mask, { stagger: (c) => (maskHas(mask, c) ? 40 + times[c]! * 70 : 0) });
    if (maskEq(mask, this.target)) {
      this.solved = true;
      setTimeout(() => sfx.win(), reducedMotion() ? 50 : 420);
      await wait(reducedMotion() ? 50 : 420);
      this.hint('That\'s it. You found the ember. Now try the real thing.');
      await this.board.winFx([i], times, WARMUP.hours);
      this.cta.disabled = false;
      this.cta.innerHTML = `${ICON.play}<span>Play today's THAW</span>`;
      anim(this.cta, [{ transform: 'scale(.94)' }, { transform: 'scale(1)' }], { duration: 400, easing: 'cubic-bezier(0.34,1.56,0.64,1)' });
      this.cta.focus({ preventScroll: true });
    } else {
      this.hint(this.tries >= 3 ? HINTS[2]! : HINTS[1]!);
    }
  }
}
