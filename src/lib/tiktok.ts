import { extractHour, toIsoDate, toNum } from './csv';
import { DEFAULT_USD_TO_VND, loadDataset } from './engine';

/**
 * Báo cáo TikTok Shop đọc thẳng các tab thô của Sheet TikTok (GMV, Live, Orders, Finance).
 * Mọi chỉ số là tổng / tỉ lệ tính từ cột có trong file; cột toàn 0 được ẩn và liệt kê lại cho minh bạch.
 */

export type Fmt = 'vnd' | 'usd' | 'int' | 'pct' | 'dec' | 'sec' | 'hours';
export interface Metric { label: string; value: number; fmt: Fmt; sub?: string }
export interface Group { title: string; items: Metric[] }
type Row = Record<string, string>;

export interface TikTokQuery { sheetId?: string | null; from?: string; to?: string; refresh?: boolean }

// ---------- helpers ----------

const normKey = (k: string) => k.replace(/\s+/g, ' ').trim();

/** Tìm cột theo tên: khớp đúng, theo tiền tố (header TikTok Orders kèm mô tả) hoặc hậu tố (header kèm "Phạm vi ngày"). */
function makeCol(sample: Row | undefined) {
  const keys = sample ? Object.keys(sample) : [];
  const cache = new Map<string, string | null>();
  return (name: string): string | null => {
    if (cache.has(name)) return cache.get(name)!;
    const found =
      keys.find((k) => normKey(k) === name) ||
      keys.find((k) => normKey(k).startsWith(name + ' ')) ||
      keys.find((k) => normKey(k).endsWith(' ' + name)) ||
      null;
    cache.set(name, found);
    return found;
  };
}

const inRange = (d: string, from?: string, to?: string) => !!d && (!from || from <= '2000-01-02' || d >= from) && (!to || d <= to);
const div = (a: number, b: number) => (b ? a / b : 0);

function parseDateTime(v: string): number | null {
  const s = String(v || '').trim();
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (m) return Date.UTC(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +(m[6] || 0));
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (iso) return Date.UTC(+iso[1], +iso[2] - 1, +iso[3], +(iso[4] || 0), +(iso[5] || 0), +(iso[6] || 0));
  return null;
}

function splitZero(items: Metric[], keep: string[] = []) {
  const shown = items.filter((m) => m.value !== 0 || keep.includes(m.label));
  const hidden = items.filter((m) => m.value === 0 && !keep.includes(m.label)).map((m) => m.label);
  return { shown, hidden };
}

function countBy<T>(rows: T[], keyOf: (r: T) => string, valOf?: (r: T) => number) {
  const m = new Map<string, { label: string; count: number; value: number }>();
  for (const r of rows) {
    const k = keyOf(r) || 'Không rõ';
    const e = m.get(k) || { label: k, count: 0, value: 0 };
    e.count++;
    if (valOf) e.value += valOf(r);
    m.set(k, e);
  }
  const total = rows.length;
  return Array.from(m.values())
    .sort((a, b) => b.count - a.count || b.value - a.value)
    .map((e) => ({ ...e, share: div(e.count, total) * 100 }));
}

async function raw(q: TikTokQuery) {
  const ds = await loadDataset(q.sheetId, null, null, q.refresh);
  return ds;
}

// ---------- GMV Max ----------

export async function buildTikTokGmv(q: TikTokQuery) {
  const ds = await raw(q);
  const all = ds.tiktokRaw.gmv;
  const col = makeCol(all[0]);
  const c = (name: string) => col(name) || '';
  const rows = all.filter((r) => inRange(toIsoDate(r[c('theo ngày')]), q.from, q.to));
  const currency = (rows[0]?.[c('đơn vị tiền tệ')] || 'USD').trim().toUpperCase();
  const fx = currency === 'USD' ? DEFAULT_USD_TO_VND : 1;
  const fmt: Fmt = currency === 'USD' ? 'usd' : 'vnd';
  const sum = (name: string) => rows.reduce((a, r) => a + toNum(r[c(name)]), 0);
  const sumNumeric = (name: string) => rows.reduce((a, r) => a + (/^-?[\d.,]+$/.test(String(r[c(name)] || '').trim()) ? toNum(r[c(name)]) : 0), 0);

  const cost = sum('chi phí');
  const revenue = sum('doanh thu gộp');
  const orders = sum('số lượng đơn hàng sku');
  const vndSub = (v: number) => (fx !== 1 ? `≈ ${Math.round(v * fx).toLocaleString('vi-VN')}₫ (tỉ giá ${fx.toLocaleString('vi-VN')})` : undefined);

  const campaigns = new Map<string, Row[]>();
  for (const r of rows) {
    const id = String(r[c('id chiến dịch')] || '').trim() || String(r[c('tên chiến dịch')] || '').trim();
    if (!id) continue;
    const arr = campaigns.get(id) || [];
    arr.push(r);
    campaigns.set(id, arr);
  }
  const roiProtected = Array.from(campaigns.values()).filter((rs) => {
    const last = [...rs].sort((a, b) => toIsoDate(a[c('theo ngày')]).localeCompare(toIsoDate(b[c('theo ngày')]))).pop();
    return /đủ điều kiện/i.test(String(last?.[c('bảo vệ roi')] || '')) && !/không/i.test(String(last?.[c('bảo vệ roi')] || ''));
  }).length;

  const kpiAll: Metric[] = [
    { label: 'Chi phí', value: cost, fmt, sub: vndSub(cost) },
    { label: 'Doanh thu gộp', value: revenue, fmt, sub: vndSub(revenue) },
    { label: 'ROI (doanh thu gộp / chi phí)', value: div(revenue, cost), fmt: 'dec' },
    { label: 'Đơn hàng SKU', value: orders, fmt: 'int' },
    { label: 'Chi phí / đơn hàng', value: div(cost, orders), fmt, sub: vndSub(div(cost, orders)) },
    { label: 'Doanh thu / đơn hàng', value: div(revenue, orders), fmt, sub: vndSub(div(revenue, orders)) },
  ];
  const detailAll: Metric[] = [
    { label: 'Chi phí ròng', value: sum('chi phí ròng'), fmt, sub: vndSub(sum('chi phí ròng')) },
    { label: 'Chi phí (liên kết)', value: sum('chi phí (liên kết)'), fmt, sub: vndSub(sum('chi phí (liên kết)')) },
    { label: 'Chi phí phiếu giảm giá', value: sum('chi phí phiếu giảm giá'), fmt },
    { label: 'Doanh thu từ phiếu giảm giá', value: sum('doanh thu từ phiếu giảm giá'), fmt },
    { label: 'Doanh thu lan toả (shop_roi2_qcpx_spillover)', value: sum('shop_roi2_qcpx_spillover_shopping_value'), fmt },
    { label: 'Đầu tư tăng trưởng', value: sumNumeric('đầu tư tăng trưởng'), fmt },
    { label: 'Số chiến dịch', value: campaigns.size, fmt: 'int' },
    { label: 'Chiến dịch đủ điều kiện bảo vệ ROI', value: roiProtected, fmt: 'int' },
    { label: 'Số ngày có chi tiêu', value: new Set(rows.filter((r) => toNum(r[c('chi phí')]) > 0).map((r) => toIsoDate(r[c('theo ngày')]))).size, fmt: 'int' },
  ];
  const k = splitZero(kpiAll);
  const d = splitZero(detailAll);

  const dailyMap = new Map<string, { date: string; cost: number; revenue: number; orders: number }>();
  for (const r of rows) {
    const date = toIsoDate(r[c('theo ngày')]);
    const e = dailyMap.get(date) || { date, cost: 0, revenue: 0, orders: 0 };
    e.cost += toNum(r[c('chi phí')]);
    e.revenue += toNum(r[c('doanh thu gộp')]);
    e.orders += toNum(r[c('số lượng đơn hàng sku')]);
    dailyMap.set(date, e);
  }
  const daily = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)).map((e) => ({ ...e, roi: div(e.revenue, e.cost) }));

  const campaignRows = Array.from(campaigns.entries()).map(([id, rs]) => {
    const sorted = [...rs].sort((a, b) => toIsoDate(a[c('theo ngày')]).localeCompare(toIsoDate(b[c('theo ngày')])));
    const last = sorted[sorted.length - 1];
    const s = (name: string) => rs.reduce((a, r) => a + toNum(r[c(name)]), 0);
    const cst = s('chi phí');
    const rev = s('doanh thu gộp');
    const ord = s('số lượng đơn hàng sku');
    return {
      id,
      name: String(last[c('tên chiến dịch')] || id),
      days: rs.length,
      first: toIsoDate(sorted[0][c('theo ngày')]),
      last: toIsoDate(last[c('theo ngày')]),
      cost: cst,
      net_cost: s('chi phí ròng'),
      linked_cost: s('chi phí (liên kết)'),
      orders: ord,
      revenue: rev,
      roi: div(rev, cst),
      cpo: div(cst, ord),
      daily_budget: toNum(last[c('ngân sách hằng ngày')]),
      current_budget: toNum(last[c('ngân sách hiện tại')]),
      roi_protection: String(last[c('bảo vệ roi')] || ''),
      boost: String(last[c('nâng cấp đang hoạt động')] || ''),
    };
  }).sort((a, b) => b.revenue - a.revenue || b.cost - a.cost);

  return {
    rows: rows.length,
    currency,
    fx,
    kpis: k.shown,
    groups: [{ title: 'Chi tiết chi phí & chiến dịch', items: d.shown }] as Group[],
    hiddenZero: [...k.hidden, ...d.hidden],
    daily,
    campaigns: campaignRows,
  };
}

// ---------- LIVE ----------

export async function buildTikTokLive(q: TikTokQuery) {
  const ds = await raw(q);
  const all = ds.tiktokRaw.live;
  const col = makeCol(all[0]);
  const c = (name: string) => col(name) || '';
  const dateKey = c('thời gian');
  const rows = all
    .map((r) => ({ r, date: toIsoDate(r[dateKey]) }))
    .filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.date) && inRange(x.date, q.from, q.to));
  const n = (r: Row, name: string) => toNum(r[c(name)]);
  const sum = (name: string) => rows.reduce((a, x) => a + n(x.r, name), 0);
  const views = sum('lượt xem phiên live');
  const wavg = (name: string) => div(rows.reduce((a, x) => a + n(x.r, name) * n(x.r, 'lượt xem phiên live'), 0), views);
  const liveDays = rows.filter((x) => n(x.r, 'buổi live') > 0);
  const gpmAvg = div(liveDays.reduce((a, x) => a + n(x.r, 'hiển thị gpm (₫)'), 0), liveDays.length);

  const gmv = sum('gmv đến từ buổi live (₫)');
  const sessions = sum('buổi live');
  const ordersAll = sum('đơn hàng sku đã ghi nhận');

  const kpiAll: Metric[] = [
    { label: 'GMV đến từ buổi LIVE', value: gmv, fmt: 'vnd' },
    { label: 'Buổi LIVE', value: sessions, fmt: 'int', sub: `${liveDays.length} ngày có LIVE` },
    { label: 'Lượt xem phiên LIVE', value: views, fmt: 'int' },
    { label: 'Đơn hàng SKU đã ghi nhận', value: ordersAll, fmt: 'int' },
    { label: 'Khách hàng', value: sum('khách hàng (tìm kiếm)'), fmt: 'int' },
    { label: 'AOV LIVE (GMV / đơn)', value: div(gmv, ordersAll), fmt: 'vnd' },
  ];
  const groupsAll: Group[] = [
    {
      title: 'GMV',
      items: [
        { label: 'GMV LIVE trực tiếp', value: sum('gmv live (₫)'), fmt: 'vnd' },
        { label: 'GMV gián tiếp của LIVE', value: sum('gmv gián tiếp của live (₫)'), fmt: 'vnd' },
        { label: 'GMV / buổi LIVE', value: div(gmv, sessions), fmt: 'vnd' },
        { label: 'GMV / 1.000 lượt xem', value: div(gmv, views) * 1000, fmt: 'vnd' },
        { label: 'Hiển thị GPM (TB các ngày có LIVE)', value: gpmAvg, fmt: 'vnd' },
      ],
    },
    {
      title: 'Đơn hàng & sản phẩm',
      items: [
        { label: 'Đơn hàng SKU từ LIVE', value: sum('đơn hàng sku từ live'), fmt: 'int' },
        { label: 'Đơn hàng SKU gián tiếp từ LIVE', value: sum('đơn hàng sku gián tiếp từ live'), fmt: 'int' },
        { label: 'Số món bán ra ghi nhận vào buổi LIVE', value: sum('số món bán ra ghi nhận vào buổi live'), fmt: 'int' },
        { label: 'Số món bán ra từ LIVE', value: sum('số món bán ra từ live'), fmt: 'int' },
        { label: 'Số món bán ra gián tiếp từ LIVE', value: sum('số món bán ra gián tiếp từ buổi live'), fmt: 'int' },
        { label: 'Đơn / buổi LIVE', value: div(ordersAll, sessions), fmt: 'dec' },
      ],
    },
    {
      title: 'Hiệu quả buổi LIVE',
      items: [
        { label: 'Số buổi LIVE tạo ra GMV', value: sum('số buổi live tạo ra gmv.'), fmt: 'int' },
        { label: 'Tỉ lệ buổi LIVE ra GMV', value: div(sum('số buổi live tạo ra gmv.'), sessions) * 100, fmt: 'pct' },
        { label: 'Tỷ lệ nhấp (TB theo lượt xem)', value: wavg('tỷ lệ nhấp (live)'), fmt: 'pct' },
        { label: 'CTOR đơn hàng SKU (TB theo lượt xem)', value: wavg('ctor (đơn hàng sku) (live)'), fmt: 'pct' },
        { label: 'Thời lượng xem trung bình (TB theo lượt xem)', value: wavg('thời lượng xem trung bình (buổi live)'), fmt: 'sec' },
        { label: 'Lượt xem / buổi LIVE', value: div(views, sessions), fmt: 'int' },
      ],
    },
  ];
  const k = splitZero(kpiAll);
  const hidden: string[] = [...k.hidden];
  const groups = groupsAll.map((g) => {
    const s = splitZero(g.items);
    hidden.push(...s.hidden);
    return { ...g, items: s.shown };
  }).filter((g) => g.items.length);

  const daily = rows
    .map(({ r, date }) => ({
      date,
      gmv: n(r, 'gmv đến từ buổi live (₫)'),
      gmv_direct: n(r, 'gmv live (₫)'),
      gmv_indirect: n(r, 'gmv gián tiếp của live (₫)'),
      gpm: n(r, 'hiển thị gpm (₫)'),
      sessions: n(r, 'buổi live'),
      sessions_with_gmv: n(r, 'số buổi live tạo ra gmv.'),
      items: n(r, 'số món bán ra ghi nhận vào buổi live'),
      orders: n(r, 'đơn hàng sku đã ghi nhận'),
      customers: n(r, 'khách hàng (tìm kiếm)'),
      ctr: n(r, 'tỷ lệ nhấp (live)'),
      ctor: n(r, 'ctor (đơn hàng sku) (live)'),
      views: n(r, 'lượt xem phiên live'),
      duration: n(r, 'thời lượng xem trung bình (buổi live)'),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  return { rows: rows.length, kpis: k.shown, groups, hiddenZero: hidden, daily };
}

// ---------- Orders ----------

interface OrderAgg {
  id: string;
  date: string;
  hour: number;
  status: string;
  substatus: string;
  cancelType: string;
  cancelBy: string;
  cancelReason: string;
  payment: string;
  channel: string;
  creator: string;
  province: string;
  provider: string;
  delivery: string;
  amount: number;
  refund: number;
  shipAfter: number;
  shipOriginal: number;
  shipPlatformDisc: number;
  shipSellerDisc: number;
  paymentDisc: number;
  taxes: number;
  qty: number;
  returnQty: number;
  subtotalBefore: number;
  platformDisc: number;
  sellerDisc: number;
  subtotalAfter: number;
  lines: Row[];
  t: { created: number | null; paid: number | null; rts: number | null; shipped: number | null; delivered: number | null; cancelled: number | null };
  cancelled: boolean;
  returned: boolean;
  delivered: boolean;
}

function aggregateOrders(all: Row[]) {
  const col = makeCol(all[0]);
  const c = (name: string) => col(name) || '';
  const grouped = new Map<string, Row[]>();
  for (const r of all) {
    const id = String(r[c('order id')] || '').trim();
    if (!id || id.toLowerCase().includes('platform unique')) continue;
    const arr = grouped.get(id) || [];
    arr.push(r);
    grouped.set(id, arr);
  }
  const orders: OrderAgg[] = [];
  for (const [id, lines] of grouped) {
    const f = lines[0];
    const g = (name: string) => String(f[c(name)] || '').trim();
    const created = g('created time');
    const date = toIsoDate(created);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const ls = (name: string) => lines.reduce((a, r) => a + toNum(r[c(name)]), 0);
    const status = g('order status');
    const cancelType = g('cancelation/return type');
    const refund = toNum(g('order refund amount'));
    const returnQty = ls('sku quantity of return');
    const cancelled = /hủy|cancel/i.test(status) || /^cancel$/i.test(cancelType);
    orders.push({
      id,
      date,
      hour: extractHour(created),
      status: status || 'Không rõ',
      substatus: g('order substatus') || 'Không rõ',
      cancelType,
      cancelBy: g('cancel by'),
      cancelReason: g('cancel reason'),
      payment: g('payment method') || 'Không rõ',
      channel: g('order channel') || 'Không rõ',
      creator: g('creator handle'),
      province: g('province') || 'Không rõ',
      provider: g('shipping provider name'),
      delivery: g('delivery option') || 'Không rõ',
      amount: toNum(g('order amount')),
      refund,
      shipAfter: toNum(g('shipping fee after discount')),
      shipOriginal: toNum(g('original shipping fee')),
      shipPlatformDisc: toNum(g('shipping fee platform discount')),
      shipSellerDisc: toNum(g('shipping fee seller discount')),
      paymentDisc: toNum(g('payment platform discount')),
      taxes: toNum(g('taxes')),
      qty: ls('quantity'),
      returnQty,
      subtotalBefore: ls('sku subtotal before discount'),
      platformDisc: ls('sku platform discount'),
      sellerDisc: ls('sku seller discount'),
      subtotalAfter: ls('sku subtotal after discount'),
      lines,
      t: {
        created: parseDateTime(created),
        paid: parseDateTime(g('paid time')),
        rts: parseDateTime(g('rts time')),
        shipped: parseDateTime(g('shipped time')),
        delivered: parseDateTime(g('delivered time')),
        cancelled: parseDateTime(g('cancelled time')),
      },
      cancelled,
      returned: !cancelled && (/return|refund|hoàn/i.test(cancelType) || returnQty > 0 || refund > 0),
      delivered: !!g('delivered time'),
    });
  }
  return { orders, c };
}

export async function buildTikTokOrders(q: TikTokQuery) {
  const ds = await raw(q);
  const { orders: allOrders, c } = aggregateOrders(ds.tiktokRaw.orders);
  const orders = allOrders.filter((o) => inRange(o.date, q.from, q.to));
  const s = (f: (o: OrderAgg) => number, list = orders) => list.reduce((a, o) => a + f(o), 0);
  const valid = orders.filter((o) => !o.cancelled);
  const cancelled = orders.length - valid.length;
  const returned = orders.filter((o) => o.returned).length;
  const delivered = orders.filter((o) => o.delivered).length;
  const lines = orders.reduce((a, o) => a + o.lines.length, 0);

  const avgHours = (from: keyof OrderAgg['t'], to: keyof OrderAgg['t']) => {
    const xs = orders.map((o) => (o.t[from] != null && o.t[to] != null ? (o.t[to]! - o.t[from]!) / 3600000 : null)).filter((x): x is number => x != null && x >= 0);
    return { value: div(xs.reduce((a, b) => a + b, 0), xs.length), n: xs.length };
  };
  const tPaid = avgHours('created', 'paid');
  const tRts = avgHours('created', 'rts');
  const tShip = avgHours('rts', 'shipped');
  const tDeliv = avgHours('shipped', 'delivered');
  const tCancel = avgHours('created', 'cancelled');

  const kpiAll: Metric[] = [
    { label: 'Tổng tiền khách trả (đơn không hủy)', value: s((o) => o.amount, valid), fmt: 'vnd', sub: `Tất cả đơn: ${Math.round(s((o) => o.amount)).toLocaleString('vi-VN')}₫` },
    { label: 'Số đơn', value: orders.length, fmt: 'int', sub: `${valid.length} không hủy · ${lines} dòng SKU` },
    { label: 'AOV (đơn không hủy)', value: div(s((o) => o.amount, valid), valid.length), fmt: 'vnd' },
    { label: 'Số lượng sản phẩm', value: s((o) => o.qty), fmt: 'int', sub: `${s((o) => o.qty, valid)} ở đơn không hủy` },
    { label: 'Tỉ lệ hủy', value: div(cancelled, orders.length) * 100, fmt: 'pct', sub: `${cancelled} đơn hủy` },
    { label: 'Tỉ lệ hoàn / hoàn tiền', value: div(returned, orders.length) * 100, fmt: 'pct', sub: `${returned} đơn` },
  ];
  const groupsAll: Group[] = [
    {
      title: 'Doanh số & giảm giá (cộng các dòng SKU)',
      items: [
        { label: 'Tổng phụ trước giảm giá', value: s((o) => o.subtotalBefore), fmt: 'vnd' },
        { label: 'Giảm giá của sàn', value: s((o) => o.platformDisc), fmt: 'vnd' },
        { label: 'Giảm giá của người bán', value: s((o) => o.sellerDisc), fmt: 'vnd' },
        { label: 'Tổng phụ sau giảm giá', value: s((o) => o.subtotalAfter), fmt: 'vnd' },
        { label: 'Giảm giá cổng thanh toán', value: s((o) => o.paymentDisc), fmt: 'vnd' },
        { label: 'Thuế', value: s((o) => o.taxes), fmt: 'vnd' },
        { label: 'Tổng tiền khách trả (mọi đơn)', value: s((o) => o.amount), fmt: 'vnd' },
      ],
    },
    {
      title: 'Vận chuyển',
      items: [
        { label: 'Phí vận chuyển gốc', value: s((o) => o.shipOriginal), fmt: 'vnd' },
        { label: 'Sàn giảm phí vận chuyển', value: s((o) => o.shipPlatformDisc), fmt: 'vnd' },
        { label: 'Người bán giảm phí vận chuyển', value: s((o) => o.shipSellerDisc), fmt: 'vnd' },
        { label: 'Phí vận chuyển khách trả', value: s((o) => o.shipAfter), fmt: 'vnd' },
        { label: 'Đơn đã giao', value: delivered, fmt: 'int' },
      ],
    },
    {
      title: 'Hủy, hoàn & hoàn tiền',
      items: [
        { label: 'Đơn hủy', value: cancelled, fmt: 'int' },
        { label: 'Đơn hoàn / hoàn tiền', value: returned, fmt: 'int' },
        { label: 'Số lượng SKU trả lại', value: s((o) => o.returnQty), fmt: 'int' },
        { label: 'Tiền hoàn cho khách', value: s((o) => o.refund), fmt: 'vnd' },
      ],
    },
    {
      title: 'Thời gian xử lý (trung bình)',
      items: [
        { label: 'Tạo đơn → thanh toán', value: tPaid.value, fmt: 'hours', sub: `${tPaid.n} đơn` },
        { label: 'Tạo đơn → sẵn sàng giao (RTS)', value: tRts.value, fmt: 'hours', sub: `${tRts.n} đơn` },
        { label: 'RTS → bàn giao vận chuyển', value: tShip.value, fmt: 'hours', sub: `${tShip.n} đơn` },
        { label: 'Bàn giao → giao thành công', value: tDeliv.value, fmt: 'hours', sub: `${tDeliv.n} đơn` },
        { label: 'Tạo đơn → hủy', value: tCancel.value, fmt: 'hours', sub: `${tCancel.n} đơn` },
      ],
    },
  ];
  const k = splitZero(kpiAll);
  const hidden: string[] = [...k.hidden];
  const groups = groupsAll.map((g) => {
    const sp = splitZero(g.items);
    hidden.push(...sp.hidden);
    return { ...g, items: sp.shown };
  }).filter((g) => g.items.length);

  const dailyMap = new Map<string, { date: string; orders: number; valid: number; cancelled: number; amount: number; qty: number }>();
  for (const o of orders) {
    const e = dailyMap.get(o.date) || { date: o.date, orders: 0, valid: 0, cancelled: 0, amount: 0, qty: 0 };
    e.orders++;
    if (o.cancelled) e.cancelled++;
    else {
      e.valid++;
      e.amount += o.amount;
    }
    e.qty += o.qty;
    dailyMap.set(o.date, e);
  }
  const daily = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  // Sản phẩm: theo Seller SKU (cộng dòng SKU, chỉ đơn không hủy)
  const prod = new Map<string, { sku: string; name: string; variation: string; category: string; orders: Set<string>; qty: number; returnQty: number; before: number; after: number }>();
  for (const o of valid) {
    for (const r of o.lines) {
      const sku = String(r[c('seller sku')] || r[c('sku id')] || 'Không rõ').trim();
      const e = prod.get(sku) || {
        sku,
        name: String(r[c('product name')] || '').trim(),
        variation: String(r[c('variation')] || '').trim(),
        category: String(r[c('product category')] || '').trim(),
        orders: new Set<string>(),
        qty: 0,
        returnQty: 0,
        before: 0,
        after: 0,
      };
      e.orders.add(o.id);
      e.qty += toNum(r[c('quantity')]);
      e.returnQty += toNum(r[c('sku quantity of return')]);
      e.before += toNum(r[c('sku subtotal before discount')]);
      e.after += toNum(r[c('sku subtotal after discount')]);
      prod.set(sku, e);
    }
  }
  const products = Array.from(prod.values())
    .map((e) => ({ ...e, orders: e.orders.size, label: `${e.name}${e.variation ? ' · ' + e.variation : ''}` }))
    .sort((a, b) => b.after - a.after);

  const amt = (o: OrderAgg) => (o.cancelled ? 0 : o.amount);
  const breakdowns = {
    status: countBy(orders, (o) => o.status, amt),
    substatus: countBy(orders, (o) => o.substatus, amt),
    channel: countBy(orders, (o) => o.channel, amt),
    creator: countBy(orders.filter((o) => o.creator), (o) => o.creator, amt),
    payment: countBy(orders, (o) => o.payment, amt),
    province: countBy(orders, (o) => o.province, amt),
    provider: countBy(orders.filter((o) => o.provider), (o) => o.provider, amt),
    delivery: countBy(orders, (o) => o.delivery, amt),
    cancelReason: countBy(orders.filter((o) => o.cancelled && o.cancelReason), (o) => o.cancelReason),
    cancelBy: countBy(orders.filter((o) => o.cancelled && o.cancelBy), (o) => o.cancelBy),
    returnType: countBy(orders.filter((o) => o.cancelType), (o) => o.cancelType),
    hour: Array.from({ length: 24 }, (_, h) => ({ h, orders: orders.filter((o) => o.hour === h).length })).filter((x) => x.orders > 0),
  };

  return { rows: orders.length, kpis: k.shown, groups, hiddenZero: hidden, daily, products, breakdowns };
}

// ---------- Finance ----------

const FIN_EXCLUDE = [/^id /, /trọng lượng/, /^đơn vị tiền tệ/, /^loại giao dịch/, /^thời gian/];

function finGroup(label: string): string {
  if (label === 'tổng phí' || /^phí hoa hồng/.test(label)) return 'Phí sàn & dịch vụ';
  if (/^tổng|^khách thanh toán|^số tiền điều chỉnh/.test(label)) return 'Doanh thu & quyết toán';
  if (/hoa hồng/.test(label)) return 'Hoa hồng liên kết & đối tác';
  if (/thuế/.test(label)) return 'Thuế';
  if (/vận chuyển|giao hàng|logistic/.test(label)) return 'Vận chuyển';
  if (/hoàn/.test(label)) return 'Hoàn tiền';
  if (/giảm giá|voucher đồng chi trả/.test(label)) return 'Giảm giá';
  if (/^phí|dịch vụ|gói dịch vụ|chi phí marketing|^voucher gmv/.test(label)) return 'Phí sàn & dịch vụ';
  return 'Doanh thu & quyết toán';
}

const FIN_GROUP_ORDER = ['Doanh thu & quyết toán', 'Phí sàn & dịch vụ', 'Vận chuyển', 'Hoa hồng liên kết & đối tác', 'Giảm giá', 'Hoàn tiền', 'Thuế'];

const capFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export async function buildTikTokFinance(q: TikTokQuery) {
  const ds = await raw(q);
  const all = ds.tiktokRaw.finance;
  const col = makeCol(all[0]);
  const c = (name: string) => col(name) || '';
  const settleKey = c('thời gian quyết toán đơn hàng');
  const createKey = c('thời gian tạo đơn hàng');
  const dateOf = (r: Row) => toIsoDate(r[settleKey]) || toIsoDate(r[createKey]);
  const rows = all.filter((r) => String(r[c('id đơn hàng/điều chỉnh')] || '').trim() && inRange(dateOf(r), q.from, q.to));
  const keys = all[0] ? Object.keys(all[0]) : [];
  const numericKeys = keys.filter((k) => {
    const kn = normKey(k);
    if (FIN_EXCLUDE.some((re) => re.test(kn))) return false;
    const vals = all.map((r) => String(r[k] || '').trim()).filter(Boolean);
    return vals.length > 0 && vals.every((v) => /^-?[\d.,]+$/.test(v));
  });
  const sum = (k: string) => rows.reduce((a, r) => a + toNum(r[k]), 0);

  const groupMap = new Map<string, Metric[]>();
  const hidden: string[] = [];
  for (const k of numericKeys) {
    const label = normKey(k);
    const v = sum(k);
    if (v === 0) {
      hidden.push(capFirst(label));
      continue;
    }
    const g = finGroup(label);
    const arr = groupMap.get(g) || [];
    arr.push({ label: capFirst(label), value: v, fmt: 'vnd' });
    groupMap.set(g, arr);
  }
  const groups: Group[] = FIN_GROUP_ORDER.filter((g) => groupMap.has(g)).map((g) => ({ title: g, items: groupMap.get(g)! }));

  const settlement = sum(c('tổng số tiền quyết toán'));
  const revenue = sum(c('tổng doanh thu'));
  const fees = sum(c('tổng phí'));
  const kpis: Metric[] = splitZero([
    { label: 'Tổng số tiền quyết toán', value: settlement, fmt: 'vnd' },
    { label: 'Tổng doanh thu', value: revenue, fmt: 'vnd' },
    { label: 'Tổng phí', value: fees, fmt: 'vnd' },
    { label: 'Phí / doanh thu', value: div(Math.abs(fees), revenue) * 100, fmt: 'pct' },
    { label: 'Quyết toán / doanh thu', value: div(settlement, revenue) * 100, fmt: 'pct' },
    { label: 'Khách thanh toán', value: sum(c('khách thanh toán')), fmt: 'vnd' },
    { label: 'Số giao dịch', value: rows.length, fmt: 'int' },
  ]).shown;

  const txTypes = countBy(rows, (r) => String(r[c('loại giao dịch')] || '').trim(), (r) => toNum(r[c('tổng số tiền quyết toán')]));

  const dailyMap = new Map<string, { date: string; settlement: number; revenue: number; fees: number; tx: number }>();
  for (const r of rows) {
    const date = dateOf(r);
    const e = dailyMap.get(date) || { date, settlement: 0, revenue: 0, fees: 0, tx: 0 };
    e.settlement += toNum(r[c('tổng số tiền quyết toán')]);
    e.revenue += toNum(r[c('tổng doanh thu')]);
    e.fees += toNum(r[c('tổng phí')]);
    e.tx++;
    dailyMap.set(date, e);
  }
  const daily = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  // Đối soát với tab Orders: đơn đã quyết toán và đơn không hủy chưa có quyết toán
  const { orders } = aggregateOrders(ds.tiktokRaw.orders);
  const finIds = new Set(all.map((r) => String(r[c('id đơn hàng liên quan')] || r[c('id đơn hàng/điều chỉnh')] || '').trim()).filter(Boolean));
  const ordersInRange = orders.filter((o) => inRange(o.date, q.from, q.to));
  const validInRange = ordersInRange.filter((o) => !o.cancelled);
  const unsettled = validInRange.filter((o) => !finIds.has(o.id));
  const orderIds = new Set(orders.map((o) => o.id));
  const finOrderRows = rows.filter((r) => /đơn hàng/i.test(String(r[c('loại giao dịch')] || '')));
  const finNotInOrders = finOrderRows.filter((r) => !orderIds.has(String(r[c('id đơn hàng/điều chỉnh')] || '').trim()));

  const reconcile = {
    ordersValid: validInRange.length,
    settledOrders: validInRange.length - unsettled.length,
    unsettledOrders: unsettled.length,
    unsettledAmount: unsettled.reduce((a, o) => a + o.amount, 0),
    unsettledByStatus: countBy(unsettled, (o) => o.status, (o) => o.amount),
    finOrderRows: finOrderRows.length,
    finNotInOrders: finNotInOrders.length,
  };

  return { rows: rows.length, kpis, groups, hiddenZero: hidden, txTypes, daily, reconcile };
}

// ---------- Tổng quan TikTok ----------

export async function buildTikTokSummary(q: TikTokQuery) {
  const ds = await raw(q);
  const q2 = { ...q, refresh: false };
  const [gmv, live, ord, fin] = await Promise.all([buildTikTokGmv(q2), buildTikTokLive(q2), buildTikTokOrders(q2), buildTikTokFinance(q2)]);
  const videos = ds.tiktokVideos;
  const pick = (list: Metric[], label: string) => list.find((m) => m.label.startsWith(label));
  const fx = gmv.fx;
  const gmvCost = pick(gmv.kpis, 'Chi phí')?.value || 0;
  const gmvRev = pick(gmv.kpis, 'Doanh thu gộp')?.value || 0;

  const kpis: Metric[] = splitZero([
    { label: 'Doanh thu đơn TikTok Shop (không hủy)', value: pick(ord.kpis, 'Tổng tiền khách trả')?.value || 0, fmt: 'vnd', sub: `${pick(ord.kpis, 'Số đơn')?.value || 0} đơn` },
    { label: 'Chi phí GMV Max', value: gmvCost * fx, fmt: 'vnd', sub: gmv.currency === 'USD' ? `${gmvCost.toFixed(2)} USD × ${fx.toLocaleString('vi-VN')}` : undefined },
    { label: 'Doanh thu gộp GMV Max', value: gmvRev * fx, fmt: 'vnd', sub: `ROI ${(gmvCost ? gmvRev / gmvCost : 0).toFixed(2)}` },
    { label: 'GMV từ LIVE', value: pick(live.kpis, 'GMV đến từ buổi LIVE')?.value || 0, fmt: 'vnd', sub: `${pick(live.kpis, 'Buổi LIVE')?.value || 0} buổi` },
    { label: 'GMV từ video Organic', value: videos.reduce((a, v) => a + v.gmv, 0), fmt: 'vnd', sub: ds.tiktokVideoRange ? `Kỳ ${ds.tiktokVideoRange.from} → ${ds.tiktokVideoRange.to}, không theo bộ lọc ngày` : undefined },
    { label: 'Quyết toán', value: pick(fin.kpis, 'Tổng số tiền quyết toán')?.value || 0, fmt: 'vnd', sub: `Phí ${Math.round(Math.abs(pick(fin.kpis, 'Tổng phí')?.value || 0)).toLocaleString('vi-VN')}₫` },
    { label: 'Tỉ lệ hủy đơn', value: pick(ord.kpis, 'Tỉ lệ hủy')?.value || 0, fmt: 'pct' },
    { label: 'Đơn chưa quyết toán', value: fin.reconcile.unsettledOrders, fmt: 'int', sub: `${Math.round(fin.reconcile.unsettledAmount).toLocaleString('vi-VN')}₫` },
  ]).shown;

  const dates = new Set<string>([...ord.daily.map((d) => d.date), ...gmv.daily.map((d) => d.date), ...live.daily.map((d) => d.date)]);
  const od = new Map(ord.daily.map((d) => [d.date, d]));
  const gd = new Map(gmv.daily.map((d) => [d.date, d]));
  const ld = new Map(live.daily.map((d) => [d.date, d]));
  const daily = Array.from(dates).sort().map((date) => ({
    date,
    'Doanh thu đơn': od.get(date)?.amount || 0,
    'Doanh thu GMV Max': (gd.get(date)?.revenue || 0) * fx,
    'Chi phí GMV Max': (gd.get(date)?.cost || 0) * fx,
    'GMV LIVE': ld.get(date)?.gmv || 0,
  }));

  return {
    kpis,
    daily,
    sources: [
      { label: 'GMV Max (tab GMV)', rows: gmv.rows, href: '/tiktok/gmv-max' },
      { label: 'LIVE (tab Live)', rows: live.rows, href: '/tiktok/live' },
      { label: 'Đơn hàng (tab Orders)', rows: ord.rows, href: '/tiktok/don-hang' },
      { label: 'Tài chính (tab Finance)', rows: fin.rows, href: '/tiktok/tai-chinh' },
      { label: 'Video Organic (tab Organic)', rows: videos.length, href: '/video-organic' },
    ],
    error: ds.tiktokError || null,
  };
}
