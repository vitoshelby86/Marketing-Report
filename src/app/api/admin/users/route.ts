import { NextRequest, NextResponse } from 'next/server';
import { hashPassword, randomPassword } from '@/lib/auth';
import { ALL_CHANNELS, ROLES, type ChannelKey, type Role } from '@/lib/roles';
import { currentUser, deleteUser, getUser, listUsers, normUsername, publicUser, saveUser, validUsername, type StoredUser } from '@/lib/users';

export const dynamic = 'force-dynamic';

const cleanRole = (r: unknown): Role | null => (ROLES.some((x) => x.id === r) ? (r as Role) : null);
const cleanChannels = (c: unknown): ChannelKey[] => (Array.isArray(c) ? ALL_CHANNELS.map((x) => x.id).filter((id) => c.includes(id)) : []);

async function requireCeo() {
  const s = await currentUser();
  return s && s.r === 'ceo' ? s : null;
}

export async function GET() {
  if (!(await requireCeo())) return NextResponse.json({ error: 'Chỉ CEO quản lý tài khoản' }, { status: 403 });
  const users = (await listUsers()).map(publicUser).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return NextResponse.json({ users });
}

/** Tạo tài khoản; trả mật khẩu ban đầu một lần duy nhất. */
export async function POST(req: NextRequest) {
  if (!(await requireCeo())) return NextResponse.json({ error: 'Chỉ CEO quản lý tài khoản' }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  const username = normUsername(b.username);
  const role = cleanRole(b.role);
  if (!validUsername(username)) return NextResponse.json({ error: 'Tên đăng nhập 3–32 ký tự: chữ thường không dấu, số, dấu chấm, gạch.' }, { status: 400 });
  if (!role) return NextResponse.json({ error: 'Vai trò không hợp lệ' }, { status: 400 });
  if (await getUser(username)) return NextResponse.json({ error: 'Tên đăng nhập đã có' }, { status: 409 });
  const channels = role === 'ceo' ? ALL_CHANNELS.map((c) => c.id) : cleanChannels(b.channels);
  if (role === 'truong_phong' && !channels.length) return NextResponse.json({ error: 'Chọn ít nhất một kênh cho Trưởng phòng' }, { status: 400 });
  const password = randomPassword();
  const user: StoredUser = { username, name: String(b.name || '').trim() || username, role, channels, hash: await hashPassword(password), locked: false, mustChange: true, v: 1, createdAt: new Date().toISOString() };
  await saveUser(user);
  return NextResponse.json({ user: publicUser(user), password });
}

/** Sửa tên, vai trò, kênh, khoá/mở khoá, đặt lại mật khẩu. */
export async function PATCH(req: NextRequest) {
  const me = await requireCeo();
  if (!me) return NextResponse.json({ error: 'Chỉ CEO quản lý tài khoản' }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  const user = await getUser(b.username);
  if (!user) return NextResponse.json({ error: 'Không tìm thấy tài khoản' }, { status: 404 });
  const self = user.username === me.u;
  const next: StoredUser = { ...user };
  if (typeof b.name === 'string' && b.name.trim()) next.name = b.name.trim();
  if (b.role !== undefined) {
    const role = cleanRole(b.role);
    if (!role) return NextResponse.json({ error: 'Vai trò không hợp lệ' }, { status: 400 });
    if (self && role !== 'ceo') return NextResponse.json({ error: 'Không tự hạ vai trò của chính mình' }, { status: 400 });
    next.role = role;
  }
  if (b.channels !== undefined) next.channels = cleanChannels(b.channels);
  if (next.role === 'ceo') next.channels = ALL_CHANNELS.map((c) => c.id);
  if (next.role === 'truong_phong' && !next.channels.length) return NextResponse.json({ error: 'Chọn ít nhất một kênh cho Trưởng phòng' }, { status: 400 });
  if (typeof b.locked === 'boolean') {
    if (self && b.locked) return NextResponse.json({ error: 'Không tự khoá tài khoản của chính mình' }, { status: 400 });
    next.locked = b.locked;
  }
  let password: string | undefined;
  if (b.resetPassword) {
    password = randomPassword();
    next.hash = await hashPassword(password);
    next.mustChange = true;
  }
  next.v = user.v + 1;
  await saveUser(next);
  return NextResponse.json({ user: publicUser(next), password });
}

export async function DELETE(req: NextRequest) {
  const me = await requireCeo();
  if (!me) return NextResponse.json({ error: 'Chỉ CEO quản lý tài khoản' }, { status: 403 });
  const username = normUsername(req.nextUrl.searchParams.get('username') || '');
  if (username === me.u) return NextResponse.json({ error: 'Không tự xoá tài khoản của chính mình' }, { status: 400 });
  await deleteUser(username);
  return NextResponse.json({ ok: true });
}
