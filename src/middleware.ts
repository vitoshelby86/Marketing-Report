import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, SESSION_HOURS, USER_HEADER, authEnabled, cookieOptions, signSession, verifySession } from '@/lib/auth';
import { canSeePath, channelOfSource, homeFor, isCeo, type SessionUser } from '@/lib/roles';

const PUBLIC = ['/dang-nhap', '/api/auth/'];

/** Đọc lại tài khoản để áp ngay thay đổi vai trò, kênh hoặc khoá tài khoản (chỉ khi chuyển trang, không áp cho từng API). */
async function freshUser(u: string): Promise<any | null | undefined> {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  try {
    const res = await fetch(url!, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(['HGET', 'mro:users', u]), cache: 'no-store' });
    const j = await res.json();
    return j.result ? JSON.parse(j.result) : null;
  } catch {
    return undefined; // lỗi mạng: giữ phiên hiện tại
  }
}

function apiAllowed(s: SessionUser, req: NextRequest): boolean {
  const path = req.nextUrl.pathname;
  if (isCeo(s)) return true;
  if (path.startsWith('/api/admin/')) return false;
  // Mục tiêu công ty và Poscake chỉ CEO xem
  if (['/api/report/targets', '/api/poscake'].some((p) => path.startsWith(p))) return false;
  if (path.startsWith('/api/report/sheet')) {
    const ch = channelOfSource(req.nextUrl.searchParams.get('src') || '');
    return !!ch && s.c.includes(ch);
  }
  if (path.startsWith('/api/report/tiktok') || path.startsWith('/api/report/organic-video')) return s.c.includes('tiktok');
  return true;
}

export async function middleware(req: NextRequest) {
  if (!authEnabled()) return NextResponse.next();
  const path = req.nextUrl.pathname;
  const isApi = path.startsWith('/api/');
  // Xoá header giả từ client
  const reqHeaders = new Headers(req.headers);
  reqHeaders.delete(USER_HEADER);
  if (PUBLIC.some((p) => path === p || path.startsWith(p))) return NextResponse.next({ request: { headers: reqHeaders } });

  let user = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  const deny = () => {
    if (isApi) return NextResponse.json({ error: 'Cần đăng nhập' }, { status: 401 });
    const url = new URL('/dang-nhap', req.url);
    if (path !== '/') url.searchParams.set('next', path + req.nextUrl.search);
    const r = NextResponse.redirect(url);
    r.cookies.set(SESSION_COOKIE, '', cookieOptions(0));
    return r;
  };
  if (!user) return deny();

  let refreshed: string | null = null;
  if (!isApi) {
    const fresh = await freshUser(user.u);
    if (fresh === null || fresh?.locked) return deny();
    if (fresh && fresh.v !== user.v) {
      user = { u: fresh.username, n: fresh.name, r: fresh.role, c: fresh.channels || [], v: fresh.v };
      refreshed = await signSession(user);
    }
  }

  if (isApi ? !apiAllowed(user, req) : !canSeePath(user, path)) {
    if (isApi) return NextResponse.json({ error: 'Tài khoản không có quyền xem mục này' }, { status: 403 });
    return NextResponse.redirect(new URL(homeFor(user), req.url));
  }

  reqHeaders.set(USER_HEADER, encodeURIComponent(JSON.stringify(user)));
  const res = NextResponse.next({ request: { headers: reqHeaders } });
  if (refreshed) res.cookies.set(SESSION_COOKIE, refreshed, cookieOptions(SESSION_HOURS * 3600));
  return res;
}

export const config = {
  matcher: ['/((?!_next/|images/|templates/|icon.png|favicon.ico|robots.txt).*)'],
};
