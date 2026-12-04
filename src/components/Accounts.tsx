'use client';
import { useEffect, useState } from 'react';
import { Card } from './kit';
import { useAuth } from '@/lib/authClient';
import { ALL_CHANNELS, ROLES, roleLabel, type ChannelKey, type Role } from '@/lib/roles';

type U = { username: string; name: string; role: Role; channels: ChannelKey[]; locked: boolean; mustChange: boolean; createdAt: string };

async function call(method: string, body?: unknown, qs = '') {
  const res = await fetch(`/api/admin/users${qs}`, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error || 'Không thực hiện được');
  return j;
}

function ChannelBoxes({ value, onChange, disabled }: { value: ChannelKey[]; onChange: (v: ChannelKey[]) => void; disabled?: boolean }) {
  return (
    <span className="acc-ch">
      {ALL_CHANNELS.map((c) => (
        <label key={c.id}>
          <input type="checkbox" disabled={disabled} checked={value.includes(c.id)} onChange={(e) => onChange(e.target.checked ? [...value, c.id] : value.filter((x) => x !== c.id))} />
          {c.label}
        </label>
      ))}
    </span>
  );
}

/** Quản lý tài khoản (chỉ CEO). */
export function AccountCard() {
  const { user } = useAuth();
  const [list, setList] = useState<U[] | null>(null);
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState<{ who: string; password: string } | null>(null);
  const [form, setForm] = useState<{ name: string; username: string; role: Role; channels: ChannelKey[] }>({ name: '', username: '', role: 'truong_phong', channels: [] });
  const [busy, setBusy] = useState(false);

  const load = () => call('GET').then((j) => setList(j.users)).catch((e) => setErr(e.message));
  useEffect(() => {
    load();
  }, []);

  const run = async (fn: () => Promise<any>) => {
    setErr('');
    setBusy(true);
    try {
      const j = await fn();
      if (j?.password) setNotice({ who: j.user.name || j.user.username, password: j.password });
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      const j = await call('POST', form);
      setForm({ name: '', username: '', role: 'truong_phong', channels: [] });
      return j;
    });
  };

  return (
    <Card title="Tài khoản" sub="Tạo tài khoản, giao vai trò và kênh. Thay đổi áp dụng ở lần chuyển trang kế tiếp của người đó.">
      <form className="acc-form" onSubmit={create}>
        <input placeholder="Họ tên" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-label="Họ tên" />
        <input placeholder="Tên đăng nhập" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} aria-label="Tên đăng nhập" autoCapitalize="none" spellCheck={false} required />
        <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })} aria-label="Vai trò">
          {ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
        </select>
        {form.role === 'truong_phong' && <ChannelBoxes value={form.channels} onChange={(channels) => setForm({ ...form, channels })} />}
        <button type="submit" className="primary" disabled={busy}>Tạo tài khoản</button>
      </form>
      <ul className="acc-roles">
        {ROLES.map((r) => <li key={r.id}><b>{r.label}:</b> {r.desc}</li>)}
      </ul>

      {notice && (
        <div className="acc-notice" role="status">
          Mật khẩu ban đầu của <b>{notice.who}</b>: <code>{notice.password}</code>. Gửi riêng cho người đó; mật khẩu chỉ hiện một lần và họ sẽ được nhắc đổi sau khi đăng nhập.
          <button type="button" onClick={() => setNotice(null)}>Đã lưu</button>
        </div>
      )}
      {err && <p className="login-err" role="alert">{err}</p>}

      {list && (
        <div className="tablewrap">
          <table className="acc-table">
            <thead>
              <tr><th>Người dùng</th><th>Vai trò</th><th>Kênh được xem</th><th>Trạng thái</th><th aria-label="Thao tác" /></tr>
            </thead>
            <tbody>
              {list.map((u) => {
                const self = u.username === user?.username;
                return (
                  <tr key={u.username} className={u.locked ? 'locked' : ''}>
                    <td><b>{u.name}</b><small>{u.username}{self ? ' · bạn' : ''}</small></td>
                    <td>
                      <select value={u.role} disabled={busy || self} aria-label={`Vai trò của ${u.name}`} onChange={(e) => run(() => call('PATCH', { username: u.username, role: e.target.value, channels: e.target.value === 'truong_phong' && !u.channels.length ? ALL_CHANNELS.map((c) => c.id) : u.channels }))}>
                        {ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                      </select>
                    </td>
                    <td>{u.role === 'ceo' ? 'Tất cả' : <ChannelBoxes value={u.channels} disabled={busy} onChange={(channels) => run(() => call('PATCH', { username: u.username, channels }))} />}</td>
                    <td>{u.locked ? 'Đã khoá' : u.mustChange ? 'Chưa đổi mật khẩu' : 'Đang dùng'}</td>
                    <td className="acc-actions">
                      <button type="button" disabled={busy} onClick={() => run(() => call('PATCH', { username: u.username, resetPassword: true }))}>Đặt lại mật khẩu</button>
                      {!self && <button type="button" disabled={busy} onClick={() => run(() => call('PATCH', { username: u.username, locked: !u.locked }))}>{u.locked ? 'Mở khoá' : 'Khoá'}</button>}
                      {!self && (
                        <button type="button" className="danger" disabled={busy} onClick={() => window.confirm(`Xoá tài khoản ${u.name} (${roleLabel(u.role)})? Không hoàn tác được.`) && run(() => call('DELETE', undefined, `?username=${encodeURIComponent(u.username)}`))}>
                          Xoá
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

/** Tự đổi mật khẩu. */
export function PasswordCard() {
  const { reload } = useAuth();
  const [f, setF] = useState({ current: '', next: '', confirm: '' });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (f.next !== f.confirm) return setMsg({ ok: false, text: 'Hai lần nhập mật khẩu mới không khớp.' });
    const res = await fetch('/api/auth/password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ current: f.current, next: f.next }) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return setMsg({ ok: false, text: j.error || 'Không đổi được mật khẩu.' });
    setF({ current: '', next: '', confirm: '' });
    setMsg({ ok: true, text: 'Đã đổi mật khẩu.' });
    reload();
  };
  return (
    <section id="mat-khau">
      <Card title="Đổi mật khẩu">
        <form className="acc-form" onSubmit={submit}>
          <input type="password" placeholder="Mật khẩu hiện tại" aria-label="Mật khẩu hiện tại" autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} required />
          <input type="password" placeholder="Mật khẩu mới (tối thiểu 8 ký tự)" aria-label="Mật khẩu mới" autoComplete="new-password" minLength={8} value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} required />
          <input type="password" placeholder="Nhập lại mật khẩu mới" aria-label="Nhập lại mật khẩu mới" autoComplete="new-password" minLength={8} value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} required />
          <button type="submit" className="primary">Đổi mật khẩu</button>
        </form>
        {msg && <p className={msg.ok ? 'acc-ok' : 'login-err'} role="status">{msg.text}</p>}
      </Card>
    </section>
  );
}
