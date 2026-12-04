'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Card, PageShell } from './kit';
import { KpiCustomizer, readKpiCatalog, useKpiLayout, type KpiCatalog } from './KpiCustomize';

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

function Editor({ k, cat, title, href }: { k: string; cat: KpiCatalog; title: string; href: string }) {
  const entry = cat[k];
  const lay = useKpiLayout(k, entry?.labels || [], entry?.defaultOn || []);
  if (!entry) {
    return (
      <p className="page-sub">
        Chưa có danh sách chỉ số của trang này. Mở <Link href={href}>{title}</Link> một lần để tải, rồi quay lại đây.
      </p>
    );
  }
  return <KpiCustomizer lay={lay} title={`Chỉ số hiển thị · ${title}`} />;
}

export function SettingsPage() {
  const [cat, setCat] = useState<KpiCatalog>({});
  const [sel, setSel] = useState('ov_sales');
  useEffect(() => setCat(readKpiCatalog()), []);
  const page = PAGES.flatMap((g) => g.items).find((x) => x.key === sel)!;
  return (
    <PageShell crumbs={['Cài đặt']} title="Cài đặt">
      <Card title="Chỉ số hiển thị" sub="Chọn trang, bật hoặc tắt chỉ số và kéo thả để đổi thứ tự. Cài đặt đang lưu trên trình duyệt này; khi có tính năng thành viên và phân quyền sẽ chuyển sang lưu chung.">
        <div className="set-grid">
          <nav className="set-pages" aria-label="Chọn trang">
            {PAGES.map((g) => (
              <div key={g.group}>
                <span className="sub-head-l">{g.group}</span>
                {g.items.map((x) => (
                  <button key={x.key} type="button" className={'set-page' + (sel === x.key ? ' on' : '')} aria-pressed={sel === x.key} onClick={() => setSel(x.key)}>
                    {x.title}
                  </button>
                ))}
              </div>
            ))}
          </nav>
          <div className="set-body">
            <Editor key={sel} k={sel} cat={cat} title={page.title} href={page.href} />
          </div>
        </div>
      </Card>
      <Card title="Nguồn dữ liệu" sub="Tab Google Sheet của từng kênh, số dòng đọc được và lỗi nếu có">
        <Link href="/poscake">Mở trang Nguồn dữ liệu →</Link>
      </Card>
    </PageShell>
  );
}
