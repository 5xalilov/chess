// Telegram WebApp initData validation and stateless HMAC session tokens.
import crypto from 'node:crypto';

export interface TelegramWebAppUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  language_code?: string;
  is_bot?: boolean;
}

export interface ValidatedInitData {
  user: TelegramWebAppUser;
  authDate: number; // unix seconds
  startParam: string | null;
}

export const INIT_DATA_MAX_AGE_S = 24 * 3600;
export const SESSION_TTL_MS = 30 * 24 * 3600 * 1000;

function hmac(key: string | Buffer, msg: string): Buffer {
  return crypto.createHmac('sha256', key).update(msg).digest();
}

function safeEqualHex(aHex: string, b: Buffer): boolean {
  if (!/^[0-9a-f]+$/i.test(aHex) || aHex.length !== b.length * 2) return false;
  const a = Buffer.from(aHex, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** data_check_string per Telegram docs: all fields except hash, sorted, "key=value" joined with \n */
export function dataCheckString(params: URLSearchParams): string {
  const lines: string[] = [];
  for (const [k, v] of params) if (k !== 'hash') lines.push(`${k}=${v}`);
  lines.sort();
  return lines.join('\n');
}

/** Signs initData fields (used by tests and dev tooling). Returns the full query string incl. hash. */
export function signInitData(fields: Record<string, string>, botToken: string): string {
  const params = new URLSearchParams(fields);
  const secret = hmac('WebAppData', botToken);
  const hash = hmac(secret, dataCheckString(params)).toString('hex');
  params.set('hash', hash);
  return params.toString();
}

/**
 * Validates Telegram WebApp initData. Returns null when the signature is wrong, the data is stale
 * (auth_date older than maxAgeS) or the user field is missing/malformed.
 */
export function validateInitData(
  initData: string,
  botToken: string,
  nowMs: number = Date.now(),
  maxAgeS: number = INIT_DATA_MAX_AGE_S,
): ValidatedInitData | null {
  if (typeof initData !== 'string' || initData.length === 0 || initData.length > 8192) return null;
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(initData);
  } catch {
    return null;
  }
  const hash = params.get('hash');
  if (!hash) return null;
  const secret = hmac('WebAppData', botToken);
  const expected = hmac(secret, dataCheckString(params));
  if (!safeEqualHex(hash, expected)) return null;

  const authDate = parseInt(params.get('auth_date') ?? '', 10);
  if (!Number.isFinite(authDate)) return null;
  const ageS = nowMs / 1000 - authDate;
  if (ageS > maxAgeS) return null;
  if (ageS < -300) return null; // clock skew tolerance: 5 minutes into the future

  let user: TelegramWebAppUser;
  try {
    user = JSON.parse(params.get('user') ?? '') as TelegramWebAppUser;
  } catch {
    return null;
  }
  if (!user || typeof user !== 'object' || !Number.isSafeInteger(user.id) || user.id <= 0) return null;
  if (typeof user.first_name !== 'string') user.first_name = '';
  const sp = params.get('start_param');
  const startParam = sp && /^[A-Za-z0-9_-]{1,64}$/.test(sp) ? sp : null;
  return { user, authDate, startParam };
}

// ───────────── session tokens ─────────────

function b64url(buf: Buffer | string): string {
  return Buffer.from(buf).toString('base64url');
}

export function createToken(userId: number, secret: string, nowMs: number = Date.now(), ttlMs = SESSION_TTL_MS): string {
  const payload = `${userId}.${nowMs + ttlMs}`;
  const sig = hmac(secret, payload);
  return `${b64url(payload)}.${b64url(sig)}`;
}

/** Returns the user id when the token is authentic and not expired, else null. */
export function verifyToken(token: string | null | undefined, secret: string, nowMs: number = Date.now()): number | null {
  if (typeof token !== 'string' || token.length > 512) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  let payload: string;
  let sig: Buffer;
  try {
    payload = Buffer.from(parts[0], 'base64url').toString('utf8');
    sig = Buffer.from(parts[1], 'base64url');
  } catch {
    return null;
  }
  const expected = hmac(secret, payload);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(sig, expected)) return null;
  const m = /^(\d{1,17})\.(\d{1,17})$/.exec(payload);
  if (!m) return null;
  const userId = Number(m[1]);
  const exp = Number(m[2]);
  if (!Number.isSafeInteger(userId) || userId <= 0) return null;
  if (exp < nowMs) return null;
  return userId;
}

/** Deterministic dev user id: 1e15 + hash(name) % 1e9 (same name → same account). */
export function devUserId(name: string): number {
  const h = crypto.createHash('sha256').update(name.trim().toLowerCase()).digest();
  const n = h.readUIntBE(0, 6); // 48 bits, safe integer
  return 1e15 + (n % 1e9);
}
