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
    case 'organic':
      return <svg {...p}><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" /><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" /></svg>;
    case 'settings':
      return <svg {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>;
    default:
      return <svg {...p}><path d="M3 3v18h18" /><path d="m19 9-5 5-4-4-3 3" /></svg>;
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
  const { company, platformMeta, channelLabel, dateSpan, rowStats } = useReportContext();

  const preserved = ['company', 'platform', 'ch', 'r', 'f', 't', 'cmp']
    .filter((k) => sp.get(k))
    .map((k) => `${k}=${encodeURIComponent(sp.get(k)!)}`)
    .join('&');
  const linkTo = (href: string) => (!preserved ? href : `${href}?${preserved}`);

  const GROUPS: NavGroup[] = [
    { id: 'overview', label: 'Tổng quan', icon: 'overview', href: '/tong-quan' },
    {
      id: 'organic',
      label: 'Organic',
      icon: 'organic',
      items: [
        ['/organic', 'So sánh kênh'],
        ['', 'Nội dung theo kênh'],
        ['/facebook/organic', 'Facebook Page'],
        ['/youtube/organic', 'YouTube kênh'],
        ['/video-organic', 'TikTok video'],
        ['/shopee/live-video', 'Shopee Live & Video'],
        ['', 'Đơn hàng & tài chính'],
        ['/ban-hang', 'Kênh & bán hàng'],
        ['/san-pham', 'Sản phẩm'],
        ['/khach-hang', 'Khách hàng'],
        ['/facebook/don-hang', 'Đơn Facebook'],
        ['/youtube/don-hang', 'Đơn YouTube'],
        ['/shopee/don-hang', 'Đơn Shopee'],
        ['/shopee/tai-chinh', 'Tài chính Shopee'],
      ],
    },
    {
      id: 'paid',
      label: 'Paid Media',
      icon: 'paid',
      items: [
        ['/paid', 'So sánh kênh'],
        ['', 'Quảng cáo theo kênh'],
        ['/facebook/quang-cao', 'Facebook Ads'],
        ['/youtube/quang-cao', 'YouTube Ads'],
        ['/shopee/quang-cao', 'Shopee Ads'],
        ['', 'TikTok Shop (GMV)'],
        ['/tiktok/gmv-max', 'TikTok GMV Max'],
        ['/tiktok/live', 'TikTok LIVE'],
        ['/tiktok/don-hang', 'Đơn TikTok Shop'],
        ['/tiktok/tai-chinh', 'Tài chính TikTok Shop'],
        ['', 'Phân tích Facebook & YouTube Ads'],
        ['/theo-page', platformMeta.pageLabel],
        ['/theo-camp', 'Theo chiến dịch'],
        ['/theo-quang-cao', 'Theo quảng cáo'],
        ['/tang-truong', 'Tăng trưởng tháng'],
      ],
    },
  ];

  const [open, setOpen] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const activeGroup = GROUPS.find((g) => g.items?.some(([href]) => href === path));
    if (activeGroup) {
      setOpen((prev) => ({ ...prev, [activeGroup.id]: true }));
    }
  }, [path]);

  const toggle = (id: string) => setOpen((prev) => ({ ...prev, [id]: !prev[id] }));

  // Mobile: sidebar là ngăn kéo, đóng lại sau mỗi lần chuyển trang
  const [navOpen, setNavOpen] = useState(false);
  useEffect(() => setNavOpen(false), [path]);
  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setNavOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navOpen]);
  const activeLabel = GROUPS.flatMap((g) => (g.href ? [[g.href, g.label] as [string, string]] : g.items || [])).find(([href]) => href && href === path)?.[1] || (path === '/poscake' ? 'Cài đặt' : '');

  return (
    <>
    <div className="mbar">
      <button type="button" className="mbar-btn" aria-label="Mở menu" aria-expanded={navOpen} aria-controls="side-nav" onClick={() => setNavOpen(true)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
      </button>
      <b>TRÀ DƯỢC VIỆT NAM</b>
      {activeLabel && <span>{activeLabel}</span>}
    </div>
    {navOpen && <div className="side-scrim" aria-hidden="true" onClick={() => setNavOpen(false)} />}
    <aside id="side-nav" className={'side' + (navOpen ? ' open' : '')}>
      <button type="button" className="side-close" aria-label="Đóng menu" onClick={() => setNavOpen(false)}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
      <div className="brand">
        <div className="logo" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
            <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
          </svg>
        </div>
        <div>
          <b>{company === 'Tất cả' ? 'TRÀ DƯỢC VIỆT NAM' : company}</b>
          <span>Tinh hoa từ thiên nhiên · {channelLabel}</span>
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
                  {g.items.map(([href, label]) => !href ? (
                    <span key={label} className="sub-head">{label}</span>
                  ) : (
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

      <div className="side-bottom">
        <Link href={linkTo('/poscake')} className={'nav-item' + (path === '/poscake' ? ' on' : '')}>
          <i aria-hidden="true"><NavIcon name="settings" /></i>
          <span>Cài đặt</span>
        </Link>

        <div className="side-foot">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className="dot good" />
            <b>Dữ liệu hôm nay</b>
          </div>
          <span>Kiến tạo ngày mai vững mạnh hơn</span>
          <img
            src="/images/sidebar-leaves.jpg"
            alt="Trà Dược Việt Nam"
            className="side-foot-img"
          />
          <span style={{ textAlign: 'center', fontWeight: 600 }}>— Trà Dược Việt Nam —</span>
          <span>{rowStats || (dateSpan ? dateSpan : 'Google Sheet theo nền tảng')}</span>
        </div>
      </div>
    </aside>
    </>
  );
}
