import { NextRequest, NextResponse } from 'next/server';
import { buildSalesCompare } from '@/lib/sales';
import { allowedChannels } from '@/lib/roles';
import { currentUser } from '@/lib/users';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const me = await currentUser();
  const data = await buildSalesCompare({ from: p.get('from') || '', to: p.get('to') || '', cmp: p.get('cmp') || 'prev', allowed: me ? allowedChannels(me) : undefined });
  return NextResponse.json(data);
}
