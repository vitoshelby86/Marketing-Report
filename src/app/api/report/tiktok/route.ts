import { NextRequest, NextResponse } from 'next/server';
import { buildTikTokFinance, buildTikTokGmv, buildTikTokLive, buildTikTokOrders } from '@/lib/tiktok';

export const dynamic = 'force-dynamic';

const BUILDERS = {
  gmv: buildTikTokGmv,
  live: buildTikTokLive,
  orders: buildTikTokOrders,
  finance: buildTikTokFinance,
} as const;

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const view = (p.get('view') || 'orders') as keyof typeof BUILDERS;
  const build = BUILDERS[view];
  if (!build) return NextResponse.json({ error: 'view không hợp lệ' }, { status: 400 });
  const data = await build({
    sheetId: p.get('sheetId'),
    from: p.get('from') || '',
    to: p.get('to') || '',
    refresh: p.get('refresh') === '1',
  });
  return NextResponse.json(data);
}
