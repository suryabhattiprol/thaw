import { EASE_IN, SPRING_SOFT, anim, reducedMotion } from '../fx/motion';
import { ICON } from './icons';
import { sfx } from '../fx/sound';

let current: { close: () => Promise<void> } | null = null;

export function closeSheet(): Promise<void> {
  return current ? current.close() : Promise.resolve();
}

export function openSheet(title: string, body: HTMLElement, opts: { onClose?: () => void; label?: string } = {}): { close: () => Promise<void> } {
  void current?.close();
  const prevFocus = document.activeElement as HTMLElement | null;
  const root = document.createElement('div');
  root.className = 'sheet-root';
  const backdrop = document.createElement('div');
  backdrop.className = 'sheet-backdrop';
  const sheet = document.createElement('div');
  sheet.className = 'sheet';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.setAttribute('aria-label', opts.label ?? title);
  sheet.innerHTML = `<div class="sheet__grab"></div>`;
  if (title) {
    const head = document.createElement('div');
    head.className = 'sheet__head';
    head.innerHTML = `<h2></h2><button class="iconbtn sheet__close" aria-label="Close">${ICON.close}</button>`;
    head.querySelector('h2')!.textContent = title;
    sheet.appendChild(head);
  } else {
    const head = document.createElement('div');
    head.style.cssText = 'display:flex;justify-content:flex-end;margin-bottom:-36px;position:relative;z-index:1';
    head.innerHTML = `<button class="iconbtn sheet__close" aria-label="Close">${ICON.close}</button>`;
    sheet.appendChild(head);
  }
  sheet.appendChild(body);
  root.append(backdrop, sheet);
  document.body.appendChild(root);

  sfx.whoosh();
  const desktop = matchMedia('(min-width: 640px)').matches;
  const reduced = reducedMotion();
  anim(backdrop, [{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out', essential: true });
  if (reduced) anim(sheet, [{ opacity: 0 }, { opacity: 1 }], { duration: 150, essential: true });
  else if (desktop)
    anim(sheet, [{ opacity: 0, transform: 'translateY(24px) scale(.96)' }, { opacity: 1, transform: 'none' }], {
      duration: SPRING_SOFT.duration,
      easing: SPRING_SOFT.easing,
    });
  else anim(sheet, [{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: SPRING_SOFT.duration, easing: SPRING_SOFT.easing });

  const focusables = () =>
    Array.from(sheet.querySelectorAll<HTMLElement>('button, [href], [tabindex]:not([tabindex="-1"])')).filter((e) => !e.hasAttribute('disabled'));
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      void close();
    } else if (e.key === 'Tab') {
      const f = focusables();
      if (!f.length) return;
      const first = f[0]!;
      const last = f[f.length - 1]!;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };
  document.addEventListener('keydown', onKey, true);

  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey, true);
    if (current?.close === close) current = null;
    const out = reduced
      ? anim(sheet, [{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards', essential: true })
      : desktop
        ? anim(sheet, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(12px) scale(.98)' }], { duration: 160, easing: EASE_IN, fill: 'forwards' })
        : anim(sheet, [{ transform: 'none' }, { transform: 'translateY(100%)' }], { duration: 190, easing: EASE_IN, fill: 'forwards' });
    anim(backdrop, [{ opacity: 1 }, { opacity: 0 }], { duration: 190, fill: 'forwards', essential: true });
    await out?.finished.catch(() => {});
    root.remove();
    prevFocus?.focus?.();
    opts.onClose?.();
  };
  backdrop.addEventListener('click', () => void close());
  sheet.querySelector('.sheet__close')!.addEventListener('click', () => void close());
  requestAnimationFrame(() => (focusables()[1] ?? focusables()[0])?.focus({ preventScroll: true }));
  current = { close };
  return current;
}

/** Animate a number from 0 to its value. */
export function countUp(el: HTMLElement, to: number, ms = 650, suffix = ''): void {
  if (reducedMotion() || to === 0) {
    el.textContent = `${to}${suffix}`;
    return;
  }
  const t0 = performance.now();
  const step = (now: number) => {
    const k = Math.min(1, (now - t0) / ms);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = `${Math.round(to * e)}${suffix}`;
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
