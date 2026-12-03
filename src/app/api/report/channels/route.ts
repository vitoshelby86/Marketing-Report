import { NextRequest, NextResponse } from 'next/server';
import { buildChannelCompare } from '@/lib/channels';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const data = await buildChannelCompare({ from: p.get('from') || '', to: p.get('to') || '', refresh: p.get('refresh') === '1', channel: p.get('ch') || 'all', cmp: p.get('cmp') || 'prev' });
  return NextResponse.json(data);
}
