'use client';
import { Bars, Card, DataTable, Donut, PageShell, State, useFetch, useFilters } from './kit';
import { MnKpiGrid } from './Channels';
import { autoInsights } from './mn';
import { dec, deltaPct, int, pct } from './format';
import { deltaClass, lowerBetter } from '@/lib/metrics';

type Fmt = 'vnd' | 'usd' | 'int' | 'pct' | 'dec' | 'sec' | 'hours';
type Metric = { label: string; value: number; fmt: Fmt; sub?: string; prev?: number | null };
type Group = { title: string; items: Metric[] };

export function fmtMetric(v: number, fmt: Fmt): string {
  switch (fmt) {
    case 'vnd': return `${int(v)}₫`;
    case 'usd': return `$${dec(v, 2)}`;
    case 'pct': return pct(v, 2);
    case 'dec': return dec(v, 2);
    case 'sec': return v >= 60 ? `${Math.floor(v / 60)} phút ${int(v % 60)} giây` : `${int(v)} giây`;
    case 'hours': return v >= 48 ? `${dec(v / 24, 1)} ngày` : `${dec(v, 1)} giờ`;
    default: return int(v);
  }
}

const ICON: Record<Fmt, string> = { vnd: '₫', usd: '₫', int: '#', pct: '%', dec: '×', sec: '◔', hours: '◔' };

function Kpis({ items, groups, k, daily, sparkFor }: { items: Metric[]; groups?: Group[]; k: string; daily?: any[]; sparkFor?: (label: string) => string | undefined }) {
  const toDef = (m: Metric) => ({ label: m.label, icon: ICON[m.fmt], value: fmtMetric(m.value, m.fmt), cur: m.value, prev: m.prev ?? null, sk: sparkFor?.(m.label), lower: lowerBetter(m.label), sub: m.sub });
  return <MnKpiGrid customKey={k} items={items.map(toDef)} extra={(groups || []).flatMap((g) => g.items).map(toDef)} daily={daily} />;
}

function GroupDelta({ m }: { m: Metric }) {
  const d = m.prev == null ? null : deltaPct(m.value, m.prev);
  if (d == null) return <span className="muted">—</span>;
  return <small className={'delta ' + deltaClass(m.label, d)}>{d > 0 ? '↑' : '↓'} {pct(Math.abs(d))}</small>;
}

function Groups({ groups }: { groups: Group[] }) {
  if (!groups?.length) return null;
  return (
    <div className="sp-gcards">
      {groups.map((g) => (
        <Card key={g.title} title={g.title} className="ov-card sp-gcard">
          <ul className="sp-glist" style={{ ['--gt' as any]: '#15803d' }}>
            {g.items.map((m) => (
              <li key={m.label}>
                <span title={m.sub || undefined}>{m.label}</span>
                <b>{fmtMetric(m.value, m.fmt)}</b>
                <GroupDelta m={m} />
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}

function HiddenZero(_: { list: string[] }) {
  return null;
}

/** Insights tự động + ghi chú đặt ở chân trang (cùng khung với các trang tổng quan). */
function Foot({ data, notes = [] }: { data: any; notes?: React.ReactNode[] }) {
  const all: Metric[] = [...((data?.kpis || []) as Metric[]), ...(((data?.groups || []) as Group[]).flatMap((g) => g.items))];
  const lines = autoInsights(all, fmtMetric);
  const hidden: string[] = data?.hiddenZero || [];
  return (
    <>
      {lines.length > 0 && (
        <Card title="Insights và nhận định" sub="Tính tự động theo quy tắc từ số của kỳ" className="ov-card">
          <ul className="mn-ins">{lines.map((x) => <li key={x}>{x}</li>)}</ul>
        </Card>
      )}
      <footer className="sp-foot">
        <b>Ghi chú</b>
        <ul>
          {notes.map((n, i) => <li key={i}>{n}</li>)}
          {data?.fxNote && <li>Tiền USD đã quy đổi sang VND. {data.fxNote}.</li>}
          <li>Tỉ lệ (CTR, CPC, ROI, AOV, tỉ lệ hủy…) được tính lại từ tổng của kỳ, không cộng tỉ lệ từng dòng.</li>
          {hidden.length > 0 && <li>Ẩn {hidden.length} chỉ số bằng 0 trong kỳ: {hidden.join(', ')}.</li>}
        </ul>
      </footer>
    </>
  );
}

function Breakdown({ title, sub, rows, label, money = true }: { title: string; sub?: string; rows: any[]; label: string; money?: boolean }) {
  if (!rows?.length) return null;
  return (
    <Card title={title} sub={sub}>
      <DataTable
        first={{ key: 'label', label }}
        rows={rows}
        cols={[
          { key: 'count', label: 'Số đơn', fmt: (v) => int(v), best: 'max' },
          { key: 'share', label: 'Tỉ trọng', fmt: (v) => pct(v) },
          ...(money ? [{ key: 'value', label: 'Doanh thu (không hủy)', fmt: (v: number) => int(v) }] : []),
        ]}
      />
    </Card>
  );
}

function useTikTok(view: string) {
  const f = useFilters();
  const all = f.range === 'all';
  const res = useFetch<any>(`/api/report/tiktok?view=${view}&from=${all ? '' : f.from}&to=${all ? '' : f.to}&cmp=${f.cmp || 'prev'}`);
  return { f, ...res };
}

// ---------- GMV Max ----------

export function TikTokGmvPage() {
  const { f, data, loading, error } = useTikTok('gmv');
  const money = (v: number) => (data?.currency === 'USD' ? `$${dec(v, 2)}` : int(v));
  return (
    <PageShell crumbs={['Paid Media', 'TikTok quảng cáo (GMV Max)']} title="Quảng cáo GMV Max" f={f}>
      <State loading={loading} error={error} empty={!loading && !error && data && !data.rows} />
      {data && !data.error && (
        <div className="ov mn-page">
          <Kpis items={data.kpis} groups={data.groups} k="tt_gmv" daily={data.daily} sparkFor={(l) => (/chi phí/i.test(l) ? 'cost' : /roi/i.test(l) ? 'roi' : /doanh thu/i.test(l) ? 'revenue' : undefined)} />
          <Groups groups={data.groups} />
          <HiddenZero list={data.hiddenZero} />
          <div className="op-row a">
            <Card className="ov-card" title="Chi phí và doanh thu gộp theo ngày" sub="Đơn vị VND">
              <Bars data={data.daily} x="date" fmt={money} bars={[{ key: 'cost', name: 'Chi phí', color: '#d97706' }, { key: 'revenue', name: 'Doanh thu gộp', color: '#15803d' }]} />
            </Card>
            <Card className="ov-card" title="ROI theo ngày" sub="Doanh thu gộp / chi phí">
              <Bars data={data.daily} x="date" fmt={(v) => dec(v, 2)} bars={[{ key: 'roi', name: 'ROI', color: '#0d9488' }]} />
            </Card>
          </div>
          <Card title="Chiến dịch GMV Max" sub={`${data.campaigns.length} chiến dịch · ngân sách và trạng thái lấy theo ngày gần nhất`}>
            <DataTable
              search
              first={{ key: 'name', label: 'Chiến dịch' }}
              rows={data.campaigns}
              cols={[
                { key: 'days', label: 'Số ngày', fmt: (v) => int(v) },
                { key: 'cost', label: 'Chi phí', fmt: money, best: 'max' },
                { key: 'net_cost', label: 'Chi phí ròng', fmt: money },
                { key: 'linked_cost', label: 'Chi phí liên kết', fmt: money },
                { key: 'orders', label: 'Đơn SKU', fmt: (v) => int(v), best: 'max' },
                { key: 'revenue', label: 'Doanh thu gộp', fmt: money, best: 'max' },
                { key: 'roi', label: 'ROI', fmt: (v) => dec(v, 2), best: 'max' },
                { key: 'cpo', label: 'Chi phí / đơn', fmt: money, best: 'min' },
                { key: 'daily_budget', label: 'Ngân sách ngày', fmt: money },
                { key: 'current_budget', label: 'Ngân sách hiện tại', fmt: money },
                { key: 'roi_protection', label: 'Bảo vệ ROI', align: 'left' },
                { key: 'boost', label: 'Nâng cấp', align: 'left' },
              ]}
            />
          </Card>
          <Foot data={data} />
        </div>
      )}
    </PageShell>
  );
}

// ---------- LIVE ----------

export function TikTokLivePage() {
  const { f, data, loading, error } = useTikTok('live');
  return (
    <PageShell crumbs={['Paid Media', 'TikTok LIVE']} title="TikTok Shop LIVE" f={f}>
      <State loading={loading} error={error} empty={!loading && !error && data && !data.rows} />
      {data && !data.error && (
        <div className="ov mn-page">
          <Kpis items={data.kpis} groups={data.groups} k="tt_live" daily={data.daily} sparkFor={(l) => (/gmv/i.test(l) ? 'gmv' : /lượt xem/i.test(l) ? 'views' : /đơn/i.test(l) ? 'orders' : undefined)} />
          <Groups groups={data.groups} />
          <HiddenZero list={data.hiddenZero} />
          <div className="op-row a">
            <Card className="ov-card" title="GMV LIVE theo ngày" sub="Trực tiếp và gián tiếp">
              <Bars data={data.daily} x="date" fmt={int} bars={[{ key: 'gmv_direct', name: 'GMV trực tiếp', color: '#15803d' }, { key: 'gmv_indirect', name: 'GMV gián tiếp', color: '#6ee7b7' }]} />
            </Card>
            <Card className="ov-card" title="Lượt xem và đơn theo ngày">
              <Bars data={data.daily} x="date" fmt={int} bars={[{ key: 'views', name: 'Lượt xem', color: '#0284c7' }]} />
            </Card>
          </div>
          <Card title="Chi tiết theo ngày" sub="Đủ các cột của tab TikTok_Live">
            <DataTable
              first={{ key: 'date', label: 'Ngày' }}
              rows={[...data.daily].reverse()}
              cols={[
                { key: 'gmv', label: 'GMV', fmt: (v) => int(v), best: 'max' },
                { key: 'gmv_direct', label: 'GMV trực tiếp', fmt: (v) => int(v) },
                { key: 'gmv_indirect', label: 'GMV gián tiếp', fmt: (v) => int(v) },
                { key: 'gpm', label: 'GPM', fmt: (v) => int(v) },
                { key: 'sessions', label: 'Buổi', fmt: (v) => int(v) },
                { key: 'sessions_with_gmv', label: 'Buổi ra GMV', fmt: (v) => int(v) },
                { key: 'orders', label: 'Đơn SKU', fmt: (v) => int(v), best: 'max' },
                { key: 'items', label: 'Số món', fmt: (v) => int(v) },
                { key: 'customers', label: 'Khách', fmt: (v) => int(v) },
                { key: 'views', label: 'Lượt xem', fmt: (v) => int(v), best: 'max' },
                { key: 'ctr', label: 'CTR', fmt: (v) => pct(v, 2) },
                { key: 'ctor', label: 'CTOR', fmt: (v) => pct(v, 2) },
                { key: 'duration', label: 'Xem TB (giây)', fmt: (v) => int(v) },
              ]}
            />
          </Card>
          <Foot data={data} />
        </div>
      )}
    </PageShell>
  );
}

// ---------- Đơn hàng ----------

export function TikTokOrdersPage() {
  const { f, data, loading, error } = useTikTok('orders');
  const b = data?.breakdowns;
  return (
    <PageShell crumbs={['Bán hàng', 'Đơn TikTok Shop']} title="Đơn hàng TikTok Shop" f={f}>
      <State loading={loading} error={error} empty={!loading && !error && data && !data.rows} />
      {data && !data.error && (
        <div className="ov mn-page">
          <Kpis items={data.kpis} groups={data.groups} k="tt_orders" daily={data.daily} sparkFor={(l) => (/hủy/i.test(l) ? 'cancelled' : /đơn/i.test(l) ? 'valid' : undefined)} />
          <Groups groups={data.groups} />
          <HiddenZero list={data.hiddenZero} />
          <div className="sp-gcards">
            <Card className="ov-card" title="Đơn và doanh thu theo ngày" sub="Theo ngày tạo đơn">
              <Bars data={data.daily} x="date" fmt={int} bars={[{ key: 'valid', name: 'Đơn không hủy', color: '#15803d' }, { key: 'cancelled', name: 'Đơn hủy', color: '#dc2626' }]} />
            </Card>
            <Card className="ov-card" title="Trạng thái đơn">
              <Donut data={b.status} nameKey="label" valueKey="count" fmt={int} center="đơn" />
            </Card>
            {b.hour?.length > 0 && (
              <Card className="ov-card" title="Đơn theo giờ tạo">
                <Bars data={b.hour.map((h: any) => ({ ...h, name: `${h.h}h` }))} x="name" fmt={int} bars={[{ key: 'orders', name: 'Số đơn', color: '#0d9488' }]} />
              </Card>
            )}
            <Card className="ov-card" title="Kênh đặt hàng">
              <Donut data={b.channel} nameKey="label" valueKey="count" fmt={int} center="đơn" />
            </Card>
          </div>
          <Card title="Sản phẩm" sub="Cộng các dòng SKU của đơn không hủy">
            <DataTable
              search
              first={{ key: 'label', label: 'Sản phẩm' }}
              rows={data.products}
              cols={[
                { key: 'sku', label: 'Seller SKU', align: 'left' },
                { key: 'category', label: 'Danh mục', align: 'left' },
                { key: 'orders', label: 'Số đơn', fmt: (v) => int(v), best: 'max' },
                { key: 'qty', label: 'Số lượng', fmt: (v) => int(v), best: 'max' },
                { key: 'returnQty', label: 'SL trả lại', fmt: (v) => int(v) },
                { key: 'before', label: 'Trước giảm giá', fmt: (v) => int(v) },
                { key: 'after', label: 'Sau giảm giá', fmt: (v) => int(v), best: 'max' },
              ]}
            />
          </Card>
          <div className="grid2">
            <Breakdown title="Trạng thái chi tiết" rows={b.substatus} label="Trạng thái phụ" />
            <Breakdown title="Phương thức thanh toán" rows={b.payment} label="Phương thức" />
            <Breakdown title="Nhà sáng tạo gắn đơn" rows={b.creator} label="Creator" />
            <Breakdown title="Đơn vị vận chuyển" rows={b.provider} label="Đơn vị" />
            <Breakdown title="Hình thức giao" rows={b.delivery} label="Hình thức" />
            <Breakdown title="Hủy / hoàn" rows={b.returnType} label="Loại" money={false} />
            <Breakdown title="Lý do hủy" rows={b.cancelReason} label="Lý do" money={false} />
            <Breakdown title="Người hủy" rows={b.cancelBy} label="Người hủy" money={false} />
          </div>
          <Breakdown title="Tỉnh / thành" rows={b.province} label="Tỉnh" />
          <Foot data={data} />
        </div>
      )}
    </PageShell>
  );
}

// ---------- Tài chính ----------

export function TikTokFinancePage() {
  const { f, data, loading, error } = useTikTok('finance');
  const r = data?.reconcile;
  return (
    <PageShell crumbs={['Bán hàng', 'Tài chính TikTok Shop']} title="Tài chính & đối soát TikTok Shop" f={f}>
      <State loading={loading} error={error} empty={!loading && !error && data && !data.rows} />
      {data && !data.error && (
        <div className="ov mn-page">
          <Kpis items={data.kpis} groups={data.groups} k="tt_finance" daily={data.daily} sparkFor={(l) => (/quyết toán/i.test(l) ? 'settlement' : /doanh thu/i.test(l) ? 'revenue' : undefined)} />
          <Card title="Đối soát với tab TikTok_Orders" sub="Đơn không hủy tạo trong kỳ so với các đơn đã có dòng quyết toán">
            <ul className="kv">
              <li><b>Đơn không hủy trong kỳ</b><span>{int(r.ordersValid)}</span></li>
              <li><b>Đã có quyết toán</b><span>{int(r.settledOrders)} ({pct(r.ordersValid ? (r.settledOrders / r.ordersValid) * 100 : 0)})</span></li>
              <li><b>Chưa có quyết toán</b><span>{int(r.unsettledOrders)} đơn · {int(r.unsettledAmount)}₫ khách trả</span></li>
              <li><b>Dòng quyết toán đơn hàng trong kỳ</b><span>{int(r.finOrderRows)}</span></li>
              <li><b>Dòng quyết toán không tìm thấy trong tab TikTok_Orders</b><span>{int(r.finNotInOrders)}</span></li>
            </ul>
            {r.unsettledByStatus?.length > 0 && (
              <DataTable
                first={{ key: 'label', label: 'Trạng thái đơn chưa quyết toán' }}
                rows={r.unsettledByStatus}
                cols={[
                  { key: 'count', label: 'Số đơn', fmt: (v) => int(v) },
                  { key: 'value', label: 'Tiền khách trả', fmt: (v) => int(v) },
                ]}
              />
            )}
          </Card>
          <div className="op-row a">
            <Card className="ov-card" title="Quyết toán theo ngày">
              <Bars data={data.daily} x="date" fmt={int} bars={[{ key: 'settlement', name: 'Quyết toán', color: '#15803d' }, { key: 'revenue', name: 'Doanh thu', color: '#6ee7b7' }]} />
            </Card>
            <Card className="ov-card" title="Loại giao dịch">
              <DataTable
                first={{ key: 'label', label: 'Loại' }}
                rows={data.txTypes}
                cols={[
                  { key: 'count', label: 'Số dòng', fmt: (v) => int(v) },
                  { key: 'value', label: 'Quyết toán', fmt: (v) => int(v) },
                ]}
              />
            </Card>
          </div>
          <Groups groups={data.groups} />
          <HiddenZero list={data.hiddenZero} />
          <Foot data={data} notes={['Lọc theo ngày quyết toán. Số âm là khoản sàn trừ (phí, hoa hồng, hoàn tiền), số dương là khoản cộng cho người bán.']} />
        </div>
      )}
    </PageShell>
  );
}
