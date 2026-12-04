import { extractHour, parseCsv, parseCsvRows, toIsoDate, toNum } from './csv';
import { PlatformId, normalizePlatform } from './platformConfig';
import { FALLBACK_USD_TO_VND, FxInfo, getUsdVnd } from './fx';

export interface AdsRow {
  company: string;
  platform: PlatformId;
  date: string;
  account: string;
  page: string;
  campaign: string;
  ad_id: string;
  ad: string;
  format: string;
  media: string;
  product: string;
  creative: string;
  source: string;
  placement: string;
  spend: number;
  impressions: number;
  reach: number;
  clicks: number;
  clicks_all: number;
  comments: number;
  inbox: number;
  likes: number;
  leads_phone: number;
  views: number;
  views_6s: number;
  profile_visits: number;
  watch_time: number;
  subscribers: number;
  sheet_orders_rev: number;
  sheet_revenue: number;
}

export interface SaleOrderItem {
  name: string;
  code: string;
  qty: number;
}

export interface SaleOrder {
  order_id: string;
  company: string;
  platform: PlatformId;
  date: string;
  hour: number;
  creator: string;
  customer_name: string;
  phone: string;
  province: string;
  region: string;
  source: string;
  source_name: string;
  page: string;
  page_id: string;
  campaign: string;
  campaign_id: string;
  ad_id: string;
  utm_id: string;
  cod: number;
  discount: number;
  shipping: number;
  gross_sales: number;
  revenue: number;
  returned_qty: number;
  returned_rev: number;
  is_returned: boolean;
  is_cancelled: boolean;
  items: SaleOrderItem[];
  matched_ads: boolean;
  account: string;
  format: string;
  media: string;
  product_code: string;
  creative: string;
  is_new_customer: boolean;
}

export interface TikTokLiveRow {
  date: string;
  live_gmv_total: number;
  live_gmv_direct: number;
  live_gmv_indirect: number;
  gpm: number;
  sessions: number;
  sessions_with_gmv: number;
  items_sold: number;
  orders: number;
  customers: number;
  ctr: number;
  ctor: number;
  views: number;
  avg_duration_sec: number;
}

export interface TikTokFinanceRow {
  tx_id: string;
  tx_type: string;
  order_date: string;
  settlement_date: string;
  currency: string;
  settlement_amount: number;
  gross_revenue: number;
  seller_subtotal: number;
  total_fees: number;
  transaction_fee: number;
  commission_fee: number;
  shipping_actual: number;
  shipping_platform_discount: number;
  affiliate_commission: number;
  shop_ads_affiliate_commission: number;
  voucher_xtra_fee: number;
  order_processing_fee: number;
  flash_sale_fee: number;
  gmv_max_voucher: number;
  gmv_max_ads_fee: number;
  buyer_paid: number;
  buyer_refund: number;
}

export interface TikTokVideoRow {
  creator: string;
  video_id: string;
  title: string;
  published: string;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  new_followers: number;
  clicks_to_live: number;
  product_impressions: number;
  product_clicks: number;
  orders: number;
  orders_direct: number;
  orders_indirect: number;
  items: number;
  items_direct: number;
  items_indirect: number;
  gmv: number;
  gmv_direct: number;
  gmv_indirect: number;
  gpm: number;
  ctr: number;
  click_to_live_rate: number;
  completion_rate: number;
  ctor: number;
  diagnosis: string;
}

export interface DatasetBundle {
  ads: AdsRow[];
  orders: SaleOrder[];
  tiktokLive: TikTokLiveRow[];
  tiktokFinance: TikTokFinanceRow[];
  tiktokVideos: TikTokVideoRow[];
  tiktokVideoRange: { from: string; to: string } | null;
  /** Bảng thô của Sheet TikTok (đã bỏ dòng metadata), dùng cho các trang hiển thị đủ cột. */
  tiktokRaw: { gmv: Record<string, string>[]; live: Record<string, string>[]; orders: Record<string, string>[]; finance: Record<string, string>[] };
  /** Bảng thô của các Sheet nền tảng (Facebook, YouTube, Shopee) theo khoá nguồn, ví dụ fb_ads, sp_orders. */
  raw: Record<string, Record<string, string>[]>;
  /** Lỗi đọc từng Sheet nền tảng (rỗng nếu đọc được). */
  sourceErrors: Record<string, string>;
  fx?: FxInfo;
  source: 'sheet' | 'export';
  error?: string;
  tiktokError?: string;
}

const SHEET_CACHE = new Map<string, { ts: number; bundle: DatasetBundle }>();
const CACHE_TTL_MS = 60_000;

export function clearSheetCache() {
  SHEET_CACHE.clear();
}


function isSheetError(raw: any): boolean {
  const s = String(raw || '').trim();
  return /^#(N\/A|ERROR!|VALUE!|REF!|DIV\/0!|NAME\?)$/i.test(s);
}

function normalizePageName(raw: any): string {
  const s = String(raw || '').trim();
  if (!s || isSheetError(s)) return '';
  if (s.toLowerCase().includes('herbfree')) return 'Herbfree';
  return s;
}

export function isAllCompany(company?: string | null): boolean {
  const c = String(company || '').trim().toLowerCase();
  return !c || c === 'tất cả' || c === 'all';
}

function inferRegion(province: string): string {
  const p = province.toLowerCase();
  if (!p || p === 'khác') return 'Khác';
  const north = ['hà nội', 'hải phòng', 'quảng ninh', 'bắc ninh', 'hải dương', 'hưng yên', 'vĩnh phúc', 'thái nguyên', 'bắc giang', 'phú thọ', 'nam định', 'thái bình', 'ninh bình', 'hà nam', 'hòa bình', 'sơn la', 'điện biên', 'lai châu', 'lào cai', 'yên bái', 'tuyên quang', 'hà giang', 'cao bằng', 'bắc kạn', 'lạng sơn'];
  const central = ['thanh hóa', 'nghệ an', 'hà tĩnh', 'quảng bình', 'quảng trị', 'thừa thiên huế', 'huế', 'đà nẵng', 'quảng nam', 'quảng ngãi', 'bình định', 'phú yên', 'khánh hòa', 'ninh thuận', 'bình thuận', 'kon tum', 'gia lai', 'đắk lắk', 'đắk nông', 'lâm đồng'];
  if (north.some((x) => p.includes(x))) return 'Miền Bắc';
  if (central.some((x) => p.includes(x))) return 'Miền Trung';
  return 'Miền Nam';
}

function extractProductCodeFromText(text: string): string {
  const s = String(text || '');
  const m1 = s.match(/[-–]\s*([A-Z]{0,3}\d{3,6})\s*(?:[-–/]|$)/i);
  if (m1) return m1[1].toUpperCase();
  const m2 = s.match(/\b(SP\d{2,4}|\d{4,6})\b/i);
  if (m2) return m2[1].toUpperCase();
  return 'Khác';
}

function cleanProductName(text: string): string {
  const s = String(text || '').trim();
  if (!s) return 'Sản phẩm';
  const base = s.split('/')[0].trim();
  return base.length > 75 ? base.slice(0, 72) + '…' : base;
}

function detectPlatformFromText(text: string): PlatformId {
  const s = String(text || '').toLowerCase();
  if (s.includes('tiktok') || s.startsWith('tt_') || s.includes('_tt_')) return 'tiktok';
  if (s.includes('youtube') || s.startsWith('yt_') || s.includes('_yt_')) return 'youtube';
  return 'facebook';
}

function parseCampaignParts(camp: string) {
  const parts = String(camp || '').split('_').map((x) => x.trim()).filter(Boolean);
  let product = '';
  let media = '';
  let creative = '';
  let format = '';
  for (const p of parts) {
    const low = p.toLowerCase();
    if (!product && /^(\d{4,6}|sp\d{2,4})$/i.test(p)) product = p.toUpperCase();
    if (!creative && /^[vh]\d{3,4}$/i.test(p)) creative = p.toUpperCase();
    if (!media && (low === 'video' || low === 'ảnh' || low === 'hình ảnh' || low === 'carousel' || low === 'short' || low === 'live')) {
      media = low === 'ảnh' ? 'Hình ảnh' : p.charAt(0).toUpperCase() + p.slice(1);
    }
    if (!format && (low === 'mess' || low === 'purchase' || low === 'mess sale' || low === 'lead' || low === 'traffic' || low === 'in-stream' || low === 'shorts')) {
      format = p;
    }
  }
  return { product, media, creative, format };
}

function cleanAdId(raw: any): string {
  const s = String(raw || '').trim();
  if (!s || s === '0' || isSheetError(s)) return '';
  return s.replace(/\.0$/, '');
}

/** Tỉ giá USD → VND đang dùng, cập nhật từ Vietcombank mỗi lần tải dữ liệu (xem lib/fx.ts). */
let CURRENT_USD_TO_VND = FALLBACK_USD_TO_VND;

function extractCompanyFromCampaign(camp: string): string {
  const low = camp.toLowerCase();
  if (low.includes('trà dược việt nam') || low.includes('tra duoc viet nam')) {
    return 'Trà Dược Việt Nam';
  }
  const parts = camp.split('_').map((x) => x.trim()).filter(Boolean);
  if (parts.length >= 3 && low.includes('gmv max')) {
    return parts[2];
  }
  return 'Trà Dược Việt Nam';
}

function parsePlatformExport(rows: Record<string, string>[], platform: PlatformId): { ads: AdsRow[]; orders: SaleOrder[] } {
  const ads: AdsRow[] = [];
  const orders: SaleOrder[] = [];
  let seq = 1;

  for (const r of rows) {
    const isTikTokGmv =
      platform === 'tiktok' &&
      ('theo ngày' in r ||
        'tên chiến dịch' in r ||
        'doanh thu gộp' in r ||
        'số lượng đơn hàng sku' in r ||
        'id chiến dịch' in r ||
        'sku orders' in r ||
        'gross revenue' in r);

    const date = toIsoDate(r['reporting starts'] || r['date'] || r['day'] || r['ngày'] || r['theo ngày'] || r['by day']);
    const camp = String(r['campaign name'] || r['campaign'] || r['tên camp'] || r['tên chiến dịch'] || '').trim();
    if (!date || !camp || isSheetError(camp)) continue;

    const currency = String(r['đơn vị tiền tệ'] || r['currency'] || 'VND').trim().toUpperCase();
    const fx = currency === 'USD' ? CURRENT_USD_TO_VND : 1;

    const parsed = parseCampaignParts(camp);
    const company = String(r['company'] || r['công ty'] || (isTikTokGmv ? extractCompanyFromCampaign(camp) : 'Santony Group')).trim() || 'Santony Group';
    const account = String(r['account name'] || r['advertiser name'] || r['account'] || r['tài khoản'] || (isTikTokGmv ? 'TikTok GMV Max' : 'Inhouse')).trim();
    const page = normalizePageName(r['page name'] || r['tiktok account'] || r['youtube channel'] || r['page'] || (isTikTokGmv ? 'TikTok Shop · Trà Dược VN' : '')) || 'Khác';
    const adId = cleanAdId(r['ad id'] || r['ads id'] || r['ad_id'] || r['id chiến dịch'] || r['campaign id']);
    const adName = String(r['ad name'] || r['ad'] || '').trim();
    const ad = adName ? adName : adId ? `${camp} · #${adId.slice(-4)}` : camp;
    const gmvFormat = camp.toLowerCase().includes('live') ? 'LIVE GMV Max' : 'Product GMV Max';
    const format = String(r['objective'] || r['creative format'] || r['ad format'] || r['hình thức'] || parsed.format || (isTikTokGmv ? gmvFormat : 'Conversion')).trim();
    const media = String(r['media type'] || r['creative format'] || r['ad format'] || parsed.media || (isTikTokGmv ? 'GMV Max' : 'Video')).trim();
    const product = String(r['product code'] || parsed.product || 'Khác').trim();
    const creative = String(r['creative code'] || r['mã content'] || parsed.creative || 'Khác').trim();
    const placement = String(r['placement'] || (isTikTokGmv ? 'TikTok Shop · GMV Max' : platform === 'facebook' ? 'Facebook · Feed' : platform === 'tiktok' ? 'TikTok · For You Feed' : 'YouTube · In-Stream')).trim();

    const spend = toNum(r['amount spent (vnd)'] || r['cost'] || r['spend'] || r['ngân sách'] || r['chi phí'] || r['chi phí ròng'] || r['net cost']) * fx;
    const reach = toNum(r['reach']);
    const impressions = toNum(r['impressions'] || r['hiển thị']);
    const clicks = toNum(r['link clicks'] || r['clicks'] || r['số click']);
    const clicksAll = toNum(r['clicks (all)']) || clicks;
    const inbox = toNum(r['messaging conversations started'] || r['số inbox'] || r['inbox']);
    const comments = toNum(r['post comments'] || r['comments'] || r['số comment']);
    const likes = toNum(r['post reactions'] || r['likes'] || r['số like']);
    const views = toNum(r['video views'] || r['views'] || r['lượt xem']);
    const views6s = toNum(r['6-second video views'] || r['views_6s']);
    const profileVisits = toNum(r['profile visits'] || r['profile_visits']);
    const watchTime = toNum(r['watch time (hours)'] || r['watch_time']);
    const subscribers = toNum(r['earned subscribers'] || r['subscribers']);

    const convCount = Math.round(toNum(r['purchases'] || r['complete payment'] || r['conversions'] || r['số lượng đơn hàng sku'] || r['sku orders']));
    const convValue = toNum(r['purchase conversion value'] || r['complete payment value'] || r['conv. value'] || r['doanh thu gộp'] || r['gross revenue']) * fx;

    ads.push({
      company,
      platform,
      date,
      account,
      page,
      campaign: camp,
      ad_id: adId,
      ad,
      format,
      media,
      product,
      creative,
      source: platform === 'facebook' ? 'Facebook' : platform === 'tiktok' ? 'TikTok' : 'YouTube',
      placement,
      spend,
      impressions,
      reach,
      clicks,
      clicks_all: clicksAll,
      comments,
      inbox,
      likes,
      leads_phone: 0,
      views,
      views_6s: views6s,
      profile_visits: profileVisits,
      watch_time: watchTime,
      subscribers,
      sheet_orders_rev: convValue,
      sheet_revenue: convValue,
    });

    if (convCount > 0) {
      const perOrderRev = convValue / convCount;
      for (let i = 0; i < convCount; i++) {
        orders.push({
          order_id: `PAID_${platform.toUpperCase()}_${seq++}`,
          company,
          platform,
          date,
          hour: -1,
          creator: account,
          customer_name: `Khách ${platform.toUpperCase()} #${seq}`,
          phone: '',
          province: 'Khác',
          region: 'Khác',
          source: platform === 'facebook' ? 'Facebook' : platform === 'tiktok' ? 'TikTok' : 'YouTube',
          source_name: `${platform} / ${page}`,
          page,
          page_id: '',
          campaign: camp,
          campaign_id: '',
          ad_id: adId,
          utm_id: adId,
          cod: perOrderRev,
          discount: 0,
          shipping: 0,
          gross_sales: perOrderRev,
          revenue: perOrderRev,
          returned_qty: 0,
          returned_rev: 0,
          is_returned: false,
          is_cancelled: false,
          items: [{ name: `Sản phẩm ${product}`, code: product, qty: 1 }],
          matched_ads: true,
          account,
          format,
          media,
          product_code: product,
          creative,
          is_new_customer: true,
        });
      }
    }
  }
  return { ads, orders };
}

function parseOrganicExport(rows: Record<string, string>[]): SaleOrder[] {
  const orders: SaleOrder[] = [];
  for (const r of rows) {
    const orderId = String(r['order id'] || r['mã đơn hàng'] || '').trim();
    const date = toIsoDate(r['order date'] || r['ngày tạo đơn'] || r['date']);
    if (!orderId || !date) continue;

    const company = String(r['company'] || r['công ty'] || 'Santony Group').trim() || 'Santony Group';
    const source = String(r['channel'] || r['nguồn đơn'] || 'Facebook').trim() || 'Facebook';
    const platform = detectPlatformFromText(source);
    const page = normalizePageName(r['page / store'] || r['page'] || source) || 'Organic';
    const customerName = String(r['customer name'] || r['khách hàng'] || 'Khách lẻ').trim();
    const phone = String(r['phone'] || r['số điện thoại'] || '').trim();
    const province = String(r['province'] || r['tỉnh/thành phố'] || 'Khác').trim() || 'Khác';
    const prodRaw = String(r['product name'] || r['sản phẩm'] || '').trim();
    const prodCode = String(r['product code'] || extractProductCodeFromText(prodRaw)).trim() || 'Khác';
    const qty = Math.max(1, toNum(r['quantity'] || r['số lượng'] || 1));
    const grossSales = toNum(r['gross sales'] || r['doanh số']);
    const discount = toNum(r['discount'] || r['giảm giá']);
    const shipping = toNum(r['shipping fee'] || r['phí vc']);
    const revenue = toNum(r['revenue'] || r['doanh thu']);
    const statusLow = String(r['status'] || '').toLowerCase().trim();
    const isCancelled = statusLow === 'cancelled' || statusLow === 'hủy' || (revenue === 0 && grossSales === 0);
    const isReturned = statusLow === 'returned' || statusLow === 'hoàn';

    orders.push({
      order_id: orderId,
      company,
      platform,
      date,
      hour: -1,
      creator: 'Organic',
      customer_name: customerName,
      phone,
      province,
      region: inferRegion(province),
      source,
      source_name: `${source} / ${page}`,
      page,
      page_id: '',
      campaign: 'Organic',
      campaign_id: '',
      ad_id: '',
      utm_id: '',
      cod: revenue,
      discount,
      shipping,
      gross_sales: grossSales || revenue + discount,
      revenue,
      returned_qty: isReturned ? qty : 0,
      returned_rev: isReturned ? revenue : 0,
      is_returned: isReturned,
      is_cancelled: isCancelled,
      items: prodRaw ? [{ name: cleanProductName(prodRaw), code: prodCode, qty }] : [],
      matched_ads: false,
      account: 'Organic',
      format: 'Organic',
      media: 'Organic',
      product_code: prodCode,
      creative: 'Organic',
      is_new_customer: true,
    });
  }

  const sortedAsc = [...orders].sort((a, b) => a.date.localeCompare(b.date));
  const seenPhones = new Set<string>();
  for (const o of sortedAsc) {
    const ph = o.phone.replace(/\D/g, '');
    if (ph.length >= 8) {
      if (seenPhones.has(ph)) o.is_new_customer = false;
      else {
        o.is_new_customer = true;
        seenPhones.add(ph);
      }
    }
  }
  return orders;
}

function pickCol(r: Record<string, string>, ...prefixes: string[]): string {
  for (const p of prefixes) {
    if (p in r) return r[p];
  }
  const keys = Object.keys(r);
  for (const p of prefixes) {
    const found = keys.find((k) => k === p || k.startsWith(p + ' '));
    if (found) return r[found];
  }
  return '';
}

function parseTikTokLive(rows: Record<string, string>[]): TikTokLiveRow[] {
  const out: TikTokLiveRow[] = [];
  for (const r of rows) {
    const dateRaw =
      pickCol(r, 'thời gian', 'time', 'date', 'ngày') ||
      (Object.entries(r).find(([k]) => k.includes('thời gian'))?.[1] ?? '');
    const date = toIsoDate(dateRaw);
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    out.push({
      date,
      live_gmv_total: toNum(pickCol(r, 'gmv đến từ buổi live (₫)', 'gmv đến từ buổi live', 'live gmv')),
      live_gmv_direct: toNum(pickCol(r, 'gmv live (₫)', 'gmv live')),
      live_gmv_indirect: toNum(pickCol(r, 'gmv gián tiếp của live (₫)', 'gmv gián tiếp của live')),
      gpm: toNum(pickCol(r, 'hiển thị gpm (₫)', 'hiển thị gpm')),
      sessions: toNum(pickCol(r, 'buổi live', 'live streams')),
      sessions_with_gmv: toNum(pickCol(r, 'số buổi live tạo ra gmv.', 'số buổi live tạo ra gmv')),
      items_sold: toNum(pickCol(r, 'số món bán ra ghi nhận vào buổi live')),
      orders: toNum(pickCol(r, 'đơn hàng sku đã ghi nhận', 'sku orders')),
      customers: toNum(pickCol(r, 'khách hàng (tìm kiếm)')),
      ctr: toNum(pickCol(r, 'tỷ lệ nhấp (live)')),
      ctor: toNum(pickCol(r, 'ctor (đơn hàng sku) (live)')),
      views: toNum(pickCol(r, 'lượt xem phiên live', 'live views')),
      avg_duration_sec: toNum(pickCol(r, 'thời lượng xem trung bình (buổi live)')),
    });
  }
  return out;
}

function parseTikTokOrders(rows: Record<string, string>[]): SaleOrder[] {
  const grouped = new Map<string, { first: Record<string, string>; rows: Record<string, string>[] }>();
  for (const r of rows) {
    const orderId = pickCol(r, 'order id', 'mã đơn hàng').trim();
    if (!orderId || orderId.toLowerCase().includes('platform unique')) continue;
    const createdRaw = pickCol(r, 'created time', 'thời gian tạo').trim();
    const date = toIsoDate(createdRaw);
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const g = grouped.get(orderId) || { first: r, rows: [] };
    g.rows.push(r);
    grouped.set(orderId, g);
  }

  const orders: SaleOrder[] = [];
  for (const [orderId, { first, rows: oRows }] of grouped.entries()) {
    const createdRaw = pickCol(first, 'created time', 'thời gian tạo').trim();
    const date = toIsoDate(createdRaw);
    const hour = extractHour(createdRaw);
    const statusLow = pickCol(first, 'order status').toLowerCase().trim();
    const cancelTypeLow = pickCol(first, 'cancelation/return type').toLowerCase().trim();

    let grossSales = 0;
    let discount = 0;
    let skuSubtotalAfter = 0;
    let returnedQty = 0;
    const items: SaleOrderItem[] = [];

    for (const r of oRows) {
      const prodName = pickCol(r, 'product name').trim();
      const sku = pickCol(r, 'seller sku', 'sku id').trim() || 'Khác';
      const qty = Math.max(1, toNum(pickCol(r, 'quantity') || 1));
      const retQty = toNum(pickCol(r, 'sku quantity of return'));
      const beforeDisc = toNum(pickCol(r, 'sku subtotal before discount'));
      const platDisc = toNum(pickCol(r, 'sku platform discount'));
      const sellDisc = toNum(pickCol(r, 'sku seller discount'));
      const afterDisc = toNum(pickCol(r, 'sku subtotal after discount'));

      grossSales += beforeDisc;
      discount += platDisc + sellDisc;
      skuSubtotalAfter += afterDisc;
      returnedQty += retQty;
      if (prodName) {
        items.push({ name: cleanProductName(prodName), code: sku, qty });
      }
    }

    const orderAmount = toNum(pickCol(first, 'order amount'));
    const refundAmount = toNum(pickCol(first, 'order refund amount'));
    const shipping = toNum(pickCol(first, 'shipping fee after discount'));
    const revenue = orderAmount > 0 ? orderAmount : skuSubtotalAfter;
    const isCancelled = statusLow === 'đã hủy' || statusLow === 'cancelled' || statusLow === 'canceled' || cancelTypeLow === 'cancel';
    const isReturned = !isCancelled && (cancelTypeLow === 'return/refund' || returnedQty > 0 || refundAmount > 0);

    const province = pickCol(first, 'province').trim() || 'Khác';
    const channel = pickCol(first, 'order channel').trim() || 'Product cards';
    const creator = pickCol(first, 'creator handle').trim() || 'TikTok Shop';
    const buyer = (pickCol(first, 'buyer username', 'recipient') || 'Khách TikTok').trim();
    const phone = pickCol(first, 'phone #').trim();

    orders.push({
      order_id: orderId,
      company: 'Trà Dược Việt Nam',
      platform: 'tiktok',
      date,
      hour,
      creator,
      customer_name: buyer,
      phone: phone || buyer,
      province,
      region: inferRegion(province),
      source: 'TikTok Shop',
      source_name: `TikTok Shop / ${channel}`,
      page: 'TikTok Shop · Trà Dược VN',
      page_id: '',
      campaign: channel,
      campaign_id: '',
      ad_id: '',
      utm_id: '',
      cod: revenue,
      discount,
      shipping,
      gross_sales: grossSales || revenue + discount,
      revenue,
      returned_qty: returnedQty,
      returned_rev: refundAmount,
      is_returned: isReturned,
      is_cancelled: isCancelled,
      items,
      matched_ads: true,
      account: 'TikTok Shop',
      format: channel,
      media: channel,
      product_code: items[0]?.code || 'Khác',
      creative: creator,
      is_new_customer: true,
    });
  }

  const sortedAsc = [...orders].sort((a, b) => a.date.localeCompare(b.date));
  const seenCustomers = new Set<string>();
  for (const o of sortedAsc) {
    const key = (o.phone || o.customer_name || '').trim().toLowerCase();
    if (key && key !== 'khách tiktok') {
      if (seenCustomers.has(key)) o.is_new_customer = false;
      else {
        o.is_new_customer = true;
        seenCustomers.add(key);
      }
    }
  }
  return orders;
}

function parseTikTokFinance(rows: Record<string, string>[]): TikTokFinanceRow[] {
  const out: TikTokFinanceRow[] = [];
  for (const r of rows) {
    const txId = String(r['id đơn hàng/điều chỉnh'] || r['order/adjustment id'] || '').trim();
    if (!txId) continue;
    const orderDate = toIsoDate(r['thời gian tạo đơn hàng'] || r['order created time']);
    const settlementDate = toIsoDate(r['thời gian quyết toán đơn hàng'] || r['order settled time']);
    if (!orderDate && !settlementDate) continue;
    out.push({
      tx_id: txId,
      tx_type: String(r['loại giao dịch'] || r['type'] || 'Đơn hàng').trim(),
      order_date: orderDate || settlementDate,
      settlement_date: settlementDate || orderDate,
      currency: String(r['đơn vị tiền tệ'] || r['currency'] || 'VND').trim().toUpperCase(),
      settlement_amount: toNum(r['tổng số tiền quyết toán'] || r['total settlement amount']),
      gross_revenue: toNum(r['tổng doanh thu'] || r['total revenue']),
      seller_subtotal: toNum(r['tổng phụ sau giảm giá của người bán']),
      total_fees: toNum(r['tổng phí'] || r['total fees']),
      transaction_fee: toNum(r['phí giao dịch'] || r['transaction fee']),
      commission_fee: toNum(r['phí hoa hồng của tiktok shop'] || r['tiktok shop commission fee']),
      shipping_actual: toNum(r['phí vận chuyển thực tế']),
      shipping_platform_discount: toNum(r['chiết khấu phí vận chuyển của nền tảng']),
      affiliate_commission: toNum(r['hoa hồng liên kết']),
      shop_ads_affiliate_commission: toNum(r['hoa hồng liên kết quảng cáo cửa hàng']),
      voucher_xtra_fee: toNum(r['phí dịch vụ voucher xtra']),
      order_processing_fee: toNum(r['phí xử lý đơn hàng']),
      flash_sale_fee: toNum(r['phí dịch vụ flash sale']),
      gmv_max_voucher: toNum(r['voucher gmv max']),
      gmv_max_ads_fee: toNum(r['phí quảng cáo gmv max']),
      buyer_paid: toNum(r['khách thanh toán']),
      buyer_refund: toNum(r['tiền hoàn của khách']),
    });
  }
  return out;
}

/** Lấy giá trị cột theo tên; header đầu tiên của file TikTok có thể kèm dòng metadata "Phạm vi ngày" nên so khớp theo phần đuôi. */
function colByName(r: Record<string, string>, ...names: string[]): string {
  const keys = Object.keys(r);
  for (const n of names) {
    if (n in r) return r[n];
  }
  for (const n of names) {
    const k = keys.find((x) => x.replace(/\s+/g, ' ').trim().endsWith(n));
    if (k) return r[k];
  }
  return '';
}

function parseTikTokVideos(csv: string): { rows: TikTokVideoRow[]; range: { from: string; to: string } | null } {
  const raw = parseCsvRows(csv);
  const first = String(raw[0]?.[0] ?? '');
  const rm = first.match(/(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})/);
  const range = rm ? { from: rm[1], to: rm[2] } : null;
  const rows: TikTokVideoRow[] = [];
  const seen = new Set<string>();
  for (const r of parseCsv(csv)) {
    const videoId = colByName(r, 'id video').trim();
    if (!videoId || seen.has(videoId)) continue;
    seen.add(videoId);
    rows.push({
      creator: colByName(r, 'tên nhà sáng tạo').trim() || 'Không rõ',
      video_id: videoId,
      title: colByName(r, 'thông tin video').trim(),
      published: toIsoDate(colByName(r, 'thời gian')),
      views: toNum(colByName(r, 'vv')),
      likes: toNum(colByName(r, 'lượt thích')),
      comments: toNum(colByName(r, 'bình luận')),
      shares: toNum(colByName(r, 'lượt chia sẻ')),
      new_followers: toNum(colByName(r, 'người theo dõi mới')),
      clicks_to_live: toNum(colByName(r, 'lượt nhấp từ video đến live')),
      product_impressions: toNum(colByName(r, 'lượt hiển thị sản phẩm')),
      product_clicks: toNum(colByName(r, 'lượt nhấp sản phẩm')),
      orders: toNum(colByName(r, 'đơn hàng sku đã ghi nhận')),
      orders_direct: toNum(colByName(r, 'đơn hàng sku từ video')),
      orders_indirect: toNum(colByName(r, 'đơn hàng sku gián tiếp từ video')),
      items: toNum(colByName(r, 'số món bán ra ghi nhận vào video')),
      items_direct: toNum(colByName(r, 'số món bán ra từ video')),
      items_indirect: toNum(colByName(r, 'số món bán ra gián tiếp từ video')),
      gmv: toNum(colByName(r, 'gmv đến từ video (₫)')),
      gmv_direct: toNum(colByName(r, 'gmv video (₫)')),
      gmv_indirect: toNum(colByName(r, 'gmv gián tiếp của video (₫)')),
      gpm: toNum(colByName(r, 'gpm (₫)')),
      ctr: toNum(colByName(r, 'tỷ lệ nhấp (video)')),
      click_to_live_rate: toNum(colByName(r, 'tỷ lệ nhấp từ video đến live')),
      completion_rate: toNum(colByName(r, 'tỷ lệ xem hết video')),
      ctor: toNum(colByName(r, 'ctor (đơn hàng sku)')),
      diagnosis: colByName(r, 'chẩn đoán').trim(),
    });
  }
  return { rows, range };
}

export async function fetchSheetCsvOptional(sheetId: string, tabName: string): Promise<string> {
  try {
    const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tabName)}`;
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return '';
    const text = await res.text();
    if (text.trim().startsWith('<!DOCTYPE') || text.trim().startsWith('<html')) return '';
    return text;
  } catch {
    return '';
  }
}


/**
 * Danh sách tên tab của một Sheet công khai (đọc từ trang htmlview).
 * Cần vì gviz trả về tab ĐẦU TIÊN khi tên tab không tồn tại, làm số liệu bị lẫn giữa các tab.
 * Trả null nếu không đọc được danh sách (khi đó bỏ qua bước kiểm tra).
 */
export async function listSheetTabs(sheetId: string): Promise<string[] | null> {
  try {
    const res = await fetch(`https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/htmlview`, { cache: 'no-store' });
    if (!res.ok) return null;
    const html = await res.text();
    const names = Array.from(html.matchAll(/items\.push\(\{name: "((?:[^"\\]|\\.)*)"/g)).map((m) => {
      try {
        return JSON.parse(`"${m[1]}"`) as string;
      } catch {
        return m[1];
      }
    });
    return names.length ? names : null;
  } catch {
    return null;
  }
}

/** Mỗi nền tảng có Google Sheet riêng trên Drive. Có thể đổi bằng biến môi trường. */
export const FACEBOOK_SHEET_ID = process.env.FACEBOOK_SHEET_ID || '1aqDF-KBbfmRUtQVFlgyP4mP7da-t0E59jV0vd1Zs008';
export const YOUTUBE_SHEET_ID = process.env.YOUTUBE_SHEET_ID || '1mbHLpk7Bk28ezUswp3bu68fTWscHB8BrNEg6sR-62Lc';
export const SHOPEE_SHEET_ID = process.env.SHOPEE_SHEET_ID || '1Dx4LUaLNWA8As8XaREwDKJGEr17G1TpX49isqpYE-aU';

/** Khoá nguồn → Sheet + tab. */
export const PLATFORM_SOURCES: Record<string, { sheetId: string; tab: string; platform: 'facebook' | 'youtube' | 'shopee' }> = {
  fb_ads: { sheetId: FACEBOOK_SHEET_ID, tab: 'Facebook_Ads', platform: 'facebook' },
  fb_orders: { sheetId: FACEBOOK_SHEET_ID, tab: 'Organic_Orders', platform: 'facebook' },
  fb_insights: { sheetId: FACEBOOK_SHEET_ID, tab: 'Facebook_Organic_Insights', platform: 'facebook' },
  yt_ads: { sheetId: YOUTUBE_SHEET_ID, tab: 'YouTube_Ads', platform: 'youtube' },
  yt_insights: { sheetId: YOUTUBE_SHEET_ID, tab: 'YouTube_Organic_Insights', platform: 'youtube' },
  yt_orders: { sheetId: YOUTUBE_SHEET_ID, tab: 'YouTube_Orders', platform: 'youtube' },
  sp_ads: { sheetId: SHOPEE_SHEET_ID, tab: 'Shopee_Ads', platform: 'shopee' },
  sp_orders: { sheetId: SHOPEE_SHEET_ID, tab: 'Shopee_Orders', platform: 'shopee' },
  sp_live: { sheetId: SHOPEE_SHEET_ID, tab: 'Shopee_Live_Video', platform: 'shopee' },
  sp_finance: { sheetId: SHOPEE_SHEET_ID, tab: 'Shopee_Finance', platform: 'shopee' },
};

/** TikTok có nguồn riêng, tách khỏi Sheet tổng: chỉ đọc từ file TikTok gốc này (tab TikTok_Ads, TikTok_Live, TikTok_Orders, TikTok_Finance, TikTok_Organic_Insights). */
export const TIKTOK_SHEET_ID = process.env.TIKTOK_SHEET_ID || '166VSY2Botf7WeTx-unui0Z6W43-eg7u9GceZJkLXh9Q';
export const TIKTOK_TABS = { gmv: 'TikTok_Ads', live: 'TikTok_Live', orders: 'TikTok_Orders', finance: 'TikTok_Finance', organic: 'TikTok_Organic_Insights' } as const;

/**
 * Đọc toàn bộ dữ liệu từ các Google Sheet riêng của từng nền tảng (Facebook, YouTube, Shopee, TikTok).
 * Tham số sheetId / tab cũ được giữ trong chữ ký để tương thích nhưng không còn dùng.
 */
export async function loadDataset(_sheetId?: string | null, _adsTab?: string | null, _saleTab?: string | null, refresh = false): Promise<DatasetBundle> {
  const key = 'platform-sheets';
  const cached = SHEET_CACHE.get(key);
  if (!refresh && cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.bundle;
  }

  try {
    const fxInfo = await getUsdVnd();
    CURRENT_USD_TO_VND = fxInfo.rate;
    const srcKeys = Object.keys(PLATFORM_SOURCES);
    const sheetIds = Array.from(new Set([...srcKeys.map((k) => PLATFORM_SOURCES[k].sheetId), TIKTOK_SHEET_ID]));
    const tabLists = new Map(await Promise.all(sheetIds.map(async (id) => [id, await listSheetTabs(id)] as const)));
    const sourceErrors: Record<string, string> = {};
    /** Chỉ đọc tab có thật trong Sheet; tab không tồn tại ghi lỗi thay vì nhận nhầm dữ liệu tab đầu. */
    const fetchTab = async (key: string, sheetId: string, tab: string) => {
      const tabs = tabLists.get(sheetId);
      if (tabs && !tabs.includes(tab)) {
        sourceErrors[key] = `Không có tab "${tab}" trong Sheet. Các tab hiện có: ${tabs.join(', ')}.`;
        return '';
      }
      const text = await fetchSheetCsvOptional(sheetId, tab);
      if (!text) sourceErrors[key] = `Không đọc được tab ${tab}. Kiểm tra chia sẻ "Bất kỳ ai có đường liên kết đều có thể xem".`;
      return text;
    };
    const [srcCsvs, ttCsvs] = await Promise.all([
      Promise.all(srcKeys.map((k) => fetchTab(k, PLATFORM_SOURCES[k].sheetId, PLATFORM_SOURCES[k].tab))),
      Promise.all([
        fetchTab('tt_gmv', TIKTOK_SHEET_ID, TIKTOK_TABS.gmv),
        fetchTab('tt_live', TIKTOK_SHEET_ID, TIKTOK_TABS.live),
        fetchTab('tt_orders', TIKTOK_SHEET_ID, TIKTOK_TABS.orders),
        fetchTab('tt_finance', TIKTOK_SHEET_ID, TIKTOK_TABS.finance),
        fetchTab('tt_organic', TIKTOK_SHEET_ID, TIKTOK_TABS.organic),
      ]),
    ]);
    const csv: Record<string, string> = {};
    const raw: Record<string, Record<string, string>[]> = {};
    srcKeys.forEach((k, i) => {
      csv[k] = srcCsvs[i];
      raw[k] = srcCsvs[i] ? parseCsv(srcCsvs[i]) : [];
    });

    const [ttCsv, ttLiveCsv, ttOrdersCsv, ttFinanceCsv, ttOrganicCsv] = ttCsvs;
    const tiktokError = ttCsv || ttLiveCsv || ttOrdersCsv || ttFinanceCsv || ttOrganicCsv
      ? ''
      : 'Không đọc được Google Sheet TikTok (tab TikTok_Ads, TikTok_Live, TikTok_Orders, TikTok_Finance, TikTok_Organic_Insights). Kiểm tra chia sẻ "Bất kỳ ai có đường liên kết đều có thể xem".';

    const fb = raw.fb_ads.length ? parsePlatformExport(raw.fb_ads, 'facebook') : { ads: [], orders: [] };
    const yt = raw.yt_ads.length ? parsePlatformExport(raw.yt_ads, 'youtube') : { ads: [], orders: [] };
    const tt = ttCsv ? parsePlatformExport(parseCsv(ttCsv), 'tiktok') : { ads: [], orders: [] };
    const fbOrganicOrders = raw.fb_orders.length ? parseOrganicExport(raw.fb_orders) : [];
    const ytOrganicOrders = raw.yt_orders.length ? parseOrganicExport(raw.yt_orders) : [];
    const tiktokLive = ttLiveCsv ? parseTikTokLive(parseCsv(ttLiveCsv)) : [];
    const ttShopOrders = ttOrdersCsv ? parseTikTokOrders(parseCsv(ttOrdersCsv)) : [];
    const tiktokFinance = ttFinanceCsv ? parseTikTokFinance(parseCsv(ttFinanceCsv)) : [];
    const videoParsed = ttOrganicCsv ? parseTikTokVideos(ttOrganicCsv) : { rows: [], range: null };

    // Tránh đếm trùng: khi có đơn TikTok Shop thật thì dùng thay cho đơn suy ra từ GMV Max
    const effectiveTtOrders = ttShopOrders.length > 0 ? ttShopOrders : tt.orders;
    const ads = [...fb.ads, ...tt.ads, ...yt.ads];
    const orders = [...fb.orders, ...effectiveTtOrders, ...yt.orders, ...fbOrganicOrders, ...ytOrganicOrders];

    const bundle: DatasetBundle = {
      ads,
      orders,
      tiktokLive,
      tiktokFinance,
      tiktokVideos: videoParsed.rows,
      tiktokVideoRange: videoParsed.range,
      tiktokRaw: {
        gmv: ttCsv ? parseCsv(ttCsv) : [],
        live: ttLiveCsv ? parseCsv(ttLiveCsv) : [],
        orders: ttOrdersCsv ? parseCsv(ttOrdersCsv) : [],
        finance: ttFinanceCsv ? parseCsv(ttFinanceCsv) : [],
      },
      raw,
      sourceErrors,
      fx: fxInfo,
      source: 'sheet',
      tiktokError: tiktokError || undefined,
    };
    SHEET_CACHE.set(key, { ts: Date.now(), bundle });
    return bundle;
  } catch (err: any) {
    return {
      ads: [], orders: [], tiktokLive: [], tiktokFinance: [], tiktokVideos: [], tiktokVideoRange: null,
      tiktokRaw: { gmv: [], live: [], orders: [], finance: [] }, raw: {}, sourceErrors: {},
      source: 'sheet', error: String(err?.message || err),
    };
  }
}

export async function getWorkspaceInfo(sheetId?: string | null, adsTab?: string | null, saleTab?: string | null, refresh = false) {
  const ds = await loadDataset(sheetId, adsTab, saleTab, refresh);
  const compSet = new Set<string>();
  ds.ads.forEach((a) => a.company && a.company !== 'Khác' && compSet.add(a.company));
  ds.orders.forEach((o) => o.company && o.company !== 'Khác' && compSet.add(o.company));
  const companies = ['Tất cả', ...Array.from(compSet)];

  const platSet = new Set<PlatformId>();
  ds.ads.forEach((a) => platSet.add(a.platform));
  ds.orders.forEach((o) => platSet.add(o.platform));
  const platforms = Array.from(platSet);

  const dates = [...ds.ads.map((a) => a.date), ...ds.orders.map((o) => o.date)].filter(Boolean).sort();
  return {
    companies,
    platforms: platforms.length ? platforms : ['facebook'],
    source: ds.source,
    adsRows: ds.ads.length,
    saleRows: ds.orders.length,
    minDate: dates[0] || '',
    maxDate: dates[dates.length - 1] || '',
    error: ds.error || null,
    tiktokError: ds.tiktokError || null,
    tiktokSheetId: TIKTOK_SHEET_ID,
  };
}

function addDaysIso(iso: string, n: number) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function shiftYearIso(iso: string, years: number) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCFullYear(d.getUTCFullYear() + years);
  return d.toISOString().slice(0, 10);
}

export function getPeriodBounds(allDates: string[], from: string, to: string, cmp: string) {
  const sorted = [...allDates].filter(Boolean).sort();
  const isAll = !from || from <= '2000-01-02';
  const start = isAll ? (sorted[0] || from) : from;
  const end = isAll ? (sorted[sorted.length - 1] || to) : (to || sorted[sorted.length - 1] || from);

  const days = Math.max(1, Math.round((+new Date(end + 'T00:00:00Z') - +new Date(start + 'T00:00:00Z')) / 86400000) + 1);
  let prevRange: { from: string; to: string } | null = null;
  if (!isAll) {
    if (cmp === 'yoy') {
      prevRange = { from: shiftYearIso(start, -1), to: shiftYearIso(end, -1) };
    } else if (cmp === 'prev') {
      prevRange = { from: addDaysIso(start, -days), to: addDaysIso(start, -1) };
    }
  }
  return { range: { from: start, to: end }, prevRange };
}

export function computeMetrics(ads: AdsRow[], orders: SaleOrder[], k = 'all', label = 'Tổng') {
  const s = {
    k,
    label,
    spend: 0,
    impressions: 0,
    reach: 0,
    clicks: 0,
    link_clicks: 0,
    clicks_all: 0,
    comments: 0,
    inbox: 0,
    reactions: 0,
    shares: 0,
    video_views: 0,
    views: 0,
    views_6s: 0,
    profile_visits: 0,
    watch_time: 0,
    subscribers: 0,
    orders: 0,
    revenue: 0,
    returned: 0,
    cancelled: 0,
    ads_orders: 0,
    ads_revenue: 0,
    new_orders: 0,
    new_revenue: 0,
    gross_sales: 0,
    discount: 0,
    shipping: 0,
    nonad_orders: 0,
    nonad_revenue: 0,
  };

  for (const a of ads) {
    s.spend += a.spend;
    s.impressions += a.impressions;
    s.reach += a.reach;
    s.clicks += a.clicks;
    s.link_clicks += a.clicks;
    s.clicks_all += a.clicks_all;
    s.comments += a.comments;
    s.inbox += a.inbox;
    s.reactions += a.likes;
    s.video_views += a.views;
    s.views += a.views;
    s.views_6s += a.views_6s;
    s.profile_visits += a.profile_visits;
    s.watch_time += a.watch_time;
    s.subscribers += a.subscribers;
  }

  for (const o of orders) {
    if (o.is_cancelled) {
      s.cancelled += 1;
      continue;
    }
    s.orders += 1;
    s.revenue += o.revenue;
    s.gross_sales += o.gross_sales;
    s.discount += o.discount;
    s.shipping += o.shipping;
    if (o.is_returned) s.returned += 1;
    if (o.matched_ads) {
      s.ads_orders += 1;
      s.ads_revenue += o.revenue;
    } else {
      s.nonad_orders += 1;
      s.nonad_revenue += o.revenue;
    }
    if (o.is_new_customer) {
      s.new_orders += 1;
      s.new_revenue += o.revenue;
    }
  }

  const old_orders = Math.max(0, s.orders - s.new_orders);
  const old_revenue = Math.max(0, s.revenue - s.new_revenue);
  const total_all_orders = s.orders + s.cancelled;

  const cpm = s.impressions > 0 ? (s.spend / s.impressions) * 1000 : 0;
  const ctr = s.impressions > 0 ? (s.link_clicks / s.impressions) * 100 : 0;
  const cpc = s.link_clicks > 0 ? s.spend / s.link_clicks : 0;
  const ctr_all = s.impressions > 0 ? (s.clicks_all / s.impressions) * 100 : 0;
  const cpc_all = s.clicks_all > 0 ? s.spend / s.clicks_all : 0;
  const frequency = s.reach > 0 ? s.impressions / s.reach : 0;

  const cost_inbox = s.inbox > 0 ? s.spend / s.inbox : 0;
  const cost_comment = s.comments > 0 ? s.spend / s.comments : 0;
  const inbox_rate = s.link_clicks > 0 ? (s.inbox / s.link_clicks) * 100 : 0;

  const cpv = s.views > 0 ? s.spend / s.views : 0;
  const vtr = s.views > 0 ? (s.views_6s / s.views) * 100 : 0;
  const view_rate = s.impressions > 0 ? (s.views / s.impressions) * 100 : 0;
  const cvr = s.link_clicks > 0 ? (s.orders / s.link_clicks) * 100 : 0;
  const cost_profile = s.profile_visits > 0 ? s.spend / s.profile_visits : 0;
  const cost_sub = s.subscribers > 0 ? s.spend / s.subscribers : 0;

  const close_rate = s.inbox > 0 ? (s.orders / s.inbox) * 100 : cvr;
  const cost_order = s.orders > 0 ? s.spend / s.orders : 0;
  const cpo = cost_order;
  const aov = s.orders > 0 ? s.revenue / s.orders : 0;
  const roas = s.spend > 0 ? s.revenue / s.spend : 0;
  const roi = s.spend > 0 ? ((s.revenue - s.spend) / s.spend) * 100 : 0;
  const cp_rev = s.revenue > 0 ? (s.spend / s.revenue) * 100 : 0;
  const return_rate = s.orders > 0 ? (s.returned / s.orders) * 100 : 0;
  const cancel_rate = total_all_orders > 0 ? (s.cancelled / total_all_orders) * 100 : 0;

  const aov_new = s.new_orders > 0 ? s.new_revenue / s.new_orders : 0;
  const aov_old = old_orders > 0 ? old_revenue / old_orders : 0;
  const cp_rev_new = s.new_revenue > 0 ? (s.spend / s.new_revenue) * 100 : 0;
  const old_share = s.revenue > 0 ? (old_revenue / s.revenue) * 100 : 0;

  return {
    ...s,
    old_orders,
    old_revenue,
    cpm,
    ctr,
    cpc,
    ctr_all,
    cpc_all,
    frequency,
    cost_inbox,
    cost_comment,
    inbox_rate,
    cpv,
    vtr,
    view_rate,
    cvr,
    cost_profile,
    cost_sub,
    close_rate,
    cost_order,
    cpo,
    aov,
    roas,
    roi,
    cp_rev,
    return_rate,
    cancel_rate,
    aov_new,
    aov_old,
    cp_rev_new,
    old_share,
  };
}

function makeTierCard(
  key: string,
  label: string,
  group: 'MKT' | 'Sale' | 'T2',
  unit: 'money' | 'pct' | 'x' | 'int',
  cur: number,
  prev: number | null,
  opts: { lowerBetter?: boolean; neutral?: boolean; target?: { good: number; warn: number } | null; note?: string; extra?: any } = {}
) {
  const delta = prev != null && prev !== 0 ? ((cur - prev) / Math.abs(prev)) * 100 : null;
  const lowerBetter = !!opts.lowerBetter;
  const neutral = !!opts.neutral;
  const worse = delta == null || neutral ? false : lowerBetter ? delta > 0 : delta < 0;
  let status: 'good' | 'warn' | 'bad' | null = null;
  if (opts.target && cur > 0) {
    const { good, warn } = opts.target;
    if (lowerBetter) {
      status = cur <= good ? 'good' : cur <= warn ? 'warn' : 'bad';
    } else {
      status = cur >= good ? 'good' : cur >= warn ? 'warn' : 'bad';
    }
  }
  return {
    key,
    label,
    group,
    unit,
    value: cur,
    prev,
    delta,
    worse,
    lowerBetter,
    neutral,
    status,
    target: opts.target || null,
    note: opts.note || '',
    extra: opts.extra || null,
  };
}

export interface QueryParams {
  company: string;
  platform: PlatformId;
  from: string;
  to: string;
  cmp: string;
  sheetId?: string | null;
  adsTab?: string | null;
  saleTab?: string | null;
  refresh?: boolean;
}

function filterData(ds: DatasetBundle, company: string, platform: PlatformId, from: string, to: string) {
  const allComp = isAllCompany(company);
  const compLow = String(company || '').toLowerCase().trim();
  const baseAds = ds.ads.filter((a) => a.platform === platform && (allComp || a.company.toLowerCase() === compLow));
  const baseOrders = ds.orders.filter((o) => o.platform === platform && (allComp || o.company.toLowerCase() === compLow));
  const ads = baseAds.filter((a) => (!from || a.date >= from) && (!to || a.date <= to));
  const orders = baseOrders.filter((o) => (!from || o.date >= from) && (!to || o.date <= to));
  return { ads, orders };
}

export async function buildOverview(q: QueryParams) {
  const ds = await loadDataset(q.sheetId, q.adsTab, q.saleTab, q.refresh);
  const allComp = isAllCompany(q.company);
  const compLow = q.company.toLowerCase();
  const cAds = ds.ads.filter((a) => a.platform === q.platform && (allComp || a.company.toLowerCase() === compLow));
  const cOrders = ds.orders.filter((o) => o.platform === q.platform && (allComp || o.company.toLowerCase() === compLow));
  const allDates = [...cAds.map((a) => a.date), ...cOrders.map((o) => o.date)];
  const { range, prevRange } = getPeriodBounds(allDates, q.from, q.to, q.cmp || 'prev');

  const curSlice = filterData(ds, q.company, q.platform, range.from, range.to);
  const prevSlice = prevRange ? filterData(ds, q.company, q.platform, prevRange.from, prevRange.to) : { ads: [], orders: [] };
  const hasPrev = prevSlice.ads.length > 0 || prevSlice.orders.length > 0;

  const cur = computeMetrics(curSlice.ads, curSlice.orders);
  const prv = hasPrev ? computeMetrics(prevSlice.ads, prevSlice.orders) : null;

  const mktCards = [
    makeTierCard('spend', 'Chi phí ads', 'MKT', 'money', cur.spend, prv?.spend ?? null, { lowerBetter: true, neutral: true, note: 'Nguồn Ads Export' }),
    makeTierCard('cpo', 'CPO (chi phí/đơn)', 'MKT', 'money', cur.cpo, prv?.cpo ?? null, { lowerBetter: true, target: { good: 180000, warn: 250000 }, note: 'Chi phí ads ÷ đơn chuyển đổi' }),
    makeTierCard('cp_rev', 'CP/DS (chi phí/doanh số)', 'MKT', 'pct', cur.cp_rev, prv?.cp_rev ?? null, { lowerBetter: true, target: { good: 30, warn: 40 }, note: 'Chi phí ads ÷ doanh số' }),
  ];

  if (q.platform === 'facebook') {
    mktCards.push(
      makeTierCard('roas', 'ROI', 'MKT', 'x', cur.roas, prv?.roas ?? null, { target: { good: 2.8, warn: 2.2 }, note: 'Doanh số ÷ chi phí ads' }),
    );
    if (cur.inbox > 0 || (prv?.inbox ?? 0) > 0) {
      mktCards.push(makeTierCard('cost_inbox', 'CP/Inbox', 'MKT', 'money', cur.cost_inbox, prv?.cost_inbox ?? null, { lowerBetter: true, target: { good: 45000, warn: 65000 }, note: 'Chi phí ads ÷ số inbox' }));
    }
    if (cur.impressions > 0 || (prv?.impressions ?? 0) > 0) {
      mktCards.push(makeTierCard('cpm', 'CPM', 'MKT', 'money', cur.cpm, prv?.cpm ?? null, { lowerBetter: true, note: 'Chi phí / 1.000 hiển thị' }));
    }
  } else if (q.platform === 'tiktok') {
    mktCards.push(
      makeTierCard('roas', 'ROI', 'MKT', 'x', cur.roas, prv?.roas ?? null, { target: { good: 2.8, warn: 2.2 }, note: 'Doanh số ÷ chi phí ads' }),
    );
    if (cur.views > 0 || (prv?.views ?? 0) > 0) {
      mktCards.push(
        makeTierCard('cpv', 'CPV (chi phí/view)', 'MKT', 'money', cur.cpv, prv?.cpv ?? null, { lowerBetter: true, target: { good: 110, warn: 180 }, note: 'Chi phí ads ÷ lượt xem video' }),
        makeTierCard('vtr', 'Tỉ lệ xem 6s (VTR)', 'MKT', 'pct', cur.vtr, prv?.vtr ?? null, { target: { good: 30, warn: 20 }, note: 'Lượt xem 6s ÷ tổng lượt xem' })
      );
    }
  } else {
    if (cur.views > 0 || (prv?.views ?? 0) > 0) {
      mktCards.push(
        makeTierCard('cpv', 'CPV (chi phí/lượt xem)', 'MKT', 'money', cur.cpv, prv?.cpv ?? null, { lowerBetter: true, target: { good: 420, warn: 600 }, note: 'Chi phí ads ÷ lượt xem YouTube' })
      );
    }
    if (cur.impressions > 0 && cur.views > 0) {
      mktCards.push(
        makeTierCard('view_rate', 'View Rate (tỉ lệ xem)', 'MKT', 'pct', cur.view_rate, prv?.view_rate ?? null, { target: { good: 30, warn: 20 }, note: 'Lượt xem ÷ lượt hiển thị' })
      );
    }
    mktCards.push(
      makeTierCard('roas', 'ROI', 'MKT', 'x', cur.roas, prv?.roas ?? null, { target: { good: 2.5, warn: 1.9 }, note: 'Doanh số ÷ chi phí ads' })
    );
  }

  const hasConvDenom = q.platform === 'facebook' ? (cur.inbox > 0 || (prv?.inbox ?? 0) > 0) : (cur.clicks > 0 || (prv?.clicks ?? 0) > 0);
  const saleCards = [
    makeTierCard('revenue', 'Doanh số', 'Sale', 'money', cur.revenue, prv?.revenue ?? null, { note: 'Nguồn đơn hàng thực tế' }),
    makeTierCard('orders', 'Số đơn', 'Sale', 'int', cur.orders, prv?.orders ?? null, { note: 'Tổng đơn hợp lệ' }),
    makeTierCard('aov', 'AOV (giá trị đơn TB)', 'Sale', 'money', cur.aov, prv?.aov ?? null, { target: { good: 450000, warn: 350000 }, note: 'Doanh số ÷ số đơn' }),
    ...(hasConvDenom
      ? [makeTierCard('close_rate', q.platform === 'facebook' ? 'Tỉ lệ chốt (Đơn/Inbox)' : 'Tỉ lệ chuyển đổi (CVR)', 'Sale', 'pct', cur.close_rate, prv?.close_rate ?? null, { target: { good: 16, warn: 11 }, note: q.platform === 'facebook' ? 'Số đơn ÷ số inbox' : 'Số đơn ÷ lượt click' })]
      : []),
    makeTierCard('return_rate', 'Tỉ lệ hoàn', 'Sale', 'pct', cur.return_rate, prv?.return_rate ?? null, { lowerBetter: true, target: { good: 6, warn: 10 }, note: 'Đơn hoàn ÷ tổng đơn' }),
  ];

  const tier2 = [
    makeTierCard('cp_rev_new', 'CP/DS khách mới', 'T2', 'pct', cur.cp_rev_new, prv?.cp_rev_new ?? null, { lowerBetter: true, target: { good: 45, warn: 60 }, note: 'Toàn bộ chi phí ads ÷ doanh số khách mới' }),
    makeTierCard('aov_new', 'AOV khách mới', 'T2', 'money', cur.aov_new, prv?.aov_new ?? null, { target: { good: 420000, warn: 350000 }, note: 'Doanh số khách mới ÷ đơn khách mới' }),
    makeTierCard('old_share', 'Tỉ trọng khách cũ / mới', 'T2', 'pct', cur.old_share, prv?.old_share ?? null, { neutral: true, note: 'Tách theo SĐT / tài khoản mua', extra: { newShare: 100 - cur.old_share } }),
  ];

  const byDay = new Map<string, { date: string; spend: number; revenue: number; orders: number; new_revenue: number; old_revenue: number; new_orders: number; old_orders: number; inbox: number; clicks: number }>();
  for (const a of curSlice.ads) {
    const entry = byDay.get(a.date) || { date: a.date, spend: 0, revenue: 0, orders: 0, new_revenue: 0, old_revenue: 0, new_orders: 0, old_orders: 0, inbox: 0, clicks: 0 };
    entry.spend += a.spend;
    entry.inbox += a.inbox;
    entry.clicks += a.clicks;
    byDay.set(a.date, entry);
  }
  for (const o of curSlice.orders) {
    if (o.is_cancelled) continue;
    const entry = byDay.get(o.date) || { date: o.date, spend: 0, revenue: 0, orders: 0, new_revenue: 0, old_revenue: 0, new_orders: 0, old_orders: 0, inbox: 0, clicks: 0 };
    entry.revenue += o.revenue;
    entry.orders += 1;
    if (o.is_new_customer) {
      entry.new_revenue += o.revenue;
      entry.new_orders += 1;
    } else {
      entry.old_revenue += o.revenue;
      entry.old_orders += 1;
    }
    byDay.set(o.date, entry);
  }
  const daily = Array.from(byDay.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({
      ...d,
      aov: d.orders > 0 ? d.revenue / d.orders : 0,
      roas: d.spend > 0 ? d.revenue / d.spend : 0,
    }));

  const pageKeys = Array.from(new Set([...curSlice.ads.map((a) => a.page), ...curSlice.orders.map((o) => o.page)])).filter(Boolean);
  const byPage = pageKeys
    .map((pg) => {
      const m = computeMetrics(
        curSlice.ads.filter((a) => a.page === pg),
        curSlice.orders.filter((o) => o.page === pg),
        pg,
        pg
      );
      return {
        label: pg,
        spend: m.spend,
        inbox: m.inbox,
        clicks: m.clicks,
        orders: m.orders,
        ads_orders: m.ads_orders,
        revenue: m.revenue,
        aov: m.aov,
        cp_rev: m.cp_rev,
        roas: m.roas,
        spend_share: cur.spend > 0 ? (m.spend / cur.spend) * 100 : 0,
        rev_share: cur.revenue > 0 ? (m.revenue / cur.revenue) * 100 : 0,
      };
    })
    .sort((a, b) => b.spend - a.spend || b.revenue - a.revenue);

  const prodMap = new Map<string, { name: string; code: string; orders: number; qty: number; revenue: number }>();
  for (const o of curSlice.orders) {
    if (o.is_cancelled) continue;
    const itemList = o.items.length ? o.items : [{ name: o.product_code, code: o.product_code, qty: 1 }];
    const totalQty = itemList.reduce((s, x) => s + x.qty, 0) || 1;
    for (const it of itemList) {
      const entry = prodMap.get(it.name) || { name: it.name, code: it.code, orders: 0, qty: 0, revenue: 0 };
      entry.orders += 1;
      entry.qty += it.qty;
      entry.revenue += (o.revenue * it.qty) / totalQty;
      prodMap.set(it.name, entry);
    }
  }
  const topProducts = Array.from(prodMap.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5)
    .map((p) => ({ ...p, share: cur.revenue > 0 ? (p.revenue / cur.revenue) * 100 : 0 }));

  const channelSummary = buildChannelSummary(ds, q.company, range.from, range.to);

  const inRangeDate = (d: string) => (!range.from || d >= range.from) && (!range.to || d <= range.to);
  const liveSlice = q.platform === 'tiktok' ? ds.tiktokLive.filter((r) => inRangeDate(r.date)) : [];
  const finSlice = q.platform === 'tiktok' ? ds.tiktokFinance.filter((r) => inRangeDate(r.order_date)) : [];

  const tiktokLive = liveSlice.length > 0 ? {
    days: liveSlice.length,
    sessions: liveSlice.reduce((s, r) => s + r.sessions, 0),
    sessions_with_gmv: liveSlice.reduce((s, r) => s + r.sessions_with_gmv, 0),
    views: liveSlice.reduce((s, r) => s + r.views, 0),
    orders: liveSlice.reduce((s, r) => s + r.orders, 0),
    items_sold: liveSlice.reduce((s, r) => s + r.items_sold, 0),
    live_gmv_total: liveSlice.reduce((s, r) => s + r.live_gmv_total, 0),
    live_gmv_direct: liveSlice.reduce((s, r) => s + r.live_gmv_direct, 0),
    live_gmv_indirect: liveSlice.reduce((s, r) => s + r.live_gmv_indirect, 0),
    avg_ctr: liveSlice.reduce((s, r) => s + r.ctr, 0) / liveSlice.length,
    avg_ctor: liveSlice.reduce((s, r) => s + r.ctor, 0) / liveSlice.length,
    avg_duration_sec: liveSlice.reduce((s, r) => s + r.avg_duration_sec, 0) / liveSlice.length,
  } : null;

  const tiktokFinance = finSlice.length > 0 ? {
    tx_count: finSlice.length,
    gross_revenue: finSlice.reduce((s, r) => s + r.gross_revenue, 0),
    settlement_amount: finSlice.reduce((s, r) => s + r.settlement_amount, 0),
    total_fees: finSlice.reduce((s, r) => s + r.total_fees, 0),
    commission_fee: finSlice.reduce((s, r) => s + r.commission_fee, 0),
    transaction_fee: finSlice.reduce((s, r) => s + r.transaction_fee, 0),
    voucher_xtra_fee: finSlice.reduce((s, r) => s + r.voucher_xtra_fee, 0),
    order_processing_fee: finSlice.reduce((s, r) => s + r.order_processing_fee, 0),
    affiliate_commission: finSlice.reduce((s, r) => s + r.affiliate_commission + r.shop_ads_affiliate_commission, 0),
    gmv_max_ads_fee: finSlice.reduce((s, r) => s + r.gmv_max_ads_fee, 0),
    buyer_paid: finSlice.reduce((s, r) => s + r.buyer_paid, 0),
    buyer_refund: finSlice.reduce((s, r) => s + r.buyer_refund, 0),
  } : null;

  return {
    range,
    prevRange: hasPrev ? prevRange : null,
    hasPrev,
    totals: cur,
    tier1: [...mktCards, ...saleCards],
    tier2,
    byPage,
    topProducts,
    ...channelSummary,
    tiktokLive,
    tiktokFinance,
    anomalies: [],
    split: {
      new: { revenue: cur.new_revenue, orders: cur.new_orders, aov: cur.aov_new, cp_rev: cur.cp_rev_new },
      old: { revenue: cur.old_revenue, orders: cur.old_orders, aov: cur.aov_old },
      prev: prv ? { new: { revenue: prv.new_revenue }, old: { revenue: prv.old_revenue } } : null,
    },
    daily,
    factors: { adsFeePct: 0, newCustomerDays: 90 },
  };
}

function buildChannelSummary(ds: DatasetBundle, company: string, from: string, to: string) {
  const allComp = isAllCompany(company);
  const compLow = String(company || '').toLowerCase().trim();
  const inRange = (d: string) => (!from || d >= from) && (!to || d <= to);
  const allAds = ds.ads.filter((a) => (allComp || a.company.toLowerCase() === compLow) && inRange(a.date));
  const allOrders = ds.orders.filter((o) => (allComp || o.company.toLowerCase() === compLow) && inRange(o.date));

  const paidOrders = allOrders.filter((o) => o.matched_ads && !o.is_cancelled);
  const organicOrders = allOrders.filter((o) => !o.matched_ads && !o.is_cancelled);

  const paidM = computeMetrics(allAds, paidOrders, 'paid', 'Paid Media');
  const orgM = computeMetrics([], organicOrders, 'organic', 'Organic');
  const totalRev = paidM.revenue + orgM.revenue;
  const totalOrders = paidM.orders + orgM.orders;

  const organicVsPaid = {
    paid: {
      label: 'Paid Media',
      spend: paidM.spend,
      orders: paidM.orders,
      revenue: paidM.revenue,
      aov: paidM.aov,
      roas: paidM.roas,
      cp_rev: paidM.cp_rev,
      rev_share: totalRev > 0 ? (paidM.revenue / totalRev) * 100 : 0,
      order_share: totalOrders > 0 ? (paidM.orders / totalOrders) * 100 : 0,
    },
    organic: {
      label: 'Organic',
      spend: 0,
      orders: orgM.orders,
      revenue: orgM.revenue,
      aov: orgM.aov,
      roas: 0,
      cp_rev: 0,
      rev_share: totalRev > 0 ? (orgM.revenue / totalRev) * 100 : 0,
      order_share: totalOrders > 0 ? (orgM.orders / totalOrders) * 100 : 0,
    },
  };

  const platNames: Record<PlatformId, string> = { facebook: 'Facebook Ads', tiktok: 'TikTok Ads', youtube: 'YouTube Ads' };
  const paidChannels = (['facebook', 'tiktok', 'youtube'] as PlatformId[])
    .map((pid) => {
      const pAds = allAds.filter((a) => a.platform === pid);
      const pOrds = paidOrders.filter((o) => o.platform === pid);
      if (!pAds.length && !pOrds.length) return null;
      const m = computeMetrics(pAds, pOrds, pid, platNames[pid]);
      return {
        channel: platNames[pid],
        platform: pid,
        spend: m.spend,
        impressions: m.impressions,
        clicks: m.clicks,
        inbox: m.inbox,
        orders: m.orders,
        revenue: m.revenue,
        aov: m.aov,
        roas: m.roas,
        cp_rev: m.cp_rev,
        spend_share: paidM.spend > 0 ? (m.spend / paidM.spend) * 100 : 0,
      };
    })
    .filter(Boolean);

  const orgSrcs = Array.from(new Set(organicOrders.map((o) => o.source || 'Khác')));
  const organicChannels = orgSrcs
    .map((src) => {
      const sOrds = organicOrders.filter((o) => (o.source || 'Khác') === src);
      const m = computeMetrics([], sOrds, src, src);
      return {
        channel: src,
        orders: m.orders,
        revenue: m.revenue,
        aov: m.aov,
        new_orders: m.new_orders,
        old_orders: m.old_orders,
        returned: m.returned,
        rev_share: orgM.revenue > 0 ? (m.revenue / orgM.revenue) * 100 : 0,
      };
    })
    .sort((a, b) => b.revenue - a.revenue || b.orders - a.orders);

  return { organicVsPaid, paidChannels, organicChannels };
}

export async function buildAdsReport(q: QueryParams & { dim: string }) {
  const ds = await loadDataset(q.sheetId, q.adsTab, q.saleTab, q.refresh);
  const allComp = isAllCompany(q.company);
  const compLow = q.company.toLowerCase();
  const cAds = ds.ads.filter((a) => a.platform === q.platform && (allComp || a.company.toLowerCase() === compLow));
  const cOrders = ds.orders.filter((o) => o.platform === q.platform && (allComp || o.company.toLowerCase() === compLow));
  const allDates = [...cAds.map((a) => a.date), ...cOrders.map((o) => o.date)];
  const { range, prevRange } = getPeriodBounds(allDates, q.from, q.to, q.cmp || '');

  const curSlice = filterData(ds, q.company, q.platform, range.from, range.to);
  const prevSlice = prevRange ? filterData(ds, q.company, q.platform, prevRange.from, prevRange.to) : { ads: [], orders: [] };

  const totals = computeMetrics(curSlice.ads, curSlice.orders, 'all', 'Tổng');
  const prev = prevSlice.ads.length || prevSlice.orders.length ? computeMetrics(prevSlice.ads, prevSlice.orders, 'all', 'Kỳ trước') : null;

  const getAdsDim = (a: AdsRow): string => {
    switch (q.dim) {
      case 'account': return a.account;
      case 'page': return a.page;
      case 'format': return a.format;
      case 'media': return a.media;
      case 'product': return a.product;
      case 'creative': return a.creative;
      case 'source': return a.source;
      case 'ad': return a.ad;
      default: return a.campaign;
    }
  };

  const getOrderDim = (o: SaleOrder): string => {
    switch (q.dim) {
      case 'account': return o.account;
      case 'page': return o.page;
      case 'format': return o.format;
      case 'media': return o.media;
      case 'product': return o.product_code;
      case 'creative': return o.creative;
      case 'source': return o.source;
      case 'ad': return o.ad_id ? `${o.campaign} · #${o.ad_id.slice(-4)}` : 'Không gắn QC';
      default: return o.campaign;
    }
  };

  const keys = Array.from(new Set([...curSlice.ads.map(getAdsDim), ...curSlice.orders.map(getOrderDim)]));
  const rows = keys
    .map((k) => {
      const aList = curSlice.ads.filter((a) => getAdsDim(a) === k);
      const oList = curSlice.orders.filter((o) => getOrderDim(o) === k);
      return computeMetrics(aList, oList, k, k);
    })
    .sort((a, b) => b.spend - a.spend || b.revenue - a.revenue);

  const daySet = Array.from(new Set([...curSlice.ads.map((a) => a.date), ...curSlice.orders.map((o) => o.date)])).sort();
  const daily = daySet.map((date) => ({
    date,
    ...computeMetrics(
      curSlice.ads.filter((a) => a.date === date),
      curSlice.orders.filter((o) => o.date === date),
      'all',
      'Tổng'
    ),
  }));

  const topKeys = rows.slice(0, 6).map((r) => r.label);
  const series = daySet.map((date) => {
    const point: Record<string, any> = { date };
    const dayAds = curSlice.ads.filter((a) => a.date === date);
    const dayOrders = curSlice.orders.filter((o) => o.date === date && !o.is_cancelled);
    for (const tk of topKeys) {
      point[`rev:${tk}`] = dayOrders.filter((o) => getOrderDim(o) === tk).reduce((acc, x) => acc + x.revenue, 0);
      point[`spend:${tk}`] = dayAds.filter((a) => getAdsDim(a) === tk).reduce((acc, x) => acc + x.spend, 0);
    }
    return point;
  });

  const plKeys = Array.from(new Set(curSlice.ads.map((a) => a.placement)));
  const placement = plKeys
    .map((name) => {
      const m = computeMetrics(curSlice.ads.filter((a) => a.placement === name), [], name, name);
      const [plat, pos] = name.includes('·') ? name.split('·').map((x) => x.trim()) : [q.platform, name];
      return { ...m, platform: plat, position: pos };
    })
    .sort((a, b) => b.spend - a.spend);

  const channelSummary = buildChannelSummary(ds, q.company, range.from, range.to);

  return {
    rows,
    totals,
    prev,
    prevRange: prev ? prevRange : null,
    series,
    seriesKeys: topKeys,
    bucket: daily.length > 60 ? 'week' : 'day',
    daily,
    reachMode: 'exact',
    placement,
    paidChannels: channelSummary.paidChannels,
  };
}

export async function buildGrowthReport(q: Omit<QueryParams, 'from' | 'to' | 'cmp'>) {
  const ds = await loadDataset(q.sheetId, q.adsTab, q.saleTab, q.refresh);
  const allComp = isAllCompany(q.company);
  const compLow = q.company.toLowerCase();
  const ads = ds.ads.filter((a) => a.platform === q.platform && (allComp || a.company.toLowerCase() === compLow));
  const orders = ds.orders.filter((o) => o.platform === q.platform && (allComp || o.company.toLowerCase() === compLow));

  const months = Array.from(new Set([...ads.map((a) => a.date.slice(0, 7)), ...orders.map((o) => o.date.slice(0, 7))])).sort();
  const out: any[] = [];
  for (let i = 0; i < months.length; i++) {
    const ym = months[i];
    const label = `${ym.slice(5, 7)}/${ym.slice(0, 4)}`;
    const m = computeMetrics(
      ads.filter((a) => a.date.startsWith(ym)),
      orders.filter((o) => o.date.startsWith(ym)),
      ym,
      label
    );
    const prev = i > 0 ? out[i - 1] : null;
    const chg = (c: number, p: number | undefined) => (p && p > 0 ? ((c - p) / Math.abs(p)) * 100 : null);
    out.push({
      ...m,
      g_revenue: chg(m.revenue, prev?.revenue),
      g_spend: chg(m.spend, prev?.spend),
      g_orders: chg(m.orders, prev?.orders),
    });
  }
  return { rows: out };
}

export async function buildBreakdownReport(q: QueryParams & { dim: string }) {
  const ds = await loadDataset(q.sheetId, q.adsTab, q.saleTab, q.refresh);
  const allComp = isAllCompany(q.company);
  const compLow = q.company.toLowerCase();
  const cAds = ds.ads.filter((a) => a.platform === q.platform && (allComp || a.company.toLowerCase() === compLow));
  const cOrders = ds.orders.filter((o) => o.platform === q.platform && (allComp || o.company.toLowerCase() === compLow));
  const allDates = [...cAds.map((a) => a.date), ...cOrders.map((o) => o.date)];
  const { range, prevRange } = getPeriodBounds(allDates, q.from, q.to, q.cmp || '');

  const curSlice = filterData(ds, q.company, q.platform, range.from, range.to);
  const prevSlice = prevRange ? filterData(ds, q.company, q.platform, prevRange.from, prevRange.to) : { ads: [], orders: [] };

  const adsDims = ['account', 'page', 'format', 'media', 'product', 'creative', 'source', 'campaign'];
  const ordersOnlyDims = ['region', 'hour'];

  const getAdsKey = (a: AdsRow): string => {
    switch (q.dim) {
      case 'account': return a.account;
      case 'page': return a.page;
      case 'format': return a.format;
      case 'media': return a.media;
      case 'product': return a.product;
      case 'creative': return a.creative;
      case 'source': return a.source;
      case 'campaign': return a.campaign;
      default: return '';
    }
  };

  const getOrderKey = (o: SaleOrder): string => {
    switch (q.dim) {
      case 'account': return o.account;
      case 'page': return o.page;
      case 'format': return o.format;
      case 'media': return o.media;
      case 'product': return o.product_code;
      case 'creative': return o.creative;
      case 'source': return o.source;
      case 'campaign': return o.campaign;
      case 'region': return o.region;
      case 'hour': return o.hour >= 0 ? `${String(o.hour).padStart(2, '0')}h` : '';
      case 'category': return o.items[0]?.code || 'Khác';
      default: return o.region;
    }
  };

  const hasAdsDim = adsDims.includes(q.dim);
  const hasOrdersDim = adsDims.includes(q.dim) || ordersOnlyDims.includes(q.dim) || q.dim === 'category';

  if (!hasAdsDim && !hasOrdersDim) {
    return { rows: [], prevRange: null, hasSpend: false, hasOrders: false };
  }

  const keys = Array.from(
    new Set([
      ...(hasAdsDim ? [...curSlice.ads.map(getAdsKey), ...prevSlice.ads.map(getAdsKey)] : []),
      ...(hasOrdersDim ? [...curSlice.orders.map(getOrderKey), ...prevSlice.orders.map(getOrderKey)] : []),
    ])
  ).filter(Boolean);

  const hasPrev = prevSlice.ads.length > 0 || prevSlice.orders.length > 0;

  const rows = keys
    .map((label) => ({
      label,
      cur: computeMetrics(
        hasAdsDim ? curSlice.ads.filter((a) => getAdsKey(a) === label) : [],
        hasOrdersDim ? curSlice.orders.filter((o) => getOrderKey(o) === label) : [],
        label,
        label
      ),
      prev: hasPrev
        ? computeMetrics(
            hasAdsDim ? prevSlice.ads.filter((a) => getAdsKey(a) === label) : [],
            hasOrdersDim ? prevSlice.orders.filter((o) => getOrderKey(o) === label) : [],
            label,
            label
          )
        : null,
    }))
    .sort((a, b) => (q.dim === 'hour' ? a.label.localeCompare(b.label) : b.cur.revenue - a.cur.revenue || b.cur.spend - a.cur.spend));

  return {
    rows,
    prevRange: hasPrev ? prevRange : null,
    hasSpend: hasAdsDim,
    hasOrders: hasOrdersDim,
  };
}

export async function buildSalesReport(q: QueryParams & { view: string }) {
  const ds = await loadDataset(q.sheetId, q.adsTab, q.saleTab, q.refresh);
  const allComp = isAllCompany(q.company);
  const compLow = q.company.toLowerCase();
  const baseSales = ds.orders.filter((o) => o.platform === q.platform && (allComp || o.company.toLowerCase() === compLow));
  const allDates = baseSales.map((o) => o.date);
  const { range, prevRange } = getPeriodBounds(allDates, q.from, q.to, q.cmp || '');

  const curOrders = baseSales.filter((o) => (!range.from || o.date >= range.from) && (!range.to || o.date <= range.to));
  const prevOrders = prevRange
    ? baseSales.filter((o) => (!prevRange.from || o.date >= prevRange.from) && (!prevRange.to || o.date <= prevRange.to))
    : [];
  const hasPrev = prevOrders.length > 0;

  const summarizeOrders = (list: SaleOrder[]) => {
    const valid = list.filter((o) => !o.is_cancelled);
    const cancelled = list.filter((o) => o.is_cancelled).length;
    const returned = valid.filter((o) => o.is_returned).length;
    const revenue = valid.reduce((s, o) => s + o.revenue, 0);
    const gross_sales = valid.reduce((s, o) => s + o.gross_sales, 0);
    const discount = valid.reduce((s, o) => s + o.discount, 0);
    const shipping = valid.reduce((s, o) => s + o.shipping, 0);
    const items = valid.reduce((s, o) => s + o.items.reduce((acc, it) => acc + it.qty, 0), 0);
    const custKey = (o: SaleOrder) => o.phone.replace(/\D/g, '') || o.customer_name || o.order_id;
    const allCustSet = new Set(valid.map(custKey));
    const returningCustSet = new Set(valid.filter((o) => !o.is_new_customer).map(custKey));
    const customers = allCustSet.size;
    const returning_customers = returningCustSet.size;
    const new_customers = Math.max(0, customers - returning_customers);
    const total_orders = valid.length + cancelled;
    return {
      orders: valid.length,
      revenue,
      total_orders,
      cancelled,
      returned,
      gross_sales,
      discount,
      shipping,
      items,
      customers,
      new_customers,
      returning_customers,
      aov: valid.length > 0 ? revenue / valid.length : 0,
      cancel_rate: total_orders > 0 ? (cancelled / total_orders) * 100 : 0,
      return_rate: valid.length > 0 ? (returned / valid.length) * 100 : 0,
      items_per_order: valid.length > 0 ? items / valid.length : 0,
      repeat_rate: customers > 0 ? (returning_customers / customers) * 100 : 0,
    };
  };

  if (q.view === 'product') {
    const prodMap = new Map<string, { name: string; code: string; qty: number; orders: number; revenue: number; returned: number; prevQty: number; prevOrders: number; prevRev: number; prevRet: number }>();
    for (const o of curOrders) {
      if (o.is_cancelled) continue;
      const itemList = o.items.length ? o.items : [{ name: o.product_code, code: o.product_code, qty: 1 }];
      const totalQty = itemList.reduce((s, x) => s + x.qty, 0) || 1;
      for (const it of itemList) {
        const key = it.name;
        const entry = prodMap.get(key) || { name: it.name, code: it.code, qty: 0, orders: 0, revenue: 0, returned: 0, prevQty: 0, prevOrders: 0, prevRev: 0, prevRet: 0 };
        const shareRev = (o.revenue * it.qty) / totalQty;
        entry.qty += it.qty;
        entry.orders += 1;
        entry.revenue += shareRev;
        if (o.is_returned) entry.returned += 1;
        prodMap.set(key, entry);
      }
    }
    for (const o of prevOrders) {
      if (o.is_cancelled) continue;
      const itemList = o.items.length ? o.items : [{ name: o.product_code, code: o.product_code, qty: 1 }];
      const totalQty = itemList.reduce((s, x) => s + x.qty, 0) || 1;
      for (const it of itemList) {
        const key = it.name;
        const entry = prodMap.get(key) || { name: it.name, code: it.code, qty: 0, orders: 0, revenue: 0, returned: 0, prevQty: 0, prevOrders: 0, prevRev: 0, prevRet: 0 };
        entry.prevQty += it.qty;
        entry.prevOrders += 1;
        entry.prevRev += (o.revenue * it.qty) / totalQty;
        if (o.is_returned) entry.prevRet += 1;
        prodMap.set(key, entry);
      }
    }

    const rows = Array.from(prodMap.values()).map((p) => ({
      name: p.name,
      sku: p.code,
      product_code: p.code,
      qty: p.qty,
      orders: p.orders,
      revenue: p.revenue,
      avg_price: p.qty > 0 ? p.revenue / p.qty : 0,
      returned: p.returned,
      return_rate: p.orders > 0 ? (p.returned / p.orders) * 100 : 0,
      prev: hasPrev
        ? {
            qty: p.prevQty,
            orders: p.prevOrders,
            revenue: p.prevRev,
            return_rate: p.prevOrders > 0 ? (p.prevRet / p.prevOrders) * 100 : 0,
          }
        : null,
    }));
    return { rows, prevRange: hasPrev ? prevRange : null };
  }

  if (q.view === 'province') {
    const provs = Array.from(new Set([...curOrders.map((o) => o.province), ...prevOrders.map((o) => o.province)]));
    const rows = provs.map((province) => {
      const cList = curOrders.filter((o) => o.province === province);
      const pList = prevOrders.filter((o) => o.province === province);
      const cS = summarizeOrders(cList);
      const pS = hasPrev ? summarizeOrders(pList) : null;
      return {
        province,
        orders: cS.orders,
        revenue: cS.revenue,
        aov: cS.aov,
        returned: cS.returned,
        cancelled: cS.cancelled,
        return_rate: cS.return_rate,
        cancel_rate: cS.cancel_rate,
        prev: pS ? { orders: pS.orders, revenue: pS.revenue, aov: pS.aov, return_rate: pS.return_rate, cancel_rate: pS.cancel_rate } : null,
      };
    });
    return { rows, prevRange: hasPrev ? prevRange : null };
  }

  if (q.view === 'customer') {
    const totals = summarizeOrders(curOrders);
    const prevTotals = hasPrev ? summarizeOrders(prevOrders) : null;

    const valid = curOrders.filter((o) => !o.is_cancelled);
    const custMap = new Map<string, { name: string; phone: string; province: string; orders: number; revenue: number; last_order: string }>();
    for (const o of valid) {
      const key = o.phone.replace(/\D/g, '') || o.customer_name;
      const ex = custMap.get(key) || { name: o.customer_name, phone: o.phone, province: o.province, orders: 0, revenue: 0, last_order: o.date };
      ex.orders += 1;
      ex.revenue += o.revenue;
      if (o.date > ex.last_order) ex.last_order = o.date;
      custMap.set(key, ex);
    }
    const allCusts = Array.from(custMap.values());
    const top = [...allCusts]
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 30)
      .map((c) => ({ ...c, last_order: `${c.last_order}T10:00:00.000Z` }));

    const d1 = allCusts.filter((c) => c.orders === 1).length;
    const d2 = allCusts.filter((c) => c.orders === 2).length;
    const d3 = allCusts.filter((c) => c.orders >= 3 && c.orders <= 5).length;
    const d5 = allCusts.filter((c) => c.orders > 5).length;

    const dayMap = new Map<string, number>();
    for (const o of valid) {
      if (o.is_new_customer) dayMap.set(o.date, (dayMap.get(o.date) || 0) + 1);
    }
    const daily = Array.from(dayMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, new_customers]) => ({ date, new_customers }));

    return {
      totals,
      prev: prevTotals ? { totals: prevTotals, daily: [] } : null,
      prevRange: hasPrev ? prevRange : null,
      daily,
      dist: [
        { label: '1 đơn', customers: d1 },
        { label: '2 đơn', customers: d2 },
        { label: '3-5 đơn', customers: d3 },
        { label: 'Trên 5 đơn', customers: d5 },
      ],
      top,
    };
  }

  const totals = summarizeOrders(curOrders);
  const prev = hasPrev ? summarizeOrders(prevOrders) : null;
  const valid = curOrders.filter((o) => !o.is_cancelled);

  const dayMap = new Map<string, { date: string; orders: number; revenue: number }>();
  const pageMap = new Map<string, { label: string; orders: number; revenue: number }>();
  const mktMap = new Map<string, { label: string; orders: number; revenue: number }>();
  const wdMap = new Map<number, { w: number; orders: number; revenue: number }>();
  const hrMap = new Map<number, { h: number; orders: number }>();

  for (const o of valid) {
    const d = dayMap.get(o.date) || { date: o.date, orders: 0, revenue: 0 };
    d.orders += 1; d.revenue += o.revenue;
    dayMap.set(o.date, d);

    const pg = pageMap.get(o.page) || { label: o.page, orders: 0, revenue: 0 };
    pg.orders += 1; pg.revenue += o.revenue;
    pageMap.set(o.page, pg);

    const mk = mktMap.get(o.creator) || { label: o.creator, orders: 0, revenue: 0 };
    mk.orders += 1; mk.revenue += o.revenue;
    mktMap.set(o.creator, mk);

    const jsDay = new Date(o.date + 'T00:00:00Z').getUTCDay();
    const w = jsDay === 0 ? 7 : jsDay;
    const wd = wdMap.get(w) || { w, orders: 0, revenue: 0 };
    wd.orders += 1; wd.revenue += o.revenue;
    wdMap.set(w, wd);

    if (o.hour >= 0) {
      const hr = hrMap.get(o.hour) || { h: o.hour, orders: 0 };
      hr.orders += 1;
      hrMap.set(o.hour, hr);
    }
  }

  const returnedRevTotal = valid.reduce((s, o) => s + o.returned_rev, 0);
  const channelSummary = buildChannelSummary(ds, q.company, range.from, range.to);

  return {
    totals,
    prev,
    prevRange: hasPrev ? prevRange : null,
    organicChannels: channelSummary.organicChannels,
    daily: Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
    status: [
      { g: 'ok', c: totals.orders, revenue: totals.revenue },
      { g: 'cancel', c: totals.cancelled, revenue: 0 },
      { g: 'return', c: totals.returned, revenue: returnedRevTotal },
    ],
    byPage: Array.from(pageMap.values()).sort((a, b) => b.revenue - a.revenue),
    weekday: [1, 2, 3, 4, 5, 6, 7].map((w) => wdMap.get(w) || { w, orders: 0, revenue: 0 }),
    hour: Array.from(hrMap.values()).sort((a, b) => a.h - b.h),
    byMarketer: Array.from(mktMap.values()).sort((a, b) => b.revenue - a.revenue),
  };
}


// ---------- TikTok Organic (hiệu suất video) ----------

export interface VideoAgg {
  videos: number;
  videos_with_orders: number;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  new_followers: number;
  clicks_to_live: number;
  product_impressions: number;
  product_clicks: number;
  orders: number;
  orders_direct: number;
  orders_indirect: number;
  items: number;
  gmv: number;
  gmv_direct: number;
  gmv_indirect: number;
  // Chỉ số tính trực tiếp từ các tổng ở trên (không ước tính)
  engagement_rate: number;
  product_ctr: number;
  gpm: number;
  aov: number;
  order_per_click: number;
  follower_rate: number;
  gmv_per_video: number;
  views_per_video: number;
  indirect_share: number;
  zero_order_share: number;
}

function aggVideos(rows: TikTokVideoRow[]): VideoAgg {
  const a = {
    videos: rows.length,
    videos_with_orders: 0,
    views: 0, likes: 0, comments: 0, shares: 0, new_followers: 0, clicks_to_live: 0,
    product_impressions: 0, product_clicks: 0,
    orders: 0, orders_direct: 0, orders_indirect: 0, items: 0,
    gmv: 0, gmv_direct: 0, gmv_indirect: 0,
  };
  for (const r of rows) {
    if (r.orders > 0) a.videos_with_orders++;
    a.views += r.views; a.likes += r.likes; a.comments += r.comments; a.shares += r.shares;
    a.new_followers += r.new_followers; a.clicks_to_live += r.clicks_to_live;
    a.product_impressions += r.product_impressions; a.product_clicks += r.product_clicks;
    a.orders += r.orders; a.orders_direct += r.orders_direct; a.orders_indirect += r.orders_indirect;
    a.items += r.items;
    a.gmv += r.gmv; a.gmv_direct += r.gmv_direct; a.gmv_indirect += r.gmv_indirect;
  }
  const div = (n: number, d: number) => (d > 0 ? n / d : 0);
  return {
    ...a,
    engagement_rate: div(a.likes + a.comments + a.shares, a.views) * 100,
    product_ctr: div(a.product_clicks, a.product_impressions) * 100,
    gpm: div(a.gmv, a.views) * 1000,
    aov: div(a.gmv, a.orders),
    order_per_click: div(a.orders, a.product_clicks) * 100,
    follower_rate: div(a.new_followers, a.views) * 100,
    gmv_per_video: div(a.gmv, a.videos),
    views_per_video: div(a.views, a.videos),
    indirect_share: div(a.gmv_indirect, a.gmv) * 100,
    zero_order_share: a.videos ? ((a.videos - a.videos_with_orders) / a.videos) * 100 : 0,
  };
}

export async function buildTikTokOrganicReport(q: { sheetId?: string | null; refresh?: boolean }) {
  const ds = await loadDataset(q.sheetId, null, null, q.refresh);
  const rows = ds.tiktokVideos;
  const totals = aggVideos(rows);

  const group = (keyOf: (r: TikTokVideoRow) => string) => {
    const m = new Map<string, TikTokVideoRow[]>();
    for (const r of rows) {
      const k = keyOf(r) || 'Không rõ';
      const arr = m.get(k);
      if (arr) arr.push(r);
      else m.set(k, [r]);
    }
    return Array.from(m.entries()).map(([label, rs]) => ({ label, ...aggVideos(rs), gmv_share: totals.gmv > 0 ? (aggVideos(rs).gmv / totals.gmv) * 100 : 0 }));
  };

  const byCreator = group((r) => r.creator).sort((a, b) => b.gmv - a.gmv || b.views - a.views);
  // Tháng đăng video: số liệu video là cộng dồn trong kỳ báo cáo của file, không chia theo ngày phát sinh.
  const byMonth = group((r) => r.published.slice(0, 7)).sort((a, b) => a.label.localeCompare(b.label));

  const videos = [...rows]
    .sort((a, b) => b.gmv - a.gmv || b.views - a.views)
    .map((r) => ({
      ...r,
      title: r.title.length > 110 ? r.title.slice(0, 107) + '…' : r.title,
      engagement_rate: r.views > 0 ? ((r.likes + r.comments + r.shares) / r.views) * 100 : 0,
      aov: r.orders > 0 ? r.gmv / r.orders : 0,
    }));

  // Trung bình có trọng số theo lượt xem cho các tỷ lệ mà file chỉ cung cấp dạng %
  const wavg = (key: 'completion_rate' | 'ctr' | 'click_to_live_rate') => {
    const w = rows.reduce((a, r) => a + r.views, 0);
    return w > 0 ? rows.reduce((a, r) => a + r[key] * r.views, 0) / w : 0;
  };
  const diag = new Map<string, number>();
  for (const r of rows) diag.set(r.diagnosis || 'Không rõ', (diag.get(r.diagnosis || 'Không rõ') || 0) + 1);
  const withDiagnosisIssue = rows.filter((r) => r.diagnosis && !/không có vấn đề/i.test(r.diagnosis)).length;

  return {
    empty: rows.length === 0,
    error: ds.tiktokError || null,
    range: ds.tiktokVideoRange,
    totals,
    avgRates: {
      completion_rate: wavg('completion_rate'),
      ctr: wavg('ctr'),
      click_to_live_rate: wavg('click_to_live_rate'),
    },
    diagnosis: Array.from(diag.entries()).map(([label, c]) => ({ label, c })),
    withDiagnosisIssue,
    byCreator,
    byMonth,
    videos,
  };
}
