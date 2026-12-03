import { NextRequest, NextResponse } from 'next/server';
import { clearUploadedExports, getUploadedExportKeys, getWorkspaceInfo, setUploadedExportCsv } from '@/lib/engine';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({ uploaded: getUploadedExportKeys() });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  if (body.action === 'clear') {
    clearUploadedExports();
    const info = await getWorkspaceInfo(null, null, null, true);
    return NextResponse.json({ ok: true, uploaded: [], info });
  }
  const key = body.platform as 'fb' | 'tt' | 'yt' | 'org';
  const csv = String(body.csv || '');
  if (!['fb', 'tt', 'yt', 'org'].includes(key) || !csv.trim()) {
    return NextResponse.json({ ok: false, message: 'Thiếu nền tảng hoặc nội dung CSV' }, { status: 400 });
  }
  setUploadedExportCsv(key, csv);
  const info = await getWorkspaceInfo(null, null, null, true);
  if (info.error) {
    return NextResponse.json({ ok: false, message: info.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true, uploaded: getUploadedExportKeys(), info });
}
