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
  const [cum, setCum] = useState(true);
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
  const revOf = (ch: string) => tItems.find((x) => x.channel === ch)?.revenueTarget || null;
  const goalRev = allSelected && revOf('Tất cả') ? revOf('Tất cả') : chans.reduce((a, c) => a + (revOf(c) || 0), 0) || null;
  const projRev = dayNow > 0 ? (rv / dayNow) * dim : 0;
  const projSp = dayNow > 0 ? (sp / dayNow) * dim : 0;
  const goalNote = (v: number, goal: number | null, lowerBetter = false) =>
    goal ? (
      <span className="pd-goal">Mục tiêu: {vnd(goal)}<span className="pd-track"><i className={lowerBetter && v > goal ? 'over' : ''} style={{ width: `${Math.min((v / goal) * 100, 100)}%` }} /></span>{pct((v / goal) * 100, 0)}</span>
    ) : undefined;
  const headline =
    goalRev && month
      ? `Doanh thu đang đạt ${pct((rv / goalRev) * 100, 1)} mục tiêu tháng.${live && dayNow > 0 ? ` Nếu giữ tốc độ hiện tại, dự báo cuối tháng đạt ${short(projRev)} (${pct((projRev / goalRev) * 100, 0)} mục tiêu).` : ''}`
      : `Trong kỳ chi ${short(sp)}, doanh thu ${short(rv)}${sp ? `, ROI ${dec(rv / sp, 2)}` : ''}.`;
  const goalRow = (name: string, used: number, goal: number, color: string, lower = false) => {
    const pc = (used / goal) * 100;
    return (
      <li key={name}>
        <span>{name}</span>
        <span className="pd-track"><i className={lower && pc > 100 ? 'over' : ''} style={{ width: `${Math.min(pc, 100)}%`, background: lower && pc > 100 ? undefined : color }} /></span>
        <b>{pct(pc, 1)}</b>
        <small>{short(used)} / {short(goal)}</small>
      </li>
    );
  };
  const needRow = (name: string, used: number, goal: number | null, budget = false) => {
    if (!goal) return null;
    const remain = goal - used;
    return (
      <tr key={name}>
        <td><b>{name}</b></td>
        <td>{short(used)}</td>
        <td className={remain < 0 ? 'neg' : ''}>{short(remain)}</td>
        <td>{remain > 0 ? short(remain / daysLeft) : budget ? NA : '✓'}</td>
        <td>{remain > 0 ? short((remain / daysLeft) * 7) : budget ? NA : '✓'}</td>
      </tr>
    );
  };
  const needMsgs: { bad: boolean; text: string }[] = [];
  if (month && live && daysLeft > 0) {
    if (goalRev && projRev < goalRev) {
      const cur = dayNow > 0 ? rv / dayNow : 0;
      const need = (goalRev - rv) / daysLeft;
      needMsgs.push({ bad: true, text: `Tốc độ doanh thu hiện tại chưa đủ để đạt mục tiêu${cur > 0 ? ` nếu không tăng ~${pct((need / cur - 1) * 100, 0)} mỗi ngày` : ''}.` });
    } else if (goalRev) needMsgs.push({ bad: false, text: 'Tốc độ doanh thu hiện tại đủ để đạt mục tiêu tháng.' });
    if (goalBudget && projSp > goalBudget) needMsgs.push({ bad: true, text: `Chi phí dự kiến ${short(projSp)} vượt ngân sách ${short(goalBudget)}.` });
  }

  const kpiItems = [
    kd('Ngân sách Ads', '₫', sp, vnd, psp, { hero: true, note: goalNote(sp, goalBudget, true) }),
    kd('Số chiến dịch', '#', camps, num, pcamps, { note: 'Chiến dịch có chi tiêu trong kỳ' }),
    kd('Số đơn / chuyển đổi', '#', cv, num, pcv),
    kd('AOV', '₫', ratio(rv, cv), vnd, ratio(prv, pcv), { note: 'Doanh thu / chuyển đổi' }),
    kd('Doanh thu', '₫', rv, vnd, prv, { note: goalNote(rv, goalRev) }),
    kd('Chi phí / chuyển đổi', '₫', ratio(sp, cv), vnd, ratio(psp, pcv)),
    kd('CP / Doanh thu', '%', ratio(sp * 100, rv), rate, ratio(psp != null ? psp * 100 : null, prv)),
    kd('ROAS', '×', ratio(rv, sp), times, ratio(prv, psp), { note: 'Doanh thu / chi phí' }),
  ];
  const kpiExtra = [
    kd('Lượt hiển thị', '◔', imp || null, num, pimp || null),
    kd('Lượt nhấp', '#', clk || null, num, pclk || null),
    kd('CTR', '%', pairRatio(rows, 'clicks', 'impressions', 100), rate, hp ? pairRatio(rows.map((r) => r.prev).filter(Boolean), 'clicks', 'impressions', 100) : null),
    kd('CPC', '₫', pairRatio(rows, 'spend', 'clicks'), vnd, hp ? pairRatio(rows.map((r) => r.prev).filter(Boolean), 'spend', 'clicks') : null),
  ];

  // ---- Biểu đồ theo ngày: cộng các kênh đang chọn ----
  const cumOn = cum && !!month && (tab === 'revenue' || tab === 'conv' || tab === 'spend');
  const chart = useMemo(() => {
    if (!data?.days?.length) return [];
    const S = data.series || {};
    const sumAt = (k: string, i: number) => chans.reduce((a, c) => a + (S[c]?.[k]?.[i] || 0), 0);
    if (cumOn) {
      const key = tab === 'revenue' ? 'revenue' : tab === 'spend' ? 'spend' : 'conv';
      const goal = tab === 'revenue' ? goalRev : tab === 'spend' ? goalBudget : null;
      const byDay: Record<number, number> = {};
      (data.days as string[]).forEach((d, i) => { byDay[Number(d.slice(8))] = sumAt(key, i); });
      const last = Number((data.days as string[])[data.days.length - 1].slice(8));
      let acc = 0;
      const actual: number[] = [];
      for (let d = 1; d <= Math.min(last, dim); d++) { acc += byDay[d] || 0; actual[d] = acc; }
      const total = actual[Math.min(last, dim)] || 0;
      const avg = last ? total / last : 0;
      const out: Record<string, any>[] = [];
      for (let d = 1; d <= dim; d++) {
        const o: Record<string, any> = { label: `${String(d).padStart(2, '0')}/${String(mm).padStart(2, '0')}` };
        if (d <= last) o.v = actual[d];
        if (goal) o.target = (goal * d) / dim;
        if (d >= last && live) o.forecast = total + avg * (d - last);
        out.push(o);
      }
      return out;
    }
    const val = (s: number, r: number, c: number) => (tab === 'revenue' ? r : tab === 'conv' ? c : tab === 'spend' ? s : tab === 'aov' ? (c ? r / c : 0) : s ? r / s : 0);
    return (data.days as string[]).map((d, i) => {
      const o: Record<string, any> = { label: d.slice(8, 10) + '/' + d.slice(5, 7), v: val(sumAt('spend', i), sumAt('revenue', i), sumAt('conv', i)) };
      if (data.hasPrevDaily) o.pv = val(sumAt('pspend', i), sumAt('prevenue', i), sumAt('pconv', i));
      if (tab === 'spend' && goalBudget && dim) o.target = goalBudget / dim;
      return o;
    });
  }, [data, chans.join('|'), tab, goalBudget, goalRev, dim, cumOn, mm, live]); // eslint-disable-line react-hooks/exhaustive-deps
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
    return { ...base, budgetPct: budget ? (r.spend / budget) * 100 : null, revenuePct: revOf(r.channel) ? (r.revenue / (revOf(r.channel) as number)) * 100 : null, trend: data?.series?.[r.channel]?.revenue, prev: r.prev ? enrich(r.prev, data?.prevCampaignCount?.[r.channel] || 0) : null };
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
                <Card title="Doanh thu và chi phí theo ngày" sub={cumOn ? 'Lũy kế từ đầu tháng: thực tế, mục tiêu, dự báo' : data.hasPrevDaily ? 'Nét đứt đỏ: kỳ so sánh' : undefined} right={<div className="pd-tools">{month ? <Seg value={cum ? 'cum' : 'day'} onChange={(v) => setCum(v === 'cum')} options={[['cum', 'Lũy kế'], ['day', 'Theo ngày']]} label="Kiểu biểu đồ" /> : null}<Seg value={tab} onChange={setTab} options={TREND_TABS as any} label="Chỉ số biểu đồ" /></div>} className="ov-card pd-chartcard">
                  {chart.length > 1 ? (
                    <ResponsiveContainer width="100%" height={250}>
                      <LineChart data={chart} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                        <CartesianGrid stroke="#eef0f4" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={24} />
                        <YAxis tickFormatter={(v) => (tab === 'conv' || tab === 'roi' ? String(Math.round(v * 10) / 10) : short(v))} tick={{ fontSize: 11 }} width={54} axisLine={false} tickLine={false} />
                        <Tooltip formatter={(v: any) => tabFmt(Number(v))} labelFormatter={(l) => `Ngày ${l}`} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                        <Legend wrapperStyle={{ fontSize: 12 }} iconType="plainline" />
                        <Line type="monotone" dataKey="v" name={cumOn ? 'Thực tế' : 'Kỳ báo cáo'} stroke="#15803d" strokeWidth={2.2} dot={false} isAnimationActive={false} connectNulls={false} />
                        {data.hasPrevDaily && !cumOn && <Line type="monotone" dataKey="pv" name="Kỳ so sánh" stroke="#e11d48" strokeWidth={1.8} strokeDasharray="5 4" dot={false} isAnimationActive={false} />}
                        {chart.some((c: any) => c.target != null) ? <Line type="monotone" dataKey="target" name={cumOn ? 'Mục tiêu' : 'Ngân sách mục tiêu / ngày'} stroke="#64748b" strokeWidth={1.6} strokeDasharray="5 4" dot={false} isAnimationActive={false} /> : null}
                        {cumOn && live ? <Line type="monotone" dataKey="forecast" name="Dự báo" stroke="#22c55e" strokeWidth={1.8} strokeDasharray="2 3" dot={false} isAnimationActive={false} /> : null}
                      </LineChart>
                    </ResponsiveContainer>
                  ) : <p className="ov-empty">Chưa đủ số theo ngày trong kỳ.</p>}
                </Card>

                <Card title={month ? `Tổng quan mục tiêu tháng ${String(mm).padStart(2, '0')}/${yy}` : 'Tổng quan mục tiêu tháng'} className="ov-card">
                  {!month ? <p className="ov-empty">Chọn một tháng (từ ngày 1) để xem tiến độ so với mục tiêu.</p>
                    : !tg ? <p className="ov-empty">Đang đọc mục tiêu…</p>
                    : !(goalRev || goalBudget) ? <p className="ov-empty">Chưa có mục tiêu tháng này. Thêm tab <b>Muc_tieu</b> (Tháng, Kênh, Mục tiêu doanh thu, Ngân sách quảng cáo) vào một Sheet kênh.</p>
                    : (
                      <>
                        <ul className="pd-goals">
                          {goalRev ? goalRow('Doanh thu', rv, goalRev, '#16a34a') : null}
                          {goalBudget ? goalRow('Ngân sách Ads', sp, goalBudget, '#ea580c', true) : null}
                        </ul>
                        {goalRev && dayNow > 0 ? (
                          <div className="pd-forecast"><span>Dự báo doanh thu đến hết tháng</span><b>{vnd(projRev)}</b><small>{pct((projRev / goalRev) * 100, 0)} so với mục tiêu {short(goalRev)}</small></div>
                        ) : null}
                      </>
                    )}
                </Card>

                <Card title="Cần đạt gì hôm nay?" sub={month && live ? `Còn ${daysLeft} ngày trong tháng` : undefined} className="ov-card">
                  {month && live && (goalRev || goalBudget) && daysLeft > 0 ? (
                    <>
                      <table className="pd-need">
                        <thead><tr><th>Chỉ tiêu</th><th>Đã đạt</th><th>Còn thiếu</th><th>Cần/ngày</th><th>Cần/tuần</th></tr></thead>
                        <tbody>{needRow('Doanh thu', rv, goalRev)}{needRow('Ngân sách Ads', sp, goalBudget, true)}</tbody>
                      </table>
                      {needMsgs.map((m) => <div key={m.text} className={m.bad ? 'pd-alert' : 'pd-ok'}>{m.text}</div>)}
                    </>
                  ) : <p className="ov-empty">{month && live ? 'Chưa có mục tiêu tháng này hoặc đã hết tháng.' : 'Chỉ hiện khi xem "Tháng này" và có mục tiêu trong tab Muc_tieu.'}</p>}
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
                      { key: 'revenuePct', label: '% mục tiêu DT', fmt: (v: number | null) => (v == null ? NA : pct(v, 0)) },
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
                <Card title="Nhận định điều hành" sub="Tính tự động theo quy tắc từ số của kỳ, không phải kết luận cuối" className="ov-card">
                  <p className="pd-headline">{headline}</p>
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
