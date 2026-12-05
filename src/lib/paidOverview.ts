import { buildChannelCompare } from './channels';
import { comparePeriod } from './period';
import { buildSourceReport } from './sheetReports';
import { buildTikTokGmv } from './tiktok';

/**
 * Paid Media Tổng quan: mỗi kênh một bộ số theo ngày (chi phí, doanh thu, chuyển đổi) cho kỳ báo cáo và kỳ so sánh,
 * cùng danh sách chiến dịch. Bảng kênh và tổng kỳ lấy từ buildChannelCompare để khớp các trang khác.
 * Kênh nào không có tab quảng cáo theo ngày thì mảng toàn 0; không ước lượng.
 */

export interface Camp { name: string; spend: number; revenue: number; conv: number }
interface Detail { daily: Map<string, { spend: number; revenue: number; conv: number }>; campaigns: Camp[] }
type Rep = any;

const DAY = 86400000;
const ms = (d: string) => Date.parse(d + 'T00:00:00Z');
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const ok = (r: Rep) => r && !('error' in r && r.error);

function fromSheet(rep: Rep, k: { spend: string; revenue: string; conv: string }): Detail {
  const daily = new Map<string, { spend: number; revenue: number; conv: number }>();
  const campaigns: Camp[] = [];
  if (!ok(rep)) return { daily, campaigns };
  for (const d of rep.daily as any[]) daily.set(d.date, { spend: d.sums?.[k.spend] || 0, revenue: d.sums?.[k.revenue] || 0, conv: d.sums?.[k.conv] || 0 });
  const dim = (rep.dims as any[]).find((x) => x.label === 'Chiến dịch');
  for (const r of dim?.rows || []) campaigns.push({ name: r.label, spend: r.sums?.[k.spend] || 0, revenue: r.sums?.[k.revenue] || 0, conv: r.sums?.[k.conv] || 0 });
  return { daily, campaigns };
}

async function details(from?: string, to?: string): Promise<Record<string, Detail>> {
  const base = { from, to, cmp: 'off' };
  const [fb, yt, sp, tt] = await Promise.all([
    buildSourceReport({ src: 'fb_ads', ...base }),
    buildSourceReport({ src: 'yt_ads', ...base }),
    buildSourceReport({ src: 'sp_ads', ...base }),
    buildTikTokGmv({ from, to }).catch(() => null),
  ]);
  const ttDaily = new Map<string, { spend: number; revenue: number; conv: number }>();
  for (const d of ((tt as any)?.daily || []) as any[]) ttDaily.set(d.date, { spend: d.cost || 0, revenue: d.revenue || 0, conv: d.orders || 0 });
  const ttCamps: Camp[] = (((tt as any)?.campaigns || []) as any[]).map((c) => ({ name: c.name, spend: c.cost || 0, revenue: c.revenue || 0, conv: c.orders || 0 }));
  return {
    Facebook: fromSheet(fb, { spend: 'amount spent (vnd)', revenue: 'purchase conversion value', conv: 'purchases' }),
    YouTube: fromSheet(yt, { spend: 'cost', revenue: 'conv. value', conv: 'conversions' }),
    Shopee: fromSheet(sp, { spend: 'chi phí', revenue: 'doanh số', conv: 'lượt chuyển đổi' }),
    TikTok: { daily: ttDaily, campaigns: ttCamps },
  };
}

export async function buildPaidOverview(q: { from?: string; to?: string; cmp?: string; refresh?: boolean }) {
  const base = await buildChannelCompare({ from: q.from, to: q.to, cmp: q.cmp || 'prev', refresh: q.refresh, channel: 'all' });
  const pr = comparePeriod(q.from, q.to, q.cmp || 'prev');
  const [cur, prv] = await Promise.all([details(q.from, q.to), pr ? details(pr.from, pr.to) : Promise.resolve(null)]);
  const names = Object.keys(cur);

  // Trục ngày chung: từ đầu kỳ đến ngày cuối có số quảng cáo (không kéo dài sang ngày chưa có số)
  const dates = names.flatMap((n) => [...cur[n].daily.entries()].filter(([, v]) => v.spend || v.revenue || v.conv).map(([d]) => d)).sort();
  const isAll = !q.from || q.from <= '2000-01-02';
  const start = isAll ? dates[0] : q.from!;
  const last = dates[dates.length - 1];
  const end = isAll ? last : q.to && last && q.to > last ? last : q.to || last;
  const days: string[] = [];
  if (start && end && start <= end) for (let t = ms(start), i = 0; t <= ms(end) && i < 800; t += DAY, i++) days.push(iso(t));
  const pStart = pr && !isAll ? ms(pr.from) : null;

  const series: Record<string, Record<string, number[]>> = {};
  for (const n of names) {
    const s = { spend: [] as number[], revenue: [] as number[], conv: [] as number[], pspend: [] as number[], prevenue: [] as number[], pconv: [] as number[] };
    days.forEach((d, i) => {
      const c = cur[n].daily.get(d);
      s.spend.push(c?.spend || 0); s.revenue.push(c?.revenue || 0); s.conv.push(c?.conv || 0);
      const p = pStart != null && prv ? prv[n].daily.get(iso(pStart + i * DAY)) : null;
      s.pspend.push(p?.spend || 0); s.prevenue.push(p?.revenue || 0); s.pconv.push(p?.conv || 0);
    });
    series[n] = s;
  }
  const pdays = pStart != null ? days.map((_, i) => iso(pStart + i * DAY)) : [];

  const campaigns: Record<string, Camp[]> = {};
  const prevCampaignCount: Record<string, number> = {};
  const campaignCount: Record<string, number> = {};
  for (const n of names) {
    campaigns[n] = cur[n].campaigns.filter((c) => c.spend || c.revenue || c.conv).sort((a, b) => b.revenue - a.revenue || b.spend - a.spend).slice(0, 40);
    campaignCount[n] = cur[n].campaigns.filter((c) => c.spend > 0).length;
    prevCampaignCount[n] = prv ? prv[n].campaigns.filter((c) => c.spend > 0).length : 0;
  }

  return { ...base, days, pdays, series, campaigns, campaignCount, prevCampaignCount, hasPrevDaily: pStart != null };
}
