'use client';
import { Card, DataTable, Insight, KpiGrid, PageShell, State, TimeLines, useFetch, useFilters } from './kit';
import { deltaPct, int, pct } from './format';
import { fmtMetric } from './TikTokShop';

type Fmt = 'vnd' | 'int' | 'pct' | 'dec' | 'sec' | 'hours';
type Metric = { label: string; value: number; prev?: number | null; fmt: Fmt; note?: string };

/** Chỉ số càng thấp càng tốt: đơn giá (CPC, CPM, CPV, chi phí / …), ACOS, phí, hủy. */
export const lowerBetter = (label: string) => /^(cpc|cpm|cpv)|chi phí \/|acos|phí|hủy/i.test(label);

function Delta({ m }: { m: Metric }) {
  const d = m.prev == null ? null : deltaPct(m.value, m.prev);
  if (d == null) return null;
  const good = lowerBetter(m.label) ? d < 0 : d > 0;
  return <small className={'delta ' + (good ? 'up' : 'down')} style={{ marginLeft: 6 }}>{d > 0 ? '↑' : '↓'} {pct(Math.abs(d))}</small>;
}

const ICON: Record<Fmt, string> = { vnd: '₫', int: '#', pct: '%', dec: '×', sec: '◔', hours: '◔' };

export type SheetSource =
  | 'fb_ads' | 'fb_insights' | 'fb_orders'
  | 'yt_ads' | 'yt_insights' | 'yt_orders'
  | 'sp_ads' | 'sp_orders' | 'sp_live' | 'sp_finance';

export function SheetReportPage({ src, crumbs, title }: { src: SheetSource; crumbs: string[]; title: string }) {
  const f = useFilters();
  const all = f.range === 'all';
  const { data, loading, error } = useFetch<any>(`/api/report/sheet?src=${src}&from=${all ? '' : f.from}&to=${all ? '' : f.to}&cmp=${f.cmp || 'prev'}`);
  const meta = data?.meta;
  const cols = (data?.tableCols || []) as { key: string; label: string; fmt: Fmt }[];
  const tcols = cols.map((c) => ({ key: c.key, label: c.label, fmt: (v: number) => fmtMetric(v || 0, c.fmt) }));

  return (
    <PageShell crumbs={crumbs} title={title} f={f}>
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

          {data.prevRange && (
            <p className="page-sub" style={{ margin: '0 0 10px' }}>So sánh với {data.prevRange.from} → {data.prevRange.to}.</p>
          )}
          <>
              <KpiGrid
                customKey={src}
                items={(data.kpis as Metric[]).map((m, i) => ({ label: m.label, icon: ICON[m.fmt], value: fmtMetric(m.value, m.fmt), sub: m.note, hero: i === 0, cur: m.value, prev: m.prev, lowerBetter: lowerBetter(m.label) }))}
                extra={((data.groups || []) as { items: Metric[] }[]).flatMap((g) => g.items).map((m) => ({ label: m.label, icon: ICON[m.fmt], value: fmtMetric(m.value, m.fmt), sub: m.note, cur: m.value, prev: m.prev, lowerBetter: lowerBetter(m.label) }))}
              />
              {data.groups?.length > 0 && (
                <div className="grid2">
                  {data.groups.map((g: { title: string; items: Metric[] }) => (
                    <Card key={g.title} title={g.title}>
                      <ul className="kv">
                        {g.items.map((m) => (
                          <li key={m.label}>
                            <b title={m.note || undefined}>{m.label}</b>
                            <span>{fmtMetric(m.value, m.fmt)}<Delta m={m} /></span>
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
              <Insight>Tỉ lệ (CTR, CPC, ROI, AOV, tỉ lệ hủy…) được tính lại từ tổng của kỳ, không cộng tỉ lệ từng dòng.</Insight>
          </>
        </>
      )}
    </PageShell>
  );
}
