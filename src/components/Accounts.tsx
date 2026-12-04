'use client';
import { useEffect, useState } from 'react';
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

/** Quản lý tài khoản (chỉ CEO): danh sách trước, biểu mẫu thêm mới mở khi cần. */
export function AccountCard() {
  const { user } = useAuth();
  const [list, setList] = useState<U[] | null>(null);
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState<{ who: string; password: string } | null>(null);
  const empty = { name: '', username: '', role: 'truong_phong' as Role, channels: [] as ChannelKey[] };
  const [form, setForm] = useState(empty);
  const [adding, setAdding] = useState(false);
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
      return true;
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await run(() => call('POST', form));
    if (ok) {
      setForm(empty);
      setAdding(false);
    }
  };

  return (
    <div className="st-block">
      <div className="st-bar">
        <span className="st-count">{list ? `${list.length} tài khoản` : 'Đang tải…'}</span>
        {!adding && <button type="button" className="primary" onClick={() => setAdding(true)}>Thêm tài khoản</button>}
      </div>

      {adding && (
        <form className="st-form" onSubmit={create}>
          <div className="st-fields">
            <label className="st-field"><span>Họ tên</span><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
            <label className="st-field"><span>Tên đăng nhập</span><input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} autoCapitalize="none" spellCheck={false} required /></label>
            <label className="st-field"><span>Vai trò</span>
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
                {ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
            </label>
          </div>
          <p className="st-hint">{ROLES.find((r) => r.id === form.role)?.desc}</p>
          {form.role === 'truong_phong' && (
            <div className="st-field"><span>Kênh được xem</span><ChannelBoxes value={form.channels} onChange={(channels) => setForm({ ...form, channels })} /></div>
          )}
          <div className="st-form-actions">
            <button type="submit" className="primary" disabled={busy}>Tạo tài khoản</button>
            <button type="button" className="st-text" onClick={() => { setAdding(false); setForm(empty); }}>Huỷ</button>
          </div>
        </form>
      )}

      {notice && (
        <div className="st-notice" role="status">
          <span>Mật khẩu ban đầu của <b>{notice.who}</b>: <code>{notice.password}</code>. Chỉ hiện một lần, hãy gửi riêng cho người đó. Họ sẽ được nhắc đổi khi đăng nhập.</span>
          <button type="button" className="st-text" onClick={() => setNotice(null)}>Đã lưu</button>
        </div>
      )}
      {err && <p className="login-err" role="alert">{err}</p>}

      {list && (
        <ul className="st-users">
          {list.map((u) => {
            const self = u.username === user?.username;
            const status = u.locked ? 'Đã khoá' : u.mustChange ? 'Chưa đổi mật khẩu' : 'Đang dùng';
            return (
              <li key={u.username} className={'st-user' + (u.locked ? ' locked' : '')}>
                <div className="st-user-id">
                  <b>{u.name}</b>
                  <small>{u.username}{self ? ' · bạn' : ''} · <span className={'st-dot' + (u.locked ? ' off' : u.mustChange ? ' warn' : '')}>{status}</span></small>
                </div>
                <select className="st-role" value={u.role} disabled={busy || self} aria-label={`Vai trò của ${u.name}`} onChange={(e) => run(() => call('PATCH', { username: u.username, role: e.target.value, channels: e.target.value === 'truong_phong' && !u.channels.length ? ALL_CHANNELS.map((c) => c.id) : u.channels }))}>
                  {ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                </select>
                <div className="st-user-ch">{u.role === 'ceo' ? <span className="st-muted">Mọi kênh</span> : <ChannelBoxes value={u.channels} disabled={busy} onChange={(channels) => run(() => call('PATCH', { username: u.username, channels }))} />}</div>
                <div className="st-user-act">
                  <button type="button" className="st-text" disabled={busy} onClick={() => run(() => call('PATCH', { username: u.username, resetPassword: true }))}>Đặt lại mật khẩu</button>
                  {!self && <button type="button" className="st-text" disabled={busy} onClick={() => run(() => call('PATCH', { username: u.username, locked: !u.locked }))}>{u.locked ? 'Mở khoá' : 'Khoá'}</button>}
                  {!self && (
                    <button type="button" className="st-text danger" disabled={busy} onClick={() => window.confirm(`Xoá tài khoản ${u.name} (${roleLabel(u.role)})? Không hoàn tác được.`) && run(() => call('DELETE', undefined, `?username=${encodeURIComponent(u.username)}`))}>
                      Xoá
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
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
    <form className="st-form st-narrow" onSubmit={submit}>
      <label className="st-field"><span>Mật khẩu hiện tại</span><input type="password" autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} required /></label>
      <label className="st-field"><span>Mật khẩu mới</span><input type="password" autoComplete="new-password" minLength={8} value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} required /><small>Tối thiểu 8 ký tự</small></label>
      <label className="st-field"><span>Nhập lại mật khẩu mới</span><input type="password" autoComplete="new-password" minLength={8} value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} required /></label>
      <div className="st-form-actions"><button type="submit" className="primary">Đổi mật khẩu</button></div>
      {msg && <p className={msg.ok ? 'acc-ok' : 'login-err'} role="status">{msg.text}</p>}
    </form>
  );
}
