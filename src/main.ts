import '@fontsource-variable/fredoka/wght.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/board.css';
import './styles/ui.css';
import './styles/pages.css';
import { installSpringVars, setReducedOverride } from './fx/motion';
import { mountOcean } from './fx/ocean';
import { installQualityProbe } from './fx/quality';
import { installTextures } from './fx/textures';
import { installAudioUnlock, isMuted, setMuted, sfx } from './fx/sound';
import { getMe, onMe } from './game/account';
import { loadRun, newRun } from './game/progress';
import { isOnboarded, loadSettings, saveSettings, setOnboarded } from './game/storage';
import { openAccount, openSignup } from './ui/account-sheets';
import { GameScreen } from './ui/game-screen';
import { HomeScreen } from './ui/home';
import { ICON } from './ui/icons';
import { IntroScreen } from './ui/intro';
import { LeaderboardScreen } from './ui/leaderboard';
import { JourneyScreen } from './ui/journey/journey';
import { dailyMode, endlessMode, levelMode } from './ui/modes';
import { type BoardTab, nav, today } from './ui/nav';
import { closeSheet } from './ui/sheet';
import { openHelp, registerAccountHooks } from './ui/sheets';
import { toast } from './ui/toast';
import { LEVEL_COUNT } from './engine/generate';
import { loadLevels, unlockedUpTo } from './game/progress';

const settings = loadSettings();
if (settings.reduced !== null) setReducedOverride(settings.reduced);
installSpringVars();
setMuted(settings.muted === true);
installAudioUnlock();
registerAccountHooks(openSignup, () => !!getMe());

const app = document.getElementById('app')!;
app.className = 'app';
app.innerHTML = `<div class="shell">
  <header class="topbar">
    <a class="wordmark" href="#/" aria-label="THAW home"><h1>TH<span class="a">A</span>W</h1></a>
    <nav class="topbar__actions">
      <button class="iconbtn" data-act="sound" aria-label="Sound" aria-pressed="true">${ICON.sound}</button>
      <button class="iconbtn" data-act="help" aria-label="How to play">${ICON.help}</button>
      <button class="iconbtn iconbtn--me" data-act="me" aria-label="Sign up"></button>
    </nav>
  </header>
  <div class="view" style="display:contents"></div>
</div>`;
const viewHost = app.querySelector<HTMLElement>('.view')!;

let screen: { root: HTMLElement; destroy(): void } | null = null;

function mount(next: { root: HTMLElement; destroy(): void }): void {
  screen?.destroy();
  screen = next;
  viewHost.replaceChildren(next.root);
  window.scrollTo({ top: 0 });
  next.root.animate?.([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], {
    duration: 320,
    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
  });
}

/** Where a first-time visitor was headed before the intro took over. */
let afterIntro = '#/';

function finishIntro(): void {
  setOnboarded();
  const dest = afterIntro === '#/intro' ? '#/' : afterIntro;
  afterIntro = '#/';
  if (location.hash === dest) route();
  else location.hash = dest;
}

function route(): void {
  void closeSheet();
  const hash = location.hash || '#/';
  const t = today();
  if (!isOnboarded() && hash !== '#/intro') {
    // very first visit, on any page: show the intro, then continue to where they were going
    afterIntro = hash === '#' ? '#/' : hash;
    history.replaceState(null, '', '#/intro');
    return mount(new IntroScreen(finishIntro));
  }
  if (hash === '#/intro') return mount(new IntroScreen(finishIntro));
  let m: RegExpExecArray | null;
  if (hash === '#/daily') return mount(new GameScreen(dailyMode(t)));
  if ((m = /^#\/(?:daily|p)\/(\d+)$/.exec(hash))) {
    const n = Number(m[1]);
    if (n >= 1 && n <= t) return mount(new GameScreen(dailyMode(n)));
    history.replaceState(null, '', '#/daily');
    return mount(new GameScreen(dailyMode(t)));
  }
  if (hash === '#/levels') return mount(new JourneyScreen());
  if ((m = /^#\/level\/(\d+)$/.exec(hash))) {
    const L = Number(m[1]);
    if (L >= 1 && L <= LEVEL_COUNT && L <= unlockedUpTo(loadLevels())) return mount(new GameScreen(levelMode(L)));
    history.replaceState(null, '', '#/levels');
    return mount(new JourneyScreen());
  }
  if (hash === '#/endless') return mount(new GameScreen(endlessMode(loadRun() ?? newRun())));
  if ((m = /^#\/leaderboard(?:\/(daily|levels|endless))?$/.exec(hash))) return mount(new LeaderboardScreen((m[1] as BoardTab) ?? 'daily'));
  if (hash !== '#/') history.replaceState(null, '', '#/');
  mount(new HomeScreen());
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

const meBtn = app.querySelector<HTMLButtonElement>('[data-act="me"]')!;
const syncMe = () => {
  const me = getMe();
  if (me) {
    meBtn.innerHTML = '';
    const s = document.createElement('span');
    s.className = 'avatar';
    s.textContent = me.username.slice(0, 1).toUpperCase();
    meBtn.appendChild(s);
    meBtn.setAttribute('aria-label', `Profile: ${me.username}`);
  } else {
    meBtn.innerHTML = ICON.user;
    meBtn.setAttribute('aria-label', 'Sign up');
  }
};
syncMe();
onMe(syncMe);
meBtn.addEventListener('click', openAccount);

app.querySelector('[data-act="help"]')!.addEventListener('click', () =>
  openHelp(
    () => nav.intro(),
    () => {},
  ),
);

installQualityProbe();
mountOcean();
window.addEventListener('hashchange', route);
void installTextures().finally(route);

// Midnight rollover: offer the new puzzle without yanking the board away.
let lastDay = today();
setInterval(() => {
  const t = today();
  if (t !== lastDay) {
    lastDay = t;
    toast(`Daily #${t} is ready`, { label: 'Play', run: () => nav.daily() });
  }
}, 30_000);
