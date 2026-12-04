import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, SESSION_HOURS, authEnabled, cookieOptions, hashPassword, signSession } from '@/lib/auth';
import { redis } from '@/lib/store';
import { ALL_CHANNELS } from '@/lib/roles';
import { USERS_KEY, normUsername, toSession, validUsername, type StoredUser } from '@/lib/users';

export const dynamic = 'force-dynamic';

/** Tạo tài khoản CEO đầu tiên. Chỉ dùng được khi chưa có tài khoản nào. */
export async function POST(req: NextRequest) {
  if (!authEnabled()) return NextResponse.json({ error: 'Chưa bật đăng nhập' }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  const username = normUsername(body.username);
  const password = String(body.password || '');
  const name = String(body.name || '').trim() || username;
  if (!validUsername(username)) return NextResponse.json({ error: 'Tên đăng nhập 3–32 ký tự: chữ thường không dấu, số, dấu chấm, gạch.' }, { status: 400 });
  if (password.length < 8) return NextResponse.json({ error: 'Mật khẩu tối thiểu 8 ký tự.' }, { status: 400 });
  const user: StoredUser = { username, name, role: 'ceo', channels: ALL_CHANNELS.map((c) => c.id), hash: await hashPassword(password), locked: false, mustChange: false, v: 1, createdAt: new Date().toISOString() };
  if (Number(await redis('HLEN', USERS_KEY)) > 0) return NextResponse.json({ error: 'Đã có tài khoản. Hãy đăng nhập.' }, { status: 409 });
  // Khoá tạm để hai người không cùng tạo CEO đầu tiên
  const lock = await redis<string | null>('SET', 'mro:setup-lock', '1', 'NX', 'EX', 30);
  if (lock !== 'OK') return NextResponse.json({ error: 'Đang có người tạo tài khoản. Thử lại sau ít giây.' }, { status: 409 });
  if (Number(await redis('HLEN', USERS_KEY)) > 0) return NextResponse.json({ error: 'Đã có tài khoản. Hãy đăng nhập.' }, { status: 409 });
  await redis('HSET', USERS_KEY, username, JSON.stringify(user));
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await signSession(toSession(user)), cookieOptions(SESSION_HOURS * 3600));
  return res;
}
