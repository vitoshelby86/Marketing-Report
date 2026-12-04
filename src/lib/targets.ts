import { parseCsv, toIsoDate, toNum } from './csv';
import { FACEBOOK_SHEET_ID, SHOPEE_SHEET_ID, TIKTOK_SHEET_ID, YOUTUBE_SHEET_ID, fetchSheetCsvOptional, listSheetTabs } from './engine';

/**
 * Mục tiêu doanh thu và ngân sách quảng cáo theo tháng, theo kênh.
 * Đọc từ tab "Muc_tieu" đặt trong bất kỳ Google Sheet nào của các nền tảng (đọc song song, ưu tiên TikTok, Facebook, YouTube, Shopee).
 * Cột: Tháng | Kênh | Mục tiêu doanh thu | Ngân sách quảng cáo. Kênh "Tất cả" là mục tiêu chung của công ty.
 */
export const TARGET_TAB_NAMES = ['Muc_tieu', 'Mục tiêu', 'Muc tieu'];
const SHEETS: [string, string][] = [
  ['TikTok', TIKTOK_SHEET_ID],
  ['Facebook', FACEBOOK_SHEET_ID],
  ['YouTube', YOUTUBE_SHEET_ID],
  ['Shopee', SHOPEE_SHEET_ID],
];

export interface TargetRow { month: string; channel: string; revenueTarget: number | null; budget: number | null }
export interface TargetData { found: boolean; where: string | null; tab: string | null; sheetUrl: string | null; rows: TargetRow[]; warnings: string[] }

const CHANNELS: [RegExp, string][] = [
  [/tiktok/i, 'TikTok'],
  [/facebook|^fb$/i, 'Facebook'],
  [/youtube|^yt$/i, 'YouTube'],
  [/shopee/i, 'Shopee'],
  [/^(tất cả|tat ca|tổng|tong|all|công ty|toàn bộ)$/i, 'Tất cả'],
];

function normMonth(v: string): string {
  const s = String(v || '').trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})$/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}`;
  m = s.match(/^(?:t|th|tháng)?\s*(\d{1,2})\s*[-/.]\s*(\d{4})$/i);
  if (m) return `${m[2]}-${m[1].padStart(2, '0')}`;
  const iso = toIsoDate(s);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.slice(0, 7) : '';
}

function normChannel(v: string): string {
  const s = String(v || '').trim() || 'Tất cả';
  return CHANNELS.find(([re]) => re.test(s))?.[1] || '';
}

const pick = (row: Record<string, string>, ...names: string[]) => {
  const keys = Object.keys(row);
  for (const n of names) {
    const k = keys.find((x) => x.includes(n));
    if (k) return row[k];
  }
  return '';
};

let cache: { ts: number; data: TargetData } | null = null;
const TTL = 5 * 60 * 1000;

export async function loadTargets(refresh = false): Promise<TargetData> {
  if (!refresh && cache && Date.now() - cache.ts < TTL) return cache.data;
  const empty: TargetData = { found: false, where: null, tab: null, sheetUrl: null, rows: [], warnings: [] };
  // Đọc danh sách tab của các Sheet song song, rồi lấy Sheet đầu tiên (theo thứ tự ưu tiên) có tab mục tiêu
  const tabLists = await Promise.all(SHEETS.map(([, id]) => listSheetTabs(id)));
  let data = empty;
  for (let i = 0; i < SHEETS.length; i++) {
    const [name, id] = SHEETS[i];
    // Không đọc được danh sách tab thì bỏ qua, vì gviz trả về tab đầu tiên khi tên tab không có
    const tab = tabLists[i]?.find((t) => TARGET_TAB_NAMES.some((n) => n.toLowerCase() === t.trim().toLowerCase()));
    if (!tab) continue;
    const csv = await fetchSheetCsvOptional(id, tab);
    const rows: TargetRow[] = [];
    const warnings: string[] = [];
    parseCsv(csv).forEach((r, i) => {
      const month = normMonth(pick(r, 'tháng', 'thang', 'month'));
      const channel = normChannel(pick(r, 'kênh', 'kenh', 'channel'));
      const revRaw = pick(r, 'mục tiêu', 'muc tieu', 'doanh thu', 'target');
      const budRaw = pick(r, 'ngân sách', 'ngan sach', 'budget');
      if (!month && !revRaw && !budRaw) return;
      if (!month || !channel) {
        warnings.push(`Dòng ${i + 2}: không đọc được ${!month ? 'tháng' : 'kênh'}.`);
        return;
      }
      rows.push({ month, channel, revenueTarget: revRaw.trim() ? toNum(revRaw) : null, budget: budRaw.trim() ? toNum(budRaw) : null });
    });
    data = { found: true, where: name, tab, sheetUrl: `https://docs.google.com/spreadsheets/d/${id}/edit`, rows, warnings };
    break;
  }
  cache = { ts: Date.now(), data };
  return data;
}
