import { NextRequest, NextResponse } from 'next/server';
import { UploadExportKey, clearSheetCache, clearUploadedExports, getUploadedExportKeys, getWorkspaceInfo, setUploadedExportCsv } from '@/lib/engine';
import { DEFAULT_TABS, SyncMode, isSheetWriterConfigured, mergeExport, readTab, writeTab, writerInfo } from '@/lib/sheetSync';

export const dynamic = 'force-dynamic';

const VALID_KEYS: UploadExportKey[] = ['fb', 'tt', 'yt', 'org', 'tt_live', 'tt_orders', 'tt_finance'];

export async function GET() {
  const writer = isSheetWriterConfigured();
  let writerSheet: { spreadsheetId: string; name: string } | null = null;
  let writerError = '';
  if (writer) {
    try {
      const info = await writerInfo();
      writerSheet = { spreadsheetId: info.spreadsheetId, name: info.name };
    } catch (e: any) {
      writerError = String(e?.message || e);
    }
  }
  return NextResponse.json({ uploaded: getUploadedExportKeys(), writer, writerSheet, writerError });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  if (body.action === 'clear') {
    clearUploadedExports();
    const info = await getWorkspaceInfo(null, null, null, true);
    return NextResponse.json({ ok: true, uploaded: [], info });
  }
  const key = body.platform as UploadExportKey;
  const csv = String(body.csv || '');
  if (!VALID_KEYS.includes(key) || !csv.trim()) {
    return NextResponse.json({ ok: false, message: 'Thiếu nền tảng hoặc nội dung CSV' }, { status: 400 });
  }

  if (isSheetWriterConfigured()) {
    const mode: SyncMode = body.mode === 'replace' ? 'replace' : 'merge';
    const tab = DEFAULT_TABS[key];
    try {
      const info = await writerInfo();
      const targetSheet = String(body.sheetId || '').trim();
      if (targetSheet && targetSheet !== info.spreadsheetId) {
        return NextResponse.json(
          { ok: false, message: `Apps Script đang gắn với Sheet "${info.name}", khác Sheet dashboard đang đọc. Hãy cài Apps Script vào đúng Sheet đang kết nối.` },
          { status: 400 },
        );
      }
      const existing = mode === 'merge' ? await readTab(tab) : [];
      const merged = mergeExport(key, existing, csv, mode);
      if ('error' in merged) return NextResponse.json({ ok: false, message: merged.error }, { status: 400 });
      const written = await writeTab(tab, merged.values);
      clearSheetCache();
      const ws = await getWorkspaceInfo(targetSheet || null, null, null, true);
      return NextResponse.json({
        ok: true,
        savedToSheet: true,
        tab,
        mode,
        sheetName: info.name,
        backupTab: written.backupTab,
        stats: {
          existingRows: merged.existingRows,
          replacedRows: merged.replacedRows,
          addedRows: merged.addedRows,
          keptRows: merged.keptRows,
          skippedRows: merged.skippedRows,
          keyLabel: merged.keyLabel,
          keysTouched: merged.keysTouched,
          firstKey: merged.firstKey,
          lastKey: merged.lastKey,
          totalRows: written.rows,
        },
        uploaded: getUploadedExportKeys(),
        info: ws,
      });
    } catch (e: any) {
      return NextResponse.json({ ok: false, message: `Không ghi được vào Google Sheet: ${String(e?.message || e)}` }, { status: 502 });
    }
  }

  // Chưa cấu hình ghi Sheet: chỉ nạp tạm vào bộ nhớ server (mất khi khởi động lại).
  setUploadedExportCsv(key, csv);
  const info = await getWorkspaceInfo(null, null, null, true);
  if (info.error) {
    return NextResponse.json({ ok: false, message: info.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true, savedToSheet: false, uploaded: getUploadedExportKeys(), info });
}
