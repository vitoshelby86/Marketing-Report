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
    case 'sales':
      return <svg {...p}><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" /><path d="M3 6h18" /><path d="M16 10a4 4 0 0 1-8 0" /></svg>;
    case 'paid':
      return <svg {...p}><path d="m3 11 18-5v12L3 14v-3z" /><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" /></svg>;
    case 'detail':
      return <svg {...p}><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>;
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

  // Xếp theo câu hỏi kinh doanh: bán được gì, nội dung tự nhiên mang về gì, tiền quảng cáo hiệu quả không
  const GROUPS: NavGroup[] = [
    { id: 'overview', label: 'Tổng quan', icon: 'overview', href: '/tong-quan' },
    {
      id: 'sales',
      label: 'Bán hàng',
      icon: 'sales',
      items: [
        ['', 'Đơn hàng theo kênh'],
        ['/tiktok/don-hang', 'Đơn TikTok Shop'],
        ['/shopee/don-hang', 'Đơn Shopee'],
        ['/facebook/don-hang', 'Đơn Facebook'],
        ['/youtube/don-hang', 'Đơn YouTube'],
        ['', 'Tài chính & đối soát'],
        ['/tiktok/tai-chinh', 'Tài chính TikTok Shop'],
        ['/shopee/tai-chinh', 'Tài chính Shopee'],
      ],
    },
    {
      id: 'organic',
      label: 'Organic',
      icon: 'organic',
      items: [
        ['/organic', 'So sánh kênh'],
        ['/facebook/organic', 'Facebook trang'],
        ['/youtube/organic', 'YouTube kênh'],
        ['/video-organic', 'TikTok video'],
        ['/shopee/live-video', 'Shopee Live & Video'],
      ],
    },
    {
      id: 'paid',
      label: 'Paid Media',
      icon: 'paid',
      items: [
        ['/paid', 'So sánh kênh'],
        ['/facebook/quang-cao', 'Facebook quảng cáo'],
        ['/youtube/quang-cao', 'YouTube quảng cáo'],
        ['/tiktok/gmv-max', 'TikTok quảng cáo (GMV Max)'],
        ['/tiktok/live', 'TikTok LIVE'],
        ['/shopee/quang-cao', 'Shopee quảng cáo'],
      ],
    },
    {
      id: 'detail',
      label: 'Phân tích chi tiết',
      icon: 'detail',
      items: [
        ['', 'Bản cũ · chỉ Facebook & YouTube Ads'],
        ['/ban-hang', 'Kênh & bán hàng'],
        ['/san-pham', 'Sản phẩm'],
        ['/khach-hang', 'Khách hàng'],
        ['/theo-page', platformMeta.pageLabel],
        ['/theo-camp', 'Theo chiến dịch'],
        ['/theo-quang-cao', 'Theo quảng cáo'],
        ['/tang-truong', 'Tăng trưởng tháng'],
      ],
    },
  ];

  // Trang nào chưa có dữ liệu trong Sheet thì gắn nhãn "chưa nhập"
  const SRC_OF: Record<string, string> = {
    '/tiktok/don-hang': 'tt_orders', '/shopee/don-hang': 'sp_orders', '/facebook/don-hang': 'fb_orders', '/youtube/don-hang': 'yt_orders',
    '/tiktok/tai-chinh': 'tt_finance', '/shopee/tai-chinh': 'sp_finance',
    '/facebook/organic': 'fb_insights', '/youtube/organic': 'yt_insights', '/video-organic': 'tt_organic', '/shopee/live-video': 'sp_live',
    '/facebook/quang-cao': 'fb_ads', '/youtube/quang-cao': 'yt_ads', '/tiktok/gmv-max': 'tt_gmv', '/tiktok/live': 'tt_live', '/shopee/quang-cao': 'sp_ads',
  };
  const [hasData, setHasData] = useState<Record<string, boolean> | null>(null);
  useEffect(() => {
    let alive = true;
    fetch('/api/sources')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!alive || !j?.sources) return;
        const m: Record<string, boolean> = {};
        for (const x of j.sources) m[x.key] = !!x.lastDate;
        setHasData(m);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  const isEmpty = (href: string) => !!hasData && SRC_OF[href] != null && hasData[SRC_OF[href]] === false;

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
  const activeLabel = GROUPS.flatMap((g) => (g.href ? [[g.href, g.label] as [string, string]] : g.items || [])).find(([href]) => href && href === path)?.[1] || (path === '/poscake' ? 'Nguồn dữ liệu' : '');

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
                    <Link key={href} href={linkTo(href)} className={'sub-item' + (path === href ? ' on' : '') + (isEmpty(href) ? ' empty' : '')}>
                      <span>{label}</span>
                      {isEmpty(href) && <small className="nav-empty">chưa nhập</small>}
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
          <span>Nguồn dữ liệu</span>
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
