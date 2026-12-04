'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PageShell } from './kit';
import { KpiCustomizer, readKpiCatalog, registerKpiCatalog, useSettingsLayout, type KpiCatalog } from './KpiCustomize';
import { AccountCard, PasswordCard } from './Accounts';
import { useAuth } from '@/lib/authClient';
import { ROLES, canSeePath, type Role } from '@/lib/roles';
import { asSession } from '@/lib/authClient';

// Ô chỉ số cố định của các trang tổng quan và trang video TikTok (giữ khớp với Channels.tsx, TikTokOrganic.tsx)
const STATIC: Record<string, string[]> = {
  ov_sales: ['Doanh thu đơn hàng', 'Số đơn', 'Giá trị đơn trung bình', 'Đơn hủy', 'Tỉ lệ hủy'],
  ov_organic: ['Doanh thu Organic', 'Đơn Organic', 'Lượt xem', 'Tương tác', 'Tỉ lệ tương tác', 'Theo dõi mới'],
  ov_paid: ['Chi phí quảng cáo', 'Doanh thu từ quảng cáo', 'ROI', 'Chuyển đổi / đơn', 'Chi phí / chuyển đổi', 'Chi phí / doanh thu'],
  tt_organic: ['GMV từ video', 'Lượt xem video', 'Video ra đơn', 'GPM (GMV / 1.000 lượt xem)', 'AOV từ video', 'Tương tác', 'CTR sản phẩm', 'Đơn / lượt nhấp sản phẩm', 'Người theo dõi mới', 'Nhấp từ video sang LIVE', 'GMV gián tiếp', 'Tỷ lệ xem hết (TB theo lượt xem)'],
};
const TIKTOK_VIEW: Record<string, string> = { tt_gmv: 'gmv', tt_live: 'live', tt_orders: 'orders' };

/** Lấy danh sách chỉ số của một trang (toàn bộ thời gian) để chỉnh mà không cần mở trang đó trước. */
async function loadLabels(key: string): Promise<{ labels: string[]; defaultOn: string[] } | null> {
  if (STATIC[key]) return { labels: STATIC[key], defaultOn: STATIC[key] };
  const url = TIKTOK_VIEW[key] ? `/api/report/tiktok?view=${TIKTOK_VIEW[key]}&from=&to=` : `/api/report/sheet?src=${key}&from=&to=`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const j = await res.json();
  // Trang Sheet: lấy đủ mọi chỉ số theo dõi, kể cả chỉ số đang bằng 0
  if (Array.isArray(j.tracked)) return j.tracked.length ? { labels: j.tracked, defaultOn: j.kpiLabels || [] } : null;
  const kpis: string[] = (j.kpis || []).map((m: { label: string }) => m.label);
  const extra: string[] = (j.groups || []).flatMap((g: { items: { label: string }[] }) => g.items.map((m) => m.label));
  if (!kpis.length && !extra.length) return null;
  return { labels: Array.from(new Set([...kpis, ...extra])), defaultOn: kpis };
}

/** Các trang có ô chỉ số chỉnh được, theo nhóm menu. */
const PAGES: { group: string; items: { key: string; title: string; href: string }[] }[] = [
  { group: 'Bán hàng', items: [{ key: 'ov_sales', title: 'Tổng quan bán hàng', href: '/don-hang' }] },
  {
    group: 'Organic',
    items: [
      { key: 'ov_organic', title: 'Tổng quan Organic', href: '/organic' },
      { key: 'fb_insights', title: 'Facebook trang', href: '/facebook/organic' },
      { key: 'yt_insights', title: 'YouTube kênh', href: '/youtube/organic' },
      { key: 'tt_organic', title: 'TikTok video', href: '/video-organic' },
      { key: 'sp_live', title: 'Shopee Live & Video', href: '/shopee/live-video' },
    ],
  },
  {
    group: 'Paid Media',
    items: [
      { key: 'ov_paid', title: 'Tổng quan Paid Media', href: '/paid' },
      { key: 'fb_ads', title: 'Facebook quảng cáo', href: '/facebook/quang-cao' },
      { key: 'yt_ads', title: 'YouTube quảng cáo', href: '/youtube/quang-cao' },
      { key: 'tt_gmv', title: 'TikTok quảng cáo (GMV Max)', href: '/tiktok/gmv-max' },
      { key: 'tt_live', title: 'TikTok LIVE', href: '/tiktok/live' },
      { key: 'sp_ads', title: 'Shopee quảng cáo', href: '/shopee/quang-cao' },
    ],
  },
  {
    group: 'Đơn hàng từng kênh',
    items: [
      { key: 'tt_orders', title: 'Đơn TikTok Shop', href: '/tiktok/don-hang' },
      { key: 'sp_orders', title: 'Đơn Shopee', href: '/shopee/don-hang' },
      { key: 'fb_orders', title: 'Đơn Facebook', href: '/facebook/don-hang' },
      { key: 'yt_orders', title: 'Đơn YouTube', href: '/youtube/don-hang' },
    ],
  },
];

function Editor({ k, cat, title, href, onLoaded, editRole, note }: { k: string; cat: KpiCatalog; title: string; href: string; onLoaded: () => void; editRole: Role | null; note?: string }) {
  const entry = cat[k];
  const [state, setState] = useState<'idle' | 'loading' | 'failed'>('idle');
  useEffect(() => {
    let alive = true;
    setState('loading');
    loadLabels(k)
      .then((x) => {
        if (!alive) return;
        if (x) {
          registerKpiCatalog(k, x.labels, x.defaultOn);
          onLoaded();
          setState('idle');
        } else setState(entry ? 'idle' : 'failed');
      })
      .catch(() => alive && setState(entry ? 'idle' : 'failed'));
    return () => { alive = false; };
  }, [k]); // eslint-disable-line react-hooks/exhaustive-deps
  const lay = useSettingsLayout(k, entry?.labels || [], entry?.defaultOn || [], editRole);
  if (!entry) {
    if (state === 'failed') return <p className="page-sub">Không tải được danh sách chỉ số. Kiểm tra tab dữ liệu của <Link href={href}>{title}</Link> trong Nguồn dữ liệu.</p>;
    return <p className="page-sub">Đang tải danh sách chỉ số…</p>;
  }
  return <KpiCustomizer lay={lay} title={title} note={note} />;
}

type Tab = 'chi-so' | 'tai-khoan' | 'mat-khau';

export function SettingsPage() {
  const { enabled, user } = useAuth();
  const session = asSession(user);
  const ceo = enabled && user?.role === 'ceo';
  const tp = enabled && user?.role === 'truong_phong';
  const [cat, setCat] = useState<KpiCatalog>({});
  const [editRole, setEditRole] = useState<Role>('ceo');
  useEffect(() => setCat(readKpiCatalog()), []);
  // Trưởng phòng chỉ thấy trang của kênh được giao
  const groups = PAGES.map((g) => ({ ...g, items: g.items.filter((x) => canSeePath(session, x.href)) })).filter((g) => g.items.length);
  const all = groups.flatMap((g) => g.items);
  const [sel, setSel] = useState('ov_sales');
  const page = all.find((x) => x.key === sel) || all[0];

  // Mục đang mở lấy theo #hash để liên kết thẳng được (ví dụ #mat-khau từ lời nhắc đổi mật khẩu)
  const tabs: { id: Tab; label: string }[] = [
    { id: 'chi-so', label: 'Chỉ số hiển thị' },
    ...(!enabled || ceo ? [{ id: 'tai-khoan' as Tab, label: 'Tài khoản' }] : []),
    ...(enabled && user ? [{ id: 'mat-khau' as Tab, label: 'Mật khẩu' }] : []),
  ];
  const [tab, setTab] = useState<Tab>('chi-so');
  useEffect(() => {
    const read = () => {
      const h = window.location.hash.slice(1) as Tab;
      if (tabs.some((t) => t.id === h)) setTab(h);
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, [tabs.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = (t: Tab) => {
    setTab(t);
    window.history.replaceState(null, '', `#${t}`);
  };

  const head: Record<Tab, { title: string; sub: string }> = {
    'chi-so': {
      title: 'Chỉ số hiển thị',
      sub: ceo
        ? 'Bật, tắt và sắp xếp ô chỉ số của từng trang cho mỗi vai trò. Áp cho mọi tài khoản của vai trò đó.'
        : tp
          ? 'Ẩn hoặc sắp xếp lại các chỉ số CEO đã cấp, chỉ áp cho bạn trên trình duyệt này.'
          : 'Bật, tắt và sắp xếp ô chỉ số của từng trang. Lưu trên trình duyệt này.',
    },
    'tai-khoan': { title: 'Tài khoản', sub: enabled ? 'Giao vai trò và kênh. Thay đổi áp dụng ở lần chuyển trang kế tiếp của người đó.' : 'Đăng nhập theo vai trò chưa bật.' },
    'mat-khau': { title: 'Mật khẩu', sub: `Đổi mật khẩu cho tài khoản ${user?.username || ''}.` },
  };
  const cur = tabs.some((t) => t.id === tab) ? tab : 'chi-so';

  return (
    <PageShell crumbs={['Cài đặt']} title="Cài đặt">
      <div className="st">
        <nav className="st-nav" aria-label="Mục cài đặt">
          {tabs.map((t) => (
            <button key={t.id} type="button" className={cur === t.id ? 'on' : ''} aria-current={cur === t.id ? 'page' : undefined} onClick={() => open(t.id)}>
              {t.label}
            </button>
          ))}
          {!tp && <Link href="/poscake" className="st-nav-link">Nguồn dữ liệu ↗</Link>}
        </nav>

        <section className="st-main">
          <header className="st-head">
            <div>
              <h2>{head[cur].title}</h2>
              <p>{head[cur].sub}</p>
            </div>
            {cur === 'chi-so' && ceo && (
              <div className="seg" role="group" aria-label="Vai trò đang chỉnh">
                {ROLES.map((r) => (
                  <button key={r.id} type="button" className={editRole === r.id ? 'on' : ''} aria-pressed={editRole === r.id} onClick={() => setEditRole(r.id)}>
                    {r.label}
                  </button>
                ))}
              </div>
            )}
          </header>

          {cur === 'chi-so' &&
            (page ? (
              <div className="set-grid">
                <nav className="set-pages" aria-label="Chọn trang">
                  {groups.map((g) => (
                    <div key={g.group}>
                      <span className="sub-head-l">{g.group}</span>
                      {g.items.map((x) => (
                        <button key={x.key} type="button" className={'set-page' + (page.key === x.key ? ' on' : '')} aria-pressed={page.key === x.key} onClick={() => setSel(x.key)}>
                          {x.title}
                        </button>
                      ))}
                    </div>
                  ))}
                </nav>
                <div className="set-body">
                  <Editor
                    key={`${page.key}:${ceo ? editRole : ''}`}
                    k={page.key}
                    cat={cat}
                    title={page.title}
                    href={page.href}
                    onLoaded={() => setCat(readKpiCatalog())}
                    editRole={ceo ? editRole : null}
                    note={ceo ? `vai trò ${ROLES.find((r) => r.id === editRole)?.label}` : undefined}
                  />
                </div>
              </div>
            ) : (
              <p className="st-muted">Tài khoản chưa được giao kênh nào.</p>
            ))}

          {cur === 'tai-khoan' &&
            (enabled ? (
              <AccountCard />
            ) : (
              <div className="st-empty">
                <p>Để mỗi người đăng nhập bằng tài khoản riêng và chỉ xem phần được giao:</p>
                <ol>
                  <li>Trên Vercel, mở Storage, chọn Upstash Redis và nối vào dự án.</li>
                  <li>Deploy lại, rồi mở app để tạo tài khoản CEO đầu tiên.</li>
                </ol>
              </div>
            ))}

          {cur === 'mat-khau' && <PasswordCard />}
        </section>
      </div>
    </PageShell>
  );
}
