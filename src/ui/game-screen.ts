import { msUntilLocalMidnight } from '../engine/date';
import type { Puzzle } from '../engine/generate';
import { meltMask, meltTimes } from '../engine/sim';
import { anim, wait } from '../fx/motion';
import {
  type GameState,
  maxTests,
  diffMarks,
  isRejection,
  melt,
  newGame,
  probe,
  toggleEmber,
} from '../game/game';
import { sfx } from '../fx/sound';
import { burst, confetti, flash } from '../fx/celebrate';
import { CELL_POINTS, type Reward, applyLoss, applyWin, getProgress } from '../game/rewards';
import { BoardView } from './board';
import { hourColor } from './hours';
import { ICON, PIP_DEFS, PIP_SVG } from './icons';
import { DIFF_COLOR, fmtCountdown } from './sheets';
import { toast } from './toast';
import { openSheet } from './sheet';
import { themeFor } from '../engine/twists';

/** Everything that differs between daily, level, endless and tutorial play. */
export interface ModeAdapter {
  puzzle: Puzzle;
  load(): GameState | null;
  save(s: GameState): void;
  title: string;
  subtitle: string;
  /** chips shown before the difficulty chip, such as a Home button */
  leadChips?: () => HTMLElement[];
  /** show a countdown to midnight once finished */
  countdown?: boolean;
  /** open results automatically when a finished game is reopened */
  resultsOnRestore?: boolean;
  /** called once, after the win or loss flourish (reward is set on wins) */
  onFinish(s: GameState, reward: Reward | null): void;
  /** the done-view button */
  onResults(s: GameState): void;
  doneLabel?: (s: GameState) => string;
}

type View = 'placing' | 'sim' | 'review' | 'done';

const multLabel = (m: number) => (Number.isInteger(m) ? String(m) : m.toFixed(1));

const html = (s: string): HTMLElement => {
  const d = document.createElement('div');
  d.innerHTML = s.trim();
  return d.firstElementChild as HTMLElement;
};

export class GameScreen {
  readonly root: HTMLElement;
  private p: Puzzle;
  private s: GameState;
  private board: BoardView;
  private view: View = 'placing';
  private probeMode = false;
  private hud!: HTMLElement;
  private chips: HTMLElement[] = [];
  private pips: HTMLElement[] = [];
  private probeCount!: HTMLElement;
  private hourEl!: HTMLElement;
  private btnProbe!: HTMLButtonElement;
  private btnClear!: HTMLButtonElement;
  private btnMain!: HTMLButtonElement;
  private live!: HTMLElement;
  private mission!: HTMLElement;
  private lastOff = 0;
  private countdownChip: HTMLElement | null = null;
  private timers: number[] = [];
  private keyHandler = (e: KeyboardEvent) => this.onKey(e);

  constructor(private mode: ModeAdapter) {
    this.p = mode.puzzle;
    this.s = mode.load() ?? newGame(mode.puzzle.number);
    this.board = new BoardView(this.p.board);
    this.root = this.build();
    this.board.onCell = (i) => this.onCell(i);
    this.restore();
    document.addEventListener('keydown', this.keyHandler);
  }

  destroy(): void {
    this.board.destroy();
    this.timers.forEach((t) => clearInterval(t));
    document.removeEventListener('keydown', this.keyHandler);
  }

  // ---------- build ----------

  private build(): HTMLElement {
    const root = html(`<main class="screen"></main>`);

    const meta = html(`<div class="meta">
      <div class="meta__title"><span class="meta__num"></span><span class="meta__date"></span></div>
      <div class="chips">
        <span class="chip"><i class="dot"></i><b>${this.p.label}</b></span>
        <span class="chip">Heat ran <b>${this.p.hours}h</b></span>
      </div>
    </div>`);
    this.mission = html(`<div class="mission" aria-live="polite"><span class="mission__icon">${ICON.search}</span><p class="mission__text"></p></div>`);
    meta.querySelector('.meta__num')!.textContent = this.mode.title;
    meta.querySelector('.meta__date')!.textContent = this.mode.subtitle;
    meta.querySelector<HTMLElement>('.dot')!.style.setProperty('--diff', DIFF_COLOR[this.p.label]!);
    const lead = this.mode.leadChips?.() ?? [];
    meta.querySelector('.chips')!.prepend(...lead);
    const prog = getProgress();
    if (prog.combo >= 1) {
      const c = html(`<span class="chip chip--combo" title="Win streak multiplier">${ICON.flame}<b>${prog.combo}</b><span>${prog.multiplier > 1 ? `x${multLabel(prog.multiplier)}` : 'streak'}</span></span>`);
      meta.querySelector('.chips')!.prepend(c);
    }

    this.hud = html(`<div class="hud" aria-label="Status">
      <div class="hud__group"><span class="hud__label">Fires</span><span class="ember-chips" style="display:flex;gap:6px"></span></div>
      <div class="hud__center">
        <div class="pips" aria-label="Melts left"></div>
        <div class="hour"><span class="hud__label">Hour</span><span class="hour__digits"><span class="roll"><span>0</span></span></span><span class="hud__label">of ${this.p.hours}</span></div>
      </div>
      <div class="hud__group"><span class="probe-count" aria-label="Clues used">${ICON.thermo}<span>0</span></span></div>
    </div>`);
    const chipWrap = this.hud.querySelector('.ember-chips')!;
    for (let i = 0; i < this.p.k; i++) {
      const c = html(`<i class="ember-chip"></i>`);
      this.chips.push(c);
      chipWrap.appendChild(c);
    }
    const pipWrap = this.hud.querySelector('.pips')!;
    pipWrap.insertAdjacentHTML('beforeend', PIP_DEFS);
    for (let i = 0; i < maxTests(this.p); i++) {
      const pip = html(`<span class="pip">${PIP_SVG}</span>`);
      this.pips.push(pip);
      pipWrap.appendChild(pip);
    }
    this.probeCount = this.hud.querySelector('.probe-count span')!;
    this.hourEl = this.hud.querySelector('.roll')!;

    const controls = html(`<div class="controls">
      <button class="btn" data-act="probe" aria-pressed="false" title="Clue (P)">${ICON.thermo}<span>Clue</span></button>
      <button class="btn" data-act="clear" title="Pick up all fires">${ICON.undo}<span>Clear</span></button>
      <button class="btn btn-primary" data-act="main" title="Test fires (M)"></button>
    </div>`);
    this.btnProbe = controls.querySelector('[data-act="probe"]')!;
    this.btnClear = controls.querySelector('[data-act="clear"]')!;
    this.btnMain = controls.querySelector('[data-act="main"]')!;
    this.btnProbe.addEventListener('click', () => this.toggleProbe());
    this.btnClear.addEventListener('click', () => this.clear());
    this.btnMain.addEventListener('click', () => this.main());

    this.live = html(`<div class="sr-only" aria-live="polite"></div>`);
    const legend = html(`<div class="legend" aria-hidden="true">
      <span><i class="lg lg--ice"><b></b><b></b></i>dots = hours to melt</span>
      <span><i class="lg lg--water"></i>melted</span>
      <span><i class="lg lg--rock"></i>blocks heat</span>
      <span><i class="lg lg--fire"></i>your fire</span>
    </div>`);
    const twistCard = this.buildTwist();
    root.append(meta, ...(twistCard ? [twistCard] : []), this.mission, this.hud, this.board.stage, legend, controls, this.live);
    return root;
  }

  // ---------- state sync ----------

  private restore(): void {
    const p = this.p;
    this.board.drawContour(p.target);
    requestAnimationFrame(() => this.board.drawContour(p.target));
    this.s.probes.forEach((c) => this.board.setProbe(c, p.times[c]!, false));
    if (this.s.status === 'playing') {
      this.board.setWater(p.target);
      this.board.setEmbers(this.s.placed, false);
      const last = this.s.attempts[this.s.attempts.length - 1];
      if (last) this.board.setMarks(diffMarks(p, meltMask(p.board, last.embers, p.hours)));
      this.board.showContour(true);
      this.setView('placing');
    } else {
      this.showFinal(false);
      if (this.mode.resultsOnRestore) this.timers.push(window.setTimeout(() => this.mode.onResults(this.s), 650));
    }
    this.syncHud(false);
  }

  private showFinal(animate: boolean): void {
    const p = this.p;
    this.board.setWater(p.target);
    this.board.setEmbers(p.embers, animate);
    this.board.setAnswer(p.embers);
    this.board.setMarks(null);
    if (this.s.status === 'won') this.board.showContour(true, true);
    else this.board.tray.classList.add('is-frozen', 'is-failed');
    this.setView('done');
    this.startCountdown();
  }

  private setView(v: View): void {
    this.view = v;
    if (v !== 'placing') this.probeMode = false;
    this.board.setMode(v === 'placing' ? (this.probeMode ? 'probing' : 'placing') : v);
    this.hud.classList.toggle('is-sim', v === 'sim');
    this.syncControls();
  }

  private syncMission(): void {
    const v = this.view;
    const k = this.p.k;
    const need = k - this.s.placed.length;
    const fires = (n: number) => `${n} fire${n === 1 ? '' : 's'}`;
    const left = maxTests(this.p) - this.s.attempts.length;
    let text: string;
    let tone = 'info';
    if (v === 'sim') text = `Burning your ${fires(k)} for ${this.p.hours} hours...`;
    else if (v === 'review') {
      tone = 'warn';
      text = `<b>${this.lastOff} block${this.lastOff === 1 ? '' : 's'} wrong.</b> Red ring: should have melted. Blue ring: should have stayed frozen. Move your fires and test again (${left} test${left === 1 ? '' : 's'} left).`;
    } else if (v === 'done') {
      tone = this.s.status === 'won' ? 'good' : 'warn';
      text = this.s.status === 'won' ? '<b>Solved!</b> Your fires melt exactly the dashed area.' : '<b>You failed this one.</b> You used all ${maxTests(this.p)} tests. The real fires are now shown on the board.';
    } else if (this.probeMode) {
      tone = 'clue';
      text = '<b>Clue:</b> tap any melted water spot to see the hour it melted. <b>0h</b> means a fire started right there. Costs 1 point.';
    } else if (this.s.attempts.length && need === 0) {
      text = `Marks show your last test. Adjust your fires, then press <b>Test fires</b> (${left} left).`;
    } else if (need === k) {
      text = `<b>Find the hidden ${fires(k)}.</b> They burned for <b>${this.p.hours} hours</b> and melted the water inside the dashed line. Tap where you think each fire started.`;
    } else if (need > 0) {
      text = `${need} more to place. Heat spreads 1 block per hour, and each dot on a block adds an hour.`;
    } else {
      text = `Ready. Press <b>Test fires</b> to burn ${this.p.hours} hours from your spots. Match the dashed area exactly to win.`;
    }
    this.mission.dataset.tone = tone;
    const p = this.mission.querySelector('.mission__text')!;
    if (p.innerHTML !== text) {
      p.innerHTML = text;
      p.animate?.([{ opacity: 0.2, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' });
    }
  }

  private syncControls(): void {
    this.syncMission();
    const v = this.view;
    const need = this.p.k - this.s.placed.length;
    const main = this.btnMain;
    main.classList.remove('btn-cool');
    this.btnProbe.classList.toggle('is-active', this.probeMode);
    this.btnProbe.setAttribute('aria-pressed', String(this.probeMode));
    this.btnProbe.disabled = (v !== 'placing' && v !== 'review') || !!this.p.twist?.noClues;
    this.btnClear.disabled = v !== 'placing' || this.s.placed.length === 0;
    if (v === 'placing') {
      main.disabled = need > 0;
      main.innerHTML = need > 0 ? `<span>Place ${need} more fire${need === 1 ? '' : 's'}</span>` : `${ICON.flame}<span>Test fires</span>`;
    } else if (v === 'sim') {
      main.disabled = true;
      main.innerHTML = '<span>Melting...</span>';
    } else if (v === 'review') {
      main.disabled = false;
      main.classList.add('btn-cool');
      main.innerHTML = `${ICON.back}<span>Move fires</span>`;
    } else {
      main.disabled = false;
      main.innerHTML = `${this.s.status === 'won' ? ICON.fire : ICON.snow}<span>${this.mode.doneLabel?.(this.s) ?? 'See results'}</span>`;
    }
  }

  private syncHud(animate = true): void {
    this.chips.forEach((c, i) => c.classList.toggle('is-on', i < this.s.placed.length));
    this.pips.forEach((pip, i) => pip.classList.toggle('is-used', i < this.s.attempts.length));
    const prev = this.probeCount.textContent;
    this.probeCount.textContent = String(this.s.probes.length);
    if (animate && prev !== this.probeCount.textContent) {
      this.probeCount.parentElement!.classList.remove('pulse');
      void this.probeCount.parentElement!.offsetWidth;
      this.probeCount.parentElement!.classList.add('pulse');
    }
  }

  private save(): void {
    this.mode.save(this.s);
  }

  /** Today's twist: a card above the board, board hints, and a one-time explainer. */
  private buildTwist(): HTMLElement | null {
    const tw = this.p.twist;
    if (!tw) return null;
    const th = themeFor(this.p.number);
    const card = html(`<button class="twist" aria-label="Today's twist: ${tw.name}. ${tw.rule}">
      <span class="twist__icon">${tw.icon}</span>
      <span class="twist__body"><small>Today's twist${th ? ` · ${th.icon} ${th.name}` : ''}</small><b></b><span class="twist__rule"></span></span>
      <span class="twist__more">?</span>
    </button>`);
    if (th) card.style.setProperty('--tw', th.color);
    card.querySelector('b')!.textContent = tw.name;
    card.querySelector('.twist__rule')!.textContent = tw.rule;
    card.addEventListener('click', () => this.explainTwist());
    const st = this.board.stage;
    st.classList.add('has-twist', `twist-${tw.id}`);
    if (tw.rules?.wind) st.dataset.wind = tw.rules.wind;
    this.board.cells.forEach((c, i) => {
      const h = this.p.board.hardness[i];
      if (tw.rules?.thickBlocks && h === 3) c.root.classList.add('is-frozen-solid');
      if (tw.rules?.rockCost && h === 0) c.root.classList.add('is-cracked');
    });
    if (tw.noClues) {
      const lbl = this.btnProbe?.querySelector('span');
      if (lbl) lbl.textContent = 'No clues today';
    }
    const key = `thaw:v1:twist-seen:${this.p.number}`;
    if (this.p.mode === 'daily' && !localStorage.getItem(key) && this.s.status === 'playing') {
      localStorage.setItem(key, '1');
      setTimeout(() => this.explainTwist(), 450);
    }
    return card;
  }

  private explainTwist(): void {
    const tw = this.p.twist;
    if (!tw) return;
    const th = themeFor(this.p.number);
    const body = html(`<div class="twist-sheet">
      ${th ? `<div class="twist-sheet__theme" style="--tw:${th.color}">${th.icon} ${th.name}</div>` : ''}
      <div class="twist-sheet__icon">${tw.icon}</div>
      <small>Today's twist</small>
      <h3></h3>
      <p class="twist-sheet__rule"></p>
      <p class="twist-sheet__tip"></p>
      <p class="twist-sheet__note">Every other rule stays the same. A new twist arrives tomorrow.</p>
      <button class="btn btn-primary" data-act="ok">Got it</button>
    </div>`);
    body.querySelector('h3')!.textContent = tw.name;
    body.querySelector('.twist-sheet__rule')!.textContent = tw.rule;
    body.querySelector('.twist-sheet__tip')!.textContent = tw.tip;
    const sh = openSheet('', body, { label: "Today's twist" });
    body.querySelector('[data-act="ok"]')!.addEventListener('click', () => void sh.close());
  }

  private say(msg: string): void {
    this.live.textContent = msg;
  }

  // ---------- input ----------

  private onCell(i: number): void {
    if (this.view === 'review') {
      this.backToSculpture();
      return;
    }
    if (this.view !== 'placing') return;
    if (this.probeMode) return this.doProbe(i);
    const r = toggleEmber(this.s, this.p, i);
    if (isRejection(r)) {
      this.board.nudge(i);
      sfx.invalid();
      if (r === 'rock') toast('Rocks block heat. Fires can\'t go on rock.');
      else if (r === 'frozen') toast('🧊 Flash Freeze: thick ice is frozen solid today, so a fire can\'t start there.');
      else if (r === 'full') toast(`All ${this.p.k} fires placed. Tap one to pick it up.`);
      return;
    }
    this.s = r;
    this.save();
    this.board.setEmbers(this.s.placed);
    this.syncHud();
    this.syncControls();
    const chip = this.chips[this.s.placed.length - 1];
    if (this.s.placed.includes(i) && chip) anim(chip, [{ transform: 'scale(.6)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'cubic-bezier(0.34,1.56,0.64,1)' });
    this.say(this.s.placed.includes(i) ? 'Fire placed' : 'Fire removed');
  }

  private doProbe(i: number): void {
    const r = probe(this.s, this.p, i);
    if (isRejection(r)) {
      this.board.nudge(i);
      sfx.invalid();
      toast(r === 'noClues' ? '🙈 No Clues twist: clues are switched off today.' : r === 'rock' ? 'Rocks never melt.' : 'Clues only work on melted water.');
      return;
    }
    const fresh = r.probes.length !== this.s.probes.length;
    this.s = r;
    this.save();
    this.board.setProbe(i, this.p.times[i]!, fresh);
    this.syncHud();
    this.probeMode = false;
    this.setView('placing');
    this.say(`Melted at hour ${this.p.times[i]}`);
  }

  private toggleProbe(): void {
    if (this.view === 'review') {
      this.backToSculpture();
      this.probeMode = true;
      sfx.toggle(true);
      this.setView('placing');
      return;
    }
    if (this.view !== 'placing') return;
    this.probeMode = !this.probeMode;
    sfx.toggle(this.probeMode);
    this.setView('placing');
    
  }

  private clear(): void {
    if (this.view !== 'placing' || !this.s.placed.length) return;
    this.s = { ...this.s, placed: [] };
    sfx.tap();
    this.save();
    this.board.setEmbers([]);
    this.syncHud();
    this.syncControls();
  }

  private main(): void {
    if (this.view === 'placing') void this.doMelt();
    else if (this.view === 'review') this.backToSculpture();
    else if (this.view === 'done') this.mode.onResults(this.s);
  }

  private onKey(e: KeyboardEvent): void {
    if (document.querySelector('.sheet-root') || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'p') this.toggleProbe();
    else if (k === 'm' && this.view === 'placing' && !this.btnMain.disabled) void this.doMelt();
    else if (k === ' ' && this.board.simulating) {
      e.preventDefault();
      this.board.skip();
    }
  }

  // ---------- melt flow ----------

  private async doMelt(): Promise<void> {
    const r = melt(this.s, this.p);
    if (isRejection(r)) {
      if (r === 'needEmbers') {
        sfx.invalid();
        anim(this.btnMain, [{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }], { duration: 260 });
      }
      return;
    }
    this.s = r.state;
    this.save();
    this.board.setMarks(null);
    this.setView('sim');
    const times = meltTimes(this.p.board, r.state.attempts[r.state.attempts.length - 1]!.embers);
    await this.board.playMelt(this.s.placed, times, this.p.hours, { onHour: (h) => this.rollHour(h) });
    this.syncHud();

    if (r.won) {
      this.say('Solved! You found every fire.');
      this.setView('done');
      const reward = applyWin(this.s, this.p);
      flash();
      await this.board.cascadeFx(this.p.times, this.p.hours, Math.round(CELL_POINTS * reward.multiplier));
      sfx.burst();
      const r = this.board.stage.getBoundingClientRect();
      confetti(150, { x: r.left + r.width / 2, y: r.top + r.height * 0.45 });
      const sub = reward.combo >= 2 ? `${reward.combo} IN A ROW · x${multLabel(reward.multiplier)}` : `+${reward.total} points`;
      if (reward.combo >= 2) setTimeout(() => sfx.combo(reward.combo), 420);
      await Promise.all([burst(reward.headline, reward.tone, { sub }), this.board.winFx(this.p.embers, this.p.times, this.p.hours)]);
      this.board.setAnswer(this.p.embers);
      this.startCountdown();
      this.mode.onFinish(this.s, reward);
      return;
    }

    this.setView('review');
    sfx.miss();
    this.board.setMarks(r.marks, true);
    this.board.shake();
    const left = maxTests(this.p) - this.s.attempts.length;
    const off = r.marks.size;
    this.lastOff = off;
    this.syncMission();
    this.say(`${off} blocks wrong. ${left} tests left.`);
    if (this.s.status === 'lost') {
      const lostCombo = applyLoss();
      await wait(500);
      sfx.lose();
      flash('rgba(255, 70, 90, 0.45)');
      this.board.tray.classList.add('is-failed');
      await burst('FAILED', 'red', { sub: 'out of tests', hold: 1100 });
      if (lostCombo >= 2) {
        sfx.comboBreak();
        await burst('STREAK LOST', 'red', { sub: `${lostCombo} in a row`, small: true, hold: 700 });
      }
      await this.board.lossFx(this.p.embers, this.p.target, this.p.times);
      this.setView('done');
      this.startCountdown();
      this.mode.onFinish(this.s, null);
    } else {
      if (off <= 2) {
        sfx.close();
        void burst('SO CLOSE!', 'ice', { sub: `${off} block${off === 1 ? '' : 's'} wrong · ${left} test${left === 1 ? '' : 's'} left`, small: true, hold: 750 });
      } else {
        flash('rgba(255, 70, 90, 0.28)');
        void burst('MISS!', 'red', { sub: `${off} blocks wrong · ${left} test${left === 1 ? '' : 's'} left`, small: true, hold: 750 });
      }
    }
  }

  private rollHour(h: number): void {
    const el = this.hourEl;
    el.style.display = '';
    el.style.flexDirection = '';
    el.textContent = String(h);
    el.style.color = hourColor(h);
  }

  private backToSculpture(): void {
    const n = this.p.board.size;
    sfx.whoosh();
    this.board.setWater(this.p.target, { stagger: (i) => Math.floor(i / n) * 26 + (i % n) * 5 });
    this.board.showContour(true);
    this.setView('placing');
  }

  private startCountdown(): void {
    if (!this.mode.countdown || this.countdownChip) return;
    const chip = html(`<span class="chip">Next <b class="mono"></b></span>`);
    this.root.querySelector('.chips')!.replaceChildren(...(this.mode.leadChips?.() ?? []), chip);
    const b = chip.querySelector('b')!;
    const tick = () => (b.textContent = fmtCountdown(msUntilLocalMidnight(new Date())));
    tick();
    this.timers.push(window.setInterval(tick, 1000));
    this.countdownChip = chip;
  }
}
