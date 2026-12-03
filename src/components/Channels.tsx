'use client';
import Link from 'next/link';
import { Bars, Card, DataTable, Donut, Insight, KpiGrid, PageShell, State, TimeLines, useFetch, useFilters } from './kit';
import { dec, int, pct } from './format';

const NA = '—';
const vnd = (v: number | null) => (v == null ? NA : `${int(v)}₫`);
const num = (v: number | null) => (v == null ? NA : int(v));
const rate = (v: number | null) => (v == null ? NA : pct(v, 2));
const times = (v: number | null) => (v == null ? NA : dec(v, 2));

function useChannels() {
  const f = useFilters();
  const res = useFetch<any>(`/api/report/channels?from=${f.from}&to=${f.to}`);
  return { f, ...res };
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
  const { f, data, loading, error } = useChannels();
  const t = data?.totals;
  const merged = (data?.organic || []).map((o: any) => {
    const p = data.paid.find((x: any) => x.channel === o.channel) || {};
    return { channel: o.channel, href: o.href, organicViews: o.views, organicRevenue: o.revenue, organicOrders: o.orders, paidSpend: p.spend, paidRevenue: p.revenue, paidConv: p.conversions, roas: p.roas, organicShare: (o.revenue || 0) + (p.revenue || 0) ? ((o.revenue || 0) / ((o.revenue || 0) + (p.revenue || 0))) * 100 : null };
  });
  return (
    <PageShell crumbs={['Tổng quan']} title="Tổng quan Organic và Paid Media" f={f} compare={false}>
      <State loading={loading} error={error} />
      {t && (
        <>
          <Insight>
            So sánh doanh thu và hiệu quả giữa nội dung tự nhiên (Organic) và quảng cáo (Paid Media) trên Facebook, YouTube, TikTok và Shopee. Số liệu đọc trực tiếp từ Sheet của từng kênh.
          </Insight>
          <KpiGrid
            items={[
              { label: 'Doanh thu Organic', icon: '₫', value: vnd(t.organicRevenue), sub: `${int(t.organicOrders)} đơn`, hero: true },
              { label: 'Doanh thu từ quảng cáo', icon: '₫', value: vnd(t.paidRevenue), sub: `${int(t.paidConversions)} chuyển đổi / đơn` },
              { label: 'Chi phí quảng cáo', icon: '₫', value: vnd(t.paidSpend) },
              { label: 'ROAS quảng cáo', icon: '×', value: t.paidSpend ? dec(t.paidRevenue / t.paidSpend, 2) : NA, sub: 'Doanh thu quảng cáo / chi phí' },
              { label: 'Tỉ trọng doanh thu Organic', icon: '%', value: t.organicRevenue + t.paidRevenue ? pct((t.organicRevenue / (t.organicRevenue + t.paidRevenue)) * 100, 1) : NA, sub: 'Organic / (Organic + quảng cáo)' },
              { label: 'Lượt xem Organic', icon: '#', value: int(t.organicViews), sub: `${int(t.organicEngagement)} tương tác` },
              { label: 'Hiển thị quảng cáo', icon: '#', value: int(t.paidImpressions), sub: 'TikTok GMV Max không có cột hiển thị' },
              { label: 'Doanh thu đơn sàn (mọi nguồn)', icon: '₫', value: vnd(t.shopRevenue), sub: 'TikTok + Shopee, để đối chiếu' },
            ]}
          />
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
                { key: 'organicViews', label: 'Lượt xem Organic', group: 'Organic', fmt: num },
                { key: 'organicOrders', label: 'Đơn Organic', group: 'Organic', fmt: num },
                { key: 'organicRevenue', label: 'Doanh thu Organic', group: 'Organic', fmt: vnd, best: 'max' },
                { key: 'paidSpend', label: 'Chi phí', group: 'Paid Media', fmt: vnd },
                { key: 'paidConv', label: 'Chuyển đổi', group: 'Paid Media', fmt: num },
                { key: 'paidRevenue', label: 'Doanh thu', group: 'Paid Media', fmt: vnd, best: 'max' },
                { key: 'roas', label: 'ROAS', group: 'Paid Media', fmt: times, best: 'max' },
                { key: 'organicShare', label: 'Tỉ trọng Organic', fmt: rate },
              ]}
            />
          </Card>
          <Card title="Đối chiếu doanh thu đơn của sàn" sub="Gồm cả đơn từ quảng cáo và tự nhiên, sàn không tách nguồn">
            <DataTable
              first={{ key: 'channel', label: 'Sàn' }}
              rows={data.shop}
              cols={[
                { key: 'orders', label: 'Số đơn', fmt: num },
                { key: 'revenue', label: 'Doanh thu', fmt: vnd },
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
  const { f, data, loading, error } = useChannels();
  const rows = data?.organic || [];
  return (
    <PageShell crumbs={['Organic', 'So sánh kênh']} title="So sánh kênh Organic" f={f} compare={false}>
      <State loading={loading} error={error} />
      {data && (
        <>
          <Insight>Lượt xem, tương tác, người theo dõi mới và doanh thu từ nội dung tự nhiên của Facebook, YouTube, TikTok và Shopee. Ô "—" là kênh không có cột đó trong Sheet.</Insight>
          <Card title="Bảng so sánh kênh Organic">
            <DataTable
              first={channelCol}
              rows={rows}
              cols={[
                { key: 'views', label: 'Lượt xem', fmt: num, best: 'max' },
                { key: 'engagement', label: 'Tương tác', fmt: num, best: 'max' },
                { key: 'engagementRate', label: 'Tỉ lệ tương tác', fmt: rate, best: 'max' },
                { key: 'followers', label: 'Theo dõi mới', fmt: num, best: 'max' },
                { key: 'orders', label: 'Đơn', fmt: num, best: 'max' },
                { key: 'revenue', label: 'Doanh thu', fmt: vnd, best: 'max' },
                { key: 'revenuePer1kViews', label: 'Doanh thu / 1.000 lượt xem', fmt: vnd, best: 'max' },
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
  const rows = data?.paid || [];
  return (
    <PageShell crumbs={['Paid Media', 'So sánh kênh']} title="So sánh kênh Paid Media" f={f} compare={false}>
      <State loading={loading} error={error} />
      {data && (
        <>
          <Insight>
            Chi phí, phân phối và hiệu quả quảng cáo của Facebook Ads, YouTube Ads, TikTok GMV Max và Shopee Ads. CTR, CPC, CPM, CPA và ROAS tính lại từ tổng của kỳ.
          </Insight>
          <Card title="Bảng so sánh kênh quảng cáo">
            <DataTable
              first={channelCol}
              rows={rows}
              cols={[
                { key: 'spend', label: 'Chi phí', fmt: vnd },
                { key: 'impressions', label: 'Hiển thị', fmt: num },
                { key: 'clicks', label: 'Lượt nhấp', fmt: num },
                { key: 'ctr', label: 'CTR', fmt: rate, best: 'max' },
                { key: 'cpc', label: 'CPC', fmt: vnd, best: 'min' },
                { key: 'cpm', label: 'CPM', fmt: vnd, best: 'min' },
                { key: 'conversions', label: 'Chuyển đổi / đơn', fmt: num, best: 'max' },
                { key: 'cpa', label: 'Chi phí / chuyển đổi', fmt: vnd, best: 'min' },
                { key: 'revenue', label: 'Doanh thu', fmt: vnd, best: 'max' },
                { key: 'roas', label: 'ROAS', fmt: times, best: 'max' },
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
