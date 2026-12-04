import { NextRequest, NextResponse } from 'next/server';
import { TIKTOK_SHEET_ID, TIKTOK_TABS, clearSheetCache, loadDataset } from '@/lib/engine';
import { buildSourceStatus } from '@/lib/sheetReports';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const refresh = req.nextUrl.searchParams.get('refresh') === '1';
  if (refresh) clearSheetCache();
  const platforms = await buildSourceStatus(refresh);
  const ds = await loadDataset(null, null, null, false);
  const tiktokUrl = `https://docs.google.com/spreadsheets/d/${TIKTOK_SHEET_ID}/edit`;
  const tt = ds.tiktokRaw;
  const tiktok = [
    { key: 'tt_gmv', tab: TIKTOK_TABS.gmv, rows: tt.gmv.length, title: 'Quảng cáo GMV Max (Paid Media)' },
    { key: 'tt_live', tab: TIKTOK_TABS.live, rows: tt.live.length, title: 'LIVE (Paid Media)' },
    { key: 'tt_orders', tab: TIKTOK_TABS.orders, rows: tt.orders.length, title: 'Đơn hàng TikTok Shop' },
    { key: 'tt_finance', tab: TIKTOK_TABS.finance, rows: tt.finance.length, title: 'Tài chính TikTok Shop' },
    { key: 'tt_organic', tab: TIKTOK_TABS.organic, rows: ds.tiktokVideos.length, title: 'Video Organic (Organic)' },
  ].map((x) => ({ ...x, lastDate: x.rows > 0 ? 'có' : null, platform: 'TikTok', sheetUrl: tiktokUrl, error: ds.sourceErrors[x.key] || ds.tiktokError || null }));
  return NextResponse.json({ sources: [...platforms.map((p) => ({ ...p, platform: p.platform === 'facebook' ? 'Facebook' : p.platform === 'youtube' ? 'YouTube' : 'Shopee' })), ...tiktok] });
}
