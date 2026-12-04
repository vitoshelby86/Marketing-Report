import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, SESSION_HOURS, authEnabled, cookieOptions, signSession, verifyPassword } from '@/lib/auth';
import { redis } from '@/lib/store';
import { getUser, normUsername, toSession } from '@/lib/users';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  if (!authEnabled()) return NextResponse.json({ error: 'Chưa bật đăng nhập' }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  const username = normUsername(body.username);
  const password = String(body.password || '');
  const failKey = `mro:login-fail:${username}`;
  // Chặn dò mật khẩu: quá 8 lần sai trong 15 phút thì khoá tạm
  const fails = Number((await redis<string | null>('GET', failKey)) || 0);
  if (fails >= 8) return NextResponse.json({ error: 'Sai mật khẩu quá nhiều lần. Thử lại sau 15 phút.' }, { status: 429 });
  const user = username ? await getUser(username) : null;
  const ok = !!user && (await verifyPassword(password, user.hash));
  if (!ok || !user) {
    await redis('INCR', failKey);
    await redis('EXPIRE', failKey, 900);
    return NextResponse.json({ error: 'Sai tên đăng nhập hoặc mật khẩu.' }, { status: 401 });
  }
  if (user.locked) return NextResponse.json({ error: 'Tài khoản đã bị khoá. Liên hệ CEO.' }, { status: 403 });
  await redis('DEL', failKey);
  const res = NextResponse.json({ ok: true, mustChange: user.mustChange, role: user.role });
  res.cookies.set(SESSION_COOKIE, await signSession(toSession(user)), cookieOptions(SESSION_HOURS * 3600));
  return res;
}
