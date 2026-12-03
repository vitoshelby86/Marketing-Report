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
  const roas = (x: any) => (x?.paidSpend ? x.paidRevenue / x.paidSpend : null);
  const share = (x: any) => (x && x.organicRevenue + x.paidRevenue ? (x.organicRevenue / (x.organicRevenue + x.paidRevenue)) * 100 : null);
  const merged = (data?.organic || []).map((o: any) => {
    const p = data.paid.find((x: any) => x.channel === o.channel) || {};
    const op = o.prev, pp = p.prev;
    return { prev: op || pp ? { organicViews: op?.views, organicRevenue: op?.revenue, organicOrders: op?.orders, paidSpend: pp?.spend, paidRevenue: pp?.revenue, paidConv: pp?.conversions, roas: pp?.roas } : null, channel: o.channel, href: o.href, organicViews: o.views, organicRevenue: o.revenue, organicOrders: o.orders, paidSpend: p.spend, paidRevenue: p.revenue, paidConv: p.conversions, roas: p.roas, organicShare: (o.revenue || 0) + (p.revenue || 0) ? ((o.revenue || 0) / ((o.revenue || 0) + (p.revenue || 0))) * 100 : null };
  });
  return (
    <PageShell crumbs={['Tổng quan']} title={`Tổng quan Organic và Paid Media · ${channelLabel}`} f={f} channels>
      <State loading={loading} error={error} />
      {t && (
        <>
          <Insight>
            So sánh doanh thu và hiệu quả giữa nội dung tự nhiên (Organic) và quảng cáo (Paid Media) trên Facebook, YouTube, TikTok và Shopee. Số liệu đọc trực tiếp từ Sheet của từng kênh.
          </Insight>
          <PrevNote range={data.prevRange} />
          <KpiGrid
            items={[
              k('Doanh thu Organic', '₫', t.organicRevenue, vnd(t.organicRevenue), pt?.organicRevenue, { sub: `${int(t.organicOrders)} đơn`, hero: true }),
              k('Doanh thu từ quảng cáo', '₫', t.paidRevenue, vnd(t.paidRevenue), pt?.paidRevenue, { sub: `${int(t.paidConversions)} chuyển đổi / đơn` }),
              k('Chi phí quảng cáo', '₫', t.paidSpend, vnd(t.paidSpend), pt?.paidSpend),
              k('ROAS quảng cáo', '×', roas(t) ?? 0, roas(t) == null ? '0' : dec(roas(t)!, 2), roas(pt), { sub: 'Doanh thu quảng cáo / chi phí' }),
              k('Tỉ trọng doanh thu Organic', '%', share(t) ?? 0, pct(share(t) ?? 0, 1), share(pt), { sub: 'Organic / (Organic + quảng cáo)' }),
              k('Lượt xem Organic', '#', t.organicViews, int(t.organicViews), pt?.organicViews, { sub: `${int(t.organicEngagement)} tương tác` }),
              k('Hiển thị quảng cáo', '#', t.paidImpressions, int(t.paidImpressions), pt?.paidImpressions),
              k('Doanh thu đơn sàn (mọi nguồn)', '₫', t.shopRevenue, vnd(t.shopRevenue), pt?.shopRevenue, { sub: 'TikTok + Shopee, để đối chiếu' }),
            ]}
          />
          <div className="grid2">
            <Card title="So sánh Organic và Paid Media" sub={pt ? 'Kèm % thay đổi so với kỳ trước' : 'Cộng các kênh đang chọn'}>
              <DataTable
                first={{ key: 'metric', label: 'Chỉ số' }}
                rows={[
                  { metric: 'Doanh thu', organic: t.organicRevenue, paid: t.paidRevenue, f: vnd, prev: pt && { organic: pt.organicRevenue, paid: pt.paidRevenue } },
                  { metric: 'Đơn / chuyển đổi', organic: t.organicOrders, paid: t.paidConversions, f: num, prev: pt && { organic: pt.organicOrders, paid: pt.paidConversions } },
                  { metric: 'Lượt xem / hiển thị', organic: t.organicViews, paid: t.paidImpressions, f: num, prev: pt && { organic: pt.organicViews, paid: pt.paidImpressions } },
                  { metric: 'Doanh thu / đơn', organic: t.organicOrders ? t.organicRevenue / t.organicOrders : 0, paid: t.paidConversions ? t.paidRevenue / t.paidConversions : 0, f: vnd, prev: pt && { organic: pt.organicOrders ? pt.organicRevenue / pt.organicOrders : 0, paid: pt.paidConversions ? pt.paidRevenue / pt.paidConversions : 0 } },
                  { metric: 'Doanh thu / 1.000 lượt tiếp cận', organic: t.organicViews ? (t.organicRevenue / t.organicViews) * 1000 : 0, paid: t.paidImpressions ? (t.paidRevenue / t.paidImpressions) * 1000 : 0, f: vnd },
                  { metric: 'Chi phí', organic: null, paid: t.paidSpend, f: vnd, prev: pt && { organic: null, paid: pt.paidSpend } },
                  { metric: 'Tỉ trọng doanh thu', organic: share(t) ?? 0, paid: share(t) == null ? 0 : 100 - share(t)!, f: rate },
                ]}
                cols={[
                  { key: 'organic', label: 'Organic', fmt: (v: number | null, r: any) => withDelta(r.f, 'organic', r.metric)(v, r) },
                  { key: 'paid', label: 'Paid Media', fmt: (v: number | null, r: any) => withDelta(r.f, 'paid', r.metric)(v, r) },
                ]}
              />
              <p className="page-sub" style={{ margin: '8px 0 0' }}>Organic không có cột chi phí trong Sheet nên để "—". Lượt tiếp cận Paid chưa gồm TikTok GMV Max (tab không có cột hiển thị).</p>
            </Card>
            <Card title="Cơ cấu doanh thu Organic và Paid Media">
              <Donut data={[{ name: 'Organic', value: t.organicRevenue }, { name: 'Paid Media', value: t.paidRevenue }]} nameKey="name" valueKey="value" fmt={(v) => `${int(v)}₫`} center="doanh thu" />
            </Card>
          </div>
          {data.daily.length > 1 && (
            <Card title="Diễn biến theo ngày" sub="Doanh thu Organic, doanh thu và chi phí quảng cáo">
              <TimeLines data={data.daily} keys={['Doanh thu organic', 'Doanh thu quảng cáo', 'Chi phí quảng cáo']} prefix="" fmt={(v) => `${int(v)}₫`} />
            </Card>
          )}
          <div className="grid2">
            <Card title="Doanh thu Organic và quảng cáo theo kênh">
              <Bars data={merged} x="channel" fmt={(v) => `${int(v)}₫`} bars={[{ key: 'organicRevenue', name: 'Organic', color: '#0e7a48' }, { key: 'paidRevenue', name: 'Quảng cáo', color: '#6ee7b7' }]} />
            </Card>
            <Card title="Chi phí quảng cáo theo kênh">
              {hasAny(data.paid, ['spend']) ? <Donut data={data.paid.filter((p: any) => p.spend)} nameKey="channel" valueKey="spend" fmt={(v) => `${int(v)}₫`} center="chi phí" /> : <p className="page-sub">Chưa có chi phí quảng cáo trong kỳ.</p>}
            </Card>
          </div>
          <Card title="Organic và Paid Media theo kênh">
            <DataTable
              first={channelCol}
              rows={merged}
              cols={[
                col('organicViews', 'Lượt xem Organic', num, { group: 'Organic' }),
                col('organicOrders', 'Đơn Organic', num, { group: 'Organic' }),
                col('organicRevenue', 'Doanh thu Organic', vnd, { group: 'Organic', best: 'max' }),
                col('paidSpend', 'Chi phí', vnd, { group: 'Paid Media' }),
                col('paidConv', 'Chuyển đổi', num, { group: 'Paid Media' }),
                col('paidRevenue', 'Doanh thu', vnd, { group: 'Paid Media', best: 'max' }),
                col('roas', 'ROAS', times, { group: 'Paid Media', best: 'max' }),
                { key: 'organicShare', label: 'Tỉ trọng Organic', fmt: rate },
              ]}
            />
          </Card>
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
            Chi phí, phân phối và hiệu quả quảng cáo của Facebook Ads, YouTube Ads, TikTok GMV Max và Shopee Ads. CTR, CPC, CPM, CPA và ROAS tính lại từ tổng của kỳ.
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
                col('roas', 'ROAS', times, { best: 'max' }),
              ]}
            />
          </Card>
          <div className="grid2">
            <Card title="Chi phí và doanh thu theo kênh">
              <Bars data={rows} x="channel" fmt={(v) => `${int(v)}₫`} bars={[{ key: 'spend', name: 'Chi phí', color: '#d97706' }, { key: 'revenue', name: 'Doanh thu', color: '#0e7a48' }]} />
            </Card>
            <Card title="ROAS theo kênh">
              <Bars data={rows} x="channel" fmt={(v) => dec(v, 2)} bars={[{ key: 'roas', name: 'ROAS', color: '#0d9488' }]} />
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
