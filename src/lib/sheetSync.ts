import { findHeaderIdx, parseCsvRows, toIsoDate } from './csv';
import type { UploadExportKey } from './engine';

/**
 * Ghi file export thô vào Google Sheet quản lý tổng thông qua Google Apps Script Web App
 * (xem apps-script/SheetWriter.gs). Cấu hình bằng biến môi trường:
 *   SHEET_WRITER_URL   — URL /exec của Web App
 *   SHEET_WRITER_TOKEN — chuỗi bí mật, trùng với WRITE_TOKEN trong Script Properties
 */

export type SyncMode = 'merge' | 'replace';

export const DEFAULT_TABS: Record<UploadExportKey, string> = {
  fb: 'Facebook_Ads',
  tt: 'TikTok_Ads',
  yt: 'YouTube_Ads',
  org: 'Organic_Orders',
  tt_live: 'TikTok_Live',
  tt_orders: 'TikTok_Orders',
  tt_finance: 'TikTok_Finance',
};

/**
 * Khoá nhận diện dòng khi gộp: dòng cũ có cùng khoá với bất kỳ dòng nào trong file mới sẽ bị thay.
 * - Theo ngày: file xuất lại cho một khoảng ngày thay toàn bộ số liệu của các ngày đó.
 * - Theo mã: đơn hàng / giao dịch xuất lại thay bản cũ (trạng thái đơn, quyết toán có thể đổi).
 */
const KEY_RULES: Record<UploadExportKey, { kind: 'date' | 'id'; cols: string[][] }> = {
  fb: { kind: 'date', cols: [['reporting starts', 'date', 'day', 'ngày', 'theo ngày', 'by day']] },
  tt: { kind: 'date', cols: [['theo ngày', 'date', 'day', 'ngày', 'by day', 'reporting starts']] },
  yt: { kind: 'date', cols: [['day', 'date', 'ngày', 'reporting starts']] },
  tt_live: { kind: 'date', cols: [['thời gian', 'time', 'date', 'ngày']] },
  org: { kind: 'id', cols: [['order id', 'mã đơn hàng']] },
  tt_orders: { kind: 'id', cols: [['order id', 'mã đơn hàng']] },
  tt_finance: { kind: 'id', cols: [['id đơn hàng/điều chỉnh', 'order/adjustment id'], ['loại giao dịch', 'type']] },
};

const norm = (h: string) => String(h || '').trim().toLowerCase().replace(/\s+/g, ' ');

/** Tìm cột theo tên chính xác, sau đó theo tiền tố (header TikTok đôi khi kèm mô tả hoặc metadata). */
function findCol(headers: string[], candidates: string[]): number {
  const h = headers.map(norm);
  for (const c of candidates) {
    const i = h.indexOf(c);
    if (i >= 0) return i;
  }
  for (const c of candidates) {
    const i = h.findIndex((x) => x.startsWith(c + ' ') || x.endsWith(' ' + c));
    if (i >= 0) return i;
  }
  return -1;
}

function makeKeyFn(key: UploadExportKey, headers: string[]): ((row: string[]) => string) | string {
  const rule = KEY_RULES[key];
  const idx = rule.cols.map((cands) => findCol(headers, cands));
  if (idx[0] < 0) return `Không tìm thấy cột ${rule.cols[0].join(' / ')} trong file.`;
  return (row: string[]) => {
    const first = String(row[idx[0]] ?? '').trim();
    if (!first) return '';
    if (rule.kind === 'date') {
      const iso = toIsoDate(first);
      return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : '';
    }
    if (first.toLowerCase().includes('platform unique')) return ''; // dòng mô tả cột của TikTok Orders
    if (/^\d+(?:[.,]\d+)?e\+\d+$/i.test(first)) return ''; // mã đơn bị Excel đổi sang dạng khoa học: mất chữ số, không dùng làm khoá
    return idx
      .map((i) => (i >= 0 ? String(row[i] ?? '').trim() : ''))
      .join('|');
  };
}

export interface MergeResult {
  values: string[][];
  existingRows: number;
  replacedRows: number;
  addedRows: number;
  keptRows: number;
  skippedRows: number;
  keyLabel: string;
  keysTouched: number;
  firstKey: string;
  lastKey: string;
}

/**
 * Gộp file mới vào dữ liệu đang có của tab. Không tạo hay sửa số liệu: chỉ xoá các dòng cũ
 * trùng khoá với file mới rồi nối nguyên văn các dòng của file mới vào cuối.
 */
export function mergeExport(key: UploadExportKey, existing: string[][], incomingCsv: string, mode: SyncMode): MergeResult | { error: string } {
  const incoming = parseCsvRows(incomingCsv).filter((r) => r.some((c) => c !== ''));
  if (incoming.length < 2) return { error: 'File CSV không có dòng dữ liệu nào.' };

  const inHeaderIdx = findHeaderIdx(incoming);
  const inHeader = incoming[inHeaderIdx];
  const inKeyFn = makeKeyFn(key, inHeader);
  if (typeof inKeyFn === 'string') return { error: inKeyFn };

  const inData = incoming.slice(inHeaderIdx + 1);
  const inKeyed = inData.filter((r) => inKeyFn(r) !== '');
  const inKeys = new Set(inKeyed.map(inKeyFn));
  if (inKeys.size === 0) return { error: 'Không đọc được dòng dữ liệu hợp lệ nào (thiếu ngày hoặc mã đơn) trong file.' };
  const sortedKeys = Array.from(inKeys).sort();
  const keyLabel = KEY_RULES[key].kind === 'date' ? 'ngày' : 'mã';

  const existingData = existing.filter((r) => r.some((c) => String(c).trim() !== ''));
  const base = {
    keyLabel,
    keysTouched: inKeys.size,
    firstKey: sortedKeys[0],
    lastKey: sortedKeys[sortedKeys.length - 1],
  };

  if (mode === 'replace' || existingData.length < 2) {
    return {
      ...base,
      values: incoming,
      existingRows: Math.max(0, existingData.length - 1),
      replacedRows: mode === 'replace' ? Math.max(0, existingData.length - 1) : 0,
      addedRows: inData.length,
      keptRows: 0,
      skippedRows: inData.length - inKeyed.length,
    };
  }

  const exHeaderIdx = findHeaderIdx(existingData);
  const exHeader = existingData[exHeaderIdx];
  const exNorm = exHeader.map(norm);
  const inNorm = inHeader.map(norm);

  // Map cột file mới theo thứ tự cột của tab hiện có; bắt buộc cùng bộ cột để không lệch dữ liệu.
  const missing = exNorm.filter((h) => h && !inNorm.includes(h));
  const extra = inNorm.filter((h) => h && !exNorm.includes(h));
  if (missing.length || extra.length) {
    const parts: string[] = [];
    if (missing.length) parts.push(`thiếu cột: ${missing.slice(0, 5).join(', ')}`);
    if (extra.length) parts.push(`cột mới: ${extra.slice(0, 5).join(', ')}`);
    return { error: `Cột của file khác tab hiện có (${parts.join('; ')}). Hãy chọn chế độ "Thay toàn bộ tab" nếu đây là mẫu xuất mới.` };
  }
  const colMap = exNorm.map((h) => (h ? inNorm.indexOf(h) : -1));
  const remap = (r: string[]) => colMap.map((i) => (i >= 0 ? String(r[i] ?? '') : ''));

  const exKeyFn = makeKeyFn(key, exHeader);
  if (typeof exKeyFn === 'string') return { error: `Tab hiện có: ${exKeyFn}` };

  const preamble = existingData.slice(0, exHeaderIdx + 1);
  const exRows = existingData.slice(exHeaderIdx + 1);
  let replaced = 0;
  const kept = exRows.filter((r) => {
    const k = exKeyFn(r);
    if (k && inKeys.has(k)) {
      replaced++;
      return false;
    }
    return true;
  });
  // Dòng không có khoá ở file mới (dòng mô tả cột, dòng tổng) được bỏ vì tab đã có phần đầu.
  const added = inKeyed.map(remap);

  return {
    ...base,
    values: [...preamble, ...kept, ...added],
    existingRows: exRows.length,
    replacedRows: replaced,
    addedRows: added.length,
    keptRows: kept.length,
    skippedRows: inData.length - inKeyed.length,
  };
}

// ---------- Apps Script client ----------

export function isSheetWriterConfigured(): boolean {
  return Boolean(process.env.SHEET_WRITER_URL && process.env.SHEET_WRITER_TOKEN);
}

async function callWriter<T = any>(payload: Record<string, unknown>): Promise<T> {
  const url = process.env.SHEET_WRITER_URL;
  const token = process.env.SHEET_WRITER_TOKEN;
  if (!url || !token) throw new Error('Chưa cấu hình SHEET_WRITER_URL / SHEET_WRITER_TOKEN.');
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ ...payload, token }),
    cache: 'no-store',
    redirect: 'follow',
  });
  const text = await res.text();
  let json: any;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Apps Script trả về nội dung không hợp lệ (HTTP ${res.status}). Kiểm tra lại quyền truy cập Web App ("Bất kỳ ai").`);
  }
  if (!json.ok) throw new Error(json.message || 'Apps Script báo lỗi không rõ.');
  return json as T;
}

export async function writerInfo(): Promise<{ spreadsheetId: string; name: string; tabs: string[] }> {
  return callWriter({ action: 'info' });
}

export async function readTab(tab: string): Promise<string[][]> {
  const r = await callWriter<{ values: string[][] }>({ action: 'read', tab });
  return r.values || [];
}

export async function writeTab(tab: string, values: string[][]): Promise<{ rows: number; backupTab: string }> {
  return callWriter({ action: 'write', tab, values });
}
