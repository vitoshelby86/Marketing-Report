'use client';
import Link from 'next/link';
import { useState } from 'react';
import { CHANNELS } from '@/lib/platformConfig';
import { Card, DataTable, Donut, KpiGrid, PREV_SUFFIX, PageShell, State, TimeLines, useFetch, useFilters } from './kit';
import { dec, deltaPct, int, pct } from './format';
import { useReportContext } from '@/lib/context';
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

  return (
    <PageShell crumbs={['Tổng quan']} title={`Tổng quan · ${channelLabel}`} f={f} channels>
      <State loading={loading} error={error} />
      {t && (
        <>

          {/* ---- Tầng 1: số chốt ---- */}
          <KpiGrid
            items={[
              kd('Tổng doanh thu', '₫', total, vnd, totalOf(pt), { hero: true, note: 'Organic + Paid Media' }),
              kd('Doanh thu Organic', '₫', t.organicRevenue, vnd, pt?.organicRevenue ?? null, { note: shareOf(t.organicRevenue, t) }),
              kd('Doanh thu Paid Media', '₫', t.paidRevenue, vnd, pt?.paidRevenue ?? null, { note: shareOf(t.paidRevenue, t) }),
              kd('Chi phí quảng cáo', '₫', t.paidSpend, vnd, pt?.paidSpend ?? null, { note: total ? `${pct((t.paidSpend / total) * 100, 1)} tổng doanh thu` : 'Chưa có doanh thu' }),
              kd('ROI Paid Media', '×', roi(t), times, roi(pt), { note: 'Doanh thu Paid / chi phí' }),
            ]}
          />
          {shopNote && <p className="page-sub" style={{ margin: '0 0 12px' }}>{shopNote}</p>}
          <Notes list={data.notes} />

          <GoalCard f={f} mix={mix} t={t} channel={channel} />

          <Card title="Điểm chính" sub="Tính tự động từ số liệu trong kỳ">
            <ul className="ov-points">
              {buildPoints(mix, t, pt).map((x) => <li key={x}>{x}</li>)}
            </ul>
          </Card>

          {/* ---- Tầng 2: bảng kênh ---- */}
          <Card title="Doanh thu và chi phí theo kênh" sub={pt ? 'Kèm % thay đổi so với kỳ trước · bấm tên kênh để xem chi tiết' : 'Bấm tên kênh để xem chi tiết'}>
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
                mcol('organicRevenue', 'Doanh thu Organic', vnd, { best: 'max' }),
                mcol('paidRevenue', 'Doanh thu Paid', vnd, { best: 'max' }),
                mcol('total', 'Tổng doanh thu', vnd, { best: 'max' }),
                { key: 'share', label: 'Tỉ trọng', fmt: dash((v) => rate(v)) },
                mcol('spend', 'Chi phí quảng cáo', vnd),
                mcol('roi', 'ROI', times, { best: 'max' }),
              ]}
            />
            <p className="ov-more">
              <Link href="/organic">Tổng quan Organic →</Link>
              <Link href="/paid">Tổng quan Paid Media →</Link>
            </p>
          </Card>

          {data.daily.length > 1 && (
            <Card title="Doanh thu và chi phí theo ngày" sub={`Kênh có số theo ngày; video TikTok không có số theo ngày${pt ? ' · nét đứt là kỳ trước' : ''}`}>
              <TimeLines data={byPicked(data.daily, ['Doanh thu organic', 'Doanh thu quảng cáo', 'Chi phí quảng cáo'], CHANNELS.map((c) => c.label))} keys={['Doanh thu organic', 'Doanh thu quảng cáo', 'Chi phí quảng cáo']} prefix="" fmt={(v) => `${int(v)}₫`} />
            </Card>
          )}

          {data.tiktokError && <div className="state err">TikTok: {data.tiktokError}</div>}
        </>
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
        <>
          <ChannelPicker p={p} />
          {!rows.length && <div className="state warn">Chọn ít nhất một kênh để so sánh.</div>}
          {rows.length > 0 && (
            <KpiGrid
              customKey="ov_sales"
              items={[
                kd('Doanh thu đơn hàng', '₫', rv, vnd, prv, { hero: true }),
                kd('Số đơn', '#', od, num, pod, { note: 'Đơn không hủy' }),
                kd('Giá trị đơn trung bình', '₫', ratio(rv, od), vnd, ratio(prv, pod), { note: 'Doanh thu / đơn không hủy' }),
                kd('Đơn hủy', '#', cc, num, pcc),
                kd('Tỉ lệ hủy', '%', ratio(cc * 100, od + cc), rate, ratio(pcc != null ? pcc * 100 : null, pod != null && pcc != null ? pod + pcc : null), { note: 'Đơn hủy / tổng đơn (kể cả hủy)' }),
              ]}
            />
          )}
          {rows.length > 0 && <Points list={salesPoints(rows, hp)} />}
          <Card title="So sánh đơn hàng theo kênh">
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
          <div className="grid2">
            <Card title="Doanh thu đơn hàng theo ngày" sub={`Đơn không hủy, các kênh đang chọn${hp ? ' · nét đứt là kỳ trước' : ''}`}>
              {data.daily.length > 1 ? <TimeLines data={byPicked(data.daily, ['Doanh thu'], p.sel)} keys={['Doanh thu']} prefix="" fmt={(v) => `${int(v)}₫`} /> : <p className="page-sub">Chưa đủ số theo ngày trong kỳ.</p>}
            </Card>
            <Card title="Tỉ trọng doanh thu đơn hàng">
              {hasAny(rows, ['revenue']) ? <Donut data={rows.filter((r: any) => r.revenue)} nameKey="channel" valueKey="revenue" fmt={(v) => `${int(v)}₫`} center="doanh thu" /> : <p className="page-sub">Chưa có doanh thu đơn hàng trong kỳ.</p>}
            </Card>
          </div>
          <Sources rows={rows} />
        </>
      )}
    </PageShell>
  );
}
