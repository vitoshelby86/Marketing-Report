import { NextRequest, NextResponse } from 'next/server';
import { buildShopeeOverview } from '@/lib/shopeeOverview';
import { allowedChannels } from '@/lib/roles';
import { currentUser } from '@/lib/users';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const me = await currentUser();
  if (me && !allowedChannels(me).includes('shopee')) return NextResponse.json({ error: 'Không có quyền xem kênh Shopee' }, { status: 403 });
  const p = req.nextUrl.searchParams;
  const data = await buildShopeeOverview({ from: p.get('from') || '', to: p.get('to') || '', cmp: p.get('cmp') || 'prev', refresh: p.get('refresh') === '1' });
  return NextResponse.json(data);
}
