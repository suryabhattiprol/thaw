import '@fontsource-variable/unbounded';
import '@fontsource-variable/manrope';
import '@fontsource-variable/jetbrains-mono';
import './styles/tokens.css';
import './styles/base.css';
import './styles/board.css';
import './styles/ui.css';
import { puzzleNumberFor } from './engine/date';
import { installSpringVars, setReducedOverride } from './fx/motion';
import { installAudioUnlock, isMuted, setMuted, sfx } from './fx/sound';
import { isOnboarded, loadSettings, loadStats, saveSettings, setOnboarded } from './game/storage';
import { GameScreen } from './ui/game-screen';
import { ICON } from './ui/icons';
import { closeSheet } from './ui/sheet';
import { openArchive, openHelp, openStats } from './ui/sheets';
import { toast } from './ui/toast';
import { WarmupScreen } from './ui/warmup';

const settings = loadSettings();
if (settings.reduced !== null) setReducedOverride(settings.reduced);
installSpringVars();
setMuted(settings.muted === true);
installAudioUnlock();

const app = document.getElementById('app')!;
app.className = 'app';
app.innerHTML = `<div class="aurora" aria-hidden="true"><i></i><i></i></div>
<div class="shell">
  <header class="topbar">
    <a class="wordmark" href="#/" aria-label="THAW, today's puzzle"><h1>TH<span class="a">A</span>W</h1></a>
    <nav class="topbar__actions">
      <button class="iconbtn" data-act="sound" aria-label="Sound" aria-pressed="true">${ICON.sound}</button>
      <button class="iconbtn" data-act="help" aria-label="How to play">${ICON.help}</button>
      <button class="iconbtn" data-act="archive" aria-label="Archive">${ICON.archive}</button>
      <button class="iconbtn" data-act="stats" aria-label="Statistics">${ICON.stats}</button>
    </nav>
  </header>
  <div class="view" style="display:contents"></div>
</div>`;
const viewHost = app.querySelector<HTMLElement>('.view')!;

let screen: { root: HTMLElement; destroy(): void } | null = null;
let currentNumber = 0;
const today = () => puzzleNumberFor(new Date());

function mount(next: { root: HTMLElement; destroy(): void }): void {
  screen?.destroy();
  screen = next;
  viewHost.replaceChildren(next.root);
  next.root.animate?.([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], {
    duration: 320,
    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
  });
}

function go(n: number): void {
  location.hash = n === today() ? '#/' : `#/p/${n}`;
}

function route(): void {
  void closeSheet();
  const t = today();
  const hash = location.hash;
  if (hash === '#/warmup' || (!isOnboarded() && !hash.startsWith('#/p/'))) {
    currentNumber = 0;
    mount(
      new WarmupScreen(() => {
        setOnboarded();
        if (location.hash === '#/') route();
        else location.hash = '#/';
      }),
    );
    return;
  }
  const m = /^#\/p\/(\d+)$/.exec(hash);
  let n = m ? Number(m[1]) : t;
  if (!(n >= 1 && n <= t)) {
    n = t;
    history.replaceState(null, '', '#/');
  }
  currentNumber = n;
  mount(new GameScreen(n, t, go));
}

const soundBtn = app.querySelector<HTMLButtonElement>('[data-act="sound"]')!;
const syncSound = () => {
  soundBtn.innerHTML = isMuted() ? ICON.mute : ICON.sound;
  soundBtn.classList.toggle('is-off', isMuted());
  soundBtn.setAttribute('aria-pressed', String(!isMuted()));
  soundBtn.setAttribute('aria-label', isMuted() ? 'Sound off' : 'Sound on');
};
syncSound();
soundBtn.addEventListener('click', () => {
  setMuted(!isMuted());
  saveSettings({ ...loadSettings(), muted: isMuted() });
  syncSound();
  sfx.toggle(true);
});

app.querySelector('[data-act="help"]')!.addEventListener('click', () =>
  openHelp(
    () => (location.hash = '#/warmup'),
    () => {},
  ),
);
app.querySelector('[data-act="archive"]')!.addEventListener('click', () => openArchive(today(), currentNumber, go));
app.querySelector('[data-act="stats"]')!.addEventListener('click', () => openStats(loadStats(), today()));

window.addEventListener('hashchange', route);
route();

// Midnight rollover: offer the new puzzle without yanking the board away.
let lastDay = today();
setInterval(() => {
  const t = today();
  if (t !== lastDay) {
    lastDay = t;
    toast(`Puzzle #${t} is ready`, { label: 'Play', run: () => go(t) });
  }
}, 30_000);
