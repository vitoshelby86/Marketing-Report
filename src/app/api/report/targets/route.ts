import { NextRequest, NextResponse } from 'next/server';
import { loadTargets } from '@/lib/targets';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const month = p.get('month') || '';
  const data = await loadTargets(p.get('refresh') === '1');
  return NextResponse.json({ ...data, month, items: month ? data.rows.filter((r) => r.month === month) : data.rows });
}
