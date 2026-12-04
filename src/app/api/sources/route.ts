import { NextRequest, NextResponse } from 'next/server';
import { TIKTOK_SHEET_ID, TIKTOK_TABS, clearSheetCache, loadDataset } from '@/lib/engine';
import { buildSourceStatus } from '@/lib/sheetReports';
import { buildTikTokGmv, buildTikTokOrders } from '@/lib/tiktok';
import { missingDays } from '@/lib/period';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const refresh = p.get('refresh') === '1';
  const from = p.get('from') || '';
  const to = p.get('to') || '';
  if (refresh) clearSheetCache();
  const platforms = await buildSourceStatus(refresh, from, to);
  const ds = await loadDataset(null, null, null, false);
  const tiktokUrl = `https://docs.google.com/spreadsheets/d/${TIKTOK_SHEET_ID}/edit`;
  const tt = ds.tiktokRaw;

  // TikTok: ngày cuối có số liệu thật và ngày thiếu của tab quảng cáo (ghi theo ngày)
  const [gmv, orders] = await Promise.all([buildTikTokGmv({}).catch(() => null), buildTikTokOrders({}).catch(() => null)]);
  const gmvDates = ((gmv as any)?.daily || []).map((d: any) => d.date as string);
  const gmvLast: string | null = (gmv as any)?.lastDate || null;
  const gmvData = gmvLast ? gmvDates[gmvDates.length - 1] || gmvLast : null;
  const gFrom = from && from > (gmvDates[0] || '') ? from : gmvDates[0] || '';
  const gTo = gmvData ? (to && to < gmvData ? to : gmvData) : '';
  const ordersLast: string | null = (orders as any)?.lastDate || null;

  const tiktok = [
    { key: 'tt_gmv', tab: TIKTOK_TABS.gmv, rows: tt.gmv.length, title: 'Quảng cáo GMV Max (Paid Media)', lastDate: gmvLast, dataDate: gmvData, gaps: gmvData ? missingDays(gmvDates, gFrom, gTo) : [] },
    { key: 'tt_live', tab: TIKTOK_TABS.live, rows: tt.live.length, title: 'LIVE (Paid Media)', lastDate: null, dataDate: null, gaps: [] },
    { key: 'tt_orders', tab: TIKTOK_TABS.orders, rows: tt.orders.length, title: 'Đơn hàng TikTok Shop', lastDate: ordersLast, dataDate: ordersLast, gaps: [] },
    { key: 'tt_finance', tab: TIKTOK_TABS.finance, rows: tt.finance.length, title: 'Tài chính TikTok Shop', lastDate: null, dataDate: null, gaps: [] },
    { key: 'tt_organic', tab: TIKTOK_TABS.organic, rows: ds.tiktokVideos.length, title: 'Video Organic (Organic)', lastDate: null, dataDate: null, gaps: [] },
  ].map((x) => ({
    ...x,
    // Tab không có ngày cuối riêng: còn dòng là có dữ liệu
    lastDate: x.lastDate || (x.rows > 0 ? 'có' : null),
    platform: 'TikTok',
    sheetUrl: tiktokUrl,
    error: ds.sourceErrors[x.key] || ds.tiktokError || null,
  }));
  return NextResponse.json({ sources: [...platforms.map((p) => ({ ...p, platform: p.platform === 'facebook' ? 'Facebook' : p.platform === 'youtube' ? 'YouTube' : 'Shopee' })), ...tiktok] });
}
