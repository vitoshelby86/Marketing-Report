'use client';
import { useMemo, useState } from 'react';
import { CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, DataTable, KpiGrid, PageShell, State, useFetch, useFilters } from './kit';
import { ChannelPicker, Notes, Sources, channelCol, col, isFxNote, kd, num, pairRatio, rate, ratio, short, sumK, sumPrev, times, totalRow, usePicked, vnd } from './Channels';
import { dec, int, pct } from './format';
import { channelColor } from '@/lib/metrics';

const NA = '—';
const DONUT_FALLBACK = ['#2563eb', '#ea580c', '#0f172a', '#dc2626', '#7c3aed', '#94a3b8'];

function Seg({ value, onChange, options, label }: { value: string; onChange: (v: any) => void; options: [string, string][]; label: string }) {
  return (
    <div className="pd-seg" role="tablist" aria-label={label}>
      {options.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={value === k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{l}</button>)}
    </div>
  );
}

type Slice = { name: string; value: number; color: string; text: string };
function ShareDonut({ data, center, sub }: { data: Slice[]; center: string; sub: string }) {
  const total = data.reduce((a, d) => a + d.value, 0);
  if (!(total > 0)) return <p className="ov-empty">Chưa có số liệu trong kỳ.</p>;
  return (
    <div className="pd-donut">
      <div className="ov-donut-chart">
        <ResponsiveContainer width="100%" height={150}>
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={44} outerRadius={68} paddingAngle={1} stroke="none" isAnimationActive={false}>
              {data.map((d) => <Cell key={d.name} fill={d.color} />)}
            </Pie>
            <Tooltip formatter={(_v: any, _n: any, p: any) => p?.payload?.text} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
          </PieChart>
        </ResponsiveContainer>
        <div className="ov-donut-center"><b>{center}</b><span>{sub}</span></div>
      </div>
      <ul className="ov-legend">
        {data.map((d) => (
          <li key={d.name}><i style={{ background: d.color }} /><div><span title={d.name}>{d.name.length > 26 ? d.name.slice(0, 25) + '…' : d.name}</span><b>{d.text}</b></div></li>
        ))}
      </ul>
    </div>
  );
}

function Spark({ data, color }: { data?: number[]; color: string }) {
  if (!data || data.length < 2 || !data.some((v) => v)) return <span className="muted">{NA}</span>;
  const pts = data.map((v, i) => ({ i, v }));
  return (
    <div style={{ width: 84, height: 26 }}>
      <ResponsiveContainer width="100%" height={26}>
        <LineChart data={pts} margin={{ top: 3, bottom: 3, left: 0, right: 0 }}>
          <Line type="monotone" dataKey="v" stroke={color} strokeWidth={1.6} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

const TREND_TABS: [string, string][] = [['revenue', 'Doanh thu'], ['conv', 'Đơn / chuyển đổi'], ['spend', 'Chi phí'], ['aov', 'AOV'], ['roi', 'ROI']];

export function PaidOverviewPage() {
  const f = useFilters();
  const all = f.range === 'all';
  const { data, loading, error } = useFetch<any>(`/api/report/paid?from=${all ? '' : f.from}&to=${all ? '' : f.to}&cmp=${f.cmp || 'prev'}`);
  const p = usePicked(data);
  const [tab, setTab] = useState('revenue');
  const [d1, setD1] = useState<'channel' | 'campaign'>('channel');
  const [d2, setD2] = useState<'revenue' | 'orders'>('revenue');
  const [d3, setD3] = useState<'acos' | 'roi'>('acos');
  const [topBy, setTopBy] = useState<'revenue' | 'spend' | 'roi'>('revenue');

  // Mục tiêu tháng: chỉ khi kỳ là đúng một tháng bắt đầu từ ngày 1
  const month = !all && f.from.slice(8) === '01' && f.from.slice(0, 7) === f.to.slice(0, 7) ? f.from.slice(0, 7) : '';
  const { data: tg } = useFetch<any>(month ? `/api/report/targets?month=${month}` : null);

  const rowsAll: any[] = data?.paid || [];
  const rows = p.keep(rowsAll);
  const hp = !!data?.prevRange;
  const chans: string[] = rows.map((r) => r.channel);

  // ---- Tổng theo kênh đang chọn ----
  const sp = sumK(rows, 'spend'), rv = sumK(rows, 'revenue'), cv = sumK(rows, 'conversions');
  const psp = sumPrev(rows, 'spend', hp), prv = sumPrev(rows, 'revenue', hp), pcv = sumPrev(rows, 'conversions', hp);
  const camps = chans.reduce((a, c) => a + (data?.campaignCount?.[c] || 0), 0);
  const pcamps = hp ? chans.reduce((a, c) => a + (data?.prevCampaignCount?.[c] || 0), 0) : null;
  const imp = sumK(rows, 'impressions'), clk = sumK(rows, 'clicks');
  const pimp = sumPrev(rows, 'impressions', hp), pclk = sumPrev(rows, 'clicks', hp);

  // ---- Mục tiêu ngân sách ----
  const tItems: { channel: string; budget: number | null; revenueTarget: number | null }[] = tg?.found ? tg.items || [] : [];
  const budgetOf = (ch: string) => tItems.find((x) => x.channel === ch)?.budget || null;
  const allSelected = rows.length === rowsAll.length;
  const goalBudget = allSelected && budgetOf('Tất cả') ? budgetOf('Tất cả') : chans.reduce((a, c) => a + (budgetOf(c) || 0), 0) || null;
  const [yy, mm] = month ? month.split('-').map(Number) : [0, 0];
  const dim = month ? new Date(Date.UTC(yy, mm, 0)).getUTCDate() : 0;
  const dayNow = month ? Number(f.to.slice(8)) : 0;
  const daysLeft = dim - dayNow;
  const live = f.range === 'month';

  const kpiItems = [
    kd('Chi phí quảng cáo', '₫', sp, vnd, psp, {
      hero: true,
      note: goalBudget ? (
        <span className="pd-goal">Mục tiêu ngân sách: {vnd(goalBudget)}<span className="pd-track"><i className={sp > goalBudget ? 'over' : ''} style={{ width: `${Math.min((sp / goalBudget) * 100, 100)}%` }} /></span>{pct((sp / goalBudget) * 100, 0)}</span>
      ) : undefined,
    }),
    kd('Doanh thu từ quảng cáo', '₫', rv, vnd, prv),
    kd('ROI', '×', ratio(rv, sp), times, ratio(prv, psp), { note: 'Doanh thu / chi phí' }),
    kd('Chuyển đổi / đơn', '#', cv, num, pcv),
    kd('Chi phí / chuyển đổi', '₫', ratio(sp, cv), vnd, ratio(psp, pcv)),
    kd('Chi phí / doanh thu', '%', ratio(sp * 100, rv), rate, ratio(psp != null ? psp * 100 : null, prv)),
    kd('Số chiến dịch', '#', camps, num, pcamps, { note: 'Chiến dịch có chi tiêu trong kỳ' }),
    kd('AOV (doanh thu / chuyển đổi)', '₫', ratio(rv, cv), vnd, ratio(prv, pcv)),
  ];
  const kpiExtra = [
    kd('Lượt hiển thị', '◔', imp || null, num, pimp || null),
    kd('Lượt nhấp', '#', clk || null, num, pclk || null),
    kd('CTR', '%', pairRatio(rows, 'clicks', 'impressions', 100), rate, hp ? pairRatio(rows.map((r) => r.prev).filter(Boolean), 'clicks', 'impressions', 100) : null),
    kd('CPC', '₫', pairRatio(rows, 'spend', 'clicks'), vnd, hp ? pairRatio(rows.map((r) => r.prev).filter(Boolean), 'spend', 'clicks') : null),
  ];

  // ---- Biểu đồ theo ngày: cộng các kênh đang chọn ----
  const chart = useMemo(() => {
    if (!data?.days?.length) return [];
    const S = data.series || {};
    return (data.days as string[]).map((d, i) => {
      const sum = (k: string) => chans.reduce((a, c) => a + (S[c]?.[k]?.[i] || 0), 0);
      const val = (s: number, r: number, c: number) => (tab === 'revenue' ? r : tab === 'conv' ? c : tab === 'spend' ? s : tab === 'aov' ? (c ? r / c : 0) : s ? r / s : 0);
      const o: Record<string, any> = { label: d.slice(8, 10) + '/' + d.slice(5, 7), v: val(sum('spend'), sum('revenue'), sum('conv')) };
      if (data.hasPrevDaily) o.pv = val(sum('pspend'), sum('prevenue'), sum('pconv'));
      if (tab === 'spend' && goalBudget && dim) o.target = goalBudget / dim;
      return o;
    });
  }, [data, chans.join('|'), tab, goalBudget, dim]); // eslint-disable-line react-hooks/exhaustive-deps
  const tabFmt = (v: number) => (tab === 'conv' ? int(v) : tab === 'roi' ? dec(v, 2) : `${int(v)}₫`);

  // ---- Tỉ trọng ----
  const colorOf = (n: string, i: number) => channelColor(n, DONUT_FALLBACK[i % DONUT_FALLBACK.length]);
  const slices1: Slice[] = useMemo(() => {
    if (d1 === 'channel') {
      const list = rows.filter((r) => r.spend > 0);
      const t = list.reduce((a, r) => a + r.spend, 0);
      return list.map((r, i) => ({ name: r.channel, value: r.spend, color: colorOf(r.channel, i), text: `${short(r.spend)} (${pct((r.spend / t) * 100, 0)})` }));
    }
    const list = chans.flatMap((c) => (data?.campaigns?.[c] || []).map((x: any) => ({ ...x, ch: c }))).filter((x: any) => x.spend > 0).sort((a: any, b: any) => b.spend - a.spend);
    const top = list.slice(0, 5);
    const rest = list.slice(5).reduce((a: number, x: any) => a + x.spend, 0);
    const t = list.reduce((a: number, x: any) => a + x.spend, 0);
    const out: Slice[] = top.map((x: any, i: number) => ({ name: x.name, value: x.spend, color: DONUT_FALLBACK[i % 5], text: `${short(x.spend)} (${pct((x.spend / t) * 100, 0)})` }));
    if (rest > 0) out.push({ name: 'Chiến dịch khác', value: rest, color: '#94a3b8', text: `${short(rest)} (${pct((rest / t) * 100, 0)})` });
    return out;
  }, [rows, d1, data]); // eslint-disable-line react-hooks/exhaustive-deps
  const key2 = d2 === 'revenue' ? 'revenue' : 'conversions';
  const t2 = rows.reduce((a, r) => a + (r[key2] || 0), 0);
  const slices2: Slice[] = rows.filter((r) => r[key2] > 0).map((r, i) => ({ name: r.channel, value: r[key2], color: colorOf(r.channel, i), text: `${d2 === 'revenue' ? short(r[key2]) : int(r[key2])} (${pct((r[key2] / t2) * 100, 0)})` }));
  const slices3: Slice[] = rows.filter((r) => r.spend > 0 && r.revenue > 0).map((r, i) => {
    const v = d3 === 'acos' ? (r.spend / r.revenue) * 100 : r.revenue / r.spend;
    return { name: r.channel, value: v, color: colorOf(r.channel, i), text: d3 === 'acos' ? pct(v, 1) : `${dec(v, 2)}×` };
  });

  // ---- Top 5 chiến dịch ----
  const topList = useMemo(() => {
    const list = chans.flatMap((c) => (data?.campaigns?.[c] || []).map((x: any) => ({ ...x, ch: c, roi: x.spend ? x.revenue / x.spend : 0 })));
    return list.filter((x: any) => (topBy === 'roi' ? x.spend > 0 : x[topBy] > 0)).sort((a: any, b: any) => b[topBy] - a[topBy]).slice(0, 5);
  }, [data, chans.join('|'), topBy]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Hiệu suất theo kênh ----
  const tableRows = rows.map((r) => {
    const enrich = (x: any, camp: number) => ({ ...x, campaigns: camp, aov: ratio(x.revenue, x.conversions), acos: x.revenue ? (x.spend / x.revenue) * 100 : null, budgetPct: null });
    const budget = budgetOf(r.channel);
    const base = enrich(r, data?.campaignCount?.[r.channel] || 0);
    return { ...base, budgetPct: budget ? (r.spend / budget) * 100 : null, trend: data?.series?.[r.channel]?.revenue, prev: r.prev ? enrich(r.prev, data?.prevCampaignCount?.[r.channel] || 0) : null };
  });
  const tableTotal = totalRow(
    tableRows,
    ['spend', 'impressions', 'clicks', 'conversions', 'revenue', 'campaigns'],
    (l) => ({ ctr: pairRatio(l, 'clicks', 'impressions', 100), cpc: pairRatio(l, 'spend', 'clicks'), cpm: pairRatio(l, 'spend', 'impressions', 1000), cpa: pairRatio(l, 'spend', 'conversions'), roas: pairRatio(l, 'revenue', 'spend'), aov: pairRatio(l, 'revenue', 'conversions'), acos: pairRatio(l, 'spend', 'revenue', 100) }),
    hp,
  );

  const exportCsv = () => {
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const head = ['Kênh', 'Chi phí', 'Hiển thị', 'Lượt nhấp', 'CTR %', 'CPC', 'CPM', 'Chuyển đổi / đơn', 'Chi phí / chuyển đổi', 'Doanh thu', 'ROI', 'Số chiến dịch', 'AOV', 'Chi phí / doanh thu %'];
    const lines = [head, ...tableRows.map((r) => [r.channel, r.spend, r.impressions, r.clicks, r.ctr, r.cpc, r.cpm, r.conversions, r.cpa, r.revenue, r.roas, r.campaigns, r.aov, r.acos])];
    const blob = new Blob(['﻿' + lines.map((l) => l.map(esc).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `paid-media-${all ? 'tat-ca' : `${f.from}_${f.to}`}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  // ---- Nhận định từ số liệu (quy tắc, không phải AI) ----
  const insight = useMemo(() => {
    const problems: string[] = [], chances: string[] = [], actions: string[] = [];
    const spending = rows.filter((r) => r.spend > 0);
    const overall = ratio(rv, sp);
    for (const r of spending) {
      if (r.revenue === 0) problems.push(`${r.channel} chi ${short(r.spend)} nhưng chưa ghi nhận doanh thu.`);
      else if (r.roas != null && r.roas < 1) problems.push(`${r.channel} có ROI ${dec(r.roas, 2)}: chi nhiều hơn thu.`);
      else if (overall != null && r.roas != null && r.spend / sp >= 0.3 && r.roas < overall) problems.push(`${r.channel} chiếm ${pct((r.spend / sp) * 100, 0)} chi phí nhưng ROI ${dec(r.roas, 2)} thấp hơn mức chung ${dec(overall, 2)}.`);
      if (hp && r.prev && r.prev.spend > 0 && r.spend > r.prev.spend * 1.1 && r.revenue < r.prev.revenue) problems.push(`${r.channel} tăng chi phí nhưng doanh thu giảm so với kỳ so sánh.`);
    }
    const ranked = spending.filter((r) => r.roas != null && r.revenue > 0).sort((a, b) => b.roas - a.roas);
    if (ranked[0]) chances.push(`${ranked[0].channel} có ROI cao nhất (${dec(ranked[0].roas, 2)}), chiếm ${pct((ranked[0].spend / sp) * 100, 0)} chi phí.`);
    if (hp) for (const r of spending) if (r.prev && r.prev.conversions > 0 && r.conversions > r.prev.conversions * 1.1) chances.push(`${r.channel} tăng chuyển đổi so với kỳ so sánh (${int(r.prev.conversions)} → ${int(r.conversions)}).`);
    if (ranked.length > 1 && ranked[0].roas > ranked[ranked.length - 1].roas) actions.push(`Cân nhắc dồn thêm ngân sách từ ${ranked[ranked.length - 1].channel} (ROI ${dec(ranked[ranked.length - 1].roas, 2)}) sang ${ranked[0].channel}, rồi theo dõi ROI.`);
    const worstCamp = chans.flatMap((c) => (data?.campaigns?.[c] || []).map((x: any) => ({ ...x, ch: c }))).filter((x: any) => x.spend > 0).sort((a: any, b: any) => a.revenue / a.spend - b.revenue / b.spend)[0];
    if (worstCamp) actions.push(`Xem lại chiến dịch "${worstCamp.name}" (${worstCamp.ch}): chi ${short(worstCamp.spend)}, doanh thu ${short(worstCamp.revenue)}.`);
    if (goalBudget && live && daysLeft > 0 && sp > 0) {
      const proj = (sp / dayNow) * dim;
      if (proj > goalBudget) actions.push(`Với tốc độ chi hiện tại, ngân sách tháng dự kiến ${short(proj)}, vượt mục tiêu ${short(goalBudget)}.`);
    }
    return { problems: problems.slice(0, 4), chances: chances.slice(0, 4), actions: actions.slice(0, 4) };
  }, [rows, rv, sp, hp, data, goalBudget, live, daysLeft, dayNow, dim, chans.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  const noteList: string[] = [...(data?.notes || [])];
  if (chans.includes('Shopee')) noteList.push('Quảng cáo Shopee được nhập theo tháng (ngày đầu kỳ), nên biểu đồ theo ngày dồn số Shopee vào ngày đầu của tháng.');

  return (
    <PageShell crumbs={['Paid Media', 'Tổng quan']} title="Tổng quan Paid Media" f={f}>
      <State loading={loading} error={error} />
      {data && (
        <div className="pd">
          <ChannelPicker p={p} />
          {!rows.length && <div className="state warn">Chọn ít nhất một kênh để so sánh.</div>}
          {rows.length > 0 && (
            <>
              <KpiGrid customKey="ov_paid" items={kpiItems} extra={kpiExtra} />

              <div className="pd-row a">
                <Card title="Xu hướng quảng cáo theo ngày" sub={data.hasPrevDaily ? 'Nét đứt đỏ: kỳ so sánh' : undefined} right={<Seg value={tab} onChange={setTab} options={TREND_TABS as any} label="Chỉ số biểu đồ" />} className="ov-card">
                  {chart.length > 1 ? (
                    <ResponsiveContainer width="100%" height={250}>
                      <LineChart data={chart} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                        <CartesianGrid stroke="#eef0f4" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={24} />
                        <YAxis tickFormatter={(v) => (tab === 'conv' || tab === 'roi' ? String(Math.round(v * 10) / 10) : short(v))} tick={{ fontSize: 11 }} width={54} axisLine={false} tickLine={false} />
                        <Tooltip formatter={(v: any) => tabFmt(Number(v))} labelFormatter={(l) => `Ngày ${l}`} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                        <Legend wrapperStyle={{ fontSize: 12 }} iconType="plainline" />
                        <Line type="monotone" dataKey="v" name="Kỳ báo cáo" stroke="#15803d" strokeWidth={2} dot={false} isAnimationActive={false} />
                        {data.hasPrevDaily && <Line type="monotone" dataKey="pv" name="Kỳ so sánh" stroke="#e11d48" strokeWidth={1.8} strokeDasharray="5 4" dot={false} isAnimationActive={false} />}
                        {tab === 'spend' && goalBudget ? <Line type="monotone" dataKey="target" name="Ngân sách mục tiêu / ngày" stroke="#64748b" strokeWidth={1.6} strokeDasharray="2 4" dot={false} isAnimationActive={false} /> : null}
                      </LineChart>
                    </ResponsiveContainer>
                  ) : <p className="ov-empty">Chưa đủ số theo ngày trong kỳ.</p>}
                </Card>

                <Card title={month ? `Mục tiêu ngân sách tháng ${String(mm).padStart(2, '0')}/${yy}` : 'Mục tiêu ngân sách tháng'} className="ov-card">
                  {!month ? <p className="ov-empty">Chọn một tháng (từ ngày 1) để xem tiến độ so với mục tiêu.</p>
                    : !tg ? <p className="ov-empty">Đang đọc mục tiêu…</p>
                    : !tItems.some((x) => x.budget) ? <p className="ov-empty">Chưa có ngân sách tháng này. Thêm tab <b>Muc_tieu</b> (Tháng, Kênh, Mục tiêu doanh thu, Ngân sách quảng cáo) vào một Sheet kênh.</p>
                    : (
                      <>
                        <ul className="pd-goals">
                          {['Tất cả', ...rowsAll.map((r) => r.channel)].filter((c) => budgetOf(c)).map((c) => {
                            const used = c === 'Tất cả' ? sumK(rowsAll, 'spend') : rowsAll.find((r) => r.channel === c)?.spend || 0;
                            const b = budgetOf(c)!;
                            const pc = (used / b) * 100;
                            return (
                              <li key={c}>
                                <span>{c === 'Tất cả' ? 'Toàn bộ kênh' : c}</span>
                                <span className="pd-track"><i className={pc > 100 ? 'over' : ''} style={{ width: `${Math.min(pc, 100)}%`, background: c === 'Tất cả' ? undefined : channelColor(c, '#16a34a') }} /></span>
                                <b>{pct(pc, 1)}</b>
                                <small>{short(used)} / {short(b)}</small>
                              </li>
                            );
                          })}
                        </ul>
                        {live && dayNow > 0 && goalBudget ? (
                          <div className="pd-forecast"><span>Dự kiến chi hết tháng</span><b>{vnd((sp / dayNow) * dim)}</b><small>{(sp / dayNow) * dim > goalBudget ? 'Vượt' : 'Trong'} ngân sách {short(goalBudget)}</small></div>
                        ) : null}
                      </>
                    )}
                </Card>

                <Card title="Cần chi bao nhiêu hôm nay?" sub={month && live ? `Còn ${daysLeft} ngày trong tháng` : undefined} className="ov-card">
                  {month && live && goalBudget && daysLeft > 0 ? (
                    <>
                      <table className="pd-need">
                        <thead><tr><th>Chỉ tiêu</th><th>Đã dùng</th><th>Còn lại</th><th>Được chi/ngày</th><th>Được chi/tuần</th></tr></thead>
                        <tbody>
                          <tr>
                            <td><b>Ngân sách Ads</b></td>
                            <td>{short(sp)}</td>
                            <td className={goalBudget - sp < 0 ? 'neg' : ''}>{short(goalBudget - sp)}</td>
                            <td>{goalBudget > sp ? short((goalBudget - sp) / daysLeft) : NA}</td>
                            <td>{goalBudget > sp ? short(((goalBudget - sp) / daysLeft) * 7) : NA}</td>
                          </tr>
                        </tbody>
                      </table>
                      {(sp / dayNow) * dim > goalBudget
                        ? <div className="pd-alert">Tốc độ chi hiện tại chưa phù hợp với ngân sách: dự kiến {short((sp / dayNow) * dim)} so với mục tiêu {short(goalBudget)}.</div>
                        : <div className="pd-ok">Tốc độ chi hiện tại nằm trong ngân sách tháng.</div>}
                    </>
                  ) : <p className="ov-empty">{month && live ? 'Chưa có ngân sách tháng này hoặc đã hết tháng.' : 'Chỉ hiện khi xem "Tháng này" và có ngân sách trong tab Muc_tieu.'}</p>}
                </Card>
              </div>

              <div className="pd-row b">
                <Card title="Tỉ trọng chi phí Ads" right={<Seg value={d1} onChange={setD1} options={[['channel', 'Theo kênh'], ['campaign', 'Theo chiến dịch']]} label="Cách chia chi phí" />} className="ov-card">
                  <ShareDonut data={slices1} center={short(sp)} sub="Tổng chi phí" />
                </Card>
                <Card title="Tỉ trọng doanh thu theo kênh" right={<Seg value={d2} onChange={setD2} options={[['revenue', 'Theo doanh thu'], ['orders', 'Theo đơn']]} label="Cách chia doanh thu" />} className="ov-card">
                  <ShareDonut data={slices2} center={d2 === 'revenue' ? short(rv) : int(cv)} sub={d2 === 'revenue' ? 'Tổng doanh thu' : 'Tổng đơn'} />
                </Card>
                <Card title="Chi phí / doanh thu theo kênh" right={<Seg value={d3} onChange={setD3} options={[['acos', 'Theo %'], ['roi', 'Theo ROI']]} label="Cách xem hiệu quả" />} className="ov-card">
                  <ShareDonut data={slices3} center={d3 === 'acos' ? (rv ? pct((sp / rv) * 100, 1) : NA) : sp ? `${dec(rv / sp, 2)}×` : NA} sub="Chung" />
                </Card>
                <Card title="Top 5 chiến dịch" right={<Seg value={topBy} onChange={setTopBy} options={[['revenue', 'Doanh thu'], ['spend', 'Chi phí'], ['roi', 'ROI']]} label="Xếp theo" />} className="ov-card">
                  {topList.length ? (
                    <table className="pd-top">
                      <thead><tr><th>#</th><th>Chiến dịch</th><th>Chuyển đổi</th><th>Doanh thu</th><th>ROI</th></tr></thead>
                      <tbody>
                        {topList.map((x: any, i: number) => (
                          <tr key={x.ch + x.name}>
                            <td>{i + 1}</td>
                            <td><span className="ov-ch-dot" style={{ background: channelColor(x.ch, '#64748b'), width: 14, height: 14, borderRadius: 4, display: 'inline-block', marginRight: 6, verticalAlign: 'middle' }} /><span title={`${x.ch} · ${x.name}`}>{x.name.length > 30 ? x.name.slice(0, 29) + '…' : x.name}</span></td>
                            <td className="num">{int(x.conv)}</td>
                            <td className="num">{short(x.revenue)}</td>
                            <td className="num">{x.spend ? dec(x.revenue / x.spend, 2) : NA}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : <p className="ov-empty">Chưa có chiến dịch có số liệu trong kỳ.</p>}
                </Card>
              </div>

              <div className="pd-row c">
                <Card title="Hiệu suất theo kênh" sub="CTR, CPC, CPM, chi phí / chuyển đổi, AOV và ROI tính lại từ tổng của kỳ" right={<button type="button" className="ghost" onClick={exportCsv}>Xuất CSV</button>} className="ov-card">
                  <DataTable
                    first={channelCol}
                    rows={tableRows}
                    total={tableTotal}
                    cols={[
                      col('spend', 'Chi phí', vnd),
                      col('campaigns', 'Số chiến dịch', num),
                      col('conversions', 'Chuyển đổi / đơn', num, { best: 'max' }),
                      col('aov', 'AOV', vnd, { best: 'max' }),
                      col('revenue', 'Doanh thu', vnd, { best: 'max' }),
                      col('acos', 'Chi phí / doanh thu', rate, { best: 'min' }),
                      col('roas', 'ROI', times, { best: 'max' }),
                      { key: 'budgetPct', label: '% ngân sách', fmt: (v: number | null) => (v == null ? NA : pct(v, 0)) },
                      col('impressions', 'Hiển thị', num),
                      col('clicks', 'Lượt nhấp', num),
                      col('ctr', 'CTR', rate, { best: 'max' }),
                      col('cpc', 'CPC', vnd, { best: 'min' }),
                      col('cpm', 'CPM', vnd, { best: 'min' }),
                      col('cpa', 'Chi phí / chuyển đổi', vnd, { best: 'min' }),
                      { key: 'trend', label: 'Xu hướng doanh thu', fmt: (_v: any, r: any) => <Spark data={r.trend} color={channelColor(r.channel || '', '#16a34a')} /> },
                    ]}
                  />
                </Card>
                <Card title="Nhận định từ số liệu" sub="Tính tự động theo quy tắc từ số của kỳ, không phải kết luận cuối" className="ov-card">
                  <div className="pd-ins">
                    <div className="bad"><h4>Vấn đề chính</h4>{insight.problems.length ? <ul>{insight.problems.map((x) => <li key={x}>{x}</li>)}</ul> : <p>Chưa thấy vấn đề rõ ràng trong số liệu.</p>}</div>
                    <div className="good"><h4>Cơ hội</h4>{insight.chances.length ? <ul>{insight.chances.map((x) => <li key={x}>{x}</li>)}</ul> : <p>Chưa đủ số liệu để chỉ ra cơ hội.</p>}</div>
                    <div className="act"><h4>Gợi ý hành động</h4>{insight.actions.length ? <ul>{insight.actions.map((x) => <li key={x}>{x}</li>)}</ul> : <p>Chưa có gợi ý.</p>}</div>
                  </div>
                </Card>
              </div>
              <Notes list={noteList} keep={(n) => isFxNote(n) || n.startsWith('Quảng cáo Shopee')} />
              <Sources rows={rows} />
            </>
          )}
        </div>
      )}
    </PageShell>
  );
}
