'use client';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useReportContext } from '@/lib/context';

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
    case 'campaign':
      return <svg {...p}><path d="M3 3v18h18" /><path d="m19 9-5 5-4-4-3 3" /></svg>;
    case 'multichannel':
      return <svg {...p}><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18" /><path d="M9 21V9" /></svg>;
    case 'product':
      return <svg {...p}><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" /></svg>;
    case 'sales':
      return <svg {...p}><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>;
    default:
      return <svg {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>;
  }
}

type NavGroup = {
  id: string;
  label: string;
  icon: string;
  href?: string;
  items?: [string, string][];
};

export default function Sidebar() {
  const path = usePathname();
  const sp = useSearchParams();
  const { company, platformMeta, dateSpan, rowStats } = useReportContext();

  const preserved = ['company', 'platform', 'r', 'f', 't', 'cmp']
    .filter((k) => sp.get(k))
    .map((k) => `${k}=${encodeURIComponent(sp.get(k)!)}`)
    .join('&');
  const linkTo = (href: string) => (!preserved ? href : `${href}?${preserved}`);

  const GROUPS: NavGroup[] = [
    { id: 'overview', label: 'Tổng quan', icon: 'overview', href: '/tong-quan' },
    {
      id: 'campaign',
      label: 'Báo cáo chiến dịch',
      icon: 'campaign',
      items: [
        ['/theo-camp', 'Theo camp'],
        ['/theo-quang-cao', 'Theo quảng cáo'],
        ['/theo-hinh-thuc', 'Theo hình thức chạy'],
        ['/theo-media', 'Theo media'],
        ['/theo-ma-media', 'Theo mã media'],
      ],
    },
    {
      id: 'multichannel',
      label: 'Báo cáo đa kênh',
      icon: 'multichannel',
      items: [
        ['/theo-tai-khoan', 'Theo tài khoản QC'],
        ['/theo-page', platformMeta.pageLabel],
        ['/theo-nguon', 'Theo nguồn đơn'],
        ['/tang-truong', 'Tăng trưởng theo tháng'],
      ],
    },
    {
      id: 'product',
      label: 'Báo cáo sản phẩm',
      icon: 'product',
      items: [
        ['/san-pham', 'Theo sản phẩm'],
        ['/theo-ma-san-pham', 'Theo mã sản phẩm QC'],
      ],
    },
    {
      id: 'sales',
      label: 'Bán hàng & Khách hàng',
      icon: 'sales',
      items: [
        ['/ban-hang', 'Tổng quan bán hàng'],
        ['/tinh-thanh', 'Theo tỉnh thành'],
        ['/khach-hang', 'Khách hàng'],
      ],
    },
    { id: 'settings', label: 'Cài đặt & Kết nối', icon: 'settings', href: '/poscake' },
  ];

  const [open, setOpen] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const activeGroup = GROUPS.find((g) => g.items?.some(([href]) => href === path));
    if (activeGroup) {
      setOpen((prev) => ({ ...prev, [activeGroup.id]: true }));
    }
  }, [path]);

  const toggle = (id: string) => setOpen((prev) => ({ ...prev, [id]: !prev[id] }));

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
          <b>{company === 'Tất cả' ? 'MARKETING OS' : company}</b>
          <span>{platformMeta.subtitle}</span>
        </div>
      </div>

      <nav className="side-nav" aria-label="Điều hướng báo cáo">
        {GROUPS.map((g) => {
          if (g.href) {
            return (
              <Link key={g.id} href={linkTo(g.href)} className={'nav-item' + (path === g.href ? ' on' : '')}>
                <i aria-hidden="true"><NavIcon name={g.icon} /></i>
                <span>{g.label}</span>
              </Link>
            );
          }
          const isChildActive = !!g.items?.some(([href]) => href === path);
          const isOpen = !!open[g.id];
          return (
            <div key={g.id} className="nav-group">
              <button
                type="button"
                className={'nav-item nav-toggle' + (isChildActive ? ' active-parent' : '')}
                aria-expanded={isOpen}
                onClick={() => toggle(g.id)}
              >
                <i aria-hidden="true"><NavIcon name={g.icon} /></i>
                <span>{g.label}</span>
                <svg className={'chev' + (isOpen ? ' open' : '')} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
              {isOpen && g.items && (
                <div className="sub-nav">
                  {g.items.map(([href, label]) => (
                    <Link key={href} href={linkTo(href)} className={'sub-item' + (path === href ? ' on' : '')}>
                      {label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          );
        })}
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
