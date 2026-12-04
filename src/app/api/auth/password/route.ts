import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, SESSION_HOURS, cookieOptions, hashPassword, signSession, verifyPassword } from '@/lib/auth';
import { currentUser, getUser, saveUser, toSession } from '@/lib/users';

export const dynamic = 'force-dynamic';

/** Tự đổi mật khẩu. */
export async function POST(req: NextRequest) {
  const s = await currentUser();
  if (!s) return NextResponse.json({ error: 'Cần đăng nhập' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const next = String(body.next || '');
  const user = await getUser(s.u);
  if (!user) return NextResponse.json({ error: 'Không tìm thấy tài khoản' }, { status: 404 });
  if (!(await verifyPassword(String(body.current || ''), user.hash))) return NextResponse.json({ error: 'Mật khẩu hiện tại không đúng.' }, { status: 400 });
  if (next.length < 8) return NextResponse.json({ error: 'Mật khẩu mới tối thiểu 8 ký tự.' }, { status: 400 });
  const updated = { ...user, hash: await hashPassword(next), mustChange: false, v: user.v + 1 };
  await saveUser(updated);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await signSession(toSession(updated)), cookieOptions(SESSION_HOURS * 3600));
  return res;
}
