import { NextRequest, NextResponse } from 'next/server';
import { buildChannelCompare } from '@/lib/channels';
import { allowedChannels } from '@/lib/roles';
import { currentUser } from '@/lib/users';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const me = await currentUser();
  const data = await buildChannelCompare({ from: p.get('from') || '', to: p.get('to') || '', refresh: p.get('refresh') === '1', channel: p.get('ch') || 'all', cmp: p.get('cmp') || 'prev', allowed: me ? allowedChannels(me) : undefined });
  return NextResponse.json(data);
}
