'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, LineChart, Pie, PieChart, Cell,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { PALETTE, addDays, deltaPct, dmy, dmyFull, int, money, pct, todayVN } from './format';
import { useReportContext } from '@/lib/context';
import { CHANNELS } from '@/lib/platformConfig';
import { registerKpiCatalog, useKpiLayout } from './KpiCustomize';
import { channelColor, deltaClass, metricDef, seriesColor } from '@/lib/metrics';
import { comparePeriod } from '@/lib/period';

/* ---------------- Bộ lọc ---------------- */
export type Filters = { from: string; to: string; cmp: 'prev' | 'yoy' | 'off'; range: string; qs: string };

export const RANGES: [string, string][] = [
  ['today', 'Ngày mới nhất'], ['yesterday', 'Ngày trước đó'], ['7', '7 ngày gần nhất'], ['14', '14 ngày gần nhất'], ['28', '28 ngày gần nhất'], ['30', '30 ngày gần nhất'],
  ['week', 'Tuần này'], ['lastweek', 'Tuần trước'], ['month', 'Tháng này'], ['lastmonth', 'Tháng trước'],
  ['quarter', 'Quý này'], ['lastquarter', 'Quý trước'], ['all', 'Tối đa'], ['custom', 'Tùy chọn…'],
];

const firstOfMonth = (iso: string, monthOffset = 0) => {
  const d = new Date(iso.slice(0, 7) + '-01T00:00:00Z');
  d.setUTCMonth(d.getUTCMonth() + monthOffset);
  return d.toISOString().slice(0, 10);
};

/** Quy đổi lựa chọn khoảng thời gian ra từ ngày - đến ngày (giờ Việt Nam). Neo theo ngày dữ liệu mới nhất nếu có. */
export function resolveRange(range: string, customFrom?: string | null, customTo?: string | null, anchor?: string, minBound?: string) {
  const today = anchor || todayVN(), yesterday = addDays(today, -1);
  // Khoảng N ngày kết thúc ở ngày dữ liệu mới nhất; chưa biết ngày đó thì kết thúc hôm qua (hôm nay thường chưa đủ số)
  const lastFull = anchor ? today : yesterday;
  // Tuần bắt đầu từ Thứ Hai
  const dow = (new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7;
  const weekStart = addDays(today, -dow);
  const qStart = (iso: string, offset = 0) => {
    const d = new Date(iso.slice(0, 7) + '-01T00:00:00Z');
    d.setUTCMonth(Math.floor(d.getUTCMonth() / 3) * 3 + offset * 3);
    return d.toISOString().slice(0, 10);
  };
  switch (range) {
    case 'today': return { from: today, to: today };
    case 'yesterday': return { from: yesterday, to: yesterday };
    case '7': case '14': case '28': case '30': return { from: addDays(lastFull, -(Number(range) - 1)), to: lastFull };
    case 'week': return { from: weekStart, to: today };
    case 'lastweek': return { from: addDays(weekStart, -7), to: addDays(weekStart, -1) };
    case 'month': return { from: firstOfMonth(today), to: today };
    case 'lastmonth': return { from: firstOfMonth(today, -1), to: addDays(firstOfMonth(today), -1) };
    case 'quarter': return { from: qStart(today), to: today };
    case 'lastquarter': return { from: qStart(today, -1), to: addDays(qStart(today), -1) };
    case 'all': return { from: minBound || '2000-01-01', to: anchor || '2099-12-31' };
    case 'custom': return { from: customFrom || addDays(lastFull, -29), to: customTo || lastFull };
    default: return { from: addDays(lastFull, -29), to: lastFull };
  }
}

export function useFilters(): Filters & { set: (p: Record<string, string | null>) => void } {
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const { minDate, maxDate } = useReportContext();
  // Mặc định xem tháng này và so với cùng kỳ tháng trước
  const range = sp.get('r') || 'month';
  const { from, to } = resolveRange(range, sp.get('f'), sp.get('t'), maxDate || undefined, minDate || undefined);
  const raw = sp.get('cmp');
  const cmp: Filters['cmp'] = raw === 'yoy' || raw === 'off' ? raw : 'prev';
  const qs = ['r', 'f', 't', 'cmp'].filter((k) => sp.get(k)).map((k) => `${k}=${sp.get(k)}`).join('&');
  const set = (p: Record<string, string | null>) => {
    const n = new URLSearchParams(sp.toString());
    Object.entries(p).forEach(([k, v]) => (v == null || v === '' ? n.delete(k) : n.set(k, v)));
    router.replace(`${path}?${n.toString()}`, { scroll: false });
  };
  return { from, to, cmp, range, qs, set };
}

const MONTH_NAMES = ['Th 1', 'Th 2', 'Th 3', 'Th 4', 'Th 5', 'Th 6', 'Th 7', 'Th 8', 'Th 9', 'Th 10', 'Th 11', 'Th 12'];
const DOW = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function monthShift(ym: string, n: number) {
  const d = new Date(ym + '-01T00:00:00Z');
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
}

function Month({ ym, from, to, picking, onPick, max }: { ym: string; from: string; to: string; picking: boolean; onPick: (d: string) => void; max: string }) {
  const first = new Date(ym + '-01T00:00:00Z');
  const lead = (first.getUTCDay() + 6) % 7; // tuần bắt đầu từ Thứ Hai như màn hình Poscake
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`)];
  while (cells.length % 7) cells.push(null);
  return (
    <div className="cal">
      <div className="cal-title">{MONTH_NAMES[first.getUTCMonth()]} {first.getUTCFullYear()}</div>
      <div className="cal-grid">
        {DOW.map((d) => <span key={d} className="dow">{d}</span>)}
        {cells.map((d, i) => d ? (
          <button key={i} type="button" disabled={d > max} className={'day' + (d >= from && d <= to ? ' in' : '') + (d === from || d === to ? ' edge' : '')} onClick={() => onPick(d)}>{Number(d.slice(8))}</button>
        ) : <span key={i} />)}
      </div>
      {picking && <div className="cal-hint">Chọn ngày kết thúc</div>}
    </div>
  );
}

function DateRangePicker({ f }: { f: ReturnType<typeof useFilters> }) {
  const { minDate, maxDate } = useReportContext();
  const [open, setOpen] = useState(false);
  const today = maxDate || todayVN();
  const [draft, setDraft] = useState({ from: f.from, to: f.to > today ? today : f.to, range: f.range });
  const [month, setMonth] = useState(f.from.slice(0, 7) < '2000-01' ? today.slice(0, 7) : f.from.slice(0, 7));
  const [picking, setPicking] = useState(false);
  const openIt = () => {
    const safeTo = f.to === '2099-12-31' ? today : f.to;
    setDraft({ from: f.from, to: safeTo, range: f.range });
    setMonth(f.range === 'all' ? monthShift(today.slice(0, 7), -1) : f.from.slice(0, 7));
    setPicking(false);
    setOpen(true);
  };
  const label = RANGES.find((r) => r[0] === f.range && r[0] !== 'custom')?.[1];
  const displayTo = f.to === '2099-12-31' ? today : f.to;
  const text = f.range === 'all'
    ? (minDate ? `${dmyFull(minDate)} – ${dmyFull(displayTo)}` : `Tối đa (đến ${dmyFull(displayTo)})`)
    : `${dmyFull(f.from)} – ${dmyFull(displayTo)}`;
  const pickPreset = (k: string) => {
    if (k === 'custom') { setDraft((d) => ({ ...d, range: 'custom' })); return; }
    const r = resolveRange(k, undefined, undefined, maxDate || undefined, minDate || undefined);
    setDraft({ from: r.from, to: r.to === '2099-12-31' ? today : r.to, range: k });
    setMonth(k === 'all' ? monthShift(today.slice(0, 7), -1) : r.from.slice(0, 7));
    setPicking(false);
  };
  const pickDay = (d: string) => {
    if (!picking) { setDraft({ from: d, to: d, range: 'custom' }); setPicking(true); }
    else { setDraft((x) => ({ from: d < x.from ? d : x.from, to: d < x.from ? x.from : d, range: 'custom' })); setPicking(false); }
  };
  const apply = () => {
    if (draft.range === 'custom') f.set({ r: 'custom', f: draft.from, t: draft.to });
    else f.set({ r: draft.range, f: null, t: null });
    setOpen(false);
  };
  return (
    <div className="drp">
      <button type="button" className="drp-btn" onClick={openIt}>
        <span className="cal-ic">▦</span>
        {label ? <b>{label}</b> : null}
        <span>{text}</span>
      </button>
      {open && (
        <>
          <div className="drp-back" onClick={() => setOpen(false)} />
          <div className="drp-pop">
            <div className="drp-list">
              {RANGES.map(([k, l]) => <button key={k} type="button" className={draft.range === k ? 'on' : ''} onClick={() => pickPreset(k)}>{l}</button>)}
            </div>
            <div className="drp-main">
              <div className="drp-inputs">
                <input value={draft.range === 'all' ? '' : draft.from} placeholder="Từ ngày" type="date" onChange={(e) => e.target.value && setDraft({ from: e.target.value, to: draft.to < e.target.value ? e.target.value : draft.to, range: 'custom' })} />
                <span>→</span>
                <input value={draft.to} type="date" onChange={(e) => e.target.value && setDraft({ from: draft.from > e.target.value ? e.target.value : draft.from, to: e.target.value, range: 'custom' })} />
              </div>
              <div className="drp-cals">
                <button type="button" className="nav" onClick={() => setMonth(monthShift(month, -12))}>«</button>
                <button type="button" className="nav" onClick={() => setMonth(monthShift(month, -1))}>‹</button>
                <Month ym={month} from={draft.from} to={draft.to} picking={picking} onPick={pickDay} max={today} />
                <Month ym={monthShift(month, 1)} from={draft.from} to={draft.to} picking={picking} onPick={pickDay} max={today} />
                <button type="button" className="nav" onClick={() => setMonth(monthShift(month, 1))}>›</button>
                <button type="button" className="nav" onClick={() => setMonth(monthShift(month, 12))}>»</button>
              </div>
              <div className="drp-foot">
                <span className="muted">Giờ Việt Nam · {dmyFull(draft.from)} – {dmyFull(draft.to)}</span>
                <span><button type="button" onClick={() => setOpen(false)}>Đóng</button> <button type="button" className="primary" onClick={apply}>Áp dụng</button></span>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function compareText(f: ReturnType<typeof useFilters>) {
  const pr = comparePeriod(f.from, f.to, f.cmp);
  if (!pr) return f.cmp === 'off' ? '' : 'Xem toàn bộ dữ liệu nên không có kỳ so sánh';
  return `So với ${dmyFull(pr.from)} – ${dmyFull(pr.to)}`;
}

export function FilterBar({ f, compare = true }: { f: ReturnType<typeof useFilters>; compare?: boolean }) {
  return (
    <div className="filters-card">
      <div className="filters">
        <span className="flabel">Kỳ báo cáo</span>
        <DateRangePicker f={f} />
        {compare && (
          <>
            <label className="switch">
              <input type="checkbox" checked={f.cmp !== 'off'} onChange={(e) => f.set({ cmp: e.target.checked ? null : 'off' })} />
              <i /> So sánh với
            </label>
            {f.cmp !== 'off' && (
              <>
                <select value={f.cmp} onChange={(e) => f.set({ cmp: e.target.value === 'prev' ? null : e.target.value })}>
                  <option value="prev">Kỳ trước</option>
                  <option value="yoy">Cùng kỳ năm trước</option>
                </select>
                <span className="muted cmp-txt">{compareText(f)}</span>
              </>
            )}
          </>
        )}
        <button className="ghost" onClick={() => f.set({ r: null, f: null, t: null, cmp: null })}>Đặt lại bộ lọc</button>
      </div>
    </div>
  );
}

export function useFetch<T = any>(url: string | null) {
  const { buildApiQuery } = useReportContext();
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const wsQuery = buildApiQuery();

  useEffect(() => {
    if (!url) return;
    let alive = true;
    setLoading(true);
    const sep = url.includes('?') ? '&' : '?';
    const fullUrl = wsQuery ? `${url}${sep}${wsQuery}` : url;
    fetch(fullUrl)
      .then((r) => r.json())
      .then((j) => {
        if (!alive) return;
        if (j.error) setError(j.error);
        else {
          setError('');
          setData(j);
        }
      })
      .catch((e) => alive && setError(String(e)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [url, wsQuery]);

  return { data, loading, error };
}


export function PageShell({ crumbs, title, children, f, compare, channels, adPlatforms }: { crumbs: string[]; title: string; children: React.ReactNode; f?: ReturnType<typeof useFilters>; compare?: boolean; channels?: boolean; adPlatforms?: boolean }) {
  const { channel, setChannel, channelLabel, platform, setPlatform, triggerRefresh } = useReportContext();
  return (
    <div className="page">
      <div className="topbar">
        <div className="crumbs">
          {crumbs.map((c, i) => (
            <span key={i} className={i === crumbs.length - 1 ? 'cur' : ''}>
              {c}{i < crumbs.length - 1 ? ' › ' : ''}
            </span>
          ))}
        </div>
        <div className="top-actions">
          {channels && <span className="top-pill">{channelLabel}</span>}
          <button type="button" className="top-pill ai-btn" onClick={triggerRefresh}>↻ Đồng bộ dữ liệu</button>
        </div>
      </div>
      <div className="page-head">
        <div>
          <h1>{title}</h1>
        </div>
      </div>
      {f && <FilterBar f={f} compare={compare} />}
      {f && <FreshnessBar f={f} />}
      {channels && (
        <div className="channel-bar" role="group" aria-label="Chọn kênh">
          {CHANNELS.map((c) => (
            <button key={c.id} type="button" className={'ch-pill' + (channel === c.id ? ' on' : '')} aria-pressed={channel === c.id} onClick={() => setChannel(c.id)}>
              <span className="ch-dot" style={{ background: channel === c.id ? '#86efac' : c.color }} />
              {c.label}
            </button>
          ))}
        </div>
      )}
      {adPlatforms && (
        <div className="channel-bar" role="group" aria-label="Chọn nền tảng quảng cáo">
          {CHANNELS.filter((c) => c.id === 'facebook' || c.id === 'youtube').map((c) => (
            <button key={c.id} type="button" className={'ch-pill' + (platform === c.id ? ' on' : '')} aria-pressed={platform === c.id} onClick={() => setPlatform(c.id as 'facebook' | 'youtube')}>
              <span className="ch-dot" style={{ background: platform === c.id ? '#86efac' : c.color }} />
              {c.label} Ads
            </button>
          ))}
        </div>
      )}
      {children}
    </div>
  );
}

const FRESH_PLATFORMS = ['TikTok', 'Facebook', 'YouTube', 'Shopee'];
const isIso = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);
const maxIso = (list: unknown[]) => list.filter(isIso).sort().pop() || null;

/** Dòng "dữ liệu đến ngày" cho từng nền tảng, kèm cảnh báo ngày bị thiếu trong kỳ đang xem. */
function FreshnessBar({ f }: { f: ReturnType<typeof useFilters> }) {
  const all = f.range === 'all';
  const { data } = useFetch<{ sources: any[] }>(`/api/sources?from=${all ? '' : f.from}&to=${all ? '' : f.to}`);
  const sources = data?.sources;
  if (!sources?.length) return null;
  const end = all ? null : f.to > todayVN() ? todayVN() : f.to;
  const plats = FRESH_PLATFORMS.map((name) => {
    const list = sources.filter((x) => x.platform === name);
    const has = list.some((x) => x.lastDate);
    const date = maxIso(list.map((x) => x.dataDate ?? x.lastDate));
    return { name, has, date };
  });
  const overall = maxIso(plats.map((x) => x.date));
  const gaps = sources.filter((x) => Array.isArray(x.gaps) && x.gaps.length);
  return (
    <>
      <div className="fresh-bar" role="status">
        <span>Dữ liệu đến <b>{overall ? dmyFull(overall) : 'chưa có'}</b></span>
        {plats.map((x) => {
          const stale = x.date && end && x.date < end;
          return (
            <span key={x.name} className={'fb-src' + (!x.has ? ' none' : stale ? ' stale' : '')}>
              <i aria-hidden="true" />
              {x.name} {!x.has ? 'chưa nhập' : x.date ? `đến ${dmy(x.date)}` : 'có dữ liệu'}
            </span>
          );
        })}
      </div>
      {gaps.length > 0 && (
        <div className="fresh-warn">
          Thiếu ngày trong kỳ:{' '}
          {gaps.map((x, i) => (
            <span key={x.key}>
              {i > 0 && ' · '}
              {x.title.includes(x.platform) ? x.title : `${x.platform} ${x.title}`} thiếu {x.gaps.length} ngày ({x.gaps.slice(0, 3).map(dmy).join(', ')}{x.gaps.length > 3 ? '…' : ''})
            </span>
          ))}
        </div>
      )}
    </>
  );
}

export function State({ loading, error }: { loading: boolean; error: string; empty?: boolean }) {
  if (error) return <div className="state err">Lỗi: {error}</div>;
  if (loading) return <div className="state">Đang tải dữ liệu…</div>;
  return null;
}

/* ---------------- KPI ---------------- */
export type KpiDef = {
  label: string; icon?: string; value: string; sub?: string; cur?: number | null; prev?: number | null; prevValue?: string; lowerBetter?: boolean; spark?: string; hero?: boolean; note?: React.ReactNode;
};

function KpiGlyph({ icon }: { icon?: string }) {
  const p = { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (icon) {
    case '₫': return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="M14.5 9a2.5 2.5 0 0 0-5 0c0 2 5 2 5 4a2.5 2.5 0 0 1-5 0M12 6v12" /></svg>;
    case '#': return <svg {...p}><circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" /><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6" /></svg>;
    case '◔': return <svg {...p}><path d="M21.21 15.89A10 10 0 1 1 8 2.83" /><path d="M22 12A10 10 0 0 0 12 2v10z" /></svg>;
    case '%':
    case '％': return <svg {...p}><line x1="19" y1="5" x2="5" y2="19" /><circle cx="6.5" cy="6.5" r="2.5" /><circle cx="17.5" cy="17.5" r="2.5" /></svg>;
    case '×': return <svg {...p}><polyline points="22 7 13.5 15.5 8.5 10.5 2 17" /><polyline points="16 7 22 7 22 13" /></svg>;
    case '÷':
    case 'Ø': return <svg {...p}><rect x="2" y="5" width="20" height="14" rx="2" /><line x1="2" y1="10" x2="22" y2="10" /></svg>;
    case '✉': return <svg {...p}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>;
    case '✓': return <svg {...p}><polyline points="20 6 9 17 4 12" /></svg>;
    case '↩': return <svg {...p}><polyline points="9 14 4 9 9 4" /><path d="M20 20v-7a4 4 0 0 0-4-4H4" /></svg>;
    case '☺': return <svg {...p}><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>;
    case '↗': return <svg {...p}><path d="M7 17L17 7" /><path d="M7 7h10v10" /></svg>;
    default: return <svg {...p}><path d="M3 3v18h18" /><path d="m19 9-5 5-4-4-3 3" /></svg>;
  }
}

/**
 * Lưới KPI. Có `customKey` thì áp cài đặt chỉ số (bật/tắt, thứ tự) chỉnh ở trang Cài đặt;
 * `extra` là các chỉ số tắt sẵn, bật lên khi cần.
 */
export function KpiGrid({ items, daily, customKey, extra = [] }: { items: KpiDef[]; daily?: any[]; customKey?: string; extra?: KpiDef[] }) {
  const all = [...items, ...extra].filter((k, i, arr) => arr.findIndex((x) => x.label === k.label) === i);
  const lay = useKpiLayout(customKey, all.map((k) => k.label), items.map((k) => k.label));
  useEffect(() => {
    if (customKey) registerKpiCatalog(customKey, all.map((k) => k.label), items.map((k) => k.label));
  }, [customKey, all.map((k) => k.label).join('|'), items.map((k) => k.label).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const hasHero = items.some((k) => k.hero);
  const shown = customKey ? lay.visible.map((l, i) => ({ ...all.find((k) => k.label === l)!, hero: hasHero && i === 0 })) : items;
  return (
    <>
      {customKey && !shown.length && <p className="page-sub" style={{ margin: '0 0 14px' }}>Đã tắt hết chỉ số của trang này trong Cài đặt.</p>}
      <KpiCards items={shown} daily={daily} />
    </>
  );
}

function KpiCards({ items, daily }: { items: KpiDef[]; daily?: any[] }) {
  if (!items.length) return null;
  return (
    <div className="kpis">
      {items.map((k) => {
        const d = k.cur != null ? deltaPct(k.cur, k.prev) : null;
        const def = metricDef(k.label);
        return (
          <div key={k.label} className={'kpi' + (k.hero ? ' hero' : '')}>
            <div className="kpi-top">
              <i aria-hidden="true"><KpiGlyph icon={k.icon} /></i><span>{k.label}</span>
              {def && <span className="kpi-info" tabIndex={0} role="note" aria-label={def.note} data-tip={def.note}>?</span>}
            </div>
            <div className="kpi-val">{k.value}</div>
            {d != null && (
              <div className={'delta ' + deltaClass(k.label, d, k.lowerBetter)}>
                {d > 0 ? '↑' : d < 0 ? '↓' : ''} {pct(Math.abs(d))}
                <small className="prev">{k.prevValue ? `Kỳ trước: ${k.prevValue}` : 'so với kỳ trước'}</small>
              </div>
            )}
            {k.sub && <div className="kpi-sub">{k.sub}</div>}
            {k.note && <div className="kpi-sub">{k.note}</div>}
            {k.spark && daily && daily.length > 1 && (
              <div className="spark">
                <ResponsiveContainer width="100%" height={28}>
                  <AreaChart data={daily} margin={{ top: 2, bottom: 0, left: 0, right: 0 }}>
                    <Area type="monotone" dataKey={k.spark} stroke="#15803d" fill="rgba(21,128,61,.14)" strokeWidth={1.75} dot={false} isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function Insight({ children }: { children: React.ReactNode }) {
  return <div className="insight">{children}</div>;
}

export function Card({ title, sub, children, right, className = '' }: { title: string; sub?: string; children: React.ReactNode; right?: React.ReactNode; className?: string }) {
  return (
    <section className={'card ' + className}>
      <header><div><h3>{title}</h3>{sub && <p>{sub}</p>}</div>{right}</header>
      {children}
    </section>
  );
}

/* ---------------- Biểu đồ ---------------- */
const tip = { contentStyle: { borderRadius: 8, border: '1px solid #e6e8ee', fontSize: 12 } };

export const PREV_SUFFIX = ' · kỳ trước';

/** Đường theo ngày. Dữ liệu có khoá `<tên> · kỳ trước` thì vẽ thêm đường nét đứt cùng màu cho kỳ so sánh. */
export function TimeLines({ data, keys, prefix, fmt = money, height = 280 }: { data: any[]; keys: string[]; prefix: string; fmt?: (v: number) => string; height?: number }) {
  const hasPrev = (k: string) => data.some((d) => d[`${prefix}${k}${PREV_SUFFIX}`] != null);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#eef0f4" vertical={false} />
        <XAxis dataKey="date" tickFormatter={dmy} tick={{ fontSize: 11 }} minTickGap={24} />
        <YAxis tickFormatter={fmt} tick={{ fontSize: 11 }} width={92} />
        <Tooltip {...tip} labelFormatter={(l) => dmyFull(String(l))} formatter={(v: any) => fmt(Number(v))} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        {keys.map((k, i) => <Line key={k} type="monotone" dataKey={`${prefix}${k}`} name={k} stroke={seriesColor(k, PALETTE[i % PALETTE.length])} strokeWidth={2} dot={false} isAnimationActive={false} />)}
        {keys.filter(hasPrev).map((k) => <Line key={k + PREV_SUFFIX} type="monotone" dataKey={`${prefix}${k}${PREV_SUFFIX}`} name={k + PREV_SUFFIX} stroke={seriesColor(k, PALETTE[keys.indexOf(k) % PALETTE.length])} strokeOpacity={0.5} strokeDasharray="5 4" strokeWidth={1.5} dot={false} connectNulls isAnimationActive={false} />)}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function Donut({ data, nameKey, valueKey, fmt = money, center }: { data: any[]; nameKey: string; valueKey: string; fmt?: (v: number) => string; center?: string }) {
  const total = data.reduce((s, d) => s + (d[valueKey] || 0), 0);
  return (
    <div className="donut">
      <div className="donut-chart">
        <ResponsiveContainer width="100%" height={200}>
          <PieChart>
            <Pie data={data} dataKey={valueKey} nameKey={nameKey} innerRadius={58} outerRadius={88} paddingAngle={1} isAnimationActive={false}>
              {data.map((d, i) => <Cell key={i} fill={channelColor(String(d[nameKey]), PALETTE[i % PALETTE.length])} />)}
            </Pie>
            <Tooltip {...tip} formatter={(v: any) => fmt(Number(v))} />
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-center"><b>{fmt(total)}</b><span>{center}</span></div>
      </div>
      <ul className="legend">
        {data.map((d, i) => (
          <li key={i} title={fmt(d[valueKey])}><i style={{ background: channelColor(String(d[nameKey]), PALETTE[i % PALETTE.length]) }} /><span>{d[nameKey]}</span><small className="legend-val">{fmt(d[valueKey])}</small><b>{total ? pct((d[valueKey] / total) * 100) : '–'}</b></li>
        ))}
      </ul>
    </div>
  );
}

export function Bars({ data, x, bars, fmt = money, height = 260, rotate }: { data: any[]; x: string; bars: { key: string; name: string; color?: string }[]; fmt?: (v: number) => string; height?: number; rotate?: boolean }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: rotate ? 40 : 0 }}>
        <CartesianGrid stroke="#eef0f4" vertical={false} />
        <XAxis dataKey={x} tick={{ fontSize: 11 }} interval={0} angle={rotate ? -30 : 0} textAnchor={rotate ? 'end' : 'middle'} height={rotate ? 60 : 30} />
        <YAxis tickFormatter={fmt} tick={{ fontSize: 11 }} width={92} />
        <Tooltip {...tip} formatter={(v: any) => fmt(Number(v))} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        {bars.map((b, i) => <Bar key={b.key} dataKey={b.key} name={b.name} fill={b.color || seriesColor(b.name, PALETTE[i % PALETTE.length])} radius={[4, 4, 0, 0]} isAnimationActive={false} />)}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function SpendRevenueDaily({ daily }: { daily: any[] }) {
  return (
    <ResponsiveContainer width="100%" height={280}>
      <ComposedChart data={daily} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#eef0f4" vertical={false} />
        <XAxis dataKey="date" tickFormatter={dmy} tick={{ fontSize: 11 }} minTickGap={24} />
        <YAxis yAxisId="l" tickFormatter={money} tick={{ fontSize: 11 }} width={92} />
        <YAxis yAxisId="r" orientation="right" tickFormatter={(v) => v.toFixed(1)} tick={{ fontSize: 11 }} width={36} />
        <Tooltip {...tip} labelFormatter={(l) => dmyFull(String(l))} formatter={(v: any, n: any) => (n === 'ROI' ? Number(v).toFixed(2) : money(Number(v)))} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar yAxisId="l" dataKey="spend" name="Ngân sách" fill="#bbf7d0" radius={[3, 3, 0, 0]} isAnimationActive={false} />
        <Bar yAxisId="l" dataKey="revenue" name="Doanh thu" fill="#15803d" radius={[3, 3, 0, 0]} isAnimationActive={false} />
        <Line yAxisId="r" type="monotone" dataKey="roas" name="ROI" stroke="#052216" strokeWidth={2} dot={false} isAnimationActive={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/** Danh sách thanh so sánh: thanh đỏ = tốt nhất */
export function RankBars({ rows, label, value, fmt, better }: { rows: any[]; label: string; value: string; fmt: (v: number) => string; better: 'min' | 'max' }) {
  const valid = rows.filter((r) => r[value] > 0);
  const best = valid.length ? (better === 'min' ? Math.min(...valid.map((r) => r[value])) : Math.max(...valid.map((r) => r[value]))) : null;
  const max = Math.max(1, ...rows.map((r) => r[value] || 0));
  return (
    <div className="rank">
      {rows.map((r) => (
        <div key={r.k ?? r[label]} className="rank-row">
          <div className="rank-name" title={r[label]}>{r[label]}</div>
          <div className="rank-bar"><div className={r[value] === best ? 'best' : ''} style={{ width: `${((r[value] || 0) / max) * 100}%` }} /></div>
          <b>{r[value] > 0 ? fmt(r[value]) : '–'}</b>
        </div>
      ))}
    </div>
  );
}

/* ---------------- Bảng ---------------- */
export type Col = { key: string; label: string; group?: string; fmt?: (v: any, row: any) => React.ReactNode; best?: 'min' | 'max'; w?: number; align?: 'left' | 'right' };

export function DataTable({ cols, rows, total, first, search, maxRows = 500 }: { cols: Col[]; rows: any[]; total?: any; first: Col; search?: boolean; maxRows?: number }) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [term, setTerm] = useState('');
  const view = useMemo(() => {
    let r = rows;
    if (term) r = r.filter((x) => String(x[first.key] ?? '').toLowerCase().includes(term.toLowerCase()));
    // Ô trống ("—") luôn xếp cuối, bất kể chiều sắp xếp
    if (sort) r = [...r].sort((a, b) => {
      const x = a[sort.key], y = b[sort.key];
      if (x == null || y == null) return x == null && y == null ? 0 : x == null ? 1 : -1;
      return (x > y ? 1 : x < y ? -1 : 0) * sort.dir;
    });
    return r.slice(0, maxRows);
  }, [rows, sort, term, first.key, maxRows]);
  const bests = useMemo(() => {
    const m: Record<string, number> = {};
    cols.forEach((c) => {
      if (!c.best) return;
      const v = rows.map((r) => r[c.key]).filter((x) => typeof x === 'number' && x > 0);
      if (v.length > 1) m[c.key] = c.best === 'min' ? Math.min(...v) : Math.max(...v);
    });
    return m;
  }, [rows, cols]);
  const groups: { name: string; span: number }[] = [];
  cols.forEach((c) => { const g = c.group || ''; if (groups.length && groups[groups.length - 1].name === g) groups[groups.length - 1].span++; else groups.push({ name: g, span: 1 }); });
  const toggle = (key: string) => setSort((s) => (s?.key === key ? { key, dir: (-s.dir as 1 | -1) } : { key, dir: -1 }));
  const th = (c: Col) => {
    const def = metricDef(c.label);
    const on = sort?.key === c.key;
    return (
      <th
        key={c.key}
        className={c.align === 'left' ? 'l' : ''}
        tabIndex={0}
        aria-sort={on ? (sort!.dir === -1 ? 'descending' : 'ascending') : 'none'}
        title={def ? `${def.note} Bấm để sắp xếp.` : 'Bấm để sắp xếp'}
        onClick={() => toggle(c.key)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(c.key); } }}
      >
        <span className={def ? 'th-def' : ''}>{c.label}</span>{on ? (sort!.dir === -1 ? ' ↓' : ' ↑') : ''}
      </th>
    );
  };
  return (
    <div>
      {search && <input className="search" placeholder="Tìm theo tên…" value={term} onChange={(e) => setTerm(e.target.value)} />}
      <div className="tablewrap">
        <table>
          <thead>
            {groups.some((g) => g.name) && <tr className="grp"><th />{groups.map((g, i) => <th key={i} colSpan={g.span}>{g.name}</th>)}</tr>}
            <tr>{th({ ...first, align: 'left' })}{cols.map(th)}</tr>
          </thead>
          <tbody>
            {view.map((r, i) => (
              <tr key={r.k ?? i}>
                <td className="l first" title={String(r[first.key] ?? '')}>{first.fmt ? first.fmt(r[first.key], r) : r[first.key]}</td>
                {cols.map((c) => (
                  <td key={c.key} className={bests[c.key] != null && r[c.key] === bests[c.key] ? 'best' : ''}>{c.fmt ? c.fmt(r[c.key], r) : r[c.key]}</td>
                ))}
              </tr>
            ))}
          </tbody>
          {total && (
            <tfoot>
              <tr><td className="l first">Tổng</td>{cols.map((c) => <td key={c.key}>{c.fmt ? c.fmt(total[c.key], total) : total[c.key]}</td>)}</tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}

export { int, money, pct };
