'use client';
import Link from 'next/link';
import { Bars, Card, DataTable, Donut, Insight, KpiGrid, PageShell, State, TimeLines, useFetch, useFilters } from './kit';
import { dec, deltaPct, int, pct } from './format';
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

// ---------- Tổng quan: Organic vs Paid ----------

export function ChannelOverviewPage() {
  const { f, channelLabel, data, loading, error } = useChannels(true);
  const t = data?.totals;
  const pt = data?.prevTotals;
  const k = (label: string, icon: string, cur: number, value: string, prev: number | null | undefined, extra: any = {}) => ({ label, icon, value, cur, prev: prev ?? null, lowerBetter: lowerBetter(label), ...extra });
  const roi = (x: any) => (x?.paidSpend ? x.paidRevenue / x.paidSpend : null);
  const cpa = (x: any) => (x?.paidConversions ? x.paidSpend / x.paidConversions : null);
  const ctr = (x: any) => (x?.paidImpressions ? (x.paidClicks / x.paidImpressions) * 100 : null);
  const er = (x: any) => (x?.organicViews ? (x.organicEngagement / x.organicViews) * 100 : null);
  const share = (x: any) => (x && x.organicRevenue + x.paidRevenue ? (x.organicRevenue / (x.organicRevenue + x.paidRevenue)) * 100 : null);
  const money = (v: number) => `${int(v)}₫`;
  const daily = data?.daily || [];
  return (
    <PageShell crumbs={['Tổng quan']} title={`Tổng quan · ${channelLabel}`} f={f} channels>
      <State loading={loading} error={error} />
      {t && (
        <>
          <PrevNote range={data.prevRange} />

          {/* ---- Tóm tắt: Organic đặt cạnh Paid Media ---- */}
          <div className="grid2">
            <Card title="So sánh Organic và Paid Media" sub={pt ? 'Kèm % thay đổi so với kỳ trước' : 'Cộng các kênh đang chọn'}>
              <DataTable
                first={{ key: 'metric', label: 'Chỉ số' }}
                rows={[
                  { metric: 'Doanh thu', organic: t.organicRevenue, paid: t.paidRevenue, f: vnd, prev: pt && { organic: pt.organicRevenue, paid: pt.paidRevenue } },
                  { metric: 'Đơn / chuyển đổi', organic: t.organicOrders, paid: t.paidConversions, f: num, prev: pt && { organic: pt.organicOrders, paid: pt.paidConversions } },
                  { metric: 'Lượt xem / hiển thị', organic: t.organicViews, paid: t.paidImpressions, f: num, prev: pt && { organic: pt.organicViews, paid: pt.paidImpressions } },
                  { metric: 'Doanh thu / đơn', organic: t.organicOrders ? t.organicRevenue / t.organicOrders : 0, paid: t.paidConversions ? t.paidRevenue / t.paidConversions : 0, f: vnd },
                  { metric: 'Chi phí', organic: null, paid: t.paidSpend, f: vnd, prev: pt && { organic: null, paid: pt.paidSpend } },
                  { metric: 'Tỉ trọng doanh thu', organic: share(t) ?? 0, paid: share(t) == null ? 0 : 100 - share(t)!, f: rate },
                ]}
                cols={[
                  { key: 'organic', label: 'Organic', fmt: (v: number | null, r: any) => withDelta(r.f, 'organic', r.metric)(v, r) },
                  { key: 'paid', label: 'Paid Media', fmt: (v: number | null, r: any) => withDelta(r.f, 'paid', r.metric)(v, r) },
                ]}
              />
            </Card>
            <Card title="Cơ cấu doanh thu" sub="Organic so với Paid Media">
              <Donut data={[{ name: 'Organic', value: t.organicRevenue }, { name: 'Paid Media', value: t.paidRevenue }]} nameKey="name" valueKey="value" fmt={money} center="doanh thu" />
            </Card>
          </div>

          {/* ---- Organic ---- */}
          <section className="ov-section" aria-labelledby="ov-organic">
            <div className="ov-head">
              <h2 id="ov-organic"><span className="ov-dot organic" aria-hidden="true" />Organic</h2>
              <Link href="/organic">So sánh kênh Organic →</Link>
            </div>
            <KpiGrid
              items={[
                k('Doanh thu Organic', '₫', t.organicRevenue, vnd(t.organicRevenue), pt?.organicRevenue, { hero: true }),
                k('Đơn Organic', '#', t.organicOrders, int(t.organicOrders), pt?.organicOrders),
                k('Lượt xem', '↗', t.organicViews, int(t.organicViews), pt?.organicViews),
                k('Tương tác', '☺', t.organicEngagement, int(t.organicEngagement), pt?.organicEngagement),
                k('Tỉ lệ tương tác', '%', er(t) ?? 0, pct(er(t) ?? 0, 2), er(pt), { sub: 'Tương tác / lượt xem' }),
                k('Theo dõi mới', '☺', t.organicFollowers, int(t.organicFollowers), pt?.organicFollowers),
              ]}
            />
            <div className="grid2">
              <Card title="Doanh thu Organic theo kênh">
                <Bars data={data.organic} x="channel" fmt={money} bars={[{ key: 'revenue', name: 'Doanh thu', color: '#0e7a48' }]} />
              </Card>
              <Card title="Lượt xem và tương tác theo kênh">
                <Bars data={data.organic} x="channel" fmt={int} bars={[{ key: 'views', name: 'Lượt xem', color: '#10b981' }, { key: 'engagement', name: 'Tương tác', color: '#0284c7' }]} />
              </Card>
            </div>
            {daily.length > 1 && (
              <Card title="Doanh thu Organic theo ngày" sub="Video TikTok không có số theo ngày nên không nằm trong biểu đồ này">
                <TimeLines data={daily} keys={['Doanh thu organic']} prefix="" fmt={money} />
              </Card>
            )}
            <Card title="Organic theo kênh">
              <DataTable
                first={channelCol}
                rows={data.organic}
                cols={[
                  col('views', 'Lượt xem', num, { best: 'max' }),
                  col('engagement', 'Tương tác', num, { best: 'max' }),
                  col('engagementRate', 'Tỉ lệ tương tác', rate, { best: 'max' }),
                  col('followers', 'Theo dõi mới', num, { best: 'max' }),
                  col('orders', 'Đơn', num, { best: 'max' }),
                  col('revenue', 'Doanh thu', vnd, { best: 'max' }),
                ]}
              />
            </Card>
          </section>

          {/* ---- Paid Media ---- */}
          <section className="ov-section" aria-labelledby="ov-paid">
            <div className="ov-head">
              <h2 id="ov-paid"><span className="ov-dot paid" aria-hidden="true" />Paid Media</h2>
              <Link href="/paid">So sánh kênh Paid Media →</Link>
            </div>
            <KpiGrid
              items={[
                k('Chi phí quảng cáo', '₫', t.paidSpend, vnd(t.paidSpend), pt?.paidSpend, { hero: true }),
                k('Doanh thu từ quảng cáo', '₫', t.paidRevenue, vnd(t.paidRevenue), pt?.paidRevenue),
                k('ROI', '×', roi(t) ?? 0, dec(roi(t) ?? 0, 2), roi(pt), { sub: 'Doanh thu / chi phí' }),
                k('Chuyển đổi / đơn', '#', t.paidConversions, int(t.paidConversions), pt?.paidConversions),
                k('Chi phí / chuyển đổi', '₫', cpa(t) ?? 0, vnd(cpa(t) ?? 0), cpa(pt)),
                k('Hiển thị', '#', t.paidImpressions, int(t.paidImpressions), pt?.paidImpressions, { sub: ctr(t) != null ? `CTR ${pct(ctr(t)!, 2)}` : 'TikTok GMV Max không có cột hiển thị' }),
              ]}
            />
            <div className="grid2">
              <Card title="Chi phí và doanh thu theo kênh">
                <Bars data={data.paid} x="channel" fmt={money} bars={[{ key: 'spend', name: 'Chi phí', color: '#d97706' }, { key: 'revenue', name: 'Doanh thu', color: '#0e7a48' }]} />
              </Card>
              <Card title="Tỉ trọng chi phí theo kênh">
                {hasAny(data.paid, ['spend']) ? <Donut data={data.paid.filter((p: any) => p.spend)} nameKey="channel" valueKey="spend" fmt={money} center="chi phí" /> : <p className="page-sub">Chưa có chi phí quảng cáo trong kỳ.</p>}
              </Card>
            </div>
            {daily.length > 1 && (
              <Card title="Chi phí và doanh thu quảng cáo theo ngày">
                <TimeLines data={daily} keys={['Chi phí quảng cáo', 'Doanh thu quảng cáo']} prefix="" fmt={money} />
              </Card>
            )}
            <Card title="Paid Media theo kênh">
              <DataTable
                first={channelCol}
                rows={data.paid}
                cols={[
                  col('spend', 'Chi phí', vnd),
                  col('impressions', 'Hiển thị', num),
                  col('clicks', 'Lượt nhấp', num),
                  col('conversions', 'Chuyển đổi / đơn', num, { best: 'max' }),
                  col('cpa', 'Chi phí / chuyển đổi', vnd, { best: 'min' }),
                  col('revenue', 'Doanh thu', vnd, { best: 'max' }),
                  col('roas', 'ROI', times, { best: 'max' }),
                ]}
              />
            </Card>
          </section>

          <Card title="Đối chiếu doanh thu đơn của sàn" sub="Gồm cả đơn từ quảng cáo và tự nhiên, sàn không tách nguồn">
            <DataTable
              first={{ key: 'channel', label: 'Sàn' }}
              rows={data.shop}
              cols={[
                col('orders', 'Số đơn', num),
                col('revenue', 'Doanh thu', vnd),
                { key: 'source', label: 'Nguồn', align: 'left' },
              ]}
            />
          </Card>
          <Notes list={data.notes} />
          {data.tiktokError && <div className="state err">TikTok: {data.tiktokError}</div>}
        </>
      )}
    </PageShell>
  );
}

// ---------- Organic: so sánh kênh ----------

export function OrganicComparePage() {
  const { f, channelLabel, data, loading, error } = useChannels();
  const rows = data?.organic || [];
  return (
    <PageShell crumbs={['Organic', 'So sánh kênh']} title="So sánh kênh Organic" f={f}>
      <State loading={loading} error={error} />
      {data && (
        <>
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
  const { f, channelLabel, data, loading, error } = useChannels();
  const rows = data?.paid || [];
  return (
    <PageShell crumbs={['Paid Media', 'So sánh kênh']} title="So sánh kênh Paid Media" f={f}>
      <State loading={loading} error={error} />
      {data && (
        <>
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
            <Card title="Chi phí và doanh thu quảng cáo theo ngày" sub="Cộng tất cả kênh">
              <TimeLines data={data.daily} keys={['Chi phí quảng cáo', 'Doanh thu quảng cáo']} prefix="" fmt={(v) => `${int(v)}₫`} />
            </Card>
          )}
          <Sources rows={rows} />
        </>
      )}
    </PageShell>
  );
}
