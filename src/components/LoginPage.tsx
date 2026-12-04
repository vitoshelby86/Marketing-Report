'use client';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/lib/authClient';

export function LoginPage() {
  const sp = useSearchParams();
  const { loaded, enabled, needsSetup } = useAuth();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [f, setF] = useState({ name: '', username: '', password: '', confirm: '' });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const go = (role?: string) => {
    const next = sp.get('next');
    window.location.href = next && next.startsWith('/') && !next.startsWith('//') ? next : role === 'truong_phong' ? '/organic' : '/tong-quan';
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (needsSetup && f.password !== f.confirm) return setErr('Hai lần nhập mật khẩu không khớp.');
    setBusy(true);
    try {
      const res = await fetch(needsSetup ? '/api/auth/setup' : '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(needsSetup ? { name: f.name, username: f.username, password: f.password } : { username: f.username, password: f.password }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || 'Không đăng nhập được.');
      go(needsSetup ? 'ceo' : j.role);
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x));
      setBusy(false);
    }
  };

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <img src="/images/logo-mark-white.png" alt="" className="login-logo" width={160} height={162} />
        <h1>{needsSetup ? 'Tạo tài khoản CEO đầu tiên' : 'Đăng nhập'}</h1>
        <p className="login-sub">
          {!loaded ? 'Đang kiểm tra…' : !enabled ? 'Chưa bật đăng nhập: cần nối kho dữ liệu Upstash Redis trong Vercel.' : needsSetup ? 'Chưa có tài khoản nào. Tài khoản này có toàn quyền và tạo tài khoản cho người khác.' : 'Báo cáo Marketing · Trà Dược Việt Nam'}
        </p>
        {enabled && (
          <>
            {needsSetup && (
              <label>
                Họ tên
                <input value={f.name} onChange={set('name')} autoComplete="name" />
              </label>
            )}
            <label>
              Tên đăng nhập
              <input value={f.username} onChange={set('username')} autoComplete="username" autoCapitalize="none" spellCheck={false} required />
            </label>
            <label>
              Mật khẩu
              <input type="password" value={f.password} onChange={set('password')} autoComplete={needsSetup ? 'new-password' : 'current-password'} required minLength={needsSetup ? 8 : undefined} />
            </label>
            {needsSetup && (
              <label>
                Nhập lại mật khẩu
                <input type="password" value={f.confirm} onChange={set('confirm')} autoComplete="new-password" required minLength={8} />
              </label>
            )}
            {err && <p className="login-err" role="alert">{err}</p>}
            <button type="submit" className="primary" disabled={busy}>{busy ? 'Đang xử lý…' : needsSetup ? 'Tạo tài khoản và vào app' : 'Đăng nhập'}</button>
          </>
        )}
        {loaded && !enabled && <a href="/tong-quan">Vào app →</a>}
      </form>
    </div>
  );
}
