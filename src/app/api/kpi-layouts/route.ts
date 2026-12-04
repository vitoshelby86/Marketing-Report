import { NextRequest, NextResponse } from 'next/server';
import { ROLES, type Role } from '@/lib/roles';
import { hDel, hGetAllJson, hSetJson, storeEnabled } from '@/lib/store';
import { currentUser } from '@/lib/users';

export const dynamic = 'force-dynamic';

/** Bộ chỉ số theo vai trò: hash "mro:kpi:<vai trò>", trường là khoá trang. */
const keyOf = (role: Role) => `mro:kpi:${role}`;

export async function GET(req: NextRequest) {
  if (!storeEnabled()) return NextResponse.json({ enabled: false, layouts: {} });
  const me = await currentUser();
  if (!me) return NextResponse.json({ error: 'Cần đăng nhập' }, { status: 401 });
  const asked = req.nextUrl.searchParams.get('role') as Role | null;
  // Trưởng phòng chỉ đọc được bộ chỉ số của vai trò mình
  const role = me.r === 'ceo' && asked && ROLES.some((r) => r.id === asked) ? asked : me.r;
  return NextResponse.json({ enabled: true, role, layouts: await hGetAllJson(keyOf(role)) });
}

export async function PUT(req: NextRequest) {
  const me = await currentUser();
  if (!me || me.r !== 'ceo') return NextResponse.json({ error: 'Chỉ CEO cài đặt chỉ số cho vai trò' }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  const role = b.role as Role;
  const key = String(b.key || '');
  if (!ROLES.some((r) => r.id === role) || !/^[a-z_]{2,40}$/.test(key)) return NextResponse.json({ error: 'Thiếu vai trò hoặc trang' }, { status: 400 });
  const lay = b.layout;
  if (lay == null) await hDel(keyOf(role), key);
  else if (Array.isArray(lay.order) && Array.isArray(lay.on) && Array.isArray(lay.known)) await hSetJson(keyOf(role), key, { order: lay.order.map(String).slice(0, 200), on: lay.on.map(String).slice(0, 200), known: lay.known.map(String).slice(0, 200) });
  else return NextResponse.json({ error: 'Cài đặt không hợp lệ' }, { status: 400 });
  return NextResponse.json({ ok: true });
}
