import { NextRequest, NextResponse } from 'next/server';
import { buildSalesCompare } from '@/lib/sales';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const data = await buildSalesCompare({ from: p.get('from') || '', to: p.get('to') || '', cmp: p.get('cmp') || 'prev' });
  return NextResponse.json(data);
}
