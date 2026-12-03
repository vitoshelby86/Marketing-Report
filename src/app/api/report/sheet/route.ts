import { NextRequest, NextResponse } from 'next/server';
import { buildSourceReport } from '@/lib/sheetReports';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const data = await buildSourceReport({
    src: p.get('src') || '',
    from: p.get('from') || '',
    to: p.get('to') || '',
    refresh: p.get('refresh') === '1',
  });
  if ('error' in data) return NextResponse.json(data, { status: 400 });
  return NextResponse.json(data);
}
