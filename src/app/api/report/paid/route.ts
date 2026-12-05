import { NextRequest, NextResponse } from 'next/server';
import { buildPaidOverview } from '@/lib/paidOverview';
import { allowedChannels } from '@/lib/roles';
import { currentUser } from '@/lib/users';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const me = await currentUser();
  const allowed = me ? allowedChannels(me) : undefined;
  const data: any = await buildPaidOverview({ from: p.get('from') || '', to: p.get('to') || '', cmp: p.get('cmp') || 'prev', refresh: p.get('refresh') === '1' });
  // Tài khoản chỉ xem một số kênh: bỏ kênh không được giao
  if (allowed) {
    const ok = (ch: string) => allowed.includes(ch.toLowerCase() as any);
    data.paid = (data.paid || []).filter((r: any) => ok(r.channel));
    for (const k of ['series', 'campaigns', 'campaignCount', 'prevCampaignCount']) for (const ch of Object.keys(data[k] || {})) if (!ok(ch)) delete data[k][ch];
  }
  return NextResponse.json(data);
}
