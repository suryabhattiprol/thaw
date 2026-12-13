/** Minimal Supabase RPC client (no SDK, keeps the bundle small). */
const URL = 'https://noxrebksgggccziaheft.supabase.co';
const KEY = 'sb_publishable_eMShqD0DC1BqJKKVGVwOhA_VQNAyGVy';

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function rpc<T>(fn: string, args: Record<string, unknown>, timeoutMs = 8000): Promise<T> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(`${URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
      signal: ctl.signal,
    });
    const text = await res.text();
    const body = text ? JSON.parse(text) : null;
    if (!res.ok) {
      const msg = String(body?.message ?? res.statusText);
      throw new ApiError(msg.match(/[a-z_]+/)?.[0] ?? 'error', msg);
    }
    return body as T;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError('network', 'Could not reach the THAW server');
  } finally {
    clearTimeout(timer);
  }
}

export interface Me {
  id: string;
  username: string;
  token: string;
}

export type BoardMode = 'daily' | 'levels' | 'endless';

export interface Row {
  rank: number;
  username: string;
  score: number;
  detail: Record<string, number>;
}

export const api = {
  available: (username: string) => rpc<boolean>('thaw_username_available', { p_username: username }),
  register: (username: string) => rpc<Me>('thaw_register', { p_username: username }),
  whoami: (token: string) => rpc<{ id: string; username: string } | null>('thaw_whoami', { p_token: token }),
  submit: (token: string, mode: BoardMode, key: string, score: number, detail: Record<string, number> = {}) =>
    rpc<{ ok: boolean }>('thaw_submit', { p_token: token, p_mode: mode, p_key: key, p_score: score, p_detail: detail }),
  leaderboard: (mode: BoardMode, key: string, limit = 25) => rpc<Row[]>('thaw_leaderboard', { p_mode: mode, p_key: key, p_limit: limit }),
};

export const USERNAME_RE = /^[A-Za-z0-9_]{3,16}$/;
