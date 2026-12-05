import { buildSourceReport } from './sheetReports';

/**
 * Trang Shopee Tổng quan: gộp 3 tab của Sheet Shopee (Shopee_Orders, Shopee_Finance, Shopee_Ads).
 * Mọi số lấy từ buildSourceReport (đã lọc kỳ, tính tỉ lệ từ tổng); không ước lượng.
 * Chỉ số mà Sheet không có (số follow, lượt truy cập, tỉ lệ phản hồi…) không xuất hiện.
 */

type Fmt = 'vnd' | 'int' | 'pct' | 'dec' | 'sec' | 'hours';
type Rep = any;
interface M { label: string; value: number; prev: number | null; fmt: Fmt; group: string; kpi: boolean }

const SRC_TAG: Record<string, string> = { sp_orders: 'Đơn hàng', sp_finance: 'Tài chính', sp_ads: 'Quảng cáo' };

/** Nhóm hiển thị của bảng chi tiết: [nguồn, nhóm trong tab] → mục. */
const SECTION_OF: Record<string, Record<string, string>> = {
  sp_ads: { 'Chi phí & phân phối': 'traffic', 'Chuyển đổi': 'conv', 'Doanh thu': 'perf' },
  sp_orders: { 'Đơn hàng': 'ops', 'Doanh số': 'perf', 'Giảm giá': 'perf', Phí: 'perf' },
  sp_finance: { 'Vận chuyển': 'ops', 'Quyết toán': 'perf', 'Giảm giá': 'perf', 'Phí sàn': 'perf' },
};
const SECTIONS = [
  { id: 'traffic', title: 'Chỉ số quảng cáo', tone: 'orange' },
  { id: 'conv', title: 'Chỉ số chuyển đổi', tone: 'blue' },
  { id: 'ops', title: 'Chỉ số vận hành', tone: 'green' },
  { id: 'perf', title: 'Chỉ số hiệu quả', tone: 'rose' },
];

const ok = (r: Rep) => r && !('error' in r && r.error);
const metrics = (r: Rep): M[] => (ok(r) ? (r.allMetrics as M[]) : []);
const pick = (r: Rep, label: string) => {
  const m = metrics(r).find((x) => x.label === label);
  return { cur: m ? m.value : 0, prev: m ? m.prev : null };
};
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const ms = (d: string) => Date.parse(d + 'T00:00:00Z');
const DAY = 86400000;

export async function buildShopeeOverview(q: { from?: string; to?: string; cmp?: string; refresh?: boolean }) {
  const base = { from: q.from, to: q.to, cmp: q.cmp, refresh: q.refresh };
  const [orders, finance, ads] = await Promise.all([
    buildSourceReport({ src: 'sp_orders', ...base }),
    buildSourceReport({ src: 'sp_finance', ...base }),
    buildSourceReport({ src: 'sp_ads', ...base }),
  ]);
  const prevRange: { from: string; to: string } | null = (ok(orders) && orders.prevRange) || (ok(finance) && finance.prevRange) || null;
  const [pOrders, pFinance] = prevRange
    ? await Promise.all([
        buildSourceReport({ src: 'sp_orders', from: prevRange.from, to: prevRange.to, cmp: 'off' }),
        buildSourceReport({ src: 'sp_finance', from: prevRange.from, to: prevRange.to, cmp: 'off' }),
      ])
    : [null, null];

  // ---- Thẻ KPI ----
  const kOrders = pick(orders, 'Số đơn');
  const kRevenue = pick(orders, 'Người mua thanh toán');
  const kSpend = pick(ads, 'Chi phí');
  const kSettle = pick(finance, 'Quyết toán về ví');
  const kpis = [
    { key: 'orders', label: 'Số đơn hàng', fmt: 'int' as Fmt, ...kOrders },
    { key: 'revenue', label: 'Doanh số (người mua thanh toán)', fmt: 'vnd' as Fmt, ...kRevenue },
    { key: 'spend', label: 'Chi phí quảng cáo', fmt: 'vnd' as Fmt, ...kSpend },
    { key: 'settle', label: 'Quyết toán về ví', fmt: 'vnd' as Fmt, ...kSettle },
  ];

  // ---- Bảng chi tiết: mọi chỉ số của 3 tab, xếp vào 4 nhóm ----
  const all: { section: string; src: string; group: string; m: M }[] = [];
  for (const [src, rep] of [['sp_ads', ads], ['sp_orders', orders], ['sp_finance', finance]] as [string, Rep][]) {
    for (const m of metrics(rep)) {
      const section = SECTION_OF[src][m.group] || 'perf';
      all.push({ section, src, group: m.group, m });
    }
  }
  const count: Record<string, number> = {};
  for (const x of all) count[x.m.label] = (count[x.m.label] || 0) + 1;
  const groups = SECTIONS.map((s) => ({
    ...s,
    rows: all
      .filter((x) => x.section === s.id)
      .map((x) => ({
        label: count[x.m.label] > 1 ? `${x.m.label} (${SRC_TAG[x.src]})` : x.m.label,
        source: SRC_TAG[x.src],
        sub: x.group,
        fmt: x.m.fmt,
        cur: x.m.value,
        prev: x.m.prev,
      })),
  })).filter((g) => g.rows.length);

  // ---- Xu hướng theo ngày (kỳ báo cáo và kỳ so sánh cùng vị trí ngày) ----
  const dayMap = (rep: Rep, key: string) => {
    const m = new Map<string, number>();
    if (ok(rep)) for (const d of rep.daily as any[]) m.set(d.date, Number(d[key]) || 0);
    return m;
  };
  const cur = {
    orders: dayMap(orders, 'Số đơn'),
    revenue: dayMap(orders, 'tổng giá trị đơn hàng (vnd)'),
    qty: dayMap(orders, 'số lượng'),
    settle: dayMap(finance, 'tổng tiền đã thanh toán'),
  };
  const prv = {
    orders: dayMap(pOrders, 'Số đơn'),
    revenue: dayMap(pOrders, 'tổng giá trị đơn hàng (vnd)'),
    qty: dayMap(pOrders, 'số lượng'),
    settle: dayMap(pFinance, 'tổng tiền đã thanh toán'),
  };
  const dates = [...cur.orders.keys(), ...cur.settle.keys()].sort();
  const isAll = !q.from || q.from <= '2000-01-02';
  const start = isAll ? dates[0] : q.from!;
  const lastData = dates[dates.length - 1];
  const end = isAll ? lastData : q.to && lastData && q.to > lastData ? lastData : q.to || lastData;
  const trend: Record<string, any>[] = [];
  if (start && end && start <= end) {
    const pStart = prevRange ? ms(prevRange.from) : null;
    for (let t = ms(start), i = 0; t <= ms(end) && i < 800; t += DAY, i++) {
      const date = iso(t);
      const row: Record<string, any> = { date, label: date.slice(8, 10) + '/' + date.slice(5, 7), orders: cur.orders.get(date) || 0, revenue: cur.revenue.get(date) || 0, qty: cur.qty.get(date) || 0, settle: cur.settle.get(date) || 0 };
      if (pStart != null && !isAll) {
        const pd = iso(pStart + i * DAY);
        row.pdate = pd;
        row.p_orders = prv.orders.get(pd) || 0;
        row.p_revenue = prv.revenue.get(pd) || 0;
        row.p_qty = prv.qty.get(pd) || 0;
        row.p_settle = prv.settle.get(pd) || 0;
      }
      trend.push(row);
    }
  }
  // Số đơn theo tuần của kỳ (tuần 1 = 7 ngày đầu)
  const weekly: Record<string, any>[] = [];
  trend.forEach((r, i) => {
    const w = Math.floor(i / 7);
    const row = weekly[w] || (weekly[w] = { week: `Tuần ${w + 1}`, orders: 0, p_orders: 0, hasPrev: false });
    row.orders += r.orders;
    if (r.pdate) { row.p_orders += r.p_orders; row.hasPrev = true; }
  });

  // ---- Tỉ trọng doanh số theo sản phẩm ----
  const prodDim = ok(orders) ? (orders.dims as any[]).find((d) => d.label === 'Sản phẩm') : null;
  const rev = 'tổng giá trị đơn hàng (vnd)';
  const prodRows = prodDim ? (prodDim.rows as any[]).filter((r) => (r[rev] || 0) > 0).sort((a, b) => b[rev] - a[rev]) : [];
  const share = prodRows.slice(0, 5).map((r) => ({ name: r.label as string, value: r[rev] as number }));
  const rest = prodRows.slice(5).reduce((a, r) => a + r[rev], 0);
  if (rest > 0) share.push({ name: 'Sản phẩm khác', value: rest });

  // ---- Bảng phân tích theo từng chiều của 3 tab (tối đa 10 dòng) ----
  const dims: any[] = [];
  for (const [src, rep] of [['sp_orders', orders], ['sp_finance', finance], ['sp_ads', ads]] as [string, Rep][]) {
    if (!ok(rep)) continue;
    const cols = (rep.tableCols as any[]).map((c) => ({ key: c.key, label: c.label, fmt: c.fmt }));
    for (const d of rep.dims as any[]) {
      dims.push({
        source: SRC_TAG[src],
        title: d.label,
        cols,
        total: (d.rows as any[]).length,
        rows: (d.rows as any[]).slice(0, 10).map((r) => {
          const o: Record<string, any> = { label: r.label };
          for (const c of cols) o[c.key] = r[c.key];
          return o;
        }),
      });
    }
  }

  // ---- Nhận xét tự động từ số thật ----
  const insights: string[] = [];
  const chg = (a: number, b: number | null) => (b ? ((a - b) / b) * 100 : null);
  const f1 = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
  const fm = (v: number) => Math.round(v).toLocaleString('vi-VN') + '₫';
  const dOrders = chg(kOrders.cur, kOrders.prev);
  if (kOrders.cur) insights.push(`Có ${Math.round(kOrders.cur).toLocaleString('vi-VN')} đơn, doanh số ${fm(kRevenue.cur)}${dOrders != null ? `, số đơn ${dOrders >= 0 ? 'tăng' : 'giảm'} ${f1(Math.abs(dOrders))}% so với kỳ so sánh` : ''}.`);
  const cancelRate = pick(orders, 'Tỷ lệ hủy');
  if (kOrders.cur) insights.push(`Tỷ lệ hủy ${f1(cancelRate.cur)}%${cancelRate.prev != null ? ` (kỳ so sánh ${f1(cancelRate.prev)}%)` : ''}.`);
  const acos = pick(ads, 'ACOS (chi phí / GMV rộng)');
  const roi = pick(ads, 'ROI (GMV rộng / chi phí)');
  if (kSpend.cur) insights.push(`Quảng cáo chi ${fm(kSpend.cur)}, ROI ${roi.cur.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}, ACOS ${f1(acos.cur)}%.`);
  const feePct = pick(finance, 'Phí sàn / giá sản phẩm');
  if (feePct.cur) insights.push(`Phí sàn chiếm ${f1(feePct.cur)}% giá sản phẩm (theo tab Tài chính), quyết toán về ví ${fm(kSettle.cur)}.`);
  if (share[0] && prodRows.length) {
    const total = share.reduce((a, x) => a + x.value, 0);
    insights.push(`Sản phẩm doanh số cao nhất: ${share[0].name} (${f1((share[0].value / total) * 100)}% doanh số theo sản phẩm).`);
  }

  // ---- Tình trạng dữ liệu của kỳ ----
  const rows = { orders: ok(orders) ? orders.rows : 0, finance: ok(finance) ? finance.rows : 0, ads: ok(ads) ? ads.rows : 0 };
  const notes: string[] = [];
  if (!rows.orders) notes.push('Tab Shopee_Orders chưa có đơn nào trong kỳ này nên các số đơn hàng đang là 0. Cần nhập file đơn hàng của kỳ.');
  if (!rows.finance) notes.push('Tab Shopee_Finance chưa có dòng quyết toán nào trong kỳ này (lọc theo ngày hoàn thành thanh toán).');
  if (!rows.ads) notes.push('Tab Shopee_Ads chưa có báo cáo quảng cáo trong kỳ này. Quảng cáo ghi theo tháng (ngày đầu kỳ), nên kỳ ngắn không bao ngày 1 sẽ không có số quảng cáo.');
  else if (ok(ads) && ads.allZero) notes.push('Báo cáo quảng cáo của kỳ này toàn số 0 (chưa chạy quảng cáo hoặc file nhập chưa phải file Marketing).');
  for (const r of [orders, finance, ads]) if (ok(r) && r.warnings?.length) notes.push(...r.warnings.map((w: string) => `${r.meta.tab}: ${w}`));
  for (const r of [orders, finance, ads]) if (r && r.error) notes.push(String(r.error));
  const errs = [orders, finance, ads].map((r) => (ok(r) ? r.meta.error : null)).filter(Boolean);
  notes.push(...(errs as string[]));

  return {
    range: { from: q.from || '', to: q.to || '' },
    prevRange,
    kpis,
    groups,
    trend,
    weekly,
    share,
    dims,
    insights,
    notes,
    rows,
    sheetUrl: ok(orders) ? orders.meta.sheetUrl : '',
  };
}
