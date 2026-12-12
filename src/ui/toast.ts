import { EASE_IN, EASE_OUT, anim } from '../fx/motion';

let host: HTMLElement | null = null;

export function toast(msg: string, action?: { label: string; run: () => void }, hold = 2200): void {
  if (!host) {
    host = document.createElement('div');
    host.className = 'toasts';
    host.setAttribute('role', 'status');
    host.setAttribute('aria-live', 'polite');
    document.body.appendChild(host);
  }
  while (host.children.length >= 2) host.firstElementChild!.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  const span = document.createElement('span');
  span.textContent = msg;
  el.appendChild(span);
  if (action) {
    const b = document.createElement('button');
    b.textContent = action.label;
    b.onclick = () => {
      action.run();
      el.remove();
    };
    el.appendChild(b);
  }
  host.appendChild(el);
  anim(el, [{ transform: 'translateY(12px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: EASE_OUT, essential: true });
  setTimeout(async () => {
    const a = anim(el, [{ opacity: 1 }, { transform: 'translateY(6px)', opacity: 0 }], { duration: 170, easing: EASE_IN, fill: 'forwards', essential: true });
    await a?.finished.catch(() => {});
    el.remove();
  }, action ? hold * 3 : hold);
}
