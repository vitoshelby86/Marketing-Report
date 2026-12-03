'use client';
import { Card, DataTable, Insight, KpiGrid, PageShell, State, TimeLines, useFetch, useFilters } from './kit';
import { int } from './format';
import { fmtMetric } from './TikTokShop';

type Fmt = 'vnd' | 'int' | 'pct' | 'dec' | 'sec' | 'hours';
type Metric = { label: string; value: number; fmt: Fmt; note?: string };

const ICON: Record<Fmt, string> = { vnd: '₫', int: '#', pct: '%', dec: '×', sec: '◔', hours: '◔' };

export type SheetSource =
  | 'fb_ads' | 'fb_insights' | 'fb_orders'
  | 'yt_ads' | 'yt_insights' | 'yt_orders'
  | 'sp_ads' | 'sp_orders' | 'sp_live' | 'sp_finance';

export function SheetReportPage({ src, crumbs, title }: { src: SheetSource; crumbs: string[]; title: string }) {
  const f = useFilters();
  const { data, loading, error } = useFetch<any>(`/api/report/sheet?src=${src}&from=${f.from}&to=${f.to}`);
  const meta = data?.meta;
  const cols = (data?.tableCols || []) as { key: string; label: string; fmt: Fmt }[];
  const tcols = cols.map((c) => ({ key: c.key, label: c.label, fmt: (v: number) => fmtMetric(v || 0, c.fmt) }));

  return (
    <PageShell crumbs={crumbs} title={title} f={f} compare={false}>
      <State loading={loading} error={error} />
      {meta?.error && <div className="state err">Không đọc được tab {meta.tab}: {meta.error}</div>}
      {data && !loading && !error && (
        <>
          <p className="page-sub" style={{ margin: '0 0 14px' }}>
            Nguồn: tab <b>{meta.tab}</b> ·{' '}
            <a href={meta.sheetUrl} target="_blank" rel="noreferrer">mở Google Sheet</a> · {int(data.rows)}/{int(data.totalRows)} dòng trong kỳ
          </p>
          {data.warnings?.map((w: string) => (
            <div key={w} className="state warn" style={{ marginBottom: 12 }}>{w}</div>
          ))}

          {data.totalRows === 0 && !meta.error && (
            <Card title="Tab chưa có dữ liệu" sub="Báo cáo sẽ tự hiện khi tab có dòng dữ liệu">
              <TrackedList list={data.tracked} />
            </Card>
          )}

          {data.totalRows > 0 && data.allZero && (
            <Card
              title={data.rows ? 'Mọi chỉ số đang bằng 0' : 'Không có dòng nào trong kỳ đang lọc'}
              sub={data.rows ? `Tab có ${int(data.totalRows)} dòng nhưng tất cả cột số đều bằng 0 hoặc trống. Báo cáo không tự điền số.` : 'Đổi khoảng thời gian để xem dữ liệu'}
            >
              <TrackedList list={data.tracked} />
            </Card>
          )}

          {!data.allZero && (
            <>
              <KpiGrid items={(data.kpis as Metric[]).map((m, i) => ({ label: m.label, icon: ICON[m.fmt], value: fmtMetric(m.value, m.fmt), sub: m.note, hero: i === 0 }))} />
              {data.groups?.length > 0 && (
                <div className="grid2">
                  {data.groups.map((g: { title: string; items: Metric[] }) => (
                    <Card key={g.title} title={g.title}>
                      <ul className="kv">
                        {g.items.map((m) => (
                          <li key={m.label}>
                            <b title={m.note || undefined}>{m.label}</b>
                            <span>{fmtMetric(m.value, m.fmt)}</span>
                          </li>
                        ))}
                      </ul>
                    </Card>
                  ))}
                </div>
              )}
              {data.hiddenZero?.length > 0 && (
                <p className="page-sub" style={{ margin: '4px 0 14px' }}>
                  Ẩn {data.hiddenZero.length} chỉ số bằng 0 trong kỳ: {data.hiddenZero.join(', ')}.
                </p>
              )}
              {data.daily?.length > 1 && cols.length > 0 && (
                <Card title="Diễn biến theo ngày" sub={cols[0].label}>
                  <TimeLines data={data.daily} keys={[cols[0].key]} prefix="" fmt={(v) => fmtMetric(v, cols[0].fmt)} />
                </Card>
              )}
              {data.dims?.map((dm: { label: string; rows: any[] }) => (
                <Card key={dm.label} title={`Theo ${dm.label.toLowerCase()}`} sub={`${dm.rows.length} giá trị`}>
                  <DataTable
                    search={dm.rows.length > 10}
                    first={{ key: 'label', label: dm.label }}
                    rows={dm.rows}
                    cols={[{ key: 'rows', label: 'Số dòng', fmt: (v: number) => int(v) }, ...tcols]}
                  />
                </Card>
              ))}
              {data.daily?.length > 0 && (
                <Card title="Chi tiết theo ngày">
                  <DataTable
                    first={{ key: 'date', label: 'Ngày' }}
                    rows={[...data.daily].reverse()}
                    cols={[{ key: 'rows', label: 'Số dòng', fmt: (v: number) => int(v) }, ...tcols]}
                  />
                </Card>
              )}
              <Insight>Tỉ lệ (CTR, CPC, ROAS, AOV, tỉ lệ hủy…) được tính lại từ tổng của kỳ, không cộng tỉ lệ từng dòng.</Insight>
            </>
          )}
        </>
      )}
    </PageShell>
  );
}

function TrackedList({ list }: { list: string[] }) {
  return (
    <p className="page-sub" style={{ margin: 0 }}>
      Chỉ số theo dõi: {list.join(', ')}.
    </p>
  );
}
