import { buildSourceReport } from './sheetReports';
import { buildTikTokOrders } from './tiktok';
import { attachPrevDaily, comparePeriod } from './period';

export interface SalesQuery { from?: string; to?: string; cmp?: string; allowed?: string[] }

export interface SalesRow {
  channel: string;
  /** Đơn không hủy */
  orders: number;
  cancelled: number;
  revenue: number;
  aov: number | null;
  cancelRate: number | null;
  lastDate: string | null;
  href: string;
  source: string;
}

const div = (a: number, b: number) => (b ? a / b : null);

/** Đơn hàng theo kênh: số đơn, đơn hủy, doanh thu và theo ngày. Chỉ đọc tab đơn của từng kênh. */
async function compute(q: SalesQuery) {
  const base = { from: q.from, to: q.to };
  const [tt, sp, fb, yt] = await Promise.all([
    buildTikTokOrders(base),
    buildSourceReport({ src: 'sp_orders', ...base }),
    buildSourceReport({ src: 'fb_orders', ...base }),
    buildSourceReport({ src: 'yt_orders', ...base }),
  ]);
  const ttDaily = (tt.daily || []) as { date: string; orders: number; valid: number; cancelled: number; amount: number }[];
  const ttValid = ttDaily.reduce((a, d) => a + d.valid, 0);
  const ttCancel = ttDaily.reduce((a, d) => a + d.cancelled, 0);
  const ttRev = ttDaily.reduce((a, d) => a + d.amount, 0);

  const sheet = (r: any, revCol: string) => {
    const ok = r && 'totals' in r;
    return {
      orders: ok ? r.count.orders : 0,
      cancelled: ok ? r.count.cancelled : 0,
      // Doanh thu chỉ tính đơn không hủy, giống TikTok
      revenue: ok ? (r.validTotals ? r.validTotals[revCol] : r.totals[revCol]) || 0 : 0,
      lastDate: ok ? r.lastDate : null,
      daily: (ok ? r.daily : []) as any[],
    };
  };
  const s = sheet(sp, 'tổng số tiền người mua thanh toán');
  const f = sheet(fb, 'revenue');
  const y = sheet(yt, 'revenue');

  // orders = tổng đơn (kể cả hủy) từ nguồn; Số đơn hiển thị là đơn không hủy, đơn hủy tách riêng
  const row = (channel: string, x: { orders: number; cancelled: number; revenue: number; lastDate: string | null }, href: string, source: string): SalesRow => {
    const valid = Math.max(0, x.orders - x.cancelled);
    return {
      channel,
      orders: valid,
      cancelled: x.cancelled,
      revenue: x.revenue,
      aov: div(x.revenue, valid),
      cancelRate: x.orders ? (x.cancelled / x.orders) * 100 : null,
      lastDate: x.lastDate,
      href,
      source,
    };
  };
  const ok = (ch: string) => !q.allowed || q.allowed.includes(ch.toLowerCase());
  const rowsAll: SalesRow[] = [
    row('TikTok', { orders: ttValid + ttCancel, cancelled: ttCancel, revenue: ttRev, lastDate: (tt as any).lastDate || null }, '/tiktok/don-hang', 'TikTok_Orders: tổng tiền khách trả của đơn không hủy'),
    row('Shopee', s, '/shopee/don-hang', 'Shopee_Orders: tổng người mua thanh toán của đơn không hủy'),
    row('Facebook', f, '/facebook/don-hang', 'Organic_Orders: cột revenue của đơn không hủy'),
    row('YouTube', y, '/youtube/don-hang', 'YouTube_Orders: cột revenue của đơn không hủy'),
  ];
  const rows = rowsAll.filter((r) => ok(r.channel));

  // Theo ngày: số đơn không hủy và doanh thu (đơn không hủy) cộng các kênh được xem
  const acc = new Map<string, { date: string; 'Số đơn': number; 'Doanh thu': number }>();
  // Khoá `…::Kênh` để giao diện cộng theo các kênh đang chọn
  const add = (date: string, orders: number, rev: number, ch: string) => {
    if (!date) return;
    const e: any = acc.get(date) || { date, 'Số đơn': 0, 'Doanh thu': 0 };
    e['Số đơn'] += orders || 0;
    e['Doanh thu'] += rev || 0;
    e[`Số đơn::${ch}`] = (e[`Số đơn::${ch}`] || 0) + (orders || 0);
    e[`Doanh thu::${ch}`] = (e[`Doanh thu::${ch}`] || 0) + (rev || 0);
    acc.set(date, e);
  };
  for (const d of ok('TikTok') ? ttDaily : []) add(d.date, d.valid, d.amount, 'TikTok');
  const dayRev = (d: any, key: string) => (d.validSums || d.sums)?.[key] || 0;
  const dayValid = (d: any) => Math.max(0, (d.cntOrders || 0) - (d.cntCancelled || 0));
  for (const d of ok('Shopee') ? s.daily : []) add(d.date, dayValid(d), dayRev(d, 'tổng số tiền người mua thanh toán'), 'Shopee');
  for (const d of ok('Facebook') ? f.daily : []) add(d.date, dayValid(d), dayRev(d, 'revenue'), 'Facebook');
  for (const d of ok('YouTube') ? y.daily : []) add(d.date, dayValid(d), dayRev(d, 'revenue'), 'YouTube');
  const daily = Array.from(acc.values()).sort((a, b) => a.date.localeCompare(b.date));

  return { rows, daily };
}

export async function buildSalesCompare(q: SalesQuery) {
  const cur = await compute(q);
  const pr = comparePeriod(q.from, q.to, q.cmp || 'prev');
  if (!pr) return { ...cur, prevRange: null };
  const prev = await compute({ from: pr.from, to: pr.to, allowed: q.allowed });
  return {
    ...cur,
    rows: cur.rows.map((r) => ({ ...r, prev: prev.rows.find((p) => p.channel === r.channel) || null })),
    daily: attachPrevDaily(cur.daily, prev.daily, q.from, pr.from),
    prevRange: pr,
  };
}
