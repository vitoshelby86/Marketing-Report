'use client';
import { Bars, Card, Col, DataTable, Donut, Insight, KpiDef, KpiGrid, PageShell, RankBars, SpendRevenueDaily, State, TimeLines, useFetch, useFilters } from './kit';
import { dec, int, money, pct } from './format';
import { useReportContext } from '@/lib/context';

const BASE_COLS: Col[] = [
  { key: 'spend', label: 'Ngân sách', group: 'QUẢNG CÁO', fmt: (v) => int(v) },
  { key: 'reach', label: 'Reach', group: 'QUẢNG CÁO', fmt: (v) => int(v) },
  { key: 'impressions', label: 'Hiển thị', group: 'QUẢNG CÁO', fmt: (v) => int(v) },
  { key: 'cpm', label: 'CPM', group: 'QUẢNG CÁO', fmt: (v) => int(v), best: 'min' },
  { key: 'link_clicks', label: 'Click', group: 'QUẢNG CÁO', fmt: (v) => int(v) },
  { key: 'ctr', label: 'CTR', group: 'QUẢNG CÁO', fmt: (v) => pct(v, 2), best: 'max' },
  { key: 'cpc', label: 'CPC', group: 'QUẢNG CÁO', fmt: (v) => int(v), best: 'min' },
];

const FB_MID_COLS: Col[] = [
  { key: 'frequency', label: 'Tần suất', group: 'QUẢNG CÁO', fmt: (v) => dec(v) },
  { key: 'comments', label: 'Comment', group: 'TƯƠNG TÁC', fmt: (v) => int(v) },
  { key: 'inbox', label: 'Inbox', group: 'TƯƠNG TÁC', fmt: (v) => int(v) },
  { key: 'cost_inbox', label: 'CP/Inbox', group: 'TƯƠNG TÁC', fmt: (v) => int(v), best: 'min' },
  { key: 'inbox_rate', label: 'Inbox/Click', group: 'TƯƠNG TÁC', fmt: (v) => pct(v), best: 'max' },
];

const TT_MID_COLS: Col[] = [
  { key: 'views', label: 'Video views', group: 'VIDEO TIKTOK', fmt: (v) => int(v) },
  { key: 'views_6s', label: '6s views', group: 'VIDEO TIKTOK', fmt: (v) => int(v) },
  { key: 'vtr', label: 'VTR (6s)', group: 'VIDEO TIKTOK', fmt: (v) => pct(v), best: 'max' },
  { key: 'cpv', label: 'CPV', group: 'VIDEO TIKTOK', fmt: (v) => int(v), best: 'min' },
  { key: 'profile_visits', label: 'Profile visits', group: 'VIDEO TIKTOK', fmt: (v) => int(v) },
];

const YT_MID_COLS: Col[] = [
  { key: 'views', label: 'Views', group: 'YOUTUBE VIDEO', fmt: (v) => int(v) },
  { key: 'view_rate', label: 'View rate', group: 'YOUTUBE VIDEO', fmt: (v) => pct(v), best: 'max' },
  { key: 'cpv', label: 'Avg. CPV', group: 'YOUTUBE VIDEO', fmt: (v) => int(v), best: 'min' },
  { key: 'watch_time', label: 'Watch time (h)', group: 'YOUTUBE VIDEO', fmt: (v) => dec(v, 1) },
  { key: 'subscribers', label: 'Earned subs', group: 'YOUTUBE VIDEO', fmt: (v) => int(v) },
];

const SALE_COLS: Col[] = [
  { key: 'orders', label: 'Đơn chuyển đổi', group: 'CHUYỂN ĐỔI', fmt: (v) => int(v) },
  { key: 'cost_order', label: 'CPO', group: 'CHUYỂN ĐỔI', fmt: (v) => int(v), best: 'min' },
  { key: 'aov', label: 'AOV', group: 'CHUYỂN ĐỔI', fmt: (v) => int(v), best: 'max' },
  { key: 'revenue', label: 'Doanh thu', group: 'CHUYỂN ĐỔI', fmt: (v) => int(v) },
  { key: 'roas', label: 'ROI', group: 'CHUYỂN ĐỔI', fmt: (v) => dec(v), best: 'max' },
  { key: 'cp_rev', label: 'CP/Doanh thu', group: 'CHUYỂN ĐỔI', fmt: (v) => pct(v), best: 'min' },
];

export type AdsConfig = { dim: 'ad' | 'account' | 'media' | 'product' | 'creative' | 'page' | 'campaign' | 'format' | 'source'; title: string; entity: string; plural: string };

export default function AdsPage({ dim, title, entity, plural }: AdsConfig) {
  const f = useFilters();
  const { platform, platformMeta } = useReportContext();
  const url = `/api/report/ads?dim=${dim}&from=${f.from}&to=${f.to}&cmp=${f.cmp}`;
  const { data, loading, error } = useFetch<any>(url);
  const t = data?.totals, p = data?.prev;
  const rows: any[] = data?.rows || [];
  const named = rows.filter((r) => r.spend > 0 || r.orders > 0);
  const chartRows = [...named].sort((a, b) => b.spend - a.spend).slice(0, 12);
  const kpi = (label: string, icon: string, key: string, value: string, extra: Partial<KpiDef> = {}): KpiDef => ({ label, icon, value, cur: t?.[key], prev: p?.[key], ...extra });

  const hasField = (k: string) => (t?.[k] || 0) > 0 || rows.some((r) => (r[k] || 0) > 0);
  const cols: Col[] = [
    ...BASE_COLS.filter((c) => {
      if (c.key === 'reach') return hasField('reach');
      if (c.key === 'impressions' || c.key === 'cpm') return hasField('impressions');
      if (c.key === 'link_clicks' || c.key === 'ctr' || c.key === 'cpc') return hasField('link_clicks');
      return true;
    }),
    ...(platform === 'tiktok'
      ? TT_MID_COLS.filter((c) => {
          if (c.key === 'views' || c.key === 'cpv') return hasField('views');
          if (c.key === 'views_6s' || c.key === 'vtr') return hasField('views_6s');
          if (c.key === 'profile_visits') return hasField('profile_visits');
          return true;
        })
      : platform === 'youtube'
        ? YT_MID_COLS.filter((c) => {
            if (c.key === 'views' || c.key === 'view_rate' || c.key === 'cpv') return hasField('views');
            if (c.key === 'watch_time') return hasField('watch_time');
            if (c.key === 'subscribers') return hasField('subscribers');
            return true;
          })
        : FB_MID_COLS.filter((c) => {
            if (c.key === 'frequency') return hasField('reach');
            if (c.key === 'comments') return hasField('comments');
            if (c.key === 'inbox' || c.key === 'cost_inbox' || c.key === 'inbox_rate') return hasField('inbox');
            return true;
          })),
    ...SALE_COLS,
  ];

  const leader = named.filter((r) => r.k !== '-').sort((a, b) => b.revenue - a.revenue)[0];
  const efficient = named.filter((r) => r.spend > (t?.spend || 0) * 0.05 && r.revenue > 0).sort((a, b) => a.cp_rev - b.cp_rev)[0];
  const worst = named.filter((r) => r.spend > (t?.spend || 0) * 0.05 && r.revenue > 0).sort((a, b) => b.cp_rev - a.cp_rev)[0];

  const kpiItems: KpiDef[] = t ? [
    kpi('Doanh thu', '₫', 'revenue', money(t.revenue), { hero: true, spark: 'revenue' }),
    kpi('Đơn chuyển đổi', '#', 'orders', int(t.orders), { spark: 'orders' }),
    kpi('Chi phí Ads', '◔', 'spend', money(t.spend), { spark: 'spend', lowerBetter: true }),
    kpi('Chi phí / doanh thu', '%', 'cp_rev', pct(t.cp_rev), { lowerBetter: true, spark: 'cp_rev' }),
    platform === 'tiktok'
      ? kpi('ROI', '×', 'roas', dec(t.roas), { spark: 'roas', sub: 'Doanh thu / chi phí' })
      : kpi('ROI', '×', 'roas', dec(t.roas), { spark: 'roas', sub: 'Doanh thu / chi phí' }),
    kpi('Chi phí / đơn (CPO)', '÷', 'cost_order', int(t.cost_order), { lowerBetter: true, spark: 'cost_order' }),
    kpi('AOV', 'Ø', 'aov', int(t.aov), { spark: 'aov' }),
    ...(t.impressions > 0 ? [kpi('CPM', '◎', 'cpm', int(t.cpm), { lowerBetter: true, spark: 'cpm' })] : []),
    ...(t.link_clicks > 0 ? [kpi('CTR', '↗', 'ctr', pct(t.ctr, 2), { spark: 'ctr' })] : []),
    ...(platform === 'facebook' ? [
      ...(t.inbox > 0 ? [
        kpi('Inbox', '✉', 'inbox', int(t.inbox), { spark: 'inbox' }),
        kpi('CP / Inbox', '₫', 'cost_inbox', int(t.cost_inbox), { lowerBetter: true, spark: 'cost_inbox' }),
        kpi('Tỉ lệ chốt', '✓', 'close_rate', pct(t.close_rate)),
      ] : []),
      ...(t.reach > 0 ? [kpi('Tần suất', '↻', 'frequency', dec(t.frequency), { sub: `Reach ${int(t.reach)}` })] : []),
    ] : platform === 'tiktok' ? [
      ...(t.views > 0 ? [
        kpi('Video views', '↗', 'views', int(t.views), { sub: `6s: ${int(t.views_6s)}` }),
        kpi('VTR (6s)', '%', 'vtr', pct(t.vtr)),
        kpi('CPV', '₫', 'cpv', int(t.cpv), { lowerBetter: true }),
      ] : []),
      ...(t.profile_visits > 0 ? [kpi('Profile visits', '☺', 'profile_visits', int(t.profile_visits))] : []),
    ] : [
      ...(t.views > 0 ? [
        kpi('Views', '↗', 'views', int(t.views)),
        kpi('View rate', '%', 'view_rate', pct(t.view_rate)),
        kpi('Avg. CPV', '₫', 'cpv', int(t.cpv), { lowerBetter: true }),
      ] : []),
      ...(t.watch_time > 0 ? [kpi('Watch time (h)', '↻', 'watch_time', dec(t.watch_time, 1), { sub: `${int(t.subscribers)} earned subs` })] : []),
    ]),
  ] : [];

  return (
    <PageShell crumbs={['Phân tích chi tiết', platformMeta.name, title]} title={`${title} · ${platformMeta.shortName}`} f={f} adPlatforms>
      <State loading={loading} error={error} empty={!loading && !error && !rows.length} />
      {data && t && (
        <>
          <Insight>
            {leader && <>{entity} dẫn đầu doanh thu: <b>{leader.label}</b> · {pct(t.revenue ? (leader.revenue / t.revenue) * 100 : 0)} tổng doanh thu. </>}
            {efficient && <>Hiệu quả nhất (CP/DT thấp): <b>{efficient.label}</b> {pct(efficient.cp_rev)}. </>}
            {worst && worst !== efficient && <>Cần xem lại: <b>{worst.label}</b> với CP/DT {pct(worst.cp_rev)}.</>}
          </Insight>
          <KpiGrid daily={data.daily} items={kpiItems} />

          {data.paidChannels?.length > 0 && (
            <Card title="So sánh các kênh Paid Media" sub="Đối chiếu hiệu suất giữa Facebook Ads, TikTok Ads và YouTube Ads từ file export">
              <DataTable
                first={{ key: 'channel', label: 'Kênh Paid Media' }}
                rows={data.paidChannels}
                cols={[
                  { key: 'spend', label: 'Ngân sách', fmt: (v) => int(v) },
                  { key: 'impressions', label: 'Hiển thị', fmt: (v) => int(v) },
                  { key: 'clicks', label: 'Click', fmt: (v) => int(v) },
                  { key: 'orders', label: 'Chuyển đổi', fmt: (v) => int(v), best: 'max' },
                  { key: 'revenue', label: 'Doanh thu', fmt: (v) => int(v), best: 'max' },
                  { key: 'roas', label: 'ROI', fmt: (v) => dec(v), best: 'max' },
                  { key: 'spend_share', label: 'Tỉ trọng CP', fmt: (v) => pct(v) },
                ]}
              />
            </Card>
          )}

          <div className="grid2">
            {data.series.length > 0 && (
              <Card title={`Doanh thu theo ${entity.toLowerCase()}`} sub={`Theo ${data.bucket === 'week' ? 'tuần' : 'ngày'} · mỗi đường là một ${entity.toLowerCase()}`} className="span2">
                <TimeLines data={data.series} keys={data.seriesKeys} prefix="rev:" />
              </Card>
            )}
            <Card title="Tỉ trọng doanh thu" sub={`Theo ${entity.toLowerCase()} · ${platformMeta.name}`}>
              <Donut data={rows.filter((r) => r.revenue > 0).slice(0, 8)} nameKey="label" valueKey="revenue" center="doanh thu" />
            </Card>
            <Card title="Ngân sách & doanh thu theo ngày" sub="Cột: ngân sách / doanh thu · đường: ROI">
              <SpendRevenueDaily daily={data.daily} />
            </Card>
          </div>

          <Card title={`Doanh thu & ngân sách từng ${entity.toLowerCase()}`} sub={dim === 'campaign' ? 'Top 12 theo ngân sách' : undefined}>
            <Bars data={chartRows} x="label" rotate={chartRows.length > 5} bars={[{ key: 'revenue', name: 'Doanh thu', color: '#15803d' }, { key: 'spend', name: 'Ngân sách', color: '#bbf7d0' }]} />
          </Card>

          <h2 className="sec">So sánh hiệu quả giữa các {plural}</h2>
          <p className="muted">Thanh xanh đậm là {entity.toLowerCase()} tốt nhất ở chỉ số đó</p>
          <div className="grid3">
            <Card title="CP/Doanh thu (thấp là tốt)"><RankBars rows={chartRows} label="label" value="cp_rev" fmt={(v) => pct(v)} better="min" /></Card>
            <Card title="ROI (cao là tốt)"><RankBars rows={chartRows} label="label" value="roas" fmt={(v) => dec(v)} better="max" /></Card>
            <Card title="CPM (thấp là tốt)"><RankBars rows={chartRows} label="label" value="cpm" fmt={(v) => int(v)} better="min" /></Card>
            <Card title="CTR (cao là tốt)"><RankBars rows={chartRows} label="label" value="ctr" fmt={(v) => pct(v, 2)} better="max" /></Card>
            <Card title="CPO (thấp là tốt)"><RankBars rows={chartRows} label="label" value="cost_order" fmt={(v) => int(v)} better="min" /></Card>
            <Card title="AOV (cao là tốt)"><RankBars rows={chartRows} label="label" value="aov" fmt={(v) => int(v)} better="max" /></Card>
          </div>

          <Card title={`Bảng chi tiết · theo ${entity.toLowerCase()}`} sub="Bấm tiêu đề cột để sắp xếp · ô đậm là giá trị tốt nhất của cột">
            <DataTable first={{ key: 'label', label: entity }} cols={cols} rows={rows} total={{ ...t, label: 'Tổng' }} search={dim === 'campaign' || dim === 'ad'} />
          </Card>
        </>
      )}
    </PageShell>
  );
}
