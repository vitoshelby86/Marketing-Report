import { loadDataset } from './engine';
import { attachPrevDaily, comparePeriod } from './period';
import { buildSourceReport } from './sheetReports';
import { Metric, buildTikTokGmv, buildTikTokOrders } from './tiktok';

/**
 * So sánh kênh Facebook, YouTube, TikTok, Shopee cho Organic và Paid Media.
 * Mọi số lấy thẳng từ tab của từng Sheet; chỉ số kênh không có cột tương ứng trả về null (hiện "—"), không ước lượng.
 */

export interface ChannelQuery { from?: string; to?: string; refresh?: boolean; channel?: string; cmp?: string; /** Kênh tài khoản được xem (facebook, youtube…); bỏ trống là tất cả. */ allowed?: string[] }

export interface OrganicRow {
  channel: string;
  views: number | null;
  engagement: number | null;
  followers: number | null;
  orders: number | null;
  revenue: number | null;
  engagementRate: number | null;
  revenuePer1kViews: number | null;
  source: string;
  href: string;
}

export interface PaidRow {
  channel: string;
  spend: number | null;
  impressions: number | null;
  clicks: number | null;
  conversions: number | null;
  revenue: number | null;
  ctr: number | null;
  cpc: number | null;
  cpm: number | null;
  cpa: number | null;
  roas: number | null;
  source: string;
  href: string;
}

const div = (a: number | null, b: number | null) => (a != null && b ? a / b : null);
const pick = (list: Metric[], label: string) => list.find((m) => m.label.startsWith(label))?.value || 0;

type DayAcc = Map<string, Record<string, number>>;
/** Cộng vào tổng của ngày, và vào khoá riêng của kênh (`khoá::Kênh`) để giao diện lọc theo kênh đang chọn. */
function addDay(acc: DayAcc, date: string, key: string, v: number, ch: string) {
  if (!date || !v) return;
  const row = acc.get(date) || {};
  row[key] = (row[key] || 0) + v;
  row[`${key}::${ch}`] = (row[`${key}::${ch}`] || 0) + v;
  acc.set(date, row);
}


async function collect(q: ChannelQuery) {
  if (q.refresh) await loadDataset(null, null, null, true);
  const base = { from: q.from, to: q.to };
  const [fbAds, fbIns, fbOrd, ytAds, ytIns, ytOrd, spAds, spLive, spOrd, ttGmv, ttOrd, ds] = await Promise.all([
    buildSourceReport({ src: 'fb_ads', ...base }),
    buildSourceReport({ src: 'fb_insights', ...base }),
    buildSourceReport({ src: 'fb_orders', ...base }),
    buildSourceReport({ src: 'yt_ads', ...base }),
    buildSourceReport({ src: 'yt_insights', ...base }),
    buildSourceReport({ src: 'yt_orders', ...base }),
    buildSourceReport({ src: 'sp_ads', ...base }),
    buildSourceReport({ src: 'sp_live', ...base }),
    buildSourceReport({ src: 'sp_orders', ...base }),
    buildTikTokGmv(base),
    buildTikTokOrders(base),
    loadDataset(null, null, null, false),
  ]);
  const T = (r: any) => (r && 'totals' in r ? (r.totals as Record<string, number>) : {});
  const D = (r: any) => (r && 'daily' in r ? (r.daily as any[]) : []);
  // Tab video là số cộng dồn cho cả khoảng xuất (không có số theo ngày): chỉ tính khi kỳ xem bao trọn khoảng đó
  const vr = ds.tiktokVideoRange;
  const isAll = !q.from || q.from <= '2000-01-02';
  const videosCovered = isAll || (!!vr && q.from! <= vr.from && (!q.to || q.to >= vr.to));
  const videos = videosCovered ? ds.tiktokVideos : null;
  return { fbAds, fbIns, fbOrd, ytAds, ytIns, ytOrd, spAds, spLive, spOrd, ttGmv, ttOrd, videos, videosCovered, ds, T, D };
}

async function compute(q: ChannelQuery) {
  const c = await collect(q);
  const on = (ch: string) => (!q.allowed || q.allowed.includes(ch.toLowerCase())) && (!q.channel || q.channel === 'all' || q.channel === ch.toLowerCase());
  const { T, D } = c;
  const fbI = T(c.fbIns), fbO = T(c.fbOrd), ytI = T(c.ytIns), ytO = T(c.ytOrd), spL = T(c.spLive);
  const fbA = T(c.fbAds), ytA = T(c.ytAds), spA = T(c.spAds);
  const fx = c.ttGmv.fx;
  const vids = c.videos;
  const vSum = (k: keyof NonNullable<typeof vids>[number]) => (vids ? vids.reduce((a, v) => a + (Number(v[k]) || 0), 0) : null);
  const vAdd = (...xs: (number | null)[]) => (xs.some((x) => x == null) ? null : xs.reduce<number>((a, x) => a + (x as number), 0));

  // TikTok Organic chỉ lấy tab TikTok_Organic_Insights (video); LIVE, GMV Max, đơn và tài chính thuộc Paid Media
  const ttViews = vSum('views');
  const ttRevenue = vSum('gmv');
  const ttOrders = vSum('orders');

  const organicRaw: Omit<OrganicRow, 'engagementRate' | 'revenuePer1kViews'>[] = [
    {
      channel: 'Facebook',
      views: fbI['post impressions'] || 0,
      engagement: fbI['post engagement'] || 0,
      followers: fbI['new followers'] || 0,
      orders: c.fbOrd && 'count' in c.fbOrd ? c.fbOrd.count.orders : 0,
      revenue: fbO['revenue'] || 0,
      source: 'Lượt hiển thị bài viết, tương tác, follow mới (Facebook_Organic_Insights) · đơn và doanh thu (Organic_Orders)',
      href: '/facebook/organic',
    },
    {
      channel: 'YouTube',
      views: ytI['views'] || 0,
      engagement: (ytI['likes'] || 0) + (ytI['comments'] || 0) + (ytI['shares'] || 0),
      followers: ytI['subscribers gained'] || 0,
      orders: c.ytOrd && 'count' in c.ytOrd ? c.ytOrd.count.orders : 0,
      revenue: ytO['revenue'] || 0,
      source: 'Lượt xem, thích + bình luận + chia sẻ, đăng ký mới (YouTube_Organic_Insights) · đơn và doanh thu (YouTube_Orders)',
      href: '/youtube/organic',
    },
    {
      channel: 'TikTok',
      views: ttViews,
      engagement: vAdd(vSum('likes'), vSum('comments'), vSum('shares')),
      followers: vSum('new_followers'),
      orders: ttOrders,
      revenue: ttRevenue,
      source: 'Tab TikTok_Organic_Insights: lượt xem, thích + bình luận + chia sẻ, follow mới, đơn SKU, GMV · số cộng dồn cả khoảng xuất, chỉ hiện khi kỳ xem bao trọn khoảng đó',
      href: '/video-organic',
    },
    {
      channel: 'Shopee',
      views: spL['views'] || 0,
      engagement: (spL['likes'] || 0) + (spL['comments'] || 0) + (spL['shares'] || 0),
      followers: null,
      orders: spL['orders'] || 0,
      revenue: spL['gmv (vnd)'] || 0,
      source: 'Shopee_Live_Video: lượt xem, thích + bình luận + chia sẻ, đơn, GMV · Sheet không có cột người theo dõi',
      href: '/shopee/live-video',
    },
  ];
  const organicAll: OrganicRow[] = organicRaw.map((r) => ({
    ...r,
    engagementRate: r.engagement != null && r.views ? (r.engagement / r.views) * 100 : null,
    revenuePer1kViews: r.revenue != null && r.views ? (r.revenue / r.views) * 1000 : null,
  }));

  const ttCost = pick(c.ttGmv.kpis, 'Chi phí');
  const ttRev = pick(c.ttGmv.kpis, 'Doanh thu gộp');
  const paidRaw = [
    { channel: 'Facebook', spend: fbA['amount spent (vnd)'] || 0, impressions: fbA['impressions'] || 0, clicks: fbA['clicks (all)'] || 0, conversions: fbA['purchases'] || 0, revenue: fbA['purchase conversion value'] || 0, source: 'Facebook_Ads: chi tiêu, hiển thị, lượt nhấp (tất cả), lượt mua, giá trị chuyển đổi', href: '/facebook/quang-cao' },
    { channel: 'YouTube', spend: ytA['cost'] || 0, impressions: ytA['impressions'] || 0, clicks: ytA['clicks'] || 0, conversions: ytA['conversions'] || 0, revenue: ytA['conv. value'] || 0, source: 'YouTube_Ads: cost, impressions, clicks, conversions, conv. value', href: '/youtube/quang-cao' },
    { channel: 'TikTok', spend: ttCost, impressions: null, clicks: null, conversions: pick(c.ttGmv.kpis, 'Đơn hàng SKU'), revenue: ttRev, source: `Tab TikTok_Ads (GMV Max): chi phí, doanh thu gộp, đơn SKU, ROI = doanh thu gộp / chi phí${fx !== 1 ? ` · quy đổi USD × ${fx.toLocaleString('vi-VN')} (tỉ giá bán Vietcombank)` : ''} · tab không có hiển thị / lượt nhấp`, href: '/tiktok/gmv-max' },
    { channel: 'Shopee', spend: spA['cost (vnd)'] || 0, impressions: spA['impressions'] || 0, clicks: spA['clicks'] || 0, conversions: spA['broad conversions'] || 0, revenue: spA['broad gmv (vnd)'] || 0, source: 'Shopee_Ads: chi phí, hiển thị, lượt nhấp, chuyển đổi rộng, GMV rộng', href: '/shopee/quang-cao' },
  ];
  const paidAll: PaidRow[] = paidRaw.map((r) => ({
    ...r,
    ctr: r.impressions != null && r.clicks != null && r.impressions ? (r.clicks / r.impressions) * 100 : null,
    cpc: div(r.spend, r.clicks),
    cpm: r.impressions ? (r.spend / r.impressions) * 1000 : null,
    cpa: div(r.spend, r.conversions),
    roas: div(r.revenue, r.spend),
  }));

  // Doanh thu đơn của sàn (mọi nguồn: quảng cáo lẫn tự nhiên) để đối chiếu
  const shopAll = [
    { channel: 'TikTok', orders: (c.ttOrd.daily as any[]).reduce((x, d) => x + (d.valid || 0), 0), revenue: pick(c.ttOrd.kpis, 'Tổng tiền khách trả'), source: 'TikTok Orders, đơn không hủy' },
    { channel: 'Shopee', orders: c.spOrd && 'count' in c.spOrd ? c.spOrd.count.orders : 0, revenue: T(c.spOrd)['tổng số tiền người mua thanh toán'] || 0, source: 'Shopee_Orders, người mua thanh toán' },
  ];

  // Theo ngày
  const acc: DayAcc = new Map();
  for (const d of on('Facebook') ? D(c.fbIns) : []) addDay(acc, d.date, 'Lượt xem organic', d.sums?.['post impressions'] || 0, 'Facebook');
  for (const d of on('YouTube') ? D(c.ytIns) : []) addDay(acc, d.date, 'Lượt xem organic', d.sums?.['views'] || 0, 'YouTube');
  for (const d of on('Shopee') ? D(c.spLive) : []) {
    addDay(acc, d.date, 'Lượt xem organic', d.sums?.['views'] || 0, 'Shopee');
    addDay(acc, d.date, 'Doanh thu organic', d.sums?.['gmv (vnd)'] || 0, 'Shopee');
  }
  for (const d of on('Facebook') ? D(c.fbOrd) : []) addDay(acc, d.date, 'Doanh thu organic', d.sums?.['revenue'] || 0, 'Facebook');
  for (const d of on('YouTube') ? D(c.ytOrd) : []) addDay(acc, d.date, 'Doanh thu organic', d.sums?.['revenue'] || 0, 'YouTube');
  for (const d of on('Facebook') ? D(c.fbAds) : []) {
    addDay(acc, d.date, 'Chi phí quảng cáo', d.sums?.['amount spent (vnd)'] || 0, 'Facebook');
    addDay(acc, d.date, 'Doanh thu quảng cáo', d.sums?.['purchase conversion value'] || 0, 'Facebook');
  }
  for (const d of on('YouTube') ? D(c.ytAds) : []) {
    addDay(acc, d.date, 'Chi phí quảng cáo', d.sums?.['cost'] || 0, 'YouTube');
    addDay(acc, d.date, 'Doanh thu quảng cáo', d.sums?.['conv. value'] || 0, 'YouTube');
  }
  for (const d of on('Shopee') ? D(c.spAds) : []) {
    addDay(acc, d.date, 'Chi phí quảng cáo', d.sums?.['cost (vnd)'] || 0, 'Shopee');
    addDay(acc, d.date, 'Doanh thu quảng cáo', d.sums?.['broad gmv (vnd)'] || 0, 'Shopee');
  }
  for (const d of on('TikTok') ? (c.ttGmv.daily as any[]) : []) {
    addDay(acc, d.date, 'Chi phí quảng cáo', d.cost || 0, 'TikTok');
    addDay(acc, d.date, 'Doanh thu quảng cáo', d.revenue || 0, 'TikTok');
  }
  const daily = Array.from(acc.keys())
    .sort()
    .map((date) => ({ date, 'Doanh thu organic': 0, 'Doanh thu quảng cáo': 0, 'Chi phí quảng cáo': 0, 'Lượt xem organic': 0, ...acc.get(date) }));

  const organic = organicAll.filter((r) => on(r.channel));
  const paid = paidAll.filter((r) => on(r.channel));
  const shop = shopAll.filter((r) => on(r.channel));
  const sum = <T,>(rows: T[], k: keyof T) => rows.reduce((a, r) => a + (Number(r[k]) || 0), 0);
  const totals = {
    organicRevenue: sum(organic, 'revenue'),
    organicOrders: sum(organic, 'orders'),
    organicViews: sum(organic, 'views'),
    organicEngagement: sum(organic, 'engagement'),
    organicFollowers: sum(organic, 'followers'),
    paidClicks: sum(paid, 'clicks'),
    paidSpend: sum(paid, 'spend'),
    paidRevenue: sum(paid, 'revenue'),
    paidConversions: sum(paid, 'conversions'),
    paidImpressions: sum(paid, 'impressions'),
    shopRevenue: sum(shop, 'revenue'),
  };

  // Tổng hợp theo kênh: Tổng doanh thu = Organic + Paid Media; lastDate là ngày gần nhất có số liệu (mọi thời gian)
  const LD = (r: any) => (r && 'lastDate' in r ? (r.lastDate as string | null) : null);
  const maxDate = (...ds: (string | null | undefined)[]) => ds.filter(Boolean).sort().pop() || null;
  const lastDates: Record<string, string | null> = {
    Facebook: maxDate(LD(c.fbAds), LD(c.fbIns), LD(c.fbOrd)),
    YouTube: maxDate(LD(c.ytAds), LD(c.ytIns), LD(c.ytOrd)),
    TikTok: maxDate(LD(c.ttGmv), LD(c.ttOrd), c.ds.tiktokVideoRange?.to),
    Shopee: maxDate(LD(c.spAds), LD(c.spLive), LD(c.spOrd)),
  };
  const mix = organic.map((o) => {
    const p = paid.find((x) => x.channel === o.channel);
    const organicRevenue = o.revenue || 0;
    const paidRevenue = p?.revenue || 0;
    const spend = p?.spend || 0;
    return {
      channel: o.channel,
      organicRevenue,
      paidRevenue,
      total: organicRevenue + paidRevenue,
      spend,
      roi: div(paidRevenue, spend),
      lastDate: lastDates[o.channel] || null,
      organicHref: o.href,
      paidHref: p?.href || '',
    };
  });

  const notes: string[] = [];
  if (on('TikTok') && c.ttGmv.fxNote) notes.push(`Chi phí và doanh thu GMV Max (USD) quy đổi sang VND: ${c.ttGmv.fxNote}.`);
  const vr = c.ds.tiktokVideoRange;
  if (on('TikTok') && vr) {
    notes.push(c.videosCovered
      ? `Số liệu video TikTok là cộng dồn của tab TikTok_Organic_Insights cho khoảng ${vr.from} → ${vr.to}.`
      : `Video TikTok để trống ("—") vì tab TikTok_Organic_Insights chỉ có số cộng dồn cho khoảng ${vr.from} → ${vr.to}, không chia theo ngày. Chọn kỳ bao trọn khoảng này (hoặc "Tất cả") để xem.`);
  }
  if (on('TikTok') || on('Shopee')) notes.push('Doanh thu Organic của TikTok là GMV video (tab TikTok_Organic_Insights), của Shopee là GMV Live & Video; doanh thu đơn của sàn (mọi nguồn) xem ở bảng đối chiếu. Video TikTok không có số theo ngày nên không nằm trong biểu đồ theo ngày.');

  return { organic, paid, shop, mix, daily, totals, fx, notes, tiktokError: c.ds.tiktokError || null };
}

export async function buildChannelCompare(q: ChannelQuery) {
  const cur = await compute(q);
  const pr = comparePeriod(q.from, q.to, q.cmp || 'prev');
  if (!pr) return { ...cur, prevRange: null, prevTotals: null };
  const prev = await compute({ ...q, from: pr.from, to: pr.to, refresh: false });
  const withPrev = <R extends { channel: string }>(rows: R[], prevRows: R[]) => rows.map((r) => ({ ...r, prev: prevRows.find((p) => p.channel === r.channel) || null }));
  return {
    ...cur,
    organic: withPrev(cur.organic, prev.organic),
    paid: withPrev(cur.paid, prev.paid),
    shop: withPrev(cur.shop, prev.shop),
    mix: withPrev(cur.mix, prev.mix),
    daily: attachPrevDaily(cur.daily, prev.daily, q.from, pr.from),
    prevRange: pr,
    prevTotals: prev.totals,
  };
}
