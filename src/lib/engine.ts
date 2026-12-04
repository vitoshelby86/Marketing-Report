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
  const cached = SHEET_CACHE.get(CACHE_KEY);
  if (!refresh && cached) {
    // Dữ liệu cũ hơn 60 giây: trả bản đang có ngay, đọc lại Sheet ở nền cho lượt xem sau
    if (Date.now() - cached.ts >= CACHE_TTL_MS && !inflight) startFetch().catch(() => {});
    return cached.bundle;
  }
  if (!refresh && inflight) return inflight;
  return startFetch();
}

const CACHE_KEY = 'platform-sheets';
let inflight: Promise<DatasetBundle> | null = null;

function startFetch(): Promise<DatasetBundle> {
  const p = fetchDataset().finally(() => {
    if (inflight === p) inflight = null;
  });
  inflight = p;
  return p;
}

async function fetchDataset(): Promise<DatasetBundle> {
  const key = CACHE_KEY;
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
