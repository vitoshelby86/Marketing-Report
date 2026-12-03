'use client';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useReportContext } from '@/lib/context';
import { PLATFORM_META, PlatformId } from '@/lib/platformConfig';

function NavIcon({ name }: { name: string }) {
  const p = {
    width: 16,
    height: 16,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.85,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  switch (name) {
    case 'overview':
      return <svg {...p}><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></svg>;
    case 'account':
      return <svg {...p}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>;
    case 'page':
      return <svg {...p}><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18" /><path d="M9 21V9" /></svg>;
    case 'format':
      return <svg {...p}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M12 4v16" /></svg>;
    case 'media':
      return <svg {...p}><polygon points="6 4 20 12 6 20 6 4" /></svg>;
    case 'product_code':
      return <svg {...p}><path d="M3 5v14" /><path d="M8 5v14" /><path d="M12 5v14" /><path d="M17 5v14" /><path d="M21 5v14" /></svg>;
    case 'creative':
      return <svg {...p}><path d="M12 3l2.4 5.6L20 11l-5.6 2.4L12 19l-2.4-5.6L4 11l5.6-2.4z" /></svg>;
    case 'source':
      return <svg {...p}><path d="M7 17l-4-4 4-4" /><path d="M3 13h18" /><path d="M17 7l4 4-4 4" /></svg>;
    case 'campaign':
      return <svg {...p}><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" /><line x1="4" y1="22" x2="4" y2="15" /></svg>;
    case 'ad':
      return <svg {...p}><rect x="2" y="4" width="20" height="16" rx="2" /><circle cx="8" cy="10" r="2" /><path d="m21 15-5-5L5 21" /></svg>;
    case 'growth':
      return <svg {...p}><polyline points="22 7 13.5 15.5 8.5 10.5 2 17" /><polyline points="16 7 22 7 22 13" /></svg>;
    case 'sales':
      return <svg {...p}><circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" /><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6" /></svg>;
    case 'product':
      return <svg {...p}><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" /></svg>;
    case 'province':
      return <svg {...p}><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></svg>;
    case 'customer':
      return <svg {...p}><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>;
    default:
      return <svg {...p}><ellipse cx="12" cy="5" rx="9" ry="3" /><path d="M3 5v14a9 3 0 0 0 18 0V5" /><path d="M3 12a9 3 0 0 0 18 0" /></svg>;
  }
}

export default function Sidebar() {
  const path = usePathname();
  const sp = useSearchParams();
  const { company, setCompany, companies, platform, setPlatform, platformMeta, dateSpan, rowStats } = useReportContext();

  const preserved = ['company', 'platform', 'r', 'f', 't', 'cmp']
    .filter((k) => sp.get(k))
    .map((k) => `${k}=${encodeURIComponent(sp.get(k)!)}`)
    .join('&');

  const NAV = [
    { title: 'TỔNG QUAN', items: [['/tong-quan', 'Tổng quan hiệu suất', 'overview']] },
    {
      title: 'HIỆU QUẢ QUẢNG CÁO',
      items: [
        ['/theo-tai-khoan', 'Theo tài khoản QC', 'account'],
        ['/theo-page', platformMeta.pageLabel, 'page'],
        ['/theo-hinh-thuc', 'Theo hình thức chạy', 'format'],
        ['/theo-media', 'Theo media', 'media'],
        ['/theo-ma-san-pham', 'Theo mã sản phẩm', 'product_code'],
        ['/theo-ma-media', 'Theo mã media', 'creative'],
        ['/theo-nguon', 'Theo nguồn đơn', 'source'],
        ['/theo-camp', 'Theo camp', 'campaign'],
        ['/theo-quang-cao', 'Theo quảng cáo', 'ad'],
      ],
    },
    { title: 'PHÂN TÍCH CHI TIẾT', items: [['/tang-truong', 'Tăng trưởng theo tháng', 'growth']] },
    {
      title: 'BÁO CÁO BÁN HÀNG',
      items: [
        ['/ban-hang', 'Tổng quan bán hàng', 'sales'],
        ['/san-pham', 'Theo sản phẩm', 'product'],
        ['/tinh-thanh', 'Theo tỉnh thành', 'province'],
        ['/khach-hang', 'Khách hàng', 'customer'],
      ],
    },
    { title: 'KẾT NỐI DỮ LIỆU', items: [['/poscake', 'Google Sheets & Poscake', 'connect']] },
  ];

  const platforms: PlatformId[] = ['facebook', 'tiktok', 'youtube'];

  return (
    <aside className="side">
      <div className="brand">
        <div className="logo" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
            <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
          </svg>
        </div>
        <div>
          <b>{company}</b>
          <span>{platformMeta.subtitle}</span>
        </div>
      </div>

      <div className="ws-box">
        <label className="ws-lbl" htmlFor="ws-company-sel">CÔNG TY / WORKSPACE</label>
        <select id="ws-company-sel" value={company} onChange={(e) => setCompany(e.target.value)} className="ws-sel">
          {companies.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <span className="ws-lbl" style={{ marginTop: 8 }}>
          NỀN TẢNG ĐO LƯỜNG
        </span>
        <div className="plat-tabs">
          {platforms.map((pid) => {
            const m = PLATFORM_META[pid];
            return (
              <button
                key={pid}
                type="button"
                className={platform === pid ? 'on' : ''}
                onClick={() => setPlatform(pid)}
              >
                {m.shortName}
              </button>
            );
          })}
        </div>
      </div>

      <nav aria-label="Điều hướng báo cáo">
        {NAV.map((g) => (
          <div key={g.title}>
            <div className="nav-title">{g.title}</div>
            {g.items.map(([href, label, icon]) => (
              <Link key={href} href={!preserved ? href : `${href}?${preserved}`} className={path === href ? 'on' : ''}>
                <i aria-hidden="true"><NavIcon name={icon} /></i>
                <span>{label}</span>
              </Link>
            ))}
          </div>
        ))}
      </nav>

      <div className="side-foot">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span className="dot good" />
          <b>Dữ liệu hôm nay</b>
        </div>
        <span>Live Sheet · BC_Chung + BC_Sale</span>
        <span>{rowStats || (dateSpan ? `Dữ liệu: ${dateSpan}` : 'Đang đồng bộ 2 sheet…')}</span>
      </div>
    </aside>
  );
}
