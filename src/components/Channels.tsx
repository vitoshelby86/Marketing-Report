'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, LabelList, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CHANNELS } from '@/lib/platformConfig';
import { Card, DataTable, Donut, KpiGrid, PREV_SUFFIX, PageShell, State, TimeLines, useFetch, useFilters } from './kit';
import { dec, deltaPct, dmy, int, pct } from './format';
import { useReportContext } from '@/lib/context';
import { registerKpiCatalog, useKpiLayout } from './KpiCustomize';
import { autoInsights } from './mn';
import { deltaClass, lowerBetter } from '@/lib/metrics';

const NA = '—';
const vnd = (v: number | null) => (v == null ? NA : `${int(v)}₫`);
const num = (v: number | null) => (v == null ? NA : int(v));
const rate = (v: number | null) => (v == null ? NA : pct(v, 2));
const times = (v: number | null) => (v == null ? NA : dec(v, 2));

function useChannels(useChannel = false) {
  const f = useFilters();
  const { channel, channelLabel } = useReportContext();
  const all = f.range === 'all';
  const res = useFetch<any>(`/api/report/channels?from=${all ? '' : f.from}&to=${all ? '' : f.to}&cmp=${f.cmp || 'prev'}&ch=${useChannel ? channel : 'all'}`);
  return { f, channel, channelLabel, ...res };
}

/** Giá trị kèm % thay đổi so với kỳ trước (lấy từ row.prev). */
function withDelta(fmt: (v: number | null) => string, key: string, label: string) {
  return (v: number | null, r: any) => {
    const p = r.prev?.[key];
    const d = v == null || p == null ? null : deltaPct(v, p);
    if (d == null) return fmt(v);
    return (
      <>
        {fmt(v)} <small className={'delta ' + deltaClass(label, d)}>{d > 0 ? '↑' : '↓'}{pct(Math.abs(d), 0)}</small>
      </>
    );
  };
}
const col = (key: string, label: string, fmt: (v: number | null) => string, extra: any = {}) => ({ key, label, fmt: withDelta(fmt, key, label), ...extra });

const channelCol = { key: 'channel', label: 'Kênh', fmt: (v: string, r: any) => <Link href={r.href}>{v}</Link> };

/** Ghi chú cách tính, đặt ngay dưới thẻ KPI để người xem thấy cạnh con số. `keep` lọc ghi chú liên quan tới trang. */
function Notes({ list, keep }: { list?: string[]; keep?: (n: string) => boolean }) {
  const shown = (list || []).filter((n) => !keep || keep(n));
  if (!shown.length) return null;
  return (
    <div className="kpi-notes" role="note">
      {shown.map((n) => <p key={n}>{n}</p>)}
    </div>
  );
}

const isFxNote = (n: string) => n.includes('quy đổi');

/** Cột dữ liệu dùng cho từng kênh: thu gọn mặc định, dành cho người nhập liệu kiểm tra. */
function Sources({ rows }: { rows: { channel: string; source: string }[] }) {
  return (
    <details className="card src-details">
      <summary>Nguồn dữ liệu từng kênh</summary>
      <ul className="kv">
        {rows.map((r) => (
          <li key={r.channel}>
            <b>{r.channel}</b>
            <span>{r.source}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Số theo ngày cộng các kênh đang chọn (khoá `tên::Kênh`), kèm đường kỳ trước nếu có. */
function byPicked(daily: any[], keys: string[], sel: string[]) {
  return daily
    .filter((d) => keys.some((k) => sel.some((ch) => d[`${k}::${ch}`] != null || d[`prev::${k}::${ch}`] != null)))
    .map((d) => {
      const out: Record<string, any> = { date: d.date };
      for (const k of keys) {
        out[k] = sel.reduce((a, ch) => a + (d[`${k}::${ch}`] || 0), 0);
        if (sel.some((ch) => d[`prev::${k}::${ch}`] != null)) out[k + PREV_SUFFIX] = sel.reduce((a, ch) => a + (d[`prev::${k}::${ch}`] || 0), 0);
      }
      return out;
    });
}

/** Tỉ lệ a/b chỉ trên các dòng có đủ cả hai cột, để kênh thiếu cột không làm lệch tỉ lệ tổng. */
function pairRatio(list: any[], a: string, b: string, mult = 1) {
  const both = list.filter((r) => r && r[a] != null && r[b] != null);
  const sb = sumK(both, b);
  return both.length && sb ? (sumK(both, a) / sb) * mult : null;
}

/** Dòng Tổng của bảng kênh: cộng các cột số, tính lại tỉ lệ bằng `derive`; có kỳ trước thì kèm `prev` để hiện %. */
function totalRow(rows: any[], keys: string[], derive: (list: any[]) => Record<string, number | null>, hasPrev: boolean) {
  const build = (list: any[]) => {
    const t: Record<string, any> = {};
    for (const k of keys) t[k] = list.some((r) => r && r[k] != null) ? sumK(list.filter(Boolean), k) : null;
    return { ...t, ...derive(list.filter(Boolean)) };
  };
  const t: Record<string, any> = build(rows);
  if (hasPrev) t.prev = build(rows.map((r) => r.prev));
  return t;
}

const hasAny = (rows: any[], keys: string[]) => rows?.some((r) => keys.some((k) => r[k]));

// ---------- Tổng quan: dải số chốt + bảng kênh ----------

type MixRow = { channel: string; organicRevenue: number; paidRevenue: number; total: number; spend: number; roi: number | null; lastDate: string | null; organicHref: string; paidHref: string; prev?: any };

/** Nhận định ngắn, chỉ dựng từ số liệu có thật trong kỳ. */
function buildPoints(mix: MixRow[], t: any, pt: any): string[] {
  const out: string[] = [];
  const total = t.organicRevenue + t.paidRevenue;
  const prevTotal = pt ? pt.organicRevenue + pt.paidRevenue : null;
  if (total > 0) {
    const d = prevTotal ? deltaPct(total, prevTotal) : null;
    const orgShare = (t.organicRevenue / total) * 100;
    out.push(
      `Tổng doanh thu ${int(total)}₫${d != null ? ` (${d >= 0 ? 'tăng' : 'giảm'} ${pct(Math.abs(d), 0)} so với kỳ trước)` : ''}: Organic chiếm ${pct(orgShare, 0)}, Paid Media chiếm ${pct(100 - orgShare, 0)}.`,
    );
    const withRev = mix.filter((m) => m.total > 0).sort((x, y) => y.total - x.total);
    const top = withRev[0];
    let line = withRev.length === 1 ? `Chỉ ${top.channel} có doanh thu trong kỳ.` : `${top.channel} đóng góp nhiều nhất: ${int(top.total)}₫, bằng ${pct((top.total / total) * 100, 0)} tổng doanh thu.`;
    if (pt) {
      const movers = mix.map((m) => ({ m, diff: m.total - (m.prev ? m.prev.total || 0 : 0) })).filter((x) => x.diff !== 0).sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff));
      const mv = movers[0];
      if (mv) line += ` Biến động lớn nhất: ${mv.m.channel} ${mv.diff > 0 ? 'tăng' : 'giảm'} ${int(Math.abs(mv.diff))}₫ so với kỳ trước.`;
    }
    out.push(line);
  }
  if (t.paidSpend > 0) {
    const spenders = mix.filter((m) => m.spend > 0 && m.roi != null).sort((x, y) => (y.roi || 0) - (x.roi || 0));
    const best = spenders.length > 1 ? ` ${spenders[0].channel} có ROI cao nhất (${dec(spenders[0].roi!, 2)}).` : '';
    out.push(`Chi phí quảng cáo ${int(t.paidSpend)}₫, bằng ${total ? pct((t.paidSpend / total) * 100, 1) : '—'} tổng doanh thu; ROI Paid Media ${dec(t.paidRevenue / t.paidSpend, 2)}.${best}`);
  }
  if (!out.length) out.push('Chưa có doanh thu hay chi phí trong kỳ đang chọn.');
  return out;
}

/** Tiến độ so với mục tiêu tháng: chỉ hiện khi kỳ đang xem bắt đầu từ ngày 1 và nằm trong một tháng. */
function GoalCard({ f, mix, t, channel }: { f: { from: string; to: string; range: string }; mix: MixRow[]; t: any; channel: string }) {
  const month = f.range !== 'all' && f.from.slice(8) === '01' && f.from.slice(0, 7) === f.to.slice(0, 7) ? f.from.slice(0, 7) : '';
  const { data } = useFetch<any>(month ? `/api/report/targets?month=${month}` : null);
  if (!month || !data) return null;
  const [y, m] = month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const dayNow = Number(f.to.slice(8));
  const daysLeft = daysInMonth - dayNow;
  const label = `${String(m).padStart(2, '0')}/${y}`;
  // Đang lọc một kênh thì chỉ so mục tiêu của kênh đó
  const label0 = CHANNELS.find((c) => c.id === channel)?.label;
  const items: { channel: string; revenueTarget: number | null; budget: number | null }[] = (data.items || []).filter((x: any) => channel === 'all' || x.channel === label0);
  if (!data.found || !items.length) {
    // Chưa có mục tiêu: chỉ một dòng nhắc gọn, không chiếm cả thẻ
    return (
      <p className="goal-note">
        {data.found
          ? <>Mục tiêu {label}: tab {data.tab} (Sheet {data.where}) chưa có dòng cho tháng này.</>
          : <>Chưa có mục tiêu tháng {label}. Thêm tab <b>Muc_tieu</b> (Tháng, Kênh, Mục tiêu doanh thu, Ngân sách quảng cáo) vào một Sheet kênh để theo dõi tiến độ.</>}
      </p>
    );
  }
  const actualOf = (ch: string) => (ch === 'Tất cả' ? { rev: t.organicRevenue + t.paidRevenue, spend: t.paidSpend } : (() => { const r = mix.find((x) => x.channel === ch); return { rev: r?.total || 0, spend: r?.spend || 0 }; })());
  const order = ['Tất cả', ...CHANNELS.map((c) => c.label)];
  const sorted = [...items].sort((a, b) => (order.indexOf(a.channel) === -1 ? 99 : order.indexOf(a.channel)) - (order.indexOf(b.channel) === -1 ? 99 : order.indexOf(b.channel)));
  const pace = (dayNow / daysInMonth) * 100;
  const Bar = ({ name, actual, target, kind }: { name: string; actual: number; target: number; kind: 'rev' | 'spend' }) => {
    const p = target ? (actual / target) * 100 : 0;
    const need = kind === 'rev' && daysLeft > 0 && actual < target ? (target - actual) / daysLeft : null;
    return (
      <div className="goal-row">
        <div className="goal-head">
          <b>{name}</b>
          <span>{int(actual)}₫ / {int(target)}₫ · {pct(p, 0)}</span>
        </div>
        <div className="goal-track" role="progressbar" aria-valuenow={Math.round(p)} aria-valuemin={0} aria-valuemax={100} aria-label={name}>
          <div className={'goal-fill' + (kind === 'spend' && p > 100 ? ' over' : '')} style={{ width: `${Math.min(p, 100)}%` }} />
          {f.range === 'month' && <div className="goal-pace" style={{ left: `${pace}%` }} title={`Đã qua ${dayNow}/${daysInMonth} ngày`} />}
        </div>
        {kind === 'rev' && f.range === 'month' && (
          <div className="goal-sub">
            {actual >= target ? 'Đã đạt mục tiêu.' : `Còn ${daysLeft} ngày, cần ${int(need || 0)}₫ mỗi ngày để đạt.`}
          </div>
        )}
        {kind === 'spend' && <div className="goal-sub">Đã dùng {pct(p, 0)} ngân sách quảng cáo{p > 100 ? ', vượt ngân sách' : ''}.</div>}
      </div>
    );
  };
  return (
    <Card title={`Mục tiêu tháng ${label}`} sub={`Từ tab ${data.tab} (Sheet ${data.where})${f.range === 'month' ? ` · vạch đen là tiến độ thời gian: đã qua ${dayNow}/${daysInMonth} ngày` : ''}`}>
      <div className="goal-list">
        {sorted.map((it) => {
          const a = actualOf(it.channel);
          const name = it.channel === 'Tất cả' ? 'Toàn công ty' : it.channel;
          return (
            <div key={it.channel} className="goal-list">
              {it.revenueTarget ? <Bar name={`${name} · doanh thu`} actual={a.rev} target={it.revenueTarget} kind="rev" /> : null}
              {it.budget ? <Bar name={`${name} · ngân sách quảng cáo`} actual={a.spend} target={it.budget} kind="spend" /> : null}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/** Số gọn cho trục và nhãn biểu đồ: 8,7 tỷ, 320 tr, 45 nghìn. */
export function short(v: number | null | undefined) {
  if (v == null) return NA;
  const a = Math.abs(v);
  const f = (x: number, u: string) => `${(Math.round(x * 10) / 10).toLocaleString('vi-VN')} ${u}`;
  if (a >= 1e9) return f(v / 1e9, 'tỷ');
  if (a >= 1e6) return f(v / 1e6, 'tr');
  if (a >= 1e3) return f(v / 1e3, 'nghìn');
  return String(Math.round(v));
}

type OvPoint = { date: string; label: string; total: number; org: number; ads: number; spend: number; views: number; roi: number | null };

/** Chuỗi theo ngày (hoặc theo tháng khi kỳ dài) cho sparkline và biểu đồ xu hướng, cộng tất cả kênh đang xem. */
function overviewSeries(daily: any[]): OvPoint[] {
  if (!daily.length) return [];
  const monthly = daily.length > 62;
  const acc = new Map<string, OvPoint>();
  for (const d of daily) {
    const key = monthly ? String(d.date).slice(0, 7) : String(d.date);
    const p = acc.get(key) || { date: key, label: monthly ? `T${Number(key.slice(5))}/${key.slice(0, 4)}` : dmy(key), total: 0, org: 0, ads: 0, spend: 0, views: 0, roi: null };
    const org = Number(d['Doanh thu organic']) || 0;
    const ads = Number(d['Doanh thu quảng cáo']) || 0;
    p.org += org; p.ads += ads; p.total += org + ads;
    p.spend += Number(d['Chi phí quảng cáo']) || 0;
    p.views += Number(d['Lượt xem organic']) || 0;
    acc.set(key, p);
  }
  return Array.from(acc.values()).sort((a, b) => a.date.localeCompare(b.date)).map((p) => ({ ...p, roi: p.spend ? p.ads / p.spend : null }));
}

const TONES: Record<string, { c: string; bg: string }> = {
  green: { c: '#16a34a', bg: '#ecfdf3' },
  blue: { c: '#2563eb', bg: '#eff6ff' },
  purple: { c: '#7c3aed', bg: '#f5f3ff' },
  orange: { c: '#ea580c', bg: '#fff7ed' },
  teal: { c: '#0891b2', bg: '#ecfeff' },
  rose: { c: '#e11d48', bg: '#fff1f2' },
};

export function OvKpi({ tone, icon, label, value, cur, prev, spark, sk, lower, sub }: { tone: string; icon: string; label: string; value: string; cur: number | null; prev: number | null; spark: OvPoint[] | null; sk: keyof OvPoint; lower?: boolean; sub?: string }) {
  const { c, bg } = TONES[tone];
  const d = cur != null && prev != null ? deltaPct(cur, prev) : null;
  return (
    <div className="ov-kpi" style={{ background: `linear-gradient(180deg, ${bg}, #fff)`, borderColor: c + '33', ['--tone' as any]: c }}>
      <div className="ov-kpi-top"><i style={{ background: c + '1f', color: c }}>{icon === '₫' ? '₫' : icon}</i><span>{label}</span></div>
      <div className="ov-kpi-val">
        <b>{value}</b>
        {d != null && <small className={'delta ' + deltaClass(label, d, lower)}>{d > 0 ? '▲' : d < 0 ? '▼' : ''} {pct(Math.abs(d), 1)}</small>}
      </div>
      {sub && <div className="ov-kpi-sub">{sub}</div>}
      <div className="ov-spark">
        {spark && (
          <ResponsiveContainer width="100%" height={34}>
            <AreaChart data={spark} margin={{ top: 3, bottom: 0, left: 0, right: 0 }}>
              <Area type="monotone" dataKey={sk as string} stroke={c} fill={c + '22'} strokeWidth={1.8} dot={false} connectNulls isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

function TrendChart({ series }: { series: OvPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={270}>
      <ComposedChart data={series} margin={{ top: 10, right: 4, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#eef0f4" vertical={false} />
        <XAxis dataKey="label" tick={{ fontSize: 11 }} minTickGap={22} axisLine={false} tickLine={false} />
        <YAxis yAxisId="v" tickFormatter={short} tick={{ fontSize: 11 }} width={58} axisLine={false} tickLine={false} />
        <YAxis yAxisId="r" orientation="right" tickFormatter={(v) => `${v}x`} tick={{ fontSize: 11 }} width={34} axisLine={false} tickLine={false} />
        <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} cursor={{ fill: 'rgba(100,116,139,.08)' }} formatter={(v: any, n: any) => (n === 'ROI' ? `${dec(Number(v), 2)}x` : vnd(Number(v)))} />
        <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
        <Bar yAxisId="v" dataKey="org" name="Doanh thu Organic" fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
        <Bar yAxisId="v" dataKey="ads" name="Doanh thu Paid" fill="#8b5cf6" radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
        <Bar yAxisId="v" dataKey="spend" name="Chi phí QC" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
        <Line yAxisId="r" type="monotone" dataKey="roi" name="ROI" stroke="#8b5cf6" strokeWidth={2} dot={{ r: 2.5 }} connectNulls isAnimationActive={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/** Một câu đề xuất, chỉ dựng từ kênh có chi phí và ROI thật trong kỳ. */
function suggestion(mix: MixRow[], t: any): string {
  const sp = mix.filter((m) => m.spend > 0 && m.roi != null).sort((a, b) => (b.roi || 0) - (a.roi || 0));
  if (sp.length > 1) return `Ưu tiên tối ưu ngân sách vào ${sp[0].channel} (ROI ${dec(sp[0].roi!, 2)}); xem lại ${sp[sp.length - 1].channel} (ROI ${dec(sp[sp.length - 1].roi!, 2)}).`;
  if (sp.length === 1) return `Chi phí quảng cáo chỉ nằm ở ${sp[0].channel} (ROI ${dec(sp[0].roi!, 2)}), cân nhắc thử thêm kênh khác.`;
  return t?.organicRevenue > 0 ? 'Kỳ này chưa có chi phí quảng cáo; doanh thu hoàn toàn đến từ Organic.' : '';
}

export function ChannelOverviewPage() {
  const { f, channel, channelLabel, data, loading, error } = useChannels(true);
  const t = data?.totals;
  const pt = data?.prevTotals;
  const roi = (x: any) => (x?.paidSpend ? x.paidRevenue / x.paidSpend : null);
  const totalOf = (x: any) => (x ? x.organicRevenue + x.paidRevenue : null);
  const shareOf = (part: number, x: any) => (totalOf(x) ? `${pct((part / totalOf(x)!) * 100, 0)} tổng doanh thu` : 'Chưa có doanh thu');
  const mix: MixRow[] = data?.mix || [];
  const total = totalOf(t) || 0;

  // Đối chiếu với đơn thực của sàn (chỉ TikTok, Shopee có tab đơn hàng)
  const shopChannels = (data?.shop || []).map((r: any) => r.channel);
  const shopReported = mix.filter((m) => shopChannels.includes(m.channel)).reduce((a, m) => a + m.total, 0);
  const shopActual = t?.shopRevenue || 0;
  const shopNote = shopChannels.length && (shopActual || shopReported)
    ? `Đơn thực của sàn (${shopChannels.join(', ')}): ${int(shopActual)}₫. Nền tảng báo cáo cho ${shopChannels.length > 1 ? 'các kênh này' : 'kênh này'}: ${int(shopReported)}₫${shopReported > shopActual ? `, cao hơn ${int(shopReported - shopActual)}₫ do Organic và quảng cáo cùng nhận công một đơn` : ''}.`
    : '';

  const dash = (fmt: (v: number | null) => React.ReactNode) => (v: number | null, r: MixRow) => (r.lastDate ? fmt(v) : NA);
  const mcol = (key: string, label: string, fmt: (v: number | null) => string, extra: any = {}) => ({ key, label, fmt: (v: number | null, r: any) => (r.lastDate === null ? NA : withDelta(fmt, key, label)(v, r)), ...extra });
  const totalRow = t && {
    organicRevenue: t.organicRevenue,
    paidRevenue: t.paidRevenue,
    total,
    share: total ? 100 : null,
    spend: t.paidSpend,
    roi: roi(t),
    lastDate: 'x',
    prev: pt && { organicRevenue: pt.organicRevenue, paidRevenue: pt.paidRevenue, total: totalOf(pt), spend: pt.paidSpend, roi: roi(pt) },
  };
  const rows = mix.map((m) => ({ ...m, share: total ? (m.total / total) * 100 : 0 }));

  const series = overviewSeries(data?.daily || []);
  const chColor = (name: string) => CHANNELS.find((c) => c.label === name)?.color || '#64748b';
  const withRev = [...mix].sort((a, b) => b.total - a.total);
  const maxRev = withRev[0]?.total || 0;
  const tip = suggestion(mix, t);
  const hasDaily = series.length > 1;
  const pieData = [
    { name: 'Organic', value: t?.organicRevenue || 0, color: '#2563eb' },
    { name: 'Paid Media', value: t?.paidRevenue || 0, color: '#8b5cf6' },
  ];

  return (
    <PageShell crumbs={['Tổng quan']} title={`Tổng quan hiệu quả kinh doanh · ${channelLabel}`} f={f} channels>
      <State loading={loading} error={error} />
      {t && (
        <div className="ov">
          {/* ---- Hai hàng KPI: Paid Media trước, Organic sau ---- */}
          <div className="ov-group"><h2><i style={{ background: '#8b5cf6' }} />Paid Media</h2><span>Doanh thu {vnd(t.paidRevenue)} · {total ? pct((t.paidRevenue / total) * 100, 0) : '—'} tổng doanh thu</span></div>
          <div className="ov-kpis">
            <OvKpi tone="orange" icon="#" label="Chi phí quảng cáo" value={vnd(t.paidSpend)} cur={t.paidSpend} prev={pt?.paidSpend ?? null} spark={hasDaily ? series : null} sk="spend" lower />
            <OvKpi tone="purple" icon="↗" label="Doanh thu Paid Media" value={vnd(t.paidRevenue)} cur={t.paidRevenue} prev={pt?.paidRevenue ?? null} spark={hasDaily ? series : null} sk="ads" />
            <OvKpi tone="teal" icon="×" label="ROI Paid Media" value={times(roi(t))} cur={roi(t)} prev={roi(pt)} spark={hasDaily ? series : null} sk="roi" />
            <OvKpi tone="blue" icon="✓" label="Chuyển đổi" value={num(t.paidConversions || null)} cur={t.paidConversions || null} prev={pt?.paidConversions ?? null} spark={null} sk="roi" />
            <OvKpi tone="rose" icon="÷" label="Chi phí / chuyển đổi" value={vnd(t.paidConversions ? t.paidSpend / t.paidConversions : null)} cur={t.paidConversions ? t.paidSpend / t.paidConversions : null} prev={pt?.paidConversions ? pt.paidSpend / pt.paidConversions : null} spark={null} sk="roi" lower />
            <OvKpi tone="green" icon="%" label="CTR" value={rate(t.paidImpressions ? (t.paidClicks / t.paidImpressions) * 100 : null)} cur={t.paidImpressions ? (t.paidClicks / t.paidImpressions) * 100 : null} prev={pt?.paidImpressions ? (pt.paidClicks / pt.paidImpressions) * 100 : null} spark={null} sk="roi" />
          </div>
          <div className="ov-group"><h2><i style={{ background: '#2563eb' }} />Organic</h2><span>Doanh thu {vnd(t.organicRevenue)} · {total ? pct((t.organicRevenue / total) * 100, 0) : '—'} tổng doanh thu</span></div>
          <div className="ov-kpis">
            <OvKpi tone="blue" icon="☺" label="Doanh thu Organic" value={vnd(t.organicRevenue)} cur={t.organicRevenue} prev={pt?.organicRevenue ?? null} spark={hasDaily ? series : null} sk="org" />
            <OvKpi tone="rose" icon="◔" label="Lượt xem Organic" value={num(t.organicViews || null)} cur={t.organicViews || null} prev={pt?.organicViews ?? null} spark={hasDaily ? series : null} sk="views" />
            <OvKpi tone="purple" icon="✉" label="Tương tác" value={num(t.organicEngagement || null)} cur={t.organicEngagement || null} prev={pt?.organicEngagement ?? null} spark={null} sk="views" />
            <OvKpi tone="teal" icon="%" label="Tỉ lệ tương tác" value={rate(t.organicViews ? (t.organicEngagement / t.organicViews) * 100 : null)} cur={t.organicViews ? (t.organicEngagement / t.organicViews) * 100 : null} prev={pt?.organicViews ? (pt.organicEngagement / pt.organicViews) * 100 : null} spark={null} sk="views" />
            <OvKpi tone="orange" icon="#" label="Đơn hàng Organic" value={num(t.organicOrders || null)} cur={t.organicOrders || null} prev={pt?.organicOrders ?? null} spark={null} sk="views" />
            <OvKpi tone="green" icon="☺" label="Người theo dõi mới" value={num(t.organicFollowers || null)} cur={t.organicFollowers || null} prev={pt?.organicFollowers ?? null} spark={null} sk="views" />
          </div>
          {/* ---- Hàng 1: xu hướng, cơ cấu, hiệu quả theo kênh ---- */}
          <div className="ov-row r1">
            <Card title="Xu hướng hiệu quả Marketing" sub="Cột: doanh thu Organic, Paid và chi phí · đường: ROI Paid Media" className="ov-card">
              {hasDaily ? <TrendChart series={series} /> : <p className="ov-empty">Cần ít nhất 2 ngày có số liệu để vẽ xu hướng.</p>}
            </Card>
            <Card title="Cơ cấu doanh thu" className="ov-card">
              {total > 0 ? (
                <div className="ov-donut">
                  <div className="ov-donut-chart">
                    <ResponsiveContainer width="100%" height={190}>
                      <PieChart>
                        <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={56} outerRadius={86} paddingAngle={1} stroke="none" isAnimationActive={false}>
                          {pieData.map((d) => <Cell key={d.name} fill={d.color} />)}
                        </Pie>
                        <Tooltip formatter={(v: any) => vnd(Number(v))} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="ov-donut-center"><b>{short(total)}</b><span>Tổng doanh thu</span></div>
                  </div>
                  <ul className="ov-legend">
                    {pieData.map((d) => (
                      <li key={d.name}>
                        <i style={{ background: d.color }} />
                        <div><span>{d.name}</span><b>{short(d.value)} ({pct((d.value / total) * 100, 1)})</b></div>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : <p className="ov-empty">Chưa có doanh thu trong kỳ.</p>}
            </Card>
            <Card title="Hiệu quả theo kênh" className="ov-card">
              <ul className="ov-ch">
                {withRev.map((m) => {
                  const d = m.prev ? deltaPct(m.total, m.prev.total || 0) : null;
                  return (
                    <li key={m.channel}>
                      <div className="ov-ch-head">
                        <span className="ov-ch-dot" style={{ background: chColor(m.channel) }}>{m.channel[0]}</span>
                        <Link href={m.paidHref && m.spend ? m.paidHref : m.organicHref}>{m.channel}</Link>
                        <b>{m.lastDate ? short(m.total) : NA}</b>
                        {d != null && <small className={'delta ' + deltaClass('Tổng doanh thu', d)}>{d > 0 ? '▲' : d < 0 ? '▼' : ''} {pct(Math.abs(d), 1)}</small>}
                      </div>
                      <div className="ov-bar"><div style={{ width: `${maxRev ? Math.max((m.total / maxRev) * 100, m.total ? 3 : 0) : 0}%`, background: chColor(m.channel) }} /></div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          </div>

          {/* ---- Hàng 2: bảng chi tiết, doanh thu theo kênh, nhận định ---- */}
          <div className="ov-row r2">
            <Card title="Chi tiết theo kênh" sub={pt ? 'Kèm % thay đổi so với kỳ trước · bấm tên kênh để xem chi tiết' : 'Bấm tên kênh để xem chi tiết'} className="ov-card ov-table">
              <DataTable
                first={{
                  key: 'channel',
                  label: 'Kênh',
                  fmt: (v: string, r: MixRow) => (
                    <>
                      <Link href={r.paidHref && r.spend ? r.paidHref : r.organicHref}>{v}</Link>
                      {!r.lastDate && <small className="tag-empty">Chưa nhập</small>}
                    </>
                  ),
                }}
                rows={rows}
                total={totalRow}
                cols={[
                  mcol('organicRevenue', 'Organic', vnd, { best: 'max' }),
                  mcol('paidRevenue', 'Paid Ads', vnd, { best: 'max' }),
                  mcol('total', 'Tổng', vnd, { best: 'max' }),
                  { key: 'share', label: 'Tỉ trọng', fmt: dash((v) => rate(v)) },
                  mcol('spend', 'Chi phí QC', vnd),
                  mcol('roi', 'ROI', times, { best: 'max' }),
                ]}
              />
              <p className="ov-more">
                <Link href="/organic">Tổng quan Organic →</Link>
                <Link href="/paid">Tổng quan Paid Media →</Link>
              </p>
            </Card>
            <Card title="Doanh thu theo kênh" className="ov-card">
              {total > 0 ? (
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={withRev} margin={{ top: 18, right: 6, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="#eef0f4" vertical={false} />
                    <XAxis dataKey="channel" tick={{ fontSize: 11.5 }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={short} tick={{ fontSize: 11 }} width={56} axisLine={false} tickLine={false} />
                    <Tooltip formatter={(v: any) => vnd(Number(v))} contentStyle={{ borderRadius: 8, fontSize: 12 }} cursor={{ fill: 'rgba(100,116,139,.08)' }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
                    <Bar dataKey="organicRevenue" name="Organic" stackId="a" fill="#2563eb" isAnimationActive={false} />
                    <Bar dataKey="paidRevenue" name="Paid Ads" stackId="a" fill="#8b5cf6" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                      <LabelList dataKey="total" position="top" formatter={(v: any) => short(Number(v))} style={{ fontSize: 11, fontWeight: 700, fill: '#0f172a' }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : <p className="ov-empty">Chưa có doanh thu trong kỳ.</p>}
            </Card>
            <Card title="Insights và nhận định" className="ov-card">
              <ul className="ov-ins">
                {buildPoints(mix, t, pt).map((x, i) => (
                  <li key={x}><span className={'ov-ins-ic i' + (i % 4)}>{['↗', '★', '◎', '✓'][i % 4]}</span>{x}</li>
                ))}
              </ul>
              {tip && <div className="ov-tip"><b>Đề xuất:</b> {tip}</div>}
            </Card>
          </div>

          <GoalCard f={f} mix={mix} t={t} channel={channel} />
          <div className="ov-foot">
            {shopNote && <p className="ov-note">{shopNote}</p>}
            <Notes list={data.notes} />
          </div>
          {data.tiktokError && <div className="state err">TikTok: {data.tiktokError}</div>}
        </div>
      )}
    </PageShell>
  );
}

// ---------- Chọn nhiều kênh để so sánh (không dùng chung bộ lọc kênh của Tổng quan) ----------

function usePicked(data: any, listKey = 'mix') {
  const [picked, setPicked] = useState<string[] | null>(null);
  const mix: { channel: string; lastDate: string | null }[] = data?.[listKey] || [];
  const all = mix.map((m) => m.channel);
  const filled = mix.filter((m) => m.lastDate).map((m) => m.channel);
  const sel = picked ?? all;
  const toggle = (ch: string) => setPicked(sel.includes(ch) ? sel.filter((x) => x !== ch) : all.filter((x) => x === ch || sel.includes(x)));
  return { all, filled, sel, toggle, keep: (rows: any[]): any[] => rows.filter((x) => sel.includes(x.channel)) };
}

function ChannelPicker({ p }: { p: ReturnType<typeof usePicked> }) {
  if (!p.all.length) return null;
  return (
    <div className="channel-bar" role="group" aria-label="Chọn kênh để so sánh">
      <span className="pick-label">So sánh:</span>
      {p.all.map((ch) => {
        const on = p.sel.includes(ch);
        const color = CHANNELS.find((c) => c.label === ch)?.color || '#64748b';
        return (
          <button key={ch} type="button" className={'ch-pill' + (on ? ' on' : '')} aria-pressed={on} onClick={() => p.toggle(ch)}>
            <span className="ch-dot" style={{ background: on ? '#86efac' : color }} />
            {ch}
            {!p.filled.includes(ch) && <small className="pick-empty">chưa nhập</small>}
          </button>
        );
      })}
    </div>
  );
}

// ---------- Tổng quan nhóm: cộng các kênh đang chọn ----------

const sumK = (rows: any[], key: string) => rows.reduce((a, r) => a + (Number(r[key]) || 0), 0);
/** Tổng kỳ trước; null khi không có kỳ so sánh. */
const sumPrev = (rows: any[], key: string, hasPrev: boolean) => (hasPrev ? rows.reduce((a, r) => a + (Number(r.prev?.[key]) || 0), 0) : null);
const ratio = (a: number | null, b: number | null) => (a != null && b ? a / b : null);
/** Thẻ KPI: cur null (không có số) hiện "—" và không có mũi tên; prevValue là số kỳ trước đã định dạng. */
const kd = (label: string, icon: string, cur: number | null, fmt: (v: number | null) => string, prev: number | null, extra: any = {}) => ({ label, icon, value: fmt(cur), cur, prev, prevValue: prev != null ? fmt(prev) : undefined, lowerBetter: lowerBetter(label), ...extra });

function topBy(rows: any[], key: string) {
  return rows.filter((r) => (Number(r[key]) || 0) > 0).sort((a, b) => b[key] - a[key]);
}
function biggestMove(rows: any[], key: string, hasPrev: boolean) {
  if (!hasPrev) return null;
  return rows.map((r) => ({ r, diff: (Number(r[key]) || 0) - (Number(r.prev?.[key]) || 0) })).filter((x) => x.diff !== 0).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))[0] || null;
}

function Points({ list }: { list: string[] }) {
  return (
    <Card title="Điểm chính" sub="Tính tự động từ số liệu các kênh đang chọn">
      <ul className="ov-points">{list.map((x) => <li key={x}>{x}</li>)}</ul>
    </Card>
  );
}

function organicPoints(rows: any[], hasPrev: boolean): string[] {
  const out: string[] = [];
  const rev = sumK(rows, 'revenue');
  const views = sumK(rows, 'views');
  if (rev > 0) {
    const top = topBy(rows, 'revenue');
    let line = top.length === 1 ? `Chỉ ${top[0].channel} có doanh thu Organic: ${int(rev)}₫.` : `${top[0].channel} mang về nhiều doanh thu Organic nhất: ${int(top[0].revenue)}₫ (${pct((top[0].revenue / rev) * 100, 0)} tổng).`;
    const mv = biggestMove(rows, 'revenue', hasPrev);
    if (mv) line += ` Biến động lớn nhất: ${mv.r.channel} ${mv.diff > 0 ? 'tăng' : 'giảm'} ${int(Math.abs(mv.diff))}₫ so với kỳ trước.`;
    out.push(line);
  }
  if (views > 0) {
    const tv = topBy(rows, 'views');
    const er = rows.filter((r) => r.engagementRate != null && r.views > 0).sort((a, b) => b.engagementRate - a.engagementRate);
    out.push(`${tv[0].channel} có nhiều lượt xem nhất: ${int(tv[0].views)} (${pct((tv[0].views / views) * 100, 0)} tổng).${er.length > 1 ? ` Tỉ lệ tương tác cao nhất: ${er[0].channel} (${pct(er[0].engagementRate, 2)}).` : ''}`);
    const per = rows.filter((r) => r.revenuePer1kViews > 0).sort((a, b) => b.revenuePer1kViews - a.revenuePer1kViews);
    if (per.length) out.push(`${per[0].channel} chuyển lượt xem thành doanh thu tốt nhất: ${int(per[0].revenuePer1kViews)}₫ trên 1.000 lượt xem.`);
  }
  if (!out.length) out.push('Chưa có số liệu Organic của các kênh đang chọn trong kỳ.');
  return out;
}

function paidPoints(rows: any[], hasPrev: boolean): string[] {
  const out: string[] = [];
  const spend = sumK(rows, 'spend');
  const rev = sumK(rows, 'revenue');
  if (spend > 0) {
    const top = topBy(rows, 'spend');
    out.push(`Chi phí quảng cáo ${int(spend)}₫, doanh thu ${int(rev)}₫, ROI ${dec(rev / spend, 2)}.${top.length > 1 ? ` ${top[0].channel} tiêu nhiều nhất (${pct((top[0].spend / spend) * 100, 0)} chi phí).` : ` Toàn bộ chi phí nằm ở ${top[0].channel}.`}`);
    const rois = rows.filter((r) => r.spend > 0 && r.roas != null).sort((a, b) => b.roas - a.roas);
    if (rois.length > 1) out.push(`ROI cao nhất: ${rois[0].channel} (${dec(rois[0].roas, 2)}); thấp nhất: ${rois[rois.length - 1].channel} (${dec(rois[rois.length - 1].roas, 2)}).`);
    const mv = biggestMove(rows, 'spend', hasPrev);
    if (mv) out.push(`Chi phí ${mv.r.channel} ${mv.diff > 0 ? 'tăng' : 'giảm'} ${int(Math.abs(mv.diff))}₫ so với kỳ trước, biến động lớn nhất trong các kênh.`);
  }
  if (!out.length) out.push('Chưa có chi phí quảng cáo của các kênh đang chọn trong kỳ.');
  return out;
}

// ---------- Organic: tổng quan và so sánh kênh ----------

export function OrganicComparePage() {
  const { f, data, loading, error } = useChannels();
  const p = usePicked(data);
  const rows = p.keep(data?.organic || []);
  return (
    <PageShell crumbs={['Organic', 'Tổng quan']} title="Tổng quan Organic" f={f}>
      <State loading={loading} error={error} />
      {data && (
        <>
          <ChannelPicker p={p} />
          {!rows.length && <div className="state warn">Chọn ít nhất một kênh để so sánh.</div>}
          {rows.length > 0 && (() => {
            const hp = !!data.prevRange;
            const views = sumK(rows, 'views'), eng = sumK(rows, 'engagement');
            const pv = sumPrev(rows, 'views', hp), pe = sumPrev(rows, 'engagement', hp);
            return (
              <KpiGrid
                customKey="ov_organic"
                items={[
                  kd('Doanh thu Organic', '₫', sumK(rows, 'revenue'), vnd, sumPrev(rows, 'revenue', hp), { hero: true }),
                  kd('Đơn Organic', '#', sumK(rows, 'orders'), num, sumPrev(rows, 'orders', hp)),
                  kd('Lượt xem', '↗', views, num, pv),
                  kd('Tương tác', '☺', eng, num, pe),
                  kd('Tỉ lệ tương tác', '%', ratio(eng * 100, views), rate, ratio(pe != null ? pe * 100 : null, pv), { note: 'Tương tác / lượt xem' }),
                  kd('Theo dõi mới', '☺', sumK(rows, 'followers'), num, sumPrev(rows, 'followers', hp)),
                ]}
              />
            );
          })()}
          <Notes list={data.notes} keep={(n) => !isFxNote(n)} />
          {rows.length > 0 && <Points list={organicPoints(rows, !!data.prevRange)} />}
          <Card title="Bảng so sánh kênh Organic" sub='Ô "—" là kênh không có cột đó trong Sheet'>
            <DataTable
              first={channelCol}
              rows={rows}
              total={totalRow(rows, ['views', 'engagement', 'followers', 'orders', 'revenue'], (l) => ({ engagementRate: pairRatio(l, 'engagement', 'views', 100), revenuePer1kViews: pairRatio(l, 'revenue', 'views', 1000) }), !!data.prevRange)}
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
          <div className="grid2">
            <Card title="Doanh thu Organic theo ngày" sub={`Kênh đang chọn có số theo ngày; video TikTok không có số theo ngày${data.prevRange ? ' · nét đứt là kỳ trước' : ''}`}>
              {data.daily.some((d: any) => d['Doanh thu organic']) ? <TimeLines data={byPicked(data.daily, ['Doanh thu organic'], p.sel)} keys={['Doanh thu organic']} prefix="" fmt={(v) => `${int(v)}₫`} /> : <p className="page-sub">Chưa có doanh thu Organic theo ngày trong kỳ.</p>}
            </Card>
            <Card title="Tỉ trọng doanh thu Organic">
              {hasAny(rows, ['revenue']) ? <Donut data={rows.filter((r: any) => r.revenue)} nameKey="channel" valueKey="revenue" fmt={(v) => `${int(v)}₫`} center="doanh thu" /> : <p className="page-sub">Chưa có doanh thu Organic trong kỳ.</p>}
            </Card>
          </div>
          <Sources rows={rows} />
        </>
      )}
    </PageShell>
  );
}

// ---------- Paid Media: so sánh kênh ----------

export function PaidComparePage() {
  const { f, data, loading, error } = useChannels();
  const p = usePicked(data);
  const rows = p.keep(data?.paid || []);
  return (
    <PageShell crumbs={['Paid Media', 'Tổng quan']} title="Tổng quan Paid Media" f={f}>
      <State loading={loading} error={error} />
      {data && (
        <>
          <ChannelPicker p={p} />
          {!rows.length && <div className="state warn">Chọn ít nhất một kênh để so sánh.</div>}
          {rows.length > 0 && (() => {
            const hp = !!data.prevRange;
            const sp = sumK(rows, 'spend'), rv = sumK(rows, 'revenue'), cv = sumK(rows, 'conversions');
            const psp = sumPrev(rows, 'spend', hp), prv = sumPrev(rows, 'revenue', hp), pcv = sumPrev(rows, 'conversions', hp);
            return (
              <KpiGrid
                customKey="ov_paid"
                items={[
                  kd('Chi phí quảng cáo', '₫', sp, vnd, psp, { hero: true }),
                  kd('Doanh thu từ quảng cáo', '₫', rv, vnd, prv),
                  kd('ROI', '×', ratio(rv, sp), times, ratio(prv, psp), { note: 'Doanh thu / chi phí' }),
                  kd('Chuyển đổi / đơn', '#', cv, num, pcv),
                  kd('Chi phí / chuyển đổi', '₫', ratio(sp, cv), vnd, ratio(psp, pcv)),
                  kd('Chi phí / doanh thu', '%', ratio(sp * 100, rv), rate, ratio(psp != null ? psp * 100 : null, prv)),
                ]}
              />
            );
          })()}
          <Notes list={data.notes} keep={isFxNote} />
          {rows.length > 0 && <Points list={paidPoints(rows, !!data.prevRange)} />}
          <Card title="Bảng so sánh kênh quảng cáo" sub="CTR, CPC, CPM, CPA và ROI tính lại từ tổng của kỳ">
            <DataTable
              first={channelCol}
              rows={rows}
              total={totalRow(rows, ['spend', 'impressions', 'clicks', 'conversions', 'revenue'], (l) => ({ ctr: pairRatio(l, 'clicks', 'impressions', 100), cpc: pairRatio(l, 'spend', 'clicks'), cpm: pairRatio(l, 'spend', 'impressions', 1000), cpa: pairRatio(l, 'spend', 'conversions'), roas: pairRatio(l, 'revenue', 'spend') }), !!data.prevRange)}
              cols={[
                col('spend', 'Chi phí', vnd),
                col('impressions', 'Hiển thị', num),
                col('clicks', 'Lượt nhấp', num),
                col('ctr', 'CTR', rate, { best: 'max' }),
                col('cpc', 'CPC', vnd, { best: 'min' }),
                col('cpm', 'CPM', vnd, { best: 'min' }),
                col('conversions', 'Chuyển đổi / đơn', num, { best: 'max' }),
                col('cpa', 'Chi phí / chuyển đổi', vnd, { best: 'min' }),
                col('revenue', 'Doanh thu', vnd, { best: 'max' }),
                col('roas', 'ROI', times, { best: 'max' }),
              ]}
            />
          </Card>
          <div className="grid2">
            <Card title="Chi phí và doanh thu quảng cáo theo ngày" sub={`Các kênh đang chọn${data.prevRange ? ' · nét đứt là kỳ trước' : ''}`}>
              {data.daily.length > 1 ? <TimeLines data={byPicked(data.daily, ['Chi phí quảng cáo', 'Doanh thu quảng cáo'], p.sel)} keys={['Chi phí quảng cáo', 'Doanh thu quảng cáo']} prefix="" fmt={(v) => `${int(v)}₫`} /> : <p className="page-sub">Chưa đủ số theo ngày trong kỳ.</p>}
            </Card>
            <Card title="Tỉ trọng chi phí">
              {hasAny(rows, ['spend']) ? <Donut data={rows.filter((r: any) => r.spend)} nameKey="channel" valueKey="spend" fmt={(v) => `${int(v)}₫`} center="chi phí" /> : <p className="page-sub">Chưa có chi phí quảng cáo trong kỳ.</p>}
            </Card>
          </div>
          <Sources rows={rows} />
        </>
      )}
    </PageShell>
  );
}

// ---------- Bán hàng: tổng quan và so sánh đơn hàng theo kênh ----------

function salesPoints(rows: any[], hasPrev: boolean): string[] {
  const out: string[] = [];
  const orders = sumK(rows, 'orders');
  const rev = sumK(rows, 'revenue');
  if (orders > 0) {
    const top = topBy(rows, 'revenue');
    if (top.length) out.push(top.length === 1 ? `Chỉ ${top[0].channel} có doanh thu đơn trong kỳ: ${int(rev)}₫ từ ${int(orders)} đơn không hủy.` : `${top[0].channel} mang về nhiều doanh thu đơn nhất: ${int(top[0].revenue)}₫ (${pct((top[0].revenue / rev) * 100, 0)} tổng).`);
    const cr = rows.filter((r) => r.orders > 0 && r.cancelRate != null).sort((a, b) => b.cancelRate - a.cancelRate);
    if (cr.length) out.push(`Tỉ lệ hủy cao nhất: ${cr[0].channel} (${pct(cr[0].cancelRate, 1)}, ${int(cr[0].cancelled)} đơn hủy).`);
    const mv = biggestMove(rows, 'orders', hasPrev);
    if (mv) out.push(`Số đơn ${mv.r.channel} ${mv.diff > 0 ? 'tăng' : 'giảm'} ${int(Math.abs(mv.diff))} đơn so với kỳ trước, biến động lớn nhất trong các kênh.`);
  }
  if (!out.length) out.push('Chưa có đơn hàng của các kênh đang chọn trong kỳ.');
  return out;
}

export function SalesComparePage() {
  const f = useFilters();
  const all = f.range === 'all';
  const { data, loading, error } = useFetch<any>(`/api/report/sales?from=${all ? '' : f.from}&to=${all ? '' : f.to}&cmp=${f.cmp || 'prev'}`);
  const p = usePicked(data, 'rows');
  const rows = p.keep(data?.rows || []);
  const hp = !!data?.prevRange;
  const od = sumK(rows, 'orders'), cc = sumK(rows, 'cancelled'), rv = sumK(rows, 'revenue');
  const pod = sumPrev(rows, 'orders', hp), pcc = sumPrev(rows, 'cancelled', hp), prv = sumPrev(rows, 'revenue', hp);
  return (
    <PageShell crumbs={['Bán hàng', 'Tổng quan']} title="Tổng quan bán hàng" f={f}>
      <State loading={loading} error={error} />
      {data && (
        <div className="ov mn-page">
          <ChannelPicker p={p} />
          {!rows.length && <div className="state warn">Chọn ít nhất một kênh để so sánh.</div>}
          {rows.length > 0 && (
            <MnKpiGrid
              customKey="ov_sales"
              daily={byPicked(data.daily, ['Doanh thu'], p.sel)}
              items={[
                { label: 'Doanh thu đơn hàng', icon: '₫', value: vnd(rv), cur: rv, prev: prv, sk: 'Doanh thu' },
                { label: 'Số đơn', icon: '#', value: num(od), cur: od, prev: pod, sub: 'Đơn không hủy' },
                { label: 'Giá trị đơn trung bình', icon: '₫', value: vnd(ratio(rv, od)), cur: ratio(rv, od), prev: ratio(prv, pod), sub: 'Doanh thu / đơn không hủy' },
                { label: 'Đơn hủy', icon: '#', value: num(cc), cur: cc, prev: pcc, lower: true },
                { label: 'Tỉ lệ hủy', icon: '%', value: rate(ratio(cc * 100, od + cc)), cur: ratio(cc * 100, od + cc), prev: ratio(pcc != null ? pcc * 100 : null, pod != null && pcc != null ? pod + pcc : null), lower: true, sub: 'Đơn hủy / tổng đơn (kể cả hủy)' },
              ]}
            />
          )}
          <div className="op-row a">
            <Card className="ov-card" title="Doanh thu đơn hàng theo ngày" sub={`Đơn không hủy, các kênh đang chọn${hp ? ' · nét đứt là kỳ trước' : ''}`}>
              {data.daily.length > 1 ? <TimeLines data={byPicked(data.daily, ['Doanh thu'], p.sel)} keys={['Doanh thu']} prefix="" fmt={(v) => `${int(v)}₫`} /> : <p className="page-sub">Chưa đủ số theo ngày trong kỳ.</p>}
            </Card>
            <Card className="ov-card" title="Tỉ trọng doanh thu đơn hàng">
              {hasAny(rows, ['revenue']) ? <Donut data={rows.filter((r: any) => r.revenue)} nameKey="channel" valueKey="revenue" fmt={(v) => `${int(v)}₫`} center="doanh thu" /> : <p className="page-sub">Chưa có doanh thu đơn hàng trong kỳ.</p>}
            </Card>
          </div>
          <Card className="ov-card" title="So sánh đơn hàng theo kênh">
            <DataTable
              first={channelCol}
              rows={rows}
              total={totalRow(rows, ['orders', 'cancelled', 'revenue'], (l) => { const o = sumK(l, 'orders'), c = sumK(l, 'cancelled'); return { cancelRate: o + c ? (c / (o + c)) * 100 : null, aov: o ? sumK(l, 'revenue') / o : null }; }, hp)}
              cols={[
                col('orders', 'Số đơn', num, { best: 'max' }),
                col('cancelled', 'Đơn hủy', num),
                col('cancelRate', 'Tỉ lệ hủy', rate, { best: 'min' }),
                col('revenue', 'Doanh thu', vnd, { best: 'max' }),
                col('aov', 'Giá trị đơn trung bình', vnd, { best: 'max' }),
              ]}
            />
          </Card>
          {rows.length > 0 && <Card className="ov-card" title="Insights và nhận định" sub="Tính tự động theo quy tắc từ số của kỳ"><Points list={salesPoints(rows, hp)} /></Card>}
          <Sources rows={rows} />
        </div>
      )}
    </PageShell>
  );
}

// Dùng chung cho trang Paid Media Tổng quan (PaidOverview.tsx)
export { usePicked, ChannelPicker, Notes, Sources, kd, sumK, sumPrev, ratio, pairRatio, totalRow, col, channelCol, vnd, num, rate, times, isFxNote, byPicked };


export type MnKpi = { label: string; icon: string; value: string; cur?: number | null; prev?: number | null; sk?: string; lower?: boolean; sub?: string };
const MN_TONES = ['green', 'blue', 'orange', 'purple', 'rose', 'teal'];

/** Lưới KPI kiểu tổng quan: thẻ phẳng, mũi tên tăng giảm, sparkline khi có số theo ngày; vẫn áp cài đặt chỉ số theo customKey. */
export function MnKpiGrid({ items, extra = [], daily, customKey }: { items: MnKpi[]; extra?: MnKpi[]; daily?: any[]; customKey?: string }) {
  const all = [...items, ...extra].filter((k, i, a) => a.findIndex((x) => x.label === k.label) === i);
  const labels = all.map((k) => k.label);
  const defOn = items.map((k) => k.label);
  const lay = useKpiLayout(customKey, labels, defOn);
  useEffect(() => {
    if (customKey) registerKpiCatalog(customKey, labels, defOn);
  }, [customKey, labels.join('|'), defOn.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = customKey ? lay.visible.map((l) => all.find((k) => k.label === l)).filter(Boolean) as MnKpi[] : items;
  if (customKey && !shown.length) return <p className="page-sub" style={{ margin: '0 0 14px' }}>Đã tắt hết chỉ số của trang này trong Cài đặt.</p>;
  return (
    <div className="ov-kpis op-kpis">
      {shown.map((k, i) => (
        <OvKpi key={k.label} tone={MN_TONES[i % MN_TONES.length]} icon={k.icon} label={k.label} value={k.value} cur={k.cur ?? null} prev={k.prev ?? null} spark={daily && daily.length > 1 && k.sk ? daily : null} sk={(k.sk || 'total') as any} lower={k.lower} sub={k.sub} />
      ))}
    </div>
  );
}
export { autoInsights };
export { organicPoints, Points, hasAny };
