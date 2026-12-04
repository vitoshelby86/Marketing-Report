/**
 * Phiên đăng nhập ký HMAC trong cookie và băm mật khẩu PBKDF2. Dùng Web Crypto nên chạy được ở middleware lẫn API.
 */
import type { SessionUser } from './roles';

export const SESSION_COOKIE = 'mro_session';
export const SESSION_HOURS = 24 * 7;
/** Header middleware gắn vào request đã xác thực; luôn bị ghi đè nên client không giả được. */
export const USER_HEADER = 'x-mro-user';

const SECRET = process.env.AUTH_SECRET || process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
export const authEnabled = () => !!((process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL) && SECRET);

const enc = new TextEncoder();
const b64url = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64url = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

async function hmac(data: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function signSession(user: SessionUser): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify({ ...user, exp: Date.now() + SESSION_HOURS * 3600 * 1000 })));
  return `${body}.${await hmac(body)}`;
}

export async function verifySession(token?: string | null): Promise<SessionUser | null> {
  if (!token || !SECRET) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig || !safeEqual(sig, await hmac(body))) return null;
  try {
    const p = JSON.parse(new TextDecoder().decode(fromB64url(body)));
    if (!p.exp || p.exp < Date.now()) return null;
    return { u: p.u, n: p.n, r: p.r, c: Array.isArray(p.c) ? p.c : [], v: p.v || 0 };
  } catch {
    return null;
  }
}

const ITER = 120000;
export async function hashPassword(pw: string, saltB64?: string): Promise<string> {
  const salt = saltB64 ? fromB64url(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, key, 256);
  return `pbkdf2$${ITER}$${b64url(salt)}$${b64url(bits)}`;
}

export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const [kind, , salt, hash] = stored.split('$');
  if (kind !== 'pbkdf2' || !salt || !hash) return false;
  const again = await hashPassword(pw, salt);
  return safeEqual(again.split('$')[3], hash);
}

/** Mật khẩu ngẫu nhiên dễ đọc (bỏ ký tự dễ nhầm như 0/O, 1/l). */
export function randomPassword(len = 10) {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

export function cookieOptions(maxAgeSec: number) {
  return { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, path: '/', maxAge: maxAgeSec };
}
