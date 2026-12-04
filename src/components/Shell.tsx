'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Sidebar from './Sidebar';
import { useAuth } from '@/lib/authClient';

/** Khung trang: trang đăng nhập không có sidebar; nhắc đổi mật khẩu sau lần đăng nhập đầu. */
export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { user } = useAuth();
  if (path === '/dang-nhap') return <>{children}</>;
  return (
    <div className="shell">
      <Sidebar />
      <main>
        {user?.mustChange && path !== '/cai-dat' && (
          <div className="pw-nudge" role="status">
            Bạn đang dùng mật khẩu do CEO cấp. <Link href="/cai-dat#mat-khau">Đổi mật khẩu</Link> để bảo mật tài khoản.
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
