import { buildSourceReport } from './sheetReports';
import { buildTikTokOrders } from './tiktok';
import { comparePeriod } from './period';

export interface SalesQuery { from?: string; to?: string; cmp?: string }

export interface SalesRow {
  channel: string;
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
  const ttOrders = ttDaily.reduce((a, d) => a + d.orders, 0);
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

  const row = (channel: string, x: { orders: number; cancelled: number; revenue: number; lastDate: string | null }, aovBase: number, href: string, source: string): SalesRow => ({
    channel,
    orders: x.orders,
    cancelled: x.cancelled,
    revenue: x.revenue,
    aov: div(x.revenue, aovBase),
    cancelRate: x.orders ? (x.cancelled / x.orders) * 100 : null,
    lastDate: x.lastDate,
    href,
    source,
  });
  const rows: SalesRow[] = [
    row('TikTok', { orders: ttOrders, cancelled: ttCancel, revenue: ttRev, lastDate: (tt as any).lastDate || null }, ttValid, '/tiktok/don-hang', 'TikTok_Orders: tổng tiền khách trả của đơn không hủy'),
    row('Shopee', s, s.orders - s.cancelled, '/shopee/don-hang', 'Shopee_Orders: tổng người mua thanh toán của đơn không hủy'),
    row('Facebook', f, f.orders - f.cancelled, '/facebook/don-hang', 'Organic_Orders: cột revenue của đơn không hủy'),
    row('YouTube', y, y.orders - y.cancelled, '/youtube/don-hang', 'YouTube_Orders: cột revenue của đơn không hủy'),
  ];

  // Theo ngày: số đơn và doanh thu cộng các kênh
  const acc = new Map<string, { date: string; 'Số đơn': number; 'Doanh thu': number }>();
  const add = (date: string, orders: number, rev: number) => {
    if (!date) return;
    const e = acc.get(date) || { date, 'Số đơn': 0, 'Doanh thu': 0 };
    e['Số đơn'] += orders || 0;
    e['Doanh thu'] += rev || 0;
    acc.set(date, e);
  };
  for (const d of ttDaily) add(d.date, d.orders, d.amount);
  const dayRev = (d: any, key: string) => (d.validSums || d.sums)?.[key] || 0;
  for (const d of s.daily) add(d.date, d['Số đơn'] || 0, dayRev(d, 'tổng số tiền người mua thanh toán'));
  for (const d of f.daily) add(d.date, d['Số đơn'] || 0, dayRev(d, 'revenue'));
  for (const d of y.daily) add(d.date, d['Số đơn'] || 0, dayRev(d, 'revenue'));
  const daily = Array.from(acc.values()).sort((a, b) => a.date.localeCompare(b.date));

  return { rows, daily };
}

export async function buildSalesCompare(q: SalesQuery) {
  const cur = await compute(q);
  const pr = comparePeriod(q.from, q.to, q.cmp || 'prev');
  if (!pr) return { ...cur, prevRange: null };
  const prev = await compute({ from: pr.from, to: pr.to });
  return {
    ...cur,
    rows: cur.rows.map((r) => ({ ...r, prev: prev.rows.find((p) => p.channel === r.channel) || null })),
    prevRange: pr,
  };
}
