import { getMe, setMe, syncAll } from '../game/account';
import { clearedCount, loadBest, loadLevels, totalStars } from '../game/progress';
import { liveStreak } from '../game/stats';
import { loadStats } from '../game/storage';
import { today } from './nav';
import { ApiError, USERNAME_RE, api } from '../net/api';
import { sfx } from '../fx/sound';
import { ICON } from './icons';
import { openSheet } from './sheet';
import { toast } from './toast';

const el = (html: string): HTMLElement => {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  return d.firstElementChild as HTMLElement;
};

export function openAccount(): void {
  if (getMe()) openProfile();
  else openSignup();
}

export function openSignup(): void {
  const body = el(`<form class="auth" novalidate>
    <div class="auth__hero">${ICON.trophy}</div>
    <p class="auth__lead">Pick a username to save your streak and climb the leaderboards. No email, no password.</p>
    <label class="field">
      <span class="field__label">Username</span>
      <input class="field__input" name="u" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="16" placeholder="frosty_fox" aria-describedby="u-hint" />
      <span class="field__hint" id="u-hint">3 to 16 letters, numbers or _</span>
    </label>
    <button class="btn btn-primary" type="submit" disabled><span>Create account</span></button>
    <p class="auth__fine">Your account lives on this device as a secret key. You can copy it later to play on another device.</p>
    <button class="linkbtn" type="button" data-act="key">I already have a key</button>
  </form>`);
  const form = body as HTMLFormElement;
  const input = form.querySelector<HTMLInputElement>('input')!;
  const hint = form.querySelector<HTMLElement>('.field__hint')!;
  const btn = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  let seq = 0;
  let timer = 0;
  let ok = false;

  const setHint = (text: string, state: 'idle' | 'ok' | 'bad' | 'busy') => {
    hint.textContent = text;
    hint.dataset.state = state;
    input.dataset.state = state;
  };

  input.addEventListener('input', () => {
    const v = input.value.trim();
    ok = false;
    btn.disabled = true;
    clearTimeout(timer);
    if (!v) return setHint('3 to 16 letters, numbers or _', 'idle');
    if (!USERNAME_RE.test(v)) return setHint('Use 3 to 16 letters, numbers or _', 'bad');
    setHint('Checking...', 'busy');
    const my = ++seq;
    timer = window.setTimeout(async () => {
      try {
        const free = await api.available(v);
        if (my !== seq) return;
        ok = free;
        btn.disabled = !free;
        setHint(free ? `${v} is available` : 'That name is taken or not allowed', free ? 'ok' : 'bad');
      } catch {
        if (my === seq) setHint('Could not reach the server. Check your connection.', 'bad');
      }
    }, 320);
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!ok) return;
    btn.disabled = true;
    btn.innerHTML = '<span>Creating...</span>';
    try {
      const me = await api.register(input.value.trim());
      setMe(me);
      sfx.win();
      await sheet.close();
      toast(`Welcome, ${me.username}!`);
      void syncAll();
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'error';
      setHint(code === 'username_taken' ? 'Someone just took that name' : 'Sign-up failed. Try again.', 'bad');
      btn.disabled = false;
      btn.innerHTML = '<span>Create account</span>';
    }
  });

  form.querySelector('[data-act="key"]')!.addEventListener('click', async () => {
    await sheet.close();
    openKeySignIn();
  });

  const sheet = openSheet('Sign up', body);
  setTimeout(() => input.focus(), 250);
}

export function openKeySignIn(): void {
  const body = el(`<form class="auth" novalidate>
    <p class="auth__lead">Paste the device key you copied from your profile on another device.</p>
    <label class="field">
      <span class="field__label">Device key</span>
      <input class="field__input mono" name="k" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="48 characters" />
      <span class="field__hint"></span>
    </label>
    <button class="btn btn-primary" type="submit"><span>Sign in</span></button>
  </form>`);
  const form = body as HTMLFormElement;
  const input = form.querySelector<HTMLInputElement>('input')!;
  const hint = form.querySelector<HTMLElement>('.field__hint')!;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const token = input.value.trim();
    if (!/^[a-f0-9]{48}$/.test(token)) {
      hint.textContent = 'That does not look like a device key';
      hint.dataset.state = 'bad';
      return;
    }
    try {
      const who = await api.whoami(token);
      if (!who) {
        hint.textContent = 'No account found for that key';
        hint.dataset.state = 'bad';
        return;
      }
      setMe({ ...who, token });
      await sheet.close();
      toast(`Signed in as ${who.username}`);
      void syncAll();
    } catch {
      hint.textContent = 'Could not reach the server';
      hint.dataset.state = 'bad';
    }
  });
  const sheet = openSheet('Sign in with key', body);
  setTimeout(() => input.focus(), 250);
}

export function openProfile(): void {
  const me = getMe();
  if (!me) return openSignup();
  const st = loadStats();
  const lv = loadLevels();
  const best = loadBest();
  const body = el(`<div class="profile">
    <div class="profile__avatar"></div>
    <h3 class="profile__name"></h3>
    <div class="profile__stats">
      <div class="stat"><b>${liveStreak(st, today())}</b><span>Streak</span></div>
      <div class="stat"><b>${st.wins}</b><span>Dailies won</span></div>
      <div class="stat"><b>${totalStars(lv)}</b><span>Stars</span></div>
      <div class="stat"><b>${best.solved}</b><span>Endless best</span></div>
    </div>
    <p class="profile__levels">${clearedCount(lv)} of 200 levels cleared</p>
    <div class="keybox">
      <div class="keybox__head">${ICON.key}<span>Device key</span></div>
      <p>Anyone with this key can use your account. Copy it to play on another device.</p>
      <div class="keybox__row"><code class="keybox__key mono">••••••••••••••••••••••••</code><button class="iconbtn" data-act="copy" aria-label="Copy device key">${ICON.copy}</button></div>
      <button class="linkbtn" data-act="reveal">Show key</button>
    </div>
    <button class="btn" data-act="signout">Sign out on this device</button>
  </div>`);
  body.querySelector('.profile__avatar')!.textContent = me.username.slice(0, 1).toUpperCase();
  body.querySelector('.profile__name')!.textContent = me.username;
  const keyEl = body.querySelector<HTMLElement>('.keybox__key')!;
  body.querySelector('[data-act="reveal"]')!.addEventListener('click', (e) => {
    keyEl.textContent = me.token;
    (e.currentTarget as HTMLElement).remove();
  });
  body.querySelector('[data-act="copy"]')!.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(me.token);
      toast('Device key copied');
    } catch {
      keyEl.textContent = me.token;
      toast('Copy failed. Select the key to copy it.');
    }
  });
  body.querySelector('[data-act="signout"]')!.addEventListener('click', async (e) => {
    const b = e.currentTarget as HTMLButtonElement;
    if (b.dataset.confirm !== '1') {
      b.dataset.confirm = '1';
      b.textContent = 'Tap again: you will need your device key to sign back in';
      return;
    }
    setMe(null);
    await sheet.close();
    toast('Signed out');
  });
  const sheet = openSheet('Profile', body);
}
