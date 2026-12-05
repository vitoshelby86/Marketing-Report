'use client';
import { useMemo, useState } from 'react';
import { CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, DataTable, PageShell, State, useFetch, useFilters } from './kit';
import { OvKpi, short } from './Channels';
import { fmtMetric } from './TikTokShop';
import { deltaPct, int, pct } from './format';
import { deltaClass, lowerBetter } from '@/lib/metrics';
export { lowerBetter };

type Fmt = 'vnd' | 'int' | 'pct' | 'dec' | 'sec' | 'hours';
type Metric = { label: string; value: number; prev?: number | null; fmt: Fmt; note?: string };

function Delta({ m }: { m: Metric }) {
  const d = m.prev == null ? null : deltaPct(m.value, m.prev);
  if (d == null) return <span className="muted">—</span>;
  return <small className={'delta ' + deltaClass(m.label, d)}>{d > 0 ? '↑' : d < 0 ? '↓' : ''} {pct(Math.abs(d))}</small>;
}

const ICON: Record<Fmt, string> = { vnd: '₫', int: '#', pct: '%', dec: '×', sec: '◔', hours: '◔' };
const TONES = ['green', 'blue', 'orange', 'purple', 'rose', 'teal'];
const PALETTE = ['#15803d', '#2563eb', '#ea580c', '#7c3aed', '#e11d48', '#94a3b8'];

export type SheetSource =
  | 'fb_ads' | 'fb_insights' | 'fb_orders'
  | 'yt_ads' | 'yt_insights' | 'yt_orders'
  | 'sp_ads' | 'sp_orders' | 'sp_live' | 'sp_finance';

/**
 * Bố cục chung của mọi trang báo cáo từ một tab Sheet (cùng khung với trang tổng quan):
 * thẻ KPI → xu hướng + cơ cấu → nhóm chỉ số → bảng theo chiều → nhận định → ghi chú chân trang.
 */
export function SheetReportPage({ src, crumbs, title }: { src: SheetSource; crumbs: string[]; title: string }) {
  const f = useFilters();
  const all = f.range === 'all';
  const { data, loading, error } = useFetch<any>(`/api/report/sheet?src=${src}&from=${all ? '' : f.from}&to=${all ? '' : f.to}&cmp=${f.cmp || 'prev'}`);
  const meta = data?.meta;
  const cols = (data?.tableCols || []) as { key: string; label: string; fmt: Fmt }[];
  const tcols = cols.map((c) => ({ key: c.key, label: c.label, fmt: (v: number) => fmtMetric(v || 0, c.fmt) }));
  const [metricKey, setMetricKey] = useState('');
  const [dimIdx, setDimIdx] = useState(0);

  const mkey = cols.find((c) => c.key === metricKey)?.key || cols[0]?.key || '';
  const mcol = cols.find((c) => c.key === mkey);
  const groupItems: Metric[] = ((data?.groups || []) as { items: Metric[] }[]).flatMap((g) => g.items);
  const kpiList: Metric[] = useMemo(() => {
    const seen = new Set<string>();
    return [...((data?.kpis || []) as Metric[]), ...groupItems].filter((m) => (seen.has(m.label) ? false : (seen.add(m.label), true))).slice(0, 8);
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const sparkKey = (label: string) => cols.find((c) => c.label === label)?.key;
  const hasDaily = (data?.daily?.length || 0) > 1;
  const dims = (data?.dims || []) as { label: string; rows: any[] }[];
  const dim = dims[dimIdx] || dims[0];
  const shareCol = cols.find((c) => c.key === mkey && (c.fmt === 'vnd' || c.fmt === 'int')) || cols.find((c) => c.fmt === 'vnd' || c.fmt === 'int');

  const share = useMemo(() => {
    if (!dim || !shareCol) return [] as { name: string; value: number }[];
    const list = dim.rows.map((r) => ({ name: String(r.label), value: Number(r[shareCol.key]) || 0 })).filter((x) => x.value > 0).sort((a, b) => b.value - a.value);
    const top = list.slice(0, 5);
    const rest = list.slice(5).reduce((a, x) => a + x.value, 0);
    return rest > 0 ? [...top, { name: 'Khác', value: rest }] : top;
  }, [dim, shareCol?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const shareTotal = share.reduce((a, x) => a + x.value, 0);

  const insights = useMemo(() => {
    const out: string[] = [];
    const all2 = [...((data?.kpis || []) as Metric[]), ...groupItems].filter((m) => m.prev != null && m.prev !== 0 && m.value !== m.prev);
    const moves = all2.map((m) => ({ m, d: deltaPct(m.value, m.prev as number) as number })).filter((x) => Math.abs(x.d) >= 5);
    const up = [...moves].sort((a, b) => b.d - a.d)[0];
    const down = [...moves].sort((a, b) => a.d - b.d)[0];
    if (up && up.d > 0) out.push(`${up.m.label} tăng nhiều nhất so với kỳ trước: ${fmtMetric(up.m.prev as number, up.m.fmt)} → ${fmtMetric(up.m.value, up.m.fmt)} (${pct(up.d)}).`);
    if (down && down.d < 0) out.push(`${down.m.label} giảm nhiều nhất: ${fmtMetric(down.m.prev as number, down.m.fmt)} → ${fmtMetric(down.m.value, down.m.fmt)} (${pct(Math.abs(down.d))}).`);
    if (dim && shareCol && share.length) out.push(`${share[0].name} dẫn đầu theo ${dim.label.toLowerCase()}: ${fmtMetric(share[0].value, shareCol.fmt)} (${pct((share[0].value / shareTotal) * 100, 1)} tổng ${shareCol.label.toLowerCase()}).`);
    if (data?.lastDate) out.push(`Dữ liệu mới nhất trong kỳ: ${String(data.lastDate).split('-').reverse().join('/')}.`);
    return out;
  }, [data, dim, shareCol?.key, shareTotal]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <PageShell crumbs={crumbs} title={title} f={f}>
      <State loading={loading} error={error} />
      {meta?.error && <div className="state err">Không đọc được tab {meta.tab}: {meta.error}</div>}
      {data && !loading && !error && (
        <div className="ov mn-page">
          {data.warnings?.map((w: string) => <div key={w} className="state warn" style={{ marginBottom: 12 }}>{w}</div>)}

          <div className="ov-kpis op-kpis">
            {kpiList.map((m, i) => {
              const sk = sparkKey(m.label);
              return <OvKpi key={m.label} tone={TONES[i % TONES.length]} icon={ICON[m.fmt]} label={m.label} value={fmtMetric(m.value, m.fmt)} cur={m.value} prev={m.prev ?? null} spark={hasDaily && sk ? data.daily : null} sk={(sk || 'total') as any} lower={lowerBetter(m.label)} />;
            })}
          </div>

          <div className="op-row a">
            <Card
              title="Xu hướng theo ngày"
              className="ov-card"
              right={cols.length > 1 ? <select value={mkey} onChange={(e) => setMetricKey(e.target.value)} aria-label="Chọn chỉ số xu hướng">{cols.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select> : undefined}
            >
              {hasDaily && mcol ? (
                <ResponsiveContainer width="100%" height={250}>
                  <LineChart data={data.daily} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="#eef0f4" vertical={false} />
                    <XAxis dataKey="date" tickFormatter={(d) => String(d).slice(8, 10) + '/' + String(d).slice(5, 7)} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={24} />
                    <YAxis tickFormatter={(v) => (mcol.fmt === 'vnd' || mcol.fmt === 'int' ? short(v) : String(Math.round(v * 10) / 10))} tick={{ fontSize: 11 }} width={54} axisLine={false} tickLine={false} />
                    <Tooltip formatter={(v: any) => fmtMetric(Number(v), mcol.fmt)} labelFormatter={(l) => `Ngày ${String(l).split('-').reverse().join('/')}`} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                    <Line type="monotone" dataKey={mkey} name={mcol.label} stroke="#15803d" strokeWidth={2} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              ) : <p className="ov-empty">Cần ít nhất 2 ngày có số liệu để vẽ xu hướng.</p>}
            </Card>

            <Card
              title={dim ? `Cơ cấu theo ${dim.label.toLowerCase()}` : 'Cơ cấu'}
              sub={shareCol?.label}
              className="ov-card"
              right={dims.length > 1 ? <select value={dimIdx} onChange={(e) => setDimIdx(Number(e.target.value))} aria-label="Chọn chiều phân tích">{dims.map((d, i) => <option key={d.label} value={i}>{d.label}</option>)}</select> : undefined}
            >
              {shareTotal > 0 && shareCol ? (
                <div className="pd-donut">
                  <div className="ov-donut-chart">
                    <ResponsiveContainer width="100%" height={160}>
                      <PieChart>
                        <Pie data={share} dataKey="value" nameKey="name" innerRadius={48} outerRadius={74} paddingAngle={1} stroke="none" isAnimationActive={false}>
                          {share.map((d, i) => <Cell key={d.name} fill={PALETTE[i % PALETTE.length]} />)}
                        </Pie>
                        <Tooltip formatter={(v: any) => fmtMetric(Number(v), shareCol.fmt)} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="ov-donut-center"><b>{shareCol.fmt === 'vnd' ? short(shareTotal) : int(shareTotal)}</b><span>Tổng</span></div>
                  </div>
                  <ul className="ov-legend">
                    {share.map((d, i) => <li key={d.name}><i style={{ background: PALETTE[i % PALETTE.length] }} /><div><span title={d.name}>{d.name.length > 30 ? d.name.slice(0, 29) + '…' : d.name}</span><b>{shareCol.fmt === 'vnd' ? short(d.value) : int(d.value)} ({pct((d.value / shareTotal) * 100, 1)})</b></div></li>)}
                  </ul>
                </div>
              ) : <p className="ov-empty">Chưa có số theo chiều phân tích trong kỳ.</p>}
            </Card>
          </div>

          {data.groups?.length > 0 && (
            <div className="sp-gcards">
              {data.groups.map((g: { title: string; items: Metric[] }) => (
                <Card key={g.title} title={g.title} className="ov-card sp-gcard">
                  <ul className="sp-glist" style={{ ['--gt' as any]: '#15803d' }}>
                    {g.items.map((m) => (
                      <li key={m.label}>
                        <span title={m.note || undefined}>{m.label}</span>
                        <b>{fmtMetric(m.value, m.fmt)}</b>
                        <Delta m={m} />
                      </li>
                    ))}
                  </ul>
                </Card>
              ))}
            </div>
          )}

          <div className="op-row b2">
            <Card title="Insights và nhận định" sub="Tính tự động theo quy tắc từ số của kỳ" className="ov-card">
              {insights.length ? <ul className="mn-ins">{insights.map((x) => <li key={x}>{x}</li>)}</ul> : <p className="ov-empty">Chưa đủ số liệu để nhận định.</p>}
            </Card>
          </div>

          {dims.map((dm) => (
            <Card key={dm.label} title={`Theo ${dm.label.toLowerCase()}`} sub={`${dm.rows.length} giá trị`} className="ov-card">
              <DataTable search={dm.rows.length > 10} first={{ key: 'label', label: dm.label }} rows={dm.rows} cols={tcols} />
            </Card>
          ))}
          {data.daily?.length > 0 && (
            <details className="mn-more">
              <summary>Chi tiết theo ngày ({data.daily.length} ngày)</summary>
              <Card title="Chi tiết theo ngày" className="ov-card">
                <DataTable first={{ key: 'date', label: 'Ngày' }} rows={[...data.daily].reverse()} cols={tcols} />
              </Card>
            </details>
          )}

          <footer className="sp-foot">
            <b>Ghi chú</b>
            <ul>
              <li>Nguồn: tab <b>{meta.tab}</b> · <a href={meta.sheetUrl} target="_blank" rel="noreferrer">mở Google Sheet</a>.</li>
              <li>Tỉ lệ (CTR, CPC, ROI, AOV, tỉ lệ hủy…) được tính lại từ tổng của kỳ, không cộng tỉ lệ từng dòng.</li>
              {data.hiddenZero?.length > 0 && <li>Ẩn {data.hiddenZero.length} chỉ số bằng 0 trong kỳ: {data.hiddenZero.join(', ')}.</li>}
            </ul>
          </footer>
        </div>
      )}
    </PageShell>
  );
}
