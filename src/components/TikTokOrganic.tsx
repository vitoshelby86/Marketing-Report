'use client';
import { Bars, Card, DataTable, Donut, Insight, KpiGrid, PageShell, State, useFetch } from './kit';
import { int, money, pct } from './format';

const fmtDate = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
const fmtMonth = (m: string) => (/^\d{4}-\d{2}$/.test(m) ? `${m.slice(5, 7)}/${m.slice(0, 4)}` : m);

/** Hiệu suất video Organic TikTok từ tab Organic của Sheet TikTok (cộng dồn theo kỳ báo cáo của file, không theo ngày). */
export function TikTokOrganicPage() {
  const { data, loading, error } = useFetch<any>('/api/report/organic-video');
  const t = data?.totals;
  const rangeText = data?.range ? `${fmtDate(data.range.from)} → ${fmtDate(data.range.to)}` : 'kỳ báo cáo của file';

  const kpis = t
    ? [
        { label: 'GMV từ video', icon: '₫', value: money(t.gmv), hero: true, sub: `${int(t.orders)} đơn SKU · ${int(t.items)} món` },
        { label: 'Lượt xem video', icon: '↗', value: int(t.views), sub: `${int(t.videos)} video · TB ${int(t.views_per_video)} lượt/video` },
        { label: 'Video ra đơn', icon: '#', value: `${int(t.videos_with_orders)}/${int(t.videos)}`, sub: `${pct(100 - t.zero_order_share)} video có đơn` },
        { label: 'GPM (GMV / 1.000 lượt xem)', icon: '₫', value: int(t.gpm) },
        { label: 'AOV từ video', icon: 'Ø', value: int(t.aov), sub: 'GMV / đơn SKU' },
        { label: 'Tương tác', icon: '☺', value: pct(t.engagement_rate, 2), sub: `${int(t.likes)} thích · ${int(t.comments)} bình luận · ${int(t.shares)} chia sẻ` },
        t.product_impressions > 0 && { label: 'CTR sản phẩm', icon: '%', value: pct(t.product_ctr, 2), sub: `${int(t.product_clicks)} nhấp / ${int(t.product_impressions)} hiển thị` },
        t.product_clicks > 0 && { label: 'Đơn / lượt nhấp sản phẩm', icon: '%', value: pct(t.order_per_click, 2) },
        t.new_followers > 0 && { label: 'Người theo dõi mới', icon: '☺', value: int(t.new_followers), sub: `${pct(t.follower_rate, 3)} trên lượt xem` },
        t.clicks_to_live > 0 && { label: 'Nhấp từ video sang LIVE', icon: '↗', value: int(t.clicks_to_live) },
        t.gmv > 0 && { label: 'GMV gián tiếp', icon: '₫', value: money(t.gmv_indirect), sub: `${pct(t.indirect_share)} tổng GMV video` },
        data.avgRates.completion_rate > 0 && { label: 'Tỷ lệ xem hết (TB theo lượt xem)', icon: '◔', value: pct(data.avgRates.completion_rate, 2) },
      ].filter(Boolean) as any[]
    : [];

  return (
    <PageShell crumbs={['TikTok Shop', 'Video Organic']} title="Hiệu suất video Organic TikTok">
      <State loading={loading} error={error} empty={!loading && !error && data?.empty} />
      {data?.empty && data.error && <div className="state err">{data.error}</div>}
      {data?.empty && !data.error && !loading && (
        <div className="state">Tab Organic của Sheet TikTok chưa có dòng video nào.</div>
      )}
      {data && !data.empty && (
        <>
          <Insight>
            Số liệu video cộng dồn trong <b>{rangeText}</b> (không chia theo ngày nên không áp dụng bộ lọc ngày). Trong {int(t.videos)} video có{' '}
            <b>{int(t.videos_with_orders)}</b> video ra đơn, tạo <b>{money(t.gmv)}₫</b> GMV; video đứng đầu chiếm{' '}
            <b>{pct(t.gmv > 0 ? (data.videos[0].gmv / t.gmv) * 100 : 0)}</b> tổng GMV.
          </Insight>
          <KpiGrid items={kpis} />

          <div className="grid2">
            <Card title="GMV theo nhà sáng tạo" sub="Kênh / tài khoản đăng video">
              <Bars data={data.byCreator} x="label" fmt={int} bars={[{ key: 'gmv', name: 'GMV', color: '#15803d' }]} />
            </Card>
            <Card title="GMV trực tiếp và gián tiếp" sub="Phân tách GMV đến từ video">
              <Donut
                data={[
                  { name: 'Trực tiếp', value: t.gmv_direct },
                  { name: 'Gián tiếp', value: t.gmv_indirect },
                ].filter((d) => d.value > 0)}
                nameKey="name"
                valueKey="value"
                center="GMV"
              />
            </Card>
          </div>

          <Card title="So sánh nhà sáng tạo" sub="Tính từ tổng lượt xem, tương tác, GMV của từng kênh">
            <DataTable
              first={{ key: 'label', label: 'Nhà sáng tạo' }}
              rows={data.byCreator}
              cols={[
                { key: 'videos', label: 'Video', fmt: (v) => int(v) },
                { key: 'views', label: 'Lượt xem', fmt: (v) => int(v), best: 'max' },
                { key: 'engagement_rate', label: 'Tương tác', fmt: (v) => pct(v, 2), best: 'max' },
                { key: 'orders', label: 'Đơn SKU', fmt: (v) => int(v), best: 'max' },
                { key: 'gmv', label: 'GMV', fmt: (v) => int(v), best: 'max' },
                { key: 'gmv_share', label: 'Tỉ trọng GMV', fmt: (v) => pct(v) },
                { key: 'gpm', label: 'GPM', fmt: (v) => int(v), best: 'max' },
                { key: 'aov', label: 'AOV', fmt: (v) => int(v) },
                { key: 'zero_order_share', label: 'Video chưa ra đơn', fmt: (v) => pct(v) },
              ]}
            />
          </Card>

          <Card title="Hiệu suất theo tháng đăng video" sub="Gom theo tháng video được đăng; số liệu là cộng dồn trong kỳ báo cáo của file">
            <Bars
              data={data.byMonth.map((m: any) => ({ ...m, name: fmtMonth(m.label) }))}
              x="name"
              fmt={int}
              bars={[{ key: 'gmv', name: 'GMV', color: '#15803d' }]}
              rotate
            />
            <DataTable
              first={{ key: 'label', label: 'Tháng đăng', fmt: (v) => fmtMonth(String(v)) }}
              rows={data.byMonth}
              cols={[
                { key: 'videos', label: 'Video', fmt: (v) => int(v) },
                { key: 'views', label: 'Lượt xem', fmt: (v) => int(v) },
                { key: 'orders', label: 'Đơn SKU', fmt: (v) => int(v) },
                { key: 'gmv', label: 'GMV', fmt: (v) => int(v), best: 'max' },
                { key: 'gpm', label: 'GPM', fmt: (v) => int(v), best: 'max' },
                { key: 'engagement_rate', label: 'Tương tác', fmt: (v) => pct(v, 2) },
              ]}
            />
          </Card>

          <Card title="Chi tiết từng video" sub={`${int(data.videos.length)} video · sắp xếp mặc định theo GMV; bấm tiêu đề cột để đổi`}>
            <DataTable
              search
              maxRows={200}
              first={{ key: 'title', label: 'Video', align: 'left', fmt: (v, r) => <span title={r.video_id}>{v || r.video_id}</span> }}
              rows={data.videos}
              cols={[
                { key: 'creator', label: 'Kênh', align: 'left' },
                { key: 'published', label: 'Ngày đăng', fmt: (v) => fmtDate(String(v)) },
                { key: 'views', label: 'Lượt xem', fmt: (v) => int(v), best: 'max' },
                { key: 'likes', label: 'Thích', fmt: (v) => int(v) },
                { key: 'comments', label: 'Bình luận', fmt: (v) => int(v) },
                { key: 'shares', label: 'Chia sẻ', fmt: (v) => int(v) },
                { key: 'engagement_rate', label: 'Tương tác', fmt: (v) => pct(v, 2) },
                { key: 'product_clicks', label: 'Nhấp SP', fmt: (v) => int(v) },
                { key: 'orders', label: 'Đơn SKU', fmt: (v) => int(v), best: 'max' },
                { key: 'gmv', label: 'GMV', fmt: (v) => int(v), best: 'max' },
                { key: 'gpm', label: 'GPM', fmt: (v) => int(v) },
                { key: 'completion_rate', label: 'Xem hết', fmt: (v) => pct(v, 2) },
                { key: 'ctor', label: 'CTOR', fmt: (v) => pct(v, 2) },
              ]}
            />
          </Card>
          {data.withDiagnosisIssue > 0 && (
            <Insight>
              Có <b>{int(data.withDiagnosisIssue)}</b> video bị TikTok gắn cảnh báo ở cột Chẩn đoán:{' '}
              {data.diagnosis.filter((d: any) => !/không có vấn đề/i.test(d.label)).map((d: any) => `${d.label} (${int(d.c)})`).join(', ')}.
            </Insight>
          )}
        </>
      )}
    </PageShell>
  );
}
