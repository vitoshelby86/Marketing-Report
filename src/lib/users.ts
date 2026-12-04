import { headers } from 'next/headers';
import { USER_HEADER } from './auth';
import { hDel, hGetAllJson, hGetJson, hSetJson } from './store';
import type { ChannelKey, Role, SessionUser } from './roles';

/** Tài khoản lưu trong hash "mro:users", trường là tên đăng nhập. */
export const USERS_KEY = 'mro:users';

export interface StoredUser {
  username: string;
  name: string;
  role: Role;
  channels: ChannelKey[];
  hash: string;
  locked: boolean;
  mustChange: boolean;
  /** Tăng mỗi khi đổi vai trò, kênh, khoá hoặc mật khẩu để phiên cũ được cập nhật hoặc đăng xuất. */
  v: number;
  createdAt: string;
}

export type PublicUser = Omit<StoredUser, 'hash'>;

export const normUsername = (s: string) => String(s || '').trim().toLowerCase();
export const validUsername = (s: string) => /^[a-z0-9._-]{3,32}$/.test(s);

export const listUsers = async () => Object.values(await hGetAllJson<StoredUser>(USERS_KEY));
export const getUser = (username: string) => hGetJson<StoredUser>(USERS_KEY, normUsername(username));
export const saveUser = (u: StoredUser) => hSetJson(USERS_KEY, u.username, u);
export const deleteUser = (username: string) => hDel(USERS_KEY, normUsername(username));

export function publicUser(u: StoredUser): PublicUser {
  const { hash: _h, ...rest } = u; // eslint-disable-line @typescript-eslint/no-unused-vars
  return rest;
}

export const toSession = (u: StoredUser): SessionUser => ({ u: u.username, n: u.name, r: u.role, c: u.channels, v: u.v });

/** Người dùng của request hiện tại (middleware gắn sau khi xác thực). null khi chưa bật đăng nhập. */
export async function currentUser(): Promise<SessionUser | null> {
  const raw = (await headers()).get(USER_HEADER);
  if (!raw) return null;
  try {
    return JSON.parse(decodeURIComponent(raw)) as SessionUser;
  } catch {
    return null;
  }
}
