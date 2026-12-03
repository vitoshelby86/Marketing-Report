import { NextRequest, NextResponse } from 'next/server';
import { buildTikTokOrganicReport } from '@/lib/engine';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const data = await buildTikTokOrganicReport({
    sheetId: p.get('sheetId'),
    refresh: p.get('refresh') === '1',
  });
  return NextResponse.json(data);
}
