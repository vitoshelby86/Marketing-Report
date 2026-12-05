'use client';
import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, DataTable, PageShell, State, useFetch, useFilters } from './kit';
import { ChannelPicker, Notes, OvKpi, Points, Sources, byPicked, channelCol, col, hasAny, isFxNote, num, organicPoints, pairRatio, rate, ratio, short, sumK, sumPrev, totalRow, usePicked, vnd } from './Channels';
import { dec, deltaPct, int, pct } from './format';
import { channelColor } from '@/lib/metrics';

const NA = '—';
const FALLBACK = ['#2563eb', '#ea580c', '#0f172a', '#dc2626', '#7c3aed'];

export function OrganicOverviewPage() {
  const f = useFilters();
  const all = f.range === 'all';
  const { data, loading, error } = useFetch<any>(`/api/report/channels?from=${all ? '' : f.from}&to=${all ? '' : f.to}&cmp=${f.cmp || 'prev'}&ch=all`);
  const p = usePicked(data);
  const [metric, setMetric] = useState<'revenue' | 'views'>('revenue');
  const rows: any[] = p.keep(data?.organic || []);
  const hp = !!data?.prevRange;

  const views = sumK(rows, 'views'), eng = sumK(rows, 'engagement'), rev = sumK(rows, 'revenue'), ord = sumK(rows, 'orders'), fol = sumK(rows, 'followers');
  const pv = sumPrev(rows, 'views', hp), pe = sumPrev(rows, 'engagement', hp), pr = sumPrev(rows, 'revenue', hp), po = sumPrev(rows, 'orders', hp), pf = sumPrev(rows, 'followers', hp);
  const er = ratio(eng * 100, views), per = pe != null && pv ? (pe / pv) * 100 : null;
  const rpk = ratio(rev * 1000, views), prpk = pr != null && pv ? (pr / pv) * 1000 : null;

  // Chuỗi theo ngày (hoặc theo tháng khi kỳ dài) của các kênh đang chọn
  const series = useMemo(() => {
    if (!data?.daily?.length) return [] as any[];
    const d = byPicked(data.daily, ['Doanh thu organic', 'Lượt xem organic'], p.sel);
    const monthly = d.length > 62;
    const acc = new Map<string, any>();
    for (const r of d) {
      const key = monthly ? String(r.date).slice(0, 7) : String(r.date);
      const label = monthly ? `T${Number(key.slice(5))}/${key.slice(2, 4)}` : key.slice(8, 10) + '/' + key.slice(5, 7);
      const o = acc.get(key) || { date: key, label, revenue: 0, views: 0 };
      o.revenue += r['Doanh thu organic'] || 0;
      o.views += r['Lượt xem organic'] || 0;
      acc.set(key, o);
    }
    return Array.from(acc.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [data, p.sel.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const hasSeries = series.some((s) => s.revenue || s.views);

  const color = (n: string, i: number) => channelColor(n, FALLBACK[i % FALLBACK.length]);
  const revRows = rows.filter((r) => r.revenue > 0);
  const revTotal = revRows.reduce((a, r) => a + r.revenue, 0);
  const topRows = [...rows].sort((a, b) => (b.revenue || 0) - (a.revenue || 0));
  const maxRev = Math.max(1, ...topRows.map((r) => r.revenue || 0));
  const growth = (r: any) => (r.prev ? deltaPct(r.revenue || 0, r.prev.revenue || 0) : null);

  const bars = rows.map((r) => ({ channel: r.channel, views: r.views || 0, engagement: r.engagement || 0 }));

  const notes = (data?.notes || []).filter((n: string) => !isFxNote(n));
  const extra: string[] = [];
  if (rev > 0 && ord > 0) extra.push(`Giá trị trung bình mỗi đơn Organic: ${int(rev / ord)}₫.`);
  if (rpk != null && prpk != null && rpk !== prpk) extra.push(`Doanh thu trên 1.000 lượt xem ${rpk > prpk ? 'tăng' : 'giảm'} từ ${int(prpk)}₫ lên ${int(rpk)}₫.`);

  return (
    <PageShell crumbs={['Organic', 'Tổng quan']} title="Tổng quan Organic" f={f}>
      <State loading={loading} error={error} />
      {data && (
        <div className="ov op">
          <ChannelPicker p={p} />
          {!rows.length && <div className="state warn">Chọn ít nhất một kênh để so sánh.</div>}
          {rows.length > 0 && (
            <>
              <div className="ov-kpis op-kpis">
                <OvKpi tone="rose" icon="◔" label="Lượt xem" value={num(views || null)} cur={views || null} prev={pv} spark={hasSeries ? series : null} sk={'views' as any} />
                <OvKpi tone="purple" icon="♥" label="Tương tác" value={num(eng || null)} cur={eng || null} prev={pe} spark={null} sk={'views' as any} />
                <OvKpi tone="teal" icon="%" label="Tỉ lệ tương tác" value={rate(er)} cur={er} prev={per} spark={null} sk={'views' as any} />
                <OvKpi tone="green" icon="☺" label="Theo dõi mới" value={num(fol || null)} cur={fol || null} prev={pf} spark={null} sk={'views' as any} />
                <OvKpi tone="orange" icon="#" label="Đơn Organic" value={num(ord || null)} cur={ord || null} prev={po} spark={null} sk={'views' as any} />
                <OvKpi tone="blue" icon="₫" label="Doanh thu Organic" value={vnd(rev || null)} cur={rev || null} prev={pr} spark={hasSeries ? series : null} sk={'revenue' as any} />
                <OvKpi tone="blue" icon="↗" label="Doanh thu / 1.000 lượt xem" value={vnd(rpk)} cur={rpk} prev={prpk} spark={null} sk={'views' as any} />
              </div>

              <div className="op-row a">
                <Card
                  title="Xu hướng hiệu quả Organic"
                  className="ov-card"
                  right={
                    <div className="pd-seg" role="tablist" aria-label="Chỉ số biểu đồ">
                      {([['revenue', 'Doanh thu'], ['views', 'Lượt xem']] as const).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={metric === k} className={metric === k ? 'on' : ''} onClick={() => setMetric(k)}>{l}</button>)}
                    </div>
                  }
                >
                  {hasSeries ? (
                    <ResponsiveContainer width="100%" height={260}>
                      <ComposedChart data={series} margin={{ top: 14, right: 8, left: 0, bottom: 0 }}>
                        <CartesianGrid stroke="#eef0f4" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={20} />
                        <YAxis yAxisId="l" tickFormatter={(v) => short(v)} tick={{ fontSize: 11 }} width={54} axisLine={false} tickLine={false} />
                        <YAxis yAxisId="r" orientation="right" tickFormatter={(v) => short(v)} tick={{ fontSize: 11 }} width={54} axisLine={false} tickLine={false} />
                        <Tooltip formatter={(v: any, n: any) => (n === 'Doanh thu' ? `${int(Number(v))}₫` : int(Number(v)))} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                        <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
                        {metric === 'revenue' ? (
                          <>
                            <Bar yAxisId="l" dataKey="revenue" name="Doanh thu" fill="#2563eb" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                            <Line yAxisId="r" type="monotone" dataKey="views" name="Lượt xem" stroke="#7c3aed" strokeWidth={2} dot={{ r: 2.5 }} isAnimationActive={false} />
                          </>
                        ) : (
                          <>
                            <Bar yAxisId="l" dataKey="views" name="Lượt xem" fill="#e11d48" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                            <Line yAxisId="r" type="monotone" dataKey="revenue" name="Doanh thu" stroke="#2563eb" strokeWidth={2} dot={{ r: 2.5 }} isAnimationActive={false} />
                          </>
                        )}
                      </ComposedChart>
                    </ResponsiveContainer>
                  ) : <p className="ov-empty">Chưa có số theo ngày trong kỳ (video TikTok chỉ có số cộng dồn).</p>}
                </Card>

                <Card title="Cơ cấu doanh thu Organic" className="ov-card">
                  {revTotal > 0 ? (
                    <div className="pd-donut">
                      <div className="ov-donut-chart">
                        <ResponsiveContainer width="100%" height={170}>
                          <PieChart>
                            <Pie data={revRows} dataKey="revenue" nameKey="channel" innerRadius={52} outerRadius={80} paddingAngle={1} stroke="none" isAnimationActive={false}>
                              {revRows.map((r, i) => <Cell key={r.channel} fill={color(r.channel, i)} />)}
                            </Pie>
                            <Tooltip formatter={(v: any) => `${int(Number(v))}₫`} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="ov-donut-center"><b>{short(revTotal)}</b><span>Tổng doanh thu</span></div>
                      </div>
                      <ul className="ov-legend">
                        {revRows.map((r, i) => <li key={r.channel}><i style={{ background: color(r.channel, i) }} /><div><span>{r.channel}</span><b>{short(r.revenue)} ({pct((r.revenue / revTotal) * 100, 1)})</b></div></li>)}
                      </ul>
                    </div>
                  ) : <p className="ov-empty">Chưa có doanh thu Organic trong kỳ.</p>}
                </Card>

                <Card title="Hiệu quả theo kênh" sub="Doanh thu Organic và tăng giảm so với kỳ trước" className="ov-card">
                  <ul className="op-ch">
                    {topRows.map((r, i) => {
                      const g = growth(r);
                      return (
                        <li key={r.channel}>
                          <div><b>{r.channel}</b><span>{r.revenue ? short(r.revenue) : NA}</span>{g != null && <em className={g >= 0 ? 'up' : 'down'}>{g >= 0 ? '▲' : '▼'} {pct(Math.abs(g), 1)}</em>}</div>
                          <span className="pd-track"><i style={{ width: `${((r.revenue || 0) / maxRev) * 100}%`, background: color(r.channel, i) }} /></span>
                        </li>
                      );
                    })}
                  </ul>
                </Card>
              </div>

              <div className="op-row b">
                <Card title="Chi tiết theo kênh" sub='Ô "—" là kênh không có cột đó trong Sheet' className="ov-card">
                  <DataTable
                    first={channelCol}
                    rows={rows}
                    total={totalRow(rows, ['views', 'engagement', 'followers', 'orders', 'revenue'], (l) => ({ engagementRate: pairRatio(l, 'engagement', 'views', 100), revenuePer1kViews: pairRatio(l, 'revenue', 'views', 1000) }), hp)}
                    cols={[
                      col('views', 'Lượt xem', num, { best: 'max' }),
                      col('engagement', 'Tương tác', num, { best: 'max' }),
                      col('engagementRate', 'Tỉ lệ tương tác', rate, { best: 'max' }),
                      col('followers', 'Theo dõi mới', num, { best: 'max' }),
                      col('orders', 'Đơn', num, { best: 'max' }),
                      col('revenue', 'Doanh thu', vnd, { best: 'max' }),
                      col('revenuePer1kViews', 'Doanh thu / 1.000 lượt xem', vnd, { best: 'max' }),
                    ]}
                  />
                </Card>
                <Card title="Lượt xem và tương tác theo kênh" className="ov-card">
                  {hasAny(rows, ['views']) ? (
                    <ResponsiveContainer width="100%" height={240}>
                      <BarChart data={bars} margin={{ top: 14, right: 6, left: 0, bottom: 0 }}>
                        <CartesianGrid stroke="#eef0f4" vertical={false} />
                        <XAxis dataKey="channel" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
                        <YAxis tickFormatter={(v) => short(v)} tick={{ fontSize: 11 }} width={52} axisLine={false} tickLine={false} />
                        <Tooltip formatter={(v: any) => int(Number(v))} contentStyle={{ borderRadius: 8, fontSize: 12 }} cursor={{ fill: 'rgba(100,116,139,.08)' }} />
                        <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
                        <Bar dataKey="views" name="Lượt xem" fill="#e11d48" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                        <Bar dataKey="engagement" name="Tương tác" fill="#7c3aed" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : <p className="ov-empty">Chưa có lượt xem trong kỳ.</p>}
                </Card>
                <Card title="Insights và nhận định" sub="Tính tự động theo quy tắc từ số của kỳ" className="ov-card">
                  <Points list={[...organicPoints(rows, hp), ...extra]} />
                </Card>
              </div>

              <Notes list={notes} />
              <Sources rows={rows} />
            </>
          )}
        </div>
      )}
    </PageShell>
  );
}
