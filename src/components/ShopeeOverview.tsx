'use client';
import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, PageShell, State, useFetch, useFilters } from './kit';
import { OvKpi, short } from './Channels';
import { dec, deltaPct, dmyFull, int, pct } from './format';
import { deltaClass } from '@/lib/metrics';

type Fmt = 'vnd' | 'int' | 'pct' | 'dec' | 'sec' | 'hours';
const NA = '—';
const fv = (fmt: Fmt, v: number | null | undefined) => {
  if (v == null || isNaN(v)) return NA;
  if (fmt === 'vnd') return `${int(v)}₫`;
  if (fmt === 'int') return int(v);
  if (fmt === 'pct') return pct(v, 2);
  return dec(v, fmt === 'dec' ? 2 : 1);
};

function Growth({ label, fmt, cur, prev }: { label: string; fmt: Fmt; cur: number; prev: number | null }) {
  if (prev == null) return <span className="muted">{NA}</span>;
  if (fmt === 'pct') {
    const d = cur - prev;
    if (!d) return <span className="delta flat">0</span>;
    return <span className={'delta ' + deltaClass(label, d)}>{d > 0 ? '↑' : '↓'} {dec(Math.abs(d), 1)} điểm %</span>;
  }
  const d = deltaPct(cur, prev);
  if (d == null) return <span className="muted">{cur ? 'mới' : NA}</span>;
  if (!d) return <span className="delta flat">0%</span>;
  return <span className={'delta ' + deltaClass(label, d)}>{d > 0 ? '↑' : '↓'} {pct(Math.abs(d), 1)}</span>;
}

const TREND_METRICS: { key: string; label: string; fmt: Fmt }[] = [
  { key: 'orders', label: 'Số đơn hàng', fmt: 'int' },
  { key: 'revenue', label: 'Doanh số (người mua thanh toán)', fmt: 'vnd' },
  { key: 'qty', label: 'Số lượng sản phẩm', fmt: 'int' },
  { key: 'settle', label: 'Quyết toán về ví', fmt: 'vnd' },
];
const ORANGE = '#ea580c';
const ROSE = '#e11d48';
const SHARE_COLORS = ['#ea580c', '#e11d48', '#f59e0b', '#7c3aed', '#0891b2', '#94a3b8'];
const tone: Record<string, string> = { orange: '#ea580c', blue: '#2563eb', green: '#16a34a', rose: '#e11d48' };
const toneBg: Record<string, string> = { orange: '#fff7ed', blue: '#eff6ff', green: '#ecfdf3', rose: '#fff1f2' };

export function ShopeeOverviewPage() {
  const f = useFilters();
  const all = f.range === 'all';
  const { data, loading, error } = useFetch<any>(`/api/report/shopee?from=${all ? '' : f.from}&to=${all ? '' : f.to}&cmp=${f.cmp || 'prev'}`);
  const [tab, setTab] = useState<'detail' | 'time' | 'insight'>('time');
  const [metric, setMetric] = useState('orders');
  const [q, setQ] = useState('');

  const pr = data?.prevRange as { from: string; to: string } | null | undefined;
  const curLabel = all ? 'Toàn bộ' : `${dmyFull(f.from)} – ${dmyFull(f.to)}`;
  const prevLabel = pr ? `${dmyFull(pr.from)} – ${dmyFull(pr.to)}` : 'Không so sánh';
  const tm = TREND_METRICS.find((m) => m.key === metric)!;
  const hasPrevTrend = !!data?.trend?.some((r: any) => r.pdate);
  const shareTotal = (data?.share || []).reduce((a: number, x: any) => a + x.value, 0);
  const kpi = (k: string) => data?.kpis?.find((x: any) => x.key === k);

  const allRows: any[] = (data?.groups || []).flatMap((g: any) => g.rows);
  const pick = (re: RegExp) => allRows.find((r) => re.test(r.label) && r.cur != null);
  const extraKpis = [pick(/aov|giá trị (đơn )?trung bình/i), pick(/roas|^roi/i), pick(/acos/i), pick(/tỷ lệ hủy|tỉ lệ hủy/i)].filter(Boolean).filter((r, i, a) => a.indexOf(r) === i).slice(0, 2);
  const prodDim = (data?.dims || []).find((d: any) => /sản phẩm/i.test(d.title));

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!data?.groups) return [];
    return (data.groups as any[])
      .map((g) => ({ ...g, rows: g.rows.filter((r: any) => !needle || `${r.label} ${r.sub} ${r.source}`.toLowerCase().includes(needle)) }))
      .filter((g) => g.rows.length);
  }, [data, q]);

  const exportCsv = () => {
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [['Nhóm', 'Chỉ số', 'Nguồn', `Kỳ so sánh (${prevLabel})`, `Kỳ báo cáo (${curLabel})`, 'Tăng trưởng']];
    for (const g of data.groups as any[]) {
      for (const r of g.rows) {
        const d = r.prev == null ? '' : r.fmt === 'pct' ? `${dec(r.cur - r.prev, 1)} điểm %` : deltaPct(r.cur, r.prev) == null ? '' : `${dec(deltaPct(r.cur, r.prev) as number, 1)}%`;
        lines.push([g.title, r.label, r.source, r.prev == null ? '' : r.prev, r.cur, d]);
      }
    }
    const blob = new Blob(['﻿' + lines.map((l) => l.map(esc).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `shopee-chi-tieu-${all ? 'tat-ca' : `${f.from}_${f.to}`}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <PageShell crumbs={['Paid Media', 'Shopee quảng cáo']} title="Shopee quảng cáo" f={f} compare>
      <State loading={loading} error={error} />
      {data && (
        <div className="ov sp">

          <div className="ov-kpis sp-kpis">
            <OvKpi tone="orange" icon="#" label="Số đơn hàng" value={fv('int', kpi('orders').cur)} cur={kpi('orders').cur} prev={kpi('orders').prev} spark={null} sk="total" />
            <OvKpi tone="green" icon="₫" label="Doanh số (người mua thanh toán)" value={fv('vnd', kpi('revenue').cur)} cur={kpi('revenue').cur} prev={kpi('revenue').prev} spark={null} sk="total" />
            <OvKpi tone="purple" icon="↗" label="Chi phí quảng cáo" value={fv('vnd', kpi('spend').cur)} cur={kpi('spend').cur} prev={kpi('spend').prev} spark={null} sk="total" lower />
            <OvKpi tone="teal" icon="✓" label="Quyết toán về ví" value={fv('vnd', kpi('settle').cur)} cur={kpi('settle').cur} prev={kpi('settle').prev} spark={null} sk="total" />
            {extraKpis.map((r: any) => (
              <OvKpi key={r.label} tone="blue" icon="◎" label={r.label} value={fv(r.fmt, r.cur)} cur={r.cur} prev={r.prev} spark={null} sk="total" lower={/hủy|hoàn|chi phí \/|acos/i.test(r.label)} />
            ))}
          </div>

          <div className="sp-row">
            <Card
              title="Xu hướng theo ngày"
              className="ov-card"
              right={
                <select value={metric} onChange={(e) => setMetric(e.target.value)} aria-label="Chọn chỉ số xu hướng">
                  {TREND_METRICS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
                </select>
              }
            >
              {data.trend.length > 1 ? (
                <ResponsiveContainer width="100%" height={230}>
                  <LineChart data={data.trend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="#eef0f4" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={24} />
                    <YAxis tickFormatter={(v) => (tm.fmt === 'vnd' ? short(v) : int(v))} tick={{ fontSize: 11 }} width={52} axisLine={false} tickLine={false} />
                    <Tooltip formatter={(v: any) => fv(tm.fmt, Number(v))} labelFormatter={(l) => `Ngày ${l}`} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
                    <Line type="monotone" dataKey={metric} name="Kỳ báo cáo" stroke={ORANGE} strokeWidth={2} dot={false} isAnimationActive={false} />
                    {hasPrevTrend && <Line type="monotone" dataKey={'p_' + metric} name="Kỳ so sánh" stroke={ROSE} strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />}
                  </LineChart>
                </ResponsiveContainer>
              ) : <p className="ov-empty">Cần ít nhất 2 ngày có số liệu để vẽ xu hướng.</p>}
            </Card>

            <Card title="Số đơn hàng theo tuần" className="ov-card">
              {data.weekly.length ? (
                <ResponsiveContainer width="100%" height={230}>
                  <BarChart data={data.weekly} margin={{ top: 18, right: 6, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="#eef0f4" vertical={false} />
                    <XAxis dataKey="week" tick={{ fontSize: 11.5 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11 }} width={40} axisLine={false} tickLine={false} />
                    <Tooltip formatter={(v: any) => int(Number(v))} contentStyle={{ borderRadius: 8, fontSize: 12 }} cursor={{ fill: 'rgba(100,116,139,.08)' }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
                    <Bar dataKey="orders" name="Kỳ báo cáo" fill={ORANGE} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    {data.weekly.some((w: any) => w.hasPrev) && <Bar dataKey="p_orders" name="Kỳ so sánh" fill={ROSE} radius={[4, 4, 0, 0]} isAnimationActive={false} />}
                  </BarChart>
                </ResponsiveContainer>
              ) : <p className="ov-empty">Chưa có đơn hàng trong kỳ.</p>}
            </Card>

            <Card title="Tỷ trọng doanh số theo sản phẩm" className="ov-card">
              {shareTotal > 0 ? (
                <div className="ov-donut">
                  <div className="ov-donut-chart">
                    <ResponsiveContainer width="100%" height={170}>
                      <PieChart>
                        <Pie data={data.share} dataKey="value" nameKey="name" innerRadius={52} outerRadius={80} paddingAngle={1} stroke="none" isAnimationActive={false}>
                          {data.share.map((d: any, i: number) => <Cell key={d.name} fill={SHARE_COLORS[i % SHARE_COLORS.length]} />)}
                        </Pie>
                        <Tooltip formatter={(v: any) => fv('vnd', Number(v))} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="ov-donut-center"><b>{short(shareTotal)}</b><span>Doanh số</span></div>
                  </div>
                  <ul className="ov-legend">
                    {data.share.map((d: any, i: number) => (
                      <li key={d.name}>
                        <i style={{ background: SHARE_COLORS[i % SHARE_COLORS.length] }} />
                        <div><span title={d.name}>{d.name.length > 42 ? d.name.slice(0, 41) + '…' : d.name}</span><b>{short(d.value)} ({pct((d.value / shareTotal) * 100, 1)})</b></div>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : <p className="ov-empty">Chưa có doanh số theo sản phẩm trong kỳ.</p>}
            </Card>
          </div>

          <div className="sp-gcards">
            {(data.groups as any[]).map((g) => (
              <Card key={g.id} title={g.title} className="ov-card sp-gcard">
                <ul className="sp-glist" style={{ ['--gt' as any]: tone[g.tone] }}>
                  {g.rows.map((r: any) => (
                    <li key={r.label + r.source}>
                      <span title={`${r.source} · ${r.sub}`}>{r.label}</span>
                      <b>{fv(r.fmt, r.cur)}</b>
                      <Growth label={r.label} fmt={r.fmt} cur={r.cur} prev={r.prev} />
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
            {prodDim && (
              <Card title="Top 5 sản phẩm" sub={prodDim.source} className="ov-card sp-gcard">
                <table className="sp-top">
                  <thead><tr><th>#</th><th>Sản phẩm</th>{prodDim.cols.slice(0, 2).map((c: any) => <th key={c.key}>{c.label}</th>)}</tr></thead>
                  <tbody>
                    {prodDim.rows.slice(0, 5).map((r: any, i: number) => (
                      <tr key={r.label}>
                        <td>{i + 1}</td>
                        <td title={r.label}>{r.label.length > 34 ? r.label.slice(0, 33) + '…' : r.label}</td>
                        {prodDim.cols.slice(0, 2).map((c: any) => <td key={c.key} className="num">{c.fmt === 'vnd' ? short(r[c.key]) : fv(c.fmt, r[c.key])}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            )}
          </div>

          <div className="sp-tabs" role="tablist">
            {([['time', 'So sánh theo ngày'], ['insight', 'Phân tích & nhận xét'], ['detail', 'Bảng đối chiếu kỳ & xuất CSV']] as const).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}</button>
            ))}
            {tab === 'detail' && (
              <span className="sp-tools">
                <input type="search" placeholder="Tìm kiếm chỉ số…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tìm chỉ số" />
                <button type="button" className="ghost" onClick={exportCsv}>Xuất CSV</button>
              </span>
            )}
          </div>

          {tab === 'detail' && (
            <div className="card sp-card">
              <div className="tbl-wrap">
                <table className="sp-tbl">
                  <thead>
                    <tr>
                      <th className="sp-nh">Chỉ số</th>
                      <th>Kỳ so sánh<small>{prevLabel}</small></th>
                      <th>Kỳ báo cáo<small>{curLabel}</small></th>
                      <th>Tăng trưởng</th>
                    </tr>
                  </thead>
                  <tbody>
                    {groups.map((g: any) =>
                      g.rows.map((r: any, i: number) => (
                        <tr key={g.id + r.label + r.source} style={{ ['--gt' as any]: tone[g.tone], ['--gb' as any]: toneBg[g.tone] }}>
                          {i === 0 && <th scope="rowgroup" rowSpan={g.rows.length} className="sp-grp"><span>{g.title}</span></th>}
                          <td className="sp-name">{r.label}<small>{r.source} · {r.sub}</small></td>
                          <td className="num">{fv(r.fmt, r.prev)}</td>
                          <td className="num"><b>{fv(r.fmt, r.cur)}</b></td>
                          <td className="num"><Growth label={r.label} fmt={r.fmt} cur={r.cur} prev={r.prev} /></td>
                        </tr>
                      ))
                    )}
                    {!groups.length && <tr><td colSpan={5} className="ov-empty">Không có chỉ số nào khớp.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'time' && (
            <div className="card sp-card">
              {data.trend.length ? (
                <div className="tbl-wrap">
                  <table className="sp-tbl sp-time">
                    <thead>
                      <tr>
                        <th>Ngày</th><th>Số đơn</th><th>Doanh số</th><th>Số lượng SP</th><th>Quyết toán về ví</th>
                        {hasPrevTrend && <><th>Ngày kỳ so sánh</th><th>Số đơn</th><th>Doanh số</th><th>Quyết toán về ví</th></>}
                      </tr>
                    </thead>
                    <tbody>
                      {data.trend.map((r: any) => (
                        <tr key={r.date}>
                          <td>{dmyFull(r.date)}</td>
                          <td className="num">{int(r.orders)}</td>
                          <td className="num">{fv('vnd', r.revenue)}</td>
                          <td className="num">{int(r.qty)}</td>
                          <td className="num">{fv('vnd', r.settle)}</td>
                          {hasPrevTrend && <><td>{r.pdate ? dmyFull(r.pdate) : NA}</td><td className="num">{r.pdate ? int(r.p_orders) : NA}</td><td className="num">{r.pdate ? fv('vnd', r.p_revenue) : NA}</td><td className="num">{r.pdate ? fv('vnd', r.p_settle) : NA}</td></>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="ov-empty">Chưa có số liệu theo ngày trong kỳ.</p>}
            </div>
          )}

          {tab === 'insight' && (
            <div className="sp-ins">
              <Card title="Nhận định từ số liệu" className="ov-card">
                {data.insights.length ? (
                  <ul className="ov-ins">
                    {data.insights.map((x: string, i: number) => <li key={x}><span className={'ov-ins-ic i' + (i % 4)}>{['↗', '★', '◎', '✓'][i % 4]}</span>{x}</li>)}
                  </ul>
                ) : <p className="ov-empty">Chưa đủ số liệu trong kỳ để nhận định.</p>}
              </Card>
              <Card title="Phân tích theo từng chiều" sub="Mọi cột chia nhóm của 3 tab; mở từng mục để xem 10 dòng đứng đầu" className="ov-card">
                {data.dims.map((d: any) => (
                  <details key={d.source + d.title} className="sp-dim">
                    <summary>{d.source} · {d.title} <small>({d.total})</small></summary>
                    <div className="tbl-wrap">
                      <table className="sp-tbl">
                        <thead><tr><th>{d.title}</th>{d.cols.map((c: any) => <th key={c.key}>{c.label}</th>)}</tr></thead>
                        <tbody>
                          {d.rows.map((r: any) => (
                            <tr key={r.label}>
                              <td>{r.label}</td>
                              {d.cols.map((c: any) => <td key={c.key} className="num">{fv(c.fmt, r[c.key])}</td>)}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                ))}
              </Card>
            </div>
          )}
          <footer className="sp-foot">
            <b>Ghi chú</b>
            <ul>
              <li>Dữ liệu lấy trực tiếp từ 3 tab Shopee_Orders, Shopee_Finance, Shopee_Ads{data.sheetUrl ? <> · <a href={data.sheetUrl} target="_blank" rel="noreferrer">Mở Google Sheet</a></> : null}.</li>
              <li>Quảng cáo Shopee được nhập theo tháng, không có số theo ngày nên không nằm trong bảng so sánh theo ngày.</li>
              <li>Tỉ lệ (CTR, CPC, ROI, AOV, tỉ lệ hủy…) được tính lại từ tổng của kỳ, không cộng tỉ lệ từng dòng.</li>
              {(data.notes || []).map((n: string) => <li key={n}>{n}</li>)}
            </ul>
          </footer>
        </div>
      )}
    </PageShell>
  );
}
