'use client';
import Link from 'next/link';
import { useState } from 'react';
import { CHANNELS } from '@/lib/platformConfig';
import { Bars, Card, DataTable, Donut, Insight, KpiGrid, PageShell, State, TimeLines, useFetch, useFilters } from './kit';
import { dec, deltaPct, dmyFull, int, pct } from './format';
import { useReportContext } from '@/lib/context';
import { lowerBetter } from './SheetReport';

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
    const good = lowerBetter(label) ? d < 0 : d > 0;
    return (
      <>
        {fmt(v)} <small className={'delta ' + (good ? 'up' : 'down')}>{d > 0 ? '↑' : '↓'}{pct(Math.abs(d), 0)}</small>
      </>
    );
  };
}
const col = (key: string, label: string, fmt: (v: number | null) => string, extra: any = {}) => ({ key, label, fmt: withDelta(fmt, key, label), ...extra });

function PrevNote({ range }: { range?: { from: string; to: string } | null }) {
  if (!range) return <p className="page-sub" style={{ margin: '0 0 10px' }}>Chọn một khoảng thời gian (7 ngày, tháng này…) để so sánh với kỳ trước.</p>;
  return <p className="page-sub" style={{ margin: '0 0 10px' }}>So sánh với {range.from} → {range.to}.</p>;
}

const channelCol = { key: 'channel', label: 'Kênh', fmt: (v: string, r: any) => <Link href={r.href}>{v}</Link> };

function Notes({ list }: { list?: string[] }) {
  if (!list?.length) return null;
  return (
    <>
      {list.map((n) => (
        <p key={n} className="page-sub" style={{ margin: '4px 0' }}>{n}</p>
      ))}
    </>
  );
}

function Sources({ rows }: { rows: { channel: string; source: string }[] }) {
  return (
    <Card title="Cột dữ liệu dùng cho từng kênh">
      <ul className="kv">
        {rows.map((r) => (
          <li key={r.channel}>
            <b>{r.channel}</b>
            <span>{r.source}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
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

export function ChannelOverviewPage() {
  const { f, channelLabel, data, loading, error } = useChannels(true);
  const t = data?.totals;
  const pt = data?.prevTotals;
  const k = (label: string, icon: string, cur: number, value: string, prev: number | null | undefined, extra: any = {}) => ({ label, icon, value, cur, prev: prev ?? null, lowerBetter: lowerBetter(label), ...extra });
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
          <PrevNote range={data.prevRange} />

          {/* ---- Tầng 1: số chốt ---- */}
          <KpiGrid
            items={[
              k('Tổng doanh thu', '₫', total, vnd(total), totalOf(pt), { hero: true, note: 'Organic + Paid Media' }),
              k('Doanh thu Organic', '₫', t.organicRevenue, vnd(t.organicRevenue), pt?.organicRevenue, { note: shareOf(t.organicRevenue, t) }),
              k('Doanh thu Paid Media', '₫', t.paidRevenue, vnd(t.paidRevenue), pt?.paidRevenue, { note: shareOf(t.paidRevenue, t) }),
              k('Chi phí quảng cáo', '₫', t.paidSpend, vnd(t.paidSpend), pt?.paidSpend, { note: total ? `${pct((t.paidSpend / total) * 100, 1)} tổng doanh thu` : 'Chưa có doanh thu' }),
              k('ROI Paid Media', '×', roi(t) ?? 0, dec(roi(t) ?? 0, 2), roi(pt), { note: 'Doanh thu Paid / chi phí' }),
            ]}
          />
          {shopNote && <p className="page-sub" style={{ margin: '0 0 12px' }}>{shopNote}</p>}

          <Card title="Điểm chính" sub="Tính tự động từ số liệu trong kỳ">
            <ul className="ov-points">
              {buildPoints(mix, t, pt).map((x) => <li key={x}>{x}</li>)}
            </ul>
            <p className="ov-fresh">
              <b>Cập nhật đến:</b>{' '}
              {mix.map((m, i) => (
                <span key={m.channel}>
                  {i > 0 && ' · '}
                  {m.channel} {m.lastDate ? dmyFull(m.lastDate) : <em>chưa nhập</em>}
                </span>
              ))}
            </p>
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
                {
                  key: 'links',
                  label: 'Chi tiết',
                  fmt: (_: any, r: any) => (r.organicHref ? <span className="ov-links"><Link href={r.organicHref}>Organic</Link>{r.paidHref && <> · <Link href={r.paidHref}>Paid</Link></>}</span> : ''),
                },
              ]}
            />
            <p className="ov-more">
              <Link href="/organic">So sánh kênh Organic →</Link>
              <Link href="/paid">So sánh kênh Paid Media →</Link>
            </p>
          </Card>

          <Notes list={data.notes} />
          {data.tiktokError && <div className="state err">TikTok: {data.tiktokError}</div>}
        </>
      )}
    </PageShell>
  );
}

// ---------- Chọn nhiều kênh để so sánh (không dùng chung bộ lọc kênh của Tổng quan) ----------

function usePicked(data: any) {
  const [picked, setPicked] = useState<string[] | null>(null);
  const mix: MixRow[] = data?.mix || [];
  const all = mix.map((m) => m.channel);
  const filled = mix.filter((m) => m.lastDate).map((m) => m.channel);
  const sel = picked ?? (filled.length ? filled : all);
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

// ---------- Organic: so sánh kênh ----------

export function OrganicComparePage() {
  const { f, data, loading, error } = useChannels();
  const p = usePicked(data);
  const rows = p.keep(data?.organic || []);
  return (
    <PageShell crumbs={['Organic', 'So sánh kênh']} title="So sánh kênh Organic" f={f}>
      <State loading={loading} error={error} />
      {data && (
        <>
          <ChannelPicker p={p} />
          {!rows.length && <div className="state warn">Chọn ít nhất một kênh để so sánh.</div>}
          <PrevNote range={data.prevRange} />
          <Insight>Lượt xem, tương tác, người theo dõi mới và doanh thu từ nội dung tự nhiên của Facebook, YouTube, TikTok và Shopee. Ô "—" là kênh không có cột đó trong Sheet.</Insight>
          <Card title="Bảng so sánh kênh Organic">
            <DataTable
              first={channelCol}
              rows={rows}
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
            <Card title="Lượt xem theo kênh">
              <Bars data={rows} x="channel" fmt={int} bars={[{ key: 'views', name: 'Lượt xem', color: '#0e7a48' }]} />
            </Card>
            <Card title="Doanh thu Organic theo kênh">
              <Bars data={rows} x="channel" fmt={(v) => `${int(v)}₫`} bars={[{ key: 'revenue', name: 'Doanh thu', color: '#10b981' }]} />
            </Card>
            <Card title="Tương tác theo kênh">
              <Bars data={rows} x="channel" fmt={int} bars={[{ key: 'engagement', name: 'Tương tác', color: '#0284c7' }]} />
            </Card>
            <Card title="Tỉ trọng doanh thu Organic">
              {hasAny(rows, ['revenue']) ? <Donut data={rows.filter((r: any) => r.revenue)} nameKey="channel" valueKey="revenue" fmt={(v) => `${int(v)}₫`} center="doanh thu" /> : <p className="page-sub">Chưa có doanh thu Organic trong kỳ.</p>}
            </Card>
          </div>
          <Sources rows={rows} />
          <Notes list={data.notes} />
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
    <PageShell crumbs={['Paid Media', 'So sánh kênh']} title="So sánh kênh Paid Media" f={f}>
      <State loading={loading} error={error} />
      {data && (
        <>
          <ChannelPicker p={p} />
          {!rows.length && <div className="state warn">Chọn ít nhất một kênh để so sánh.</div>}
          <PrevNote range={data.prevRange} />
          <Insight>
            Chi phí, phân phối và hiệu quả quảng cáo của Facebook Ads, YouTube Ads, TikTok GMV Max và Shopee Ads. CTR, CPC, CPM, CPA và ROI tính lại từ tổng của kỳ.
          </Insight>
          <Card title="Bảng so sánh kênh quảng cáo">
            <DataTable
              first={channelCol}
              rows={rows}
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
            <Card title="Chi phí và doanh thu theo kênh">
              <Bars data={rows} x="channel" fmt={(v) => `${int(v)}₫`} bars={[{ key: 'spend', name: 'Chi phí', color: '#d97706' }, { key: 'revenue', name: 'Doanh thu', color: '#0e7a48' }]} />
            </Card>
            <Card title="ROI theo kênh">
              <Bars data={rows} x="channel" fmt={(v) => dec(v, 2)} bars={[{ key: 'roas', name: 'ROI', color: '#0d9488' }]} />
            </Card>
            <Card title="Tỉ trọng chi phí">
              {hasAny(rows, ['spend']) ? <Donut data={rows.filter((r: any) => r.spend)} nameKey="channel" valueKey="spend" fmt={(v) => `${int(v)}₫`} center="chi phí" /> : <p className="page-sub">Chưa có chi phí quảng cáo trong kỳ.</p>}
            </Card>
            <Card title="Chi phí / chuyển đổi theo kênh">
              <Bars data={rows} x="channel" fmt={(v) => `${int(v)}₫`} bars={[{ key: 'cpa', name: 'Chi phí / chuyển đổi', color: '#7c3aed' }]} />
            </Card>
          </div>
          {data.daily.length > 1 && (
            <Card title="Chi phí và doanh thu quảng cáo theo ngày" sub="Cộng tất cả kênh, không theo lựa chọn ở trên">
              <TimeLines data={data.daily} keys={['Chi phí quảng cáo', 'Doanh thu quảng cáo']} prefix="" fmt={(v) => `${int(v)}₫`} />
            </Card>
          )}
          <Sources rows={rows} />
        </>
      )}
    </PageShell>
  );
}
