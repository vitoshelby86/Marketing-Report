'use client';
import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { Card, DataTable, PageShell, State, useFetch, useFilters } from './kit';
import { PALETTE, dec, dmy, dmyFull, int, money, pct } from './format';

const fmtUnit = (unit: string, v: number) =>
  v == null || isNaN(v) ? '–' : unit === 'pct' ? pct(v) : unit === 'x' ? dec(v) : int(v);

const KpiIcon = ({ kind }: { kind: string }) => {
  const p = { width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (kind) {
    case 'spend': return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="M14.5 9a2.5 2.5 0 0 0-5 0c0 2 5 2 5 4a2.5 2.5 0 0 1-5 0M12 6v12" /></svg>;
    case 'revenue': return <svg {...p}><path d="M3 3v18h18" /><path d="m19 9-5 5-4-4-3 3" /></svg>;
    case 'orders': return <svg {...p}><circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" /><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6" /></svg>;
    case 'aov': return <svg {...p}><rect x="2" y="5" width="20" height="14" rx="2" /><line x1="2" y1="10" x2="22" y2="10" /></svg>;
    case 'cp_rev': return <svg {...p}><line x1="19" y1="5" x2="5" y2="19" /><circle cx="6.5" cy="6.5" r="2.5" /><circle cx="17.5" cy="17.5" r="2.5" /></svg>;
    case 'roas': return <svg {...p}><polyline points="22 7 13.5 15.5 8.5 10.5 2 17" /><polyline points="16 7 22 7 22 13" /></svg>;
    case 'cpo': return <svg {...p}><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>;
    default: return <svg {...p}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>;
  }
};

const ICON_BG: Record<string, { bg: string; fg: string }> = {
  spend: { bg: '#fef3c7', fg: '#d97706' },
  cpo: { bg: '#e0f2fe', fg: '#0284c7' },
  orders: { bg: '#ffe4e6', fg: '#e11d48' },
  aov: { bg: '#f3e8ff', fg: '#7c3aed' },
  revenue: { bg: '#dcfce7', fg: '#15803d' },
  cp_rev: { bg: '#ccfbf1', fg: '#0d9488' },
  roas: { bg: '#dcfce7', fg: '#0e7a48' },
  cost_inbox: { bg: '#fce7f3', fg: '#db2777' },
  close_rate: { bg: '#e0f2fe', fg: '#0284c7' },
  return_rate: { bg: '#fee2e2', fg: '#dc2626' },
};

function ExecKpiCard({ m }: { m: any }) {
  const col = ICON_BG[m.key] || { bg: '#e6f5ed', fg: '#0e7a48' };
  const d = m.delta;
  const pctFill = m.target
    ? m.lowerBetter
      ? Math.min(100, Math.max(8, Math.round((m.target.good / Math.max(m.value, 1)) * 100)))
      : Math.min(100, Math.max(8, Math.round((m.value / Math.max(m.target.good, 1)) * 100)))
    : null;
  const barColor = m.status === 'bad' ? '#dc2626' : m.status === 'warn' ? '#f59e0b' : '#0e7a48';

  return (
    <div className="ekpi">
      <div className="ekpi-head">
        <div className="ekpi-lbl">
          <span className="ekpi-ic" style={{ background: col.bg, color: col.fg }}>
            <KpiIcon kind={m.key} />
          </span>
          <span>{m.label}</span>
        </div>
        {m.status && <i className={'dot ' + m.status} />}
      </div>
      <div className="ekpi-val">{fmtUnit(m.unit, m.value)}</div>
      <div className="ekpi-meta">{m.note}</div>
      {pctFill != null && (
        <div className="pbar-row">
          <div className="pbar"><i style={{ width: `${pctFill}%`, background: barColor }} /></div>
          <span className="pbar-pct">{pctFill}%</span>
        </div>
      )}
      {d != null ? (
        <div className={'delta ' + (m.neutral ? 'flat' : m.worse ? 'down' : 'up')}>
          {d > 0 ? '↑' : '↓'} {pct(Math.abs(d))} <small>so với kỳ trước</small>
        </div>
      ) : (
        <div className="delta flat"><small>Kỳ hiện tại ({m.group})</small></div>
      )}
    </div>
  );
}

const TABS: [string, string][] = [
  ['account', 'Tài khoản QC'], ['region', 'Vùng miền'], ['category', 'Loại sản phẩm'], ['page', 'Page'],
  ['format', 'Hình thức chạy'], ['media', 'Media'], ['product', 'Mã sản phẩm'], ['creative', 'Mã media'],
  ['source', 'Nguồn đơn'], ['campaign', 'Camp'],
];

const SRC_NOTE: Record<string, string> = {
  region: 'Doanh số và số đơn theo vùng miền từ cột Province trên file Organic Orders Export.',
  category: 'Doanh số và số đơn theo mã sản phẩm chính từ dữ liệu Export.',
  account: 'Chi phí theo tài khoản quảng cáo và đơn chuyển đổi từ file Export của nền tảng.',
  page: 'Chi phí và doanh thu theo Page / Kênh trên file Export.',
  format: 'Hình thức chạy / mục tiêu (Messages, Purchases, In-Stream, Shorts...) từ file Export.',
  media: 'Media / Creative format (Video, Carousel, Hình ảnh, Short) từ file Export.',
  product: 'Mã sản phẩm (Product code) từ file Export.',
  creative: 'Mã creative (Creative code) từ file Export.',
  source: 'Kênh nguồn đơn (Facebook, Shopee, TikTok, Zalo...) từ file Organic Orders Export.',
  campaign: 'Hiệu suất chi tiết từng Campaign từ file Export.',
};

const MET: { key: string; label: string; unit: string; get: (r: any) => number; lowerBetter?: boolean }[] = [
  { key: 'spend', label: 'Chi phí', unit: 'money', get: (r) => r.spend },
  { key: 'cost_inbox', label: 'CP/Inbox', unit: 'money', get: (r) => r.cost_inbox, lowerBetter: true },
  { key: 'revenue', label: 'Doanh số', unit: 'money', get: (r) => r.revenue },
  { key: 'cpo', label: 'CPO', unit: 'money', get: (r) => r.cost_order, lowerBetter: true },
  { key: 'cp_rev', label: 'CP/DS', unit: 'pct', get: (r) => r.cp_rev, lowerBetter: true },
  { key: 'roas', label: 'ROAS', unit: 'x', get: (r) => r.roas },
  { key: 'aov', label: 'AOV', unit: 'money', get: (r) => r.aov },
  { key: 'close_rate', label: 'Tỉ lệ chốt', unit: 'pct', get: (r) => r.close_rate },
];

function Breakdown({ f, dim, setDim, cmp }: { f: ReturnType<typeof useFilters>; dim: string; setDim: (d: string) => void; cmp: string }) {
  const [metric, setMetric] = useState('revenue');
  const { data, loading, error } = useFetch<any>(`/api/report/breakdown?dim=${dim}&from=${f.from}&to=${f.to}&cmp=${cmp}`);
  const rows: any[] = data?.rows || [];
  const hasSpend = data?.hasSpend !== false;
  const hasOrders = data?.hasOrders !== false;
  const hasInbox = rows.some((r) => (r.cur?.inbox || 0) > 0);
  const hasCloseRate = rows.some((r) => (r.cur?.close_rate || 0) > 0);
  const OBJ = ['spend', 'cost_inbox'];
  const metrics = MET.filter(
    (m) =>
      (hasOrders || OBJ.includes(m.key)) &&
      (hasSpend || !['spend', 'cost_inbox', 'cpo', 'cp_rev', 'roas', 'close_rate'].includes(m.key)) &&
      (hasInbox || m.key !== 'cost_inbox') &&
      (hasCloseRate || m.key !== 'close_rate')
  );
  const met = metrics.find((m) => m.key === metric) || metrics.find((m) => m.key === 'revenue') || metrics[0];
  const tableRows = useMemo(() => rows.map((r) => {
    const dl = (g: (x: any) => number) => (r.prev && g(r.prev) ? ((g(r.cur) - g(r.prev)) / Math.abs(g(r.prev))) * 100 : null);
    return { ...r.cur, label: r.label, d_revenue: dl((x) => x.revenue), d_cpo: dl((x) => x.cost_order), d_cp_rev: dl((x) => x.cp_rev), d_roas: dl((x) => x.roas), d_aov: dl((x) => x.aov) };
  }), [rows]);
  const chart = rows.filter((r) => r.cur.orders > 0 || r.cur.spend > 0).slice(0, 12).map((r) => ({ label: r.label, cur: met.get(r.cur), prev: r.prev ? met.get(r.prev) : 0 }));
  const dcell = (v: number | null, lower?: boolean) => v == null ? '' : <small className={(lower ? v > 0 : v < 0) ? 'neg' : 'pos'}> {v > 0 ? '▲' : '▼'}{pct(Math.abs(v), 0)}</small>;
  const noSpend = (v: any) => (hasSpend ? v : '–');
  return (
    <Card title="Bóc tách chi tiết theo chiều dữ liệu" sub={SRC_NOTE[dim]}>
      <div className="tabs">{TABS.map(([k, l]) => <button key={k} className={dim === k ? 'on' : ''} onClick={() => setDim(k)}>{l}</button>)}</div>
      <State loading={loading} error={error} empty={!loading && !error && !rows.length} />
      {rows.length > 0 && (
        <>
          <div className="row"><label>Biểu đồ theo chỉ số
            <select value={met.key} onChange={(e) => setMetric(e.target.value)} style={{ width: 'auto' }}>{metrics.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}</select></label></div>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={chart} margin={{ top: 8, right: 8, left: 0, bottom: chart.length > 6 ? 36 : 0 }}>
              <CartesianGrid stroke="#eef2ef" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} interval={0} angle={chart.length > 6 ? -25 : 0} textAnchor={chart.length > 6 ? 'end' : 'middle'} height={chart.length > 6 ? 56 : 30} />
              <YAxis tickFormatter={(v) => fmtUnit(met.unit, v)} tick={{ fontSize: 11 }} width={92} />
              <Tooltip formatter={(v: any) => fmtUnit(met.unit, Number(v))} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="cur" name="Kỳ này" fill="#15803d" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              {data.prevRange && <Bar dataKey="prev" name="Kỳ trước" fill="#bbf7d0" radius={[4, 4, 0, 0]} isAnimationActive={false} />}
            </BarChart>
          </ResponsiveContainer>
          <DataTable first={{ key: 'label', label: TABS.find((t) => t[0] === dim)![1] }} rows={tableRows} cols={!hasOrders ? [
            { key: 'spend', label: 'Chi phí', fmt: (v) => int(v) }, { key: 'impressions', label: 'Hiển thị', fmt: (v) => int(v) },
            { key: 'clicks', label: 'Click', fmt: (v) => int(v) }, { key: 'inbox', label: 'Inbox', fmt: (v) => int(v) },
            { key: 'cost_inbox', label: 'CP/Inbox', fmt: (v) => int(v), best: 'min' }, { key: 'cpm', label: 'CPM', fmt: (v) => int(v), best: 'min' },
          ] : [
            { key: 'spend', label: 'Chi phí', fmt: (v) => noSpend(int(v)) },
            { key: 'revenue', label: 'Doanh số', fmt: (v, r) => <>{int(v)}{dcell(r.d_revenue)}</> },
            { key: 'orders', label: 'Đơn', fmt: (v) => int(v) },
            { key: 'cost_order', label: 'CPO', fmt: (v, r) => hasSpend ? <>{int(v)}{dcell(r.d_cpo, true)}</> : '–', best: 'min' },
            { key: 'cp_rev', label: 'CP/DS', fmt: (v, r) => hasSpend ? <>{pct(v)}{dcell(r.d_cp_rev, true)}</> : '–', best: 'min' },
            { key: 'roas', label: 'ROAS', fmt: (v, r) => hasSpend ? <>{dec(v)}{dcell(r.d_roas)}</> : '–', best: 'max' },
            ...(hasCloseRate ? [{ key: 'close_rate', label: 'Tỉ lệ chốt', fmt: (v: any) => noSpend(pct(v)), best: 'max' as const }] : []),
            { key: 'aov', label: 'AOV', fmt: (v, r) => <>{int(v)}{dcell(r.d_aov)}</>, best: 'max' },
          ]} />
        </>
      )}
    </Card>
  );
}

const DAILY_METRICS = [
  { key: 'revenue', label: 'Doanh số', fmt: money },
  { key: 'orders', label: 'Đơn hàng', fmt: int },
  { key: 'spend', label: 'Ngân sách Ads', fmt: money },
  { key: 'aov', label: 'AOV', fmt: money },
  { key: 'roas', label: 'ROAS', fmt: (v: number) => dec(v, 2) },
];

function MiniDonutCard({ title, data, valueKey, centerVal, centerLbl, unit = 'money' }: {
  title: string; data: any[]; valueKey: string; centerVal: string; centerLbl: string; unit?: 'money' | 'pct';
}) {
  const total = data.reduce((s, d) => s + (d[valueKey] || 0), 0);
  const items = data.filter((d) => d[valueKey] > 0).slice(0, 5);
  return (
    <Card title={title}>
      {items.length > 0 ? (
        <div className="mini-donut-wrap">
          <div style={{ position: 'relative', width: 120, height: 120, flex: 'none' }}>
            <ResponsiveContainer width="100%" height={120}>
              <PieChart>
                <Pie data={items} dataKey={valueKey} nameKey="label" innerRadius={36} outerRadius={54} paddingAngle={2} isAnimationActive={false}>
                  {items.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
                </Pie>
                <Tooltip formatter={(v: any) => unit === 'pct' ? pct(Number(v)) : money(Number(v))} contentStyle={{ borderRadius: 8, fontSize: 11.5 }} />
              </PieChart>
            </ResponsiveContainer>
            <div className="donut-center"><b style={{ fontSize: 12 }}>{centerVal}</b><span style={{ fontSize: 10 }}>{centerLbl}</span></div>
          </div>
          <ul className="mini-legend">
            {items.map((d, i) => (
              <li key={d.label}>
                <i style={{ background: PALETTE[i % PALETTE.length] }} />
                <span title={d.label}>{d.label}</span>
                <b>{unit === 'pct' ? pct(d[valueKey]) : total ? pct((d[valueKey] / total) * 100, 0) : '–'}</b>
              </li>
            ))}
          </ul>
        </div>
      ) : <div className="muted">Chưa có dữ liệu trong kỳ.</div>}
    </Card>
  );
}

export default function Overview() {
  const f = useFilters();
  const cmp = f.cmp === 'yoy' ? 'yoy' : 'prev';
  const { data, loading, error } = useFetch<any>(`/api/report/overview?from=${f.from}&to=${f.to}&cmp=${cmp}`);
  const [dim, setDim] = useState('page');
  const [dailyKey, setDailyKey] = useState('revenue');
  const t3 = useRef<HTMLDivElement>(null);

  const t1 = data?.tier1 || [];
  const totals = data?.totals;
  const byPage: any[] = data?.byPage || [];
  const topProducts: any[] = data?.topProducts || [];
  const empty = data && !data.hasPrev && !t1.some((m: any) => m.value);
  const activeDaily = DAILY_METRICS.find((m) => m.key === dailyKey) || DAILY_METRICS[0];

  const execCards = useMemo(() => {
    if (!t1.length) return [];
    const pick = ['spend', 'orders', 'aov', 'revenue', 'cp_rev', 'roas', 'cpo', 'cost_inbox', 'close_rate', 'cpv', 'roi', 'view_rate'];
    return pick.map((k) => t1.find((m: any) => m.key === k)).filter(Boolean).slice(0, 8);
  }, [t1]);

  const topPage = [...byPage].sort((a, b) => b.revenue - a.revenue)[0];
  const highSpendNoOrder = [...byPage].filter((p) => p.spend > 0 && p.orders === 0).sort((a, b) => b.spend - a.spend)[0];

  return (
    <PageShell crumbs={['Performance Marketing', 'Báo cáo tổng quan']} title="Báo cáo Performance Marketing" f={f} compare={false}>
      <div className="row" style={{ marginBottom: 10 }}>
        <label>
          So sánh với
          <select value={cmp} onChange={(e) => f.set({ cmp: e.target.value })} style={{ width: 'auto' }}>
            <option value="prev">Kỳ liền trước</option>
            <option value="yoy">Cùng kỳ năm trước</option>
          </select>
        </label>
      </div>

      <State loading={loading} error={error} empty={!!empty} />

      {data && !empty && totals && (
        <>
          <div className="kpis-exec">
            {execCards.map((m: any) => <ExecKpiCard key={m.key} m={m} />)}
          </div>

          {data.organicVsPaid && (
            <div className="grid2">
              <Card title="So sánh Organic vs Paid Media" sub="Đối chiếu đơn chuyển đổi từ Paid Ads Export và đơn từ Organic Orders Export">
                <DataTable
                  first={{ key: 'label', label: 'Nhóm kênh' }}
                  rows={[data.organicVsPaid.paid, data.organicVsPaid.organic]}
                  cols={[
                    { key: 'spend', label: 'Chi phí Ads', fmt: (v) => int(v) },
                    { key: 'orders', label: 'Số đơn', fmt: (v) => int(v) },
                    { key: 'revenue', label: 'Doanh thu', fmt: (v) => int(v), best: 'max' },
                    { key: 'aov', label: 'AOV', fmt: (v) => int(v), best: 'max' },
                    { key: 'roas', label: 'ROAS', fmt: (v) => (v > 0 ? dec(v) : '–') },
                    { key: 'rev_share', label: 'Tỉ trọng DT', fmt: (v) => pct(v) },
                  ]}
                />
              </Card>
              <Card title="Tỉ trọng Doanh thu & Số đơn: Organic vs Paid Media" sub="So sánh trực quan đóng góp thực tế">
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart
                    data={[
                      { name: 'Paid Media', revenue: data.organicVsPaid.paid.revenue, spend: data.organicVsPaid.paid.spend },
                      { name: 'Organic', revenue: data.organicVsPaid.organic.revenue, spend: 0 },
                    ]}
                    margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid stroke="#eef2ef" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis tickFormatter={money} tick={{ fontSize: 11 }} width={86} />
                    <Tooltip formatter={(v: any) => money(Number(v))} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="revenue" name="Doanh thu" fill="#15803d" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="spend" name="Chi phí Ads" fill="#bbf7d0" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </Card>
            </div>
          )}

          <div className="exec-row2">
            <Card title="Diễn biến hiệu suất theo ngày" sub={`${dmyFull(data.range.from)} – ${dmyFull(data.range.to)} · Export Data`}>
              <div className="mtabs">
                {DAILY_METRICS.map((m) => (
                  <button key={m.key} type="button" className={dailyKey === m.key ? 'on' : ''} onClick={() => setDailyKey(m.key)}>
                    {m.label}
                  </button>
                ))}
              </div>
              <ResponsiveContainer width="100%" height={235}>
                <AreaChart data={data.daily} margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="execAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#15803d" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#15803d" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#eef2ef" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={dmy} tick={{ fontSize: 11 }} minTickGap={24} />
                  <YAxis tickFormatter={activeDaily.fmt} tick={{ fontSize: 11 }} width={86} />
                  <Tooltip labelFormatter={(l) => dmyFull(String(l))} formatter={(v: any) => activeDaily.fmt(Number(v))} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                  <Area type="monotone" dataKey={activeDaily.key} name={activeDaily.label} stroke="#15803d" strokeWidth={2.2} fill="url(#execAreaGrad)" dot={false} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </Card>

            <Card title="Cơ cấu khách & nguồn đơn" sub="Phân tách từ dữ liệu Paid & Organic Export">
              <div className="goal-list">
                <div>
                  <div className="goal-item-top"><b>Khách mới</b><span>{int(totals.new_orders)} đơn · {money(totals.new_revenue)}</span></div>
                  <div className="pbar"><i style={{ width: `${totals.revenue ? (totals.new_revenue / totals.revenue) * 100 : 0}%`, background: '#0e7a48' }} /></div>
                </div>
                <div>
                  <div className="goal-item-top"><b>Khách quay lại</b><span>{int(totals.old_orders)} đơn · {money(totals.old_revenue)}</span></div>
                  <div className="pbar"><i style={{ width: `${totals.revenue ? (totals.old_revenue / totals.revenue) * 100 : 0}%`, background: '#0284c7' }} /></div>
                </div>
                <div>
                  <div className="goal-item-top"><b>Đơn gắn QC (Ad Id)</b><span>{int(totals.ads_orders)} đơn · {money(totals.ads_revenue)}</span></div>
                  <div className="pbar"><i style={{ width: `${totals.orders ? (totals.ads_orders / totals.orders) * 100 : 0}%`, background: '#10b981' }} /></div>
                </div>
                <div>
                  <div className="goal-item-top"><b>Đơn ngoài QC</b><span>{int(totals.nonad_orders)} đơn · {money(totals.nonad_revenue)}</span></div>
                  <div className="pbar"><i style={{ width: `${totals.orders ? (totals.nonad_orders / totals.orders) * 100 : 0}%`, background: '#f59e0b' }} /></div>
                </div>
              </div>
              <div className="mint-box">
                <small>Doanh số khách mới (AOV {int(totals.aov_new)})</small>
                <b>{money(totals.new_revenue)}₫</b>
                <span>CP/DS khách mới: {pct(totals.cp_rev_new)}</span>
              </div>
            </Card>

            <Card title="Tổng hợp chỉ số Export" sub="Đối soát Paid Ads & Organic Orders">
              <table className="mini">
                <thead><tr><th>Chỉ số</th><th style={{ textAlign: 'right' }}>Giá trị</th></tr></thead>
                <tbody>
                  <tr><td>Ngân sách Ads</td><td style={{ textAlign: 'right', fontWeight: 700 }}>{money(totals.spend)}</td></tr>
                  <tr><td>Hiển thị / Click</td><td style={{ textAlign: 'right' }}>{int(totals.impressions)} / {int(totals.clicks)}</td></tr>
                  <tr><td>Tổng Inbox</td><td style={{ textAlign: 'right' }}>{int(totals.inbox)} ({int(totals.cost_inbox)}/ib)</td></tr>
                  <tr><td>Đơn chốt / Hủy</td><td style={{ textAlign: 'right' }}>{int(totals.orders)} / {int(totals.cancelled)}</td></tr>
                  <tr><td>Doanh số thực</td><td style={{ textAlign: 'right', fontWeight: 700, color: '#15803d' }}>{money(totals.revenue)}</td></tr>
                </tbody>
              </table>
              <div className="callout-ok">
                Đã ghi nhận <b>{int(totals.ads_orders)}</b> đơn Paid Media và <b>{int(totals.nonad_orders)}</b> đơn Organic.
              </div>
            </Card>
          </div>

          <div className="exec-row3">
            <MiniDonutCard
              title="Tỉ trọng chi phí Ads theo Page"
              data={byPage}
              valueKey="spend"
              centerVal={money(totals.spend)}
              centerLbl="Tổng chi phí"
            />
            <MiniDonutCard
              title="Tỉ trọng doanh thu theo Page"
              data={byPage}
              valueKey="revenue"
              centerVal={money(totals.revenue)}
              centerLbl="Tổng doanh thu"
            />
            <MiniDonutCard
              title="Đơn hàng theo Page"
              data={byPage}
              valueKey="orders"
              centerVal={int(totals.orders)}
              centerLbl="Tổng đơn"
            />
            <Card title="Top 5 sản phẩm bán chạy" right={<Link href="/san-pham" style={{ fontSize: 12, fontWeight: 600 }}>Xem tất cả →</Link>}>
              {topProducts.length > 0 ? (
                <table className="mini">
                  <thead><tr><th>#</th><th>Sản phẩm</th><th style={{ textAlign: 'right' }}>Đơn</th><th style={{ textAlign: 'right' }}>Doanh thu</th></tr></thead>
                  <tbody>
                    {topProducts.map((p, i) => (
                      <tr key={p.name}>
                        <td>{i + 1}</td>
                        <td title={p.name} style={{ maxWidth: 130, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</td>
                        <td style={{ textAlign: 'right' }}>{int(p.orders)}</td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{money(p.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : <div className="muted">Chưa có dữ liệu sản phẩm.</div>}
            </Card>
          </div>

          <div className="exec-row4">
            <Card title="Hiệu suất theo Page / Kênh" sub="Đối chiếu chi phí & doanh thu từ file Export">
              <DataTable
                first={{ key: 'label', label: 'Page' }}
                rows={byPage}
                total={{ ...totals, label: 'Tổng' }}
                cols={[
                  { key: 'spend', label: 'Ngân sách Ads', fmt: (v) => int(v) },
                  ...(byPage.some((p) => p.inbox > 0) ? [{ key: 'inbox', label: 'Inbox', fmt: (v: any) => int(v) }] : []),
                  { key: 'orders', label: 'Số đơn', fmt: (v) => int(v) },
                  { key: 'aov', label: 'AOV', fmt: (v) => int(v), best: 'max' },
                  { key: 'revenue', label: 'Doanh thu', fmt: (v) => int(v) },
                  { key: 'cp_rev', label: 'CP/DT', fmt: (v) => pct(v), best: 'min' },
                  { key: 'roas', label: 'ROAS', fmt: (v) => dec(v), best: 'max' },
                  { key: 'spend_share', label: '% Chi phí', fmt: (v) => pct(v, 0) },
                ]}
              />
            </Card>

            <Card title="Nhận định từ dữ liệu Export" sub="Tự động tổng hợp từ Facebook · TikTok · YouTube · Organic">
              <p style={{ margin: '0 0 8px', fontSize: 13, lineHeight: 1.55 }}>
                Tổng ngân sách đạt <b>{money(totals.spend)}₫</b> trên <b>{int(byPage.filter((p) => p.spend > 0).length)}</b> page/kênh, mang về <b>{int(totals.orders)}</b> đơn (<b>{money(totals.revenue)}₫</b>).
              </p>
              <div className="ai-diag">
                <div className="ai-col good">
                  <h4>Điểm tích cực</h4>
                  <ul>
                    {topPage && <li>Page/Kênh <b>{topPage.label}</b> dẫn đầu doanh thu ({money(topPage.revenue)}₫).</li>}
                    <li>AOV đạt <b>{money(totals.aov)}₫</b> ({int(totals.new_orders)} khách mới).</li>
                    <li>ROAS đạt <b>{dec(totals.roas)}</b> · tỉ lệ hoàn <b>{pct(totals.return_rate)}</b>.</li>
                  </ul>
                </div>
                <div className="ai-col warn">
                  <h4>Cần lưu ý</h4>
                  <ul>
                    <li>CP/DS hiện tại là <b>{pct(totals.cp_rev)}</b> · CPO <b>{money(totals.cpo)}₫</b>.</li>
                    {highSpendNoOrder && <li><b>{highSpendNoOrder.label}</b> chi {money(highSpendNoOrder.spend)}₫ chưa có đơn chuyển đổi.</li>}
                  </ul>
                </div>
                <div className="ai-col act">
                  <h4>Đề xuất</h4>
                  <ul>
                    <li>Tải hoặc upload thêm file Export mới nhất tại mục <b>Cài đặt</b>.</li>
                    <li>Tập trung ngân sách vào các camp có ROAS cao hơn trung bình ({dec(totals.roas)}).</li>
                  </ul>
                </div>
              </div>
              <Link href="/theo-camp" className="ai-cta">Xem phân tích chi tiết theo Camp →</Link>
            </Card>
          </div>

          {(data.tiktokLive || data.tiktokFinance) && (
            <div className="g2" style={{ marginTop: 14 }}>
              {data.tiktokLive && (
                <Card title="Hiệu suất TikTok Shop LIVE" sub={`Tổng hợp ${int(data.tiktokLive.days)} ngày phát LIVE (${int(data.tiktokLive.sessions)} buổi)`}>
                  <ul className="kv">
                    <li><b>GMV từ buổi LIVE</b><span>{money(data.tiktokLive.live_gmv_total)}₫</span></li>
                    <li><b>GMV LIVE trực tiếp / gián tiếp</b><span>{money(data.tiktokLive.live_gmv_direct)}₫ · {money(data.tiktokLive.live_gmv_indirect)}₫</span></li>
                    <li><b>Đơn hàng SKU & Số món</b><span>{int(data.tiktokLive.orders)} đơn · {int(data.tiktokLive.items_sold)} món</span></li>
                    <li><b>Lượt xem phiên LIVE</b><span>{int(data.tiktokLive.views)} lượt ({int(data.tiktokLive.sessions_with_gmv)}/{int(data.tiktokLive.sessions)} buổi ra đơn)</span></li>
                    <li><b>CTR & CTOR LIVE (TB)</b><span>{pct(data.tiktokLive.avg_ctr, 2)} · {pct(data.tiktokLive.avg_ctor, 2)}</span></li>
                    <li><b>Thời lượng xem TB</b><span>{dec(data.tiktokLive.avg_duration_sec, 0)} giây</span></li>
                  </ul>
                </Card>
              )}
              {data.tiktokFinance && (
                <Card title="Đối soát Tài chính & Quyết toán TikTok Shop" sub={`${int(data.tiktokFinance.tx_count)} giao dịch quyết toán (VND)`}>
                  <ul className="kv">
                    <li><b>Tổng doanh thu quyết toán</b><span>{money(data.tiktokFinance.gross_revenue)}₫</span></li>
                    <li><b>Tổng phí sàn & dịch vụ</b><span style={{ color: '#dc2626' }}>{money(data.tiktokFinance.total_fees)}₫</span></li>
                    <li><b>Phí hoa hồng TikTok Shop</b><span>{money(data.tiktokFinance.commission_fee)}₫</span></li>
                    <li><b>Phí giao dịch & Xử lý đơn</b><span>{money(data.tiktokFinance.transaction_fee + data.tiktokFinance.order_processing_fee)}₫</span></li>
                    <li><b>Voucher Xtra & Hoa hồng LK</b><span>{money(data.tiktokFinance.voucher_xtra_fee + data.tiktokFinance.affiliate_commission)}₫</span></li>
                    <li><b>Thực nhận quyết toán (Net)</b><span style={{ color: '#059669', fontWeight: 700 }}>{money(data.tiktokFinance.settlement_amount)}₫</span></li>
                  </ul>
                </Card>
              )}
            </div>
          )}

          <div id="t3" ref={t3} style={{ scrollMarginTop: 12 }}>
            <Breakdown f={f} dim={dim} setDim={setDim} cmp={cmp} />
          </div>
        </>
      )}
    </PageShell>
  );
}
