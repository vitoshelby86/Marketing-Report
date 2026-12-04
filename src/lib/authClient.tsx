'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ChannelKey, Role, SessionUser } from './roles';

export interface MeUser { username: string; name: string; role: Role; channels: ChannelKey[]; mustChange: boolean }
interface AuthState { loaded: boolean; enabled: boolean; needsSetup: boolean; user: MeUser | null; reload: () => void }

const Ctx = createContext<AuthState>({ loaded: false, enabled: false, needsSetup: false, user: null, reload: () => {} });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [st, setSt] = useState<Omit<AuthState, 'reload'>>({ loaded: false, enabled: false, needsSetup: false, user: null });
  const reload = useCallback(() => {
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => setSt({ loaded: true, enabled: !!j.enabled, needsSetup: !!j.needsSetup, user: j.user || null }))
      .catch(() => setSt((s) => ({ ...s, loaded: true })));
  }, []);
  useEffect(reload, [reload]);
  return <Ctx.Provider value={{ ...st, reload }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);

/** Đổi sang dạng phiên dùng cho các hàm phân quyền; null khi chưa bật đăng nhập (xem như CEO). */
export const asSession = (u: MeUser | null): SessionUser | null => (u ? { u: u.username, n: u.name, r: u.role, c: u.channels, v: 0 } : null);

export async function logout() {
  await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
  window.location.href = '/dang-nhap';
}
