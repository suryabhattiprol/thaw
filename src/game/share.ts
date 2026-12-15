import { twistFor } from '../engine/twists';
import { type GameState, score } from './game';

export const SHARE_URL = 'suryabhattiprol.github.io/thaw';

export function shareText(s: GameState): string {
  const won = s.status === 'won';
  const glyphs = s.attempts.map((_a, i) => (won && i === s.attempts.length - 1 ? '💧' : '🧊')).join('');
  const melts = `${s.attempts.length} test${s.attempts.length === 1 ? '' : 's'}`;
  const probes = `${s.probes.length} clue${s.probes.length === 1 ? '' : 's'}`;
  const scoreLine = won ? `Score ${score(s)}` : `Score ${score(s)} (frozen after ${s.attempts.length})`;
  const tw = twistFor(s.number);
  return [`THAW #${s.number} ${won ? '🔥' : '🧊'}`, ...(tw ? [`Twist: ${tw.icon} ${tw.name}`] : []), `${glyphs}  ${melts}  🌡️ ${probes}`, scoreLine, SHARE_URL].join('\n');
}

export async function share(text: string): Promise<'shared' | 'copied' | 'failed'> {
  const coarse = matchMedia('(pointer: coarse)').matches;
  if (coarse && navigator.share) {
    try {
      await navigator.share({ text });
      return 'shared';
    } catch {
      /* fall through to clipboard */
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok ? 'copied' : 'failed';
  }
}
