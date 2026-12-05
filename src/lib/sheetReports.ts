import { toIsoDate, toNum } from './csv';
import { PLATFORM_SOURCES, loadDataset } from './engine';
import { comparePeriod, missingDays } from './period';

/**
 * Báo cáo dựng trực tiếp từ một tab của Google Sheet nền tảng (Facebook, YouTube, Shopee).
 * Chỉ cộng / chia các cột có trong file; tỉ lệ được tính lại từ tổng chứ không cộng tỉ lệ từng dòng.
 */

export type Fmt = 'vnd' | 'int' | 'pct' | 'dec' | 'sec' | 'hours';
type Row = Record<string, string>;

interface MetricSpec {
  col: string;
  label: string;
  fmt: Fmt;
  group: string;
  kpi?: boolean;
  /** sum (mặc định), max, hoặc trung bình có trọng số theo cột khác */
  agg?: 'sum' | 'max' | { wavg: string };
  /** Giá trị cấp đơn lặp lại trên mỗi dòng sản phẩm: chỉ lấy dòng đầu của mỗi mã đơn */
  orderLevel?: boolean;
  note?: string;
}

interface DerivedSpec {
  label: string;
  fmt: Fmt;
  group: string;
  kpi?: boolean;
  calc: (s: (col: string) => number, x: { orders: number; cancelled: number; rows: number }) => number;
}

export interface SourceSpec {
  key: string;
  platform: string;
  title: string;
  crumbs: string[];
  dateCols: string[];
  idCol?: string;
  statusCol?: string;
  /** Chỉ giữ các dòng có cột này bằng giá trị (ví dụ file Income: chỉ dòng "Order") */
  rowFilter?: { col: string; value: string };
  metrics: MetricSpec[];
  derived?: DerivedSpec[];
  dims: { col: string; label: string }[];
}

const d = (a: number, b: number) => (b ? a / b : 0);

const ORDER_METRICS = (group = 'Doanh số'): MetricSpec[] => [
  { col: 'revenue', label: 'Doanh thu', fmt: 'vnd', group, kpi: true },
  { col: 'gross sales', label: 'Doanh số (trước giảm giá)', fmt: 'vnd', group },
  { col: 'discount', label: 'Giảm giá', fmt: 'vnd', group },
  { col: 'shipping fee', label: 'Phí vận chuyển', fmt: 'vnd', group },
  { col: 'quantity', label: 'Số lượng sản phẩm', fmt: 'int', group, kpi: true },
];
const ORDER_DERIVED: DerivedSpec[] = [
  { label: 'Số đơn', fmt: 'int', group: 'Đơn hàng', kpi: true, calc: (_s, x) => x.orders },
  { label: 'AOV (doanh thu / đơn)', fmt: 'vnd', group: 'Đơn hàng', kpi: true, calc: (s, x) => d(s('revenue'), x.orders) },
  { label: 'Đơn hủy', fmt: 'int', group: 'Đơn hàng', calc: (_s, x) => x.cancelled },
  { label: 'Tỉ lệ hủy', fmt: 'pct', group: 'Đơn hàng', calc: (_s, x) => d(x.cancelled, x.orders) * 100 },
  { label: 'Sản phẩm / đơn', fmt: 'dec', group: 'Đơn hàng', calc: (s, x) => d(s('quantity'), x.orders) },
];
const ORDER_DIMS = [
  { col: 'status', label: 'Trạng thái' },
  { col: 'channel', label: 'Kênh' },
  { col: 'page / store', label: 'Page / cửa hàng' },
  { col: 'product name', label: 'Sản phẩm' },
  { col: 'product code', label: 'Mã sản phẩm' },
  { col: 'province', label: 'Tỉnh / thành' },
];

export const SOURCE_SPECS: Record<string, SourceSpec> = {
  fb_ads: {
    key: 'fb_ads',
    platform: 'Facebook',
    title: 'Quảng cáo Facebook',
    crumbs: ['Facebook', 'Quảng cáo'],
    dateCols: ['reporting starts', 'date', 'day'],
    metrics: [
      { col: 'amount spent (vnd)', label: 'Chi tiêu', fmt: 'vnd', group: 'Chi phí & phân phối', kpi: true },
      { col: 'impressions', label: 'Lượt hiển thị', fmt: 'int', group: 'Chi phí & phân phối', kpi: true },
      { col: 'reach', label: 'Tiếp cận (cộng các dòng)', fmt: 'int', group: 'Chi phí & phân phối', note: 'Tiếp cận không cộng dồn chính xác giữa các ngày / quảng cáo' },
      { col: 'frequency', label: 'Tần suất (TB theo lượt hiển thị)', fmt: 'dec', group: 'Chi phí & phân phối', agg: { wavg: 'impressions' } },
      { col: 'link clicks', label: 'Lượt nhấp liên kết', fmt: 'int', group: 'Tương tác' },
      { col: 'clicks (all)', label: 'Lượt nhấp (tất cả)', fmt: 'int', group: 'Tương tác' },
      { col: 'post comments', label: 'Bình luận bài viết', fmt: 'int', group: 'Tương tác' },
      { col: 'post reactions', label: 'Cảm xúc bài viết', fmt: 'int', group: 'Tương tác' },
      { col: 'messaging conversations started', label: 'Cuộc trò chuyện tin nhắn', fmt: 'int', group: 'Chuyển đổi', kpi: true },
      { col: 'purchases', label: 'Lượt mua', fmt: 'int', group: 'Chuyển đổi', kpi: true },
      { col: 'purchase conversion value', label: 'Giá trị chuyển đổi mua hàng', fmt: 'vnd', group: 'Chuyển đổi', kpi: true },
    ],
    derived: [
      { label: 'CPM', fmt: 'vnd', group: 'Chi phí & phân phối', calc: (s) => d(s('amount spent (vnd)'), s('impressions')) * 1000 },
      { label: 'CTR (tất cả)', fmt: 'pct', group: 'Tương tác', calc: (s) => d(s('clicks (all)'), s('impressions')) * 100 },
      { label: 'CTR liên kết', fmt: 'pct', group: 'Tương tác', calc: (s) => d(s('link clicks'), s('impressions')) * 100 },
      { label: 'CPC (tất cả)', fmt: 'vnd', group: 'Tương tác', calc: (s) => d(s('amount spent (vnd)'), s('clicks (all)')) },
      { label: 'CPC liên kết', fmt: 'vnd', group: 'Tương tác', calc: (s) => d(s('amount spent (vnd)'), s('link clicks')) },
      { label: 'Chi phí / tin nhắn', fmt: 'vnd', group: 'Chuyển đổi', kpi: true, calc: (s) => d(s('amount spent (vnd)'), s('messaging conversations started')) },
      { label: 'Chi phí / lượt mua', fmt: 'vnd', group: 'Chuyển đổi', calc: (s) => d(s('amount spent (vnd)'), s('purchases')) },
      { label: 'ROI', fmt: 'dec', group: 'Chuyển đổi', kpi: true, calc: (s) => d(s('purchase conversion value'), s('amount spent (vnd)')) },
    ],
    dims: [
      { col: 'campaign name', label: 'Chiến dịch' },
      { col: 'ad set name', label: 'Nhóm quảng cáo' },
      { col: 'ad name', label: 'Quảng cáo' },
      { col: 'objective', label: 'Mục tiêu' },
      { col: 'placement', label: 'Vị trí' },
      { col: 'media type', label: 'Loại media' },
      { col: 'product code', label: 'Mã sản phẩm' },
      { col: 'creative code', label: 'Mã creative' },
      { col: 'account name', label: 'Tài khoản' },
      { col: 'page name', label: 'Page' },
    ],
  },
  fb_insights: {
    key: 'fb_insights',
    platform: 'Facebook',
    title: 'Facebook Organic (Page)',
    crumbs: ['Facebook', 'Organic'],
    dateCols: ['date'],
    metrics: [
      { col: 'organic reach', label: 'Tiếp cận tự nhiên (cộng các ngày)', fmt: 'int', group: 'Phân phối', kpi: true },
      { col: 'post impressions', label: 'Lượt hiển thị bài viết', fmt: 'int', group: 'Phân phối', kpi: true },
      { col: 'page visits', label: 'Lượt truy cập Page', fmt: 'int', group: 'Phân phối', kpi: true },
      { col: 'new followers', label: 'Người theo dõi mới', fmt: 'int', group: 'Phân phối', kpi: true },
      { col: 'post engagement', label: 'Tương tác bài viết', fmt: 'int', group: 'Tương tác', kpi: true },
      { col: 'reactions', label: 'Cảm xúc', fmt: 'int', group: 'Tương tác' },
      { col: 'comments', label: 'Bình luận', fmt: 'int', group: 'Tương tác' },
      { col: 'shares', label: 'Chia sẻ', fmt: 'int', group: 'Tương tác' },
      { col: 'link clicks', label: 'Lượt nhấp liên kết', fmt: 'int', group: 'Tương tác' },
      { col: 'video views (3s)', label: 'Lượt xem video 3 giây', fmt: 'int', group: 'Video' },
    ],
    derived: [
      { label: 'Tỉ lệ tương tác (tương tác / hiển thị)', fmt: 'pct', group: 'Tương tác', kpi: true, calc: (s) => d(s('post engagement'), s('post impressions')) * 100 },
      { label: 'CTR liên kết', fmt: 'pct', group: 'Tương tác', calc: (s) => d(s('link clicks'), s('post impressions')) * 100 },
    ],
    dims: [{ col: 'page name', label: 'Page' }],
  },
  fb_orders: {
    key: 'fb_orders',
    platform: 'Facebook',
    title: 'Đơn hàng Facebook',
    crumbs: ['Facebook', 'Đơn hàng'],
    dateCols: ['order date', 'date'],
    idCol: 'order id',
    statusCol: 'status',
    metrics: ORDER_METRICS(),
    derived: ORDER_DERIVED,
    dims: ORDER_DIMS,
  },
  yt_ads: {
    key: 'yt_ads',
    platform: 'YouTube',
    title: 'Quảng cáo YouTube',
    crumbs: ['YouTube', 'Quảng cáo'],
    dateCols: ['day', 'date'],
    metrics: [
      { col: 'cost', label: 'Chi phí', fmt: 'vnd', group: 'Chi phí & phân phối', kpi: true },
      { col: 'impressions', label: 'Lượt hiển thị', fmt: 'int', group: 'Chi phí & phân phối', kpi: true },
      { col: 'views', label: 'Lượt xem', fmt: 'int', group: 'Video', kpi: true },
      { col: 'watch time (hours)', label: 'Thời gian xem', fmt: 'hours', group: 'Video' },
      { col: 'earned subscribers', label: 'Người đăng ký có được', fmt: 'int', group: 'Video' },
      { col: 'clicks', label: 'Lượt nhấp', fmt: 'int', group: 'Tương tác' },
      { col: 'conversions', label: 'Chuyển đổi', fmt: 'dec', group: 'Chuyển đổi', kpi: true },
      { col: 'conv. value', label: 'Giá trị chuyển đổi', fmt: 'vnd', group: 'Chuyển đổi', kpi: true },
    ],
    derived: [
      { label: 'Tỉ lệ xem (lượt xem / hiển thị)', fmt: 'pct', group: 'Video', kpi: true, calc: (s) => d(s('views'), s('impressions')) * 100 },
      { label: 'CPV trung bình', fmt: 'vnd', group: 'Video', kpi: true, calc: (s) => d(s('cost'), s('views')) },
      { label: 'CPM', fmt: 'vnd', group: 'Chi phí & phân phối', calc: (s) => d(s('cost'), s('impressions')) * 1000 },
      { label: 'CTR', fmt: 'pct', group: 'Tương tác', calc: (s) => d(s('clicks'), s('impressions')) * 100 },
      { label: 'CPC', fmt: 'vnd', group: 'Tương tác', calc: (s) => d(s('cost'), s('clicks')) },
      { label: 'Chi phí / chuyển đổi', fmt: 'vnd', group: 'Chuyển đổi', calc: (s) => d(s('cost'), s('conversions')) },
      { label: 'ROI', fmt: 'dec', group: 'Chuyển đổi', calc: (s) => d(s('conv. value'), s('cost')) },
    ],
    dims: [
      { col: 'campaign', label: 'Chiến dịch' },
      { col: 'ad group', label: 'Nhóm quảng cáo' },
      { col: 'ad', label: 'Quảng cáo' },
      { col: 'ad format', label: 'Định dạng' },
      { col: 'product code', label: 'Mã sản phẩm' },
      { col: 'creative code', label: 'Mã creative' },
      { col: 'account', label: 'Tài khoản' },
      { col: 'youtube channel', label: 'Kênh YouTube' },
    ],
  },
  yt_insights: {
    key: 'yt_insights',
    platform: 'YouTube',
    title: 'YouTube Organic (kênh)',
    crumbs: ['YouTube', 'Organic'],
    dateCols: ['date'],
    metrics: [
      { col: 'views', label: 'Lượt xem', fmt: 'int', group: 'Lượt xem', kpi: true },
      { col: 'watch time (hours)', label: 'Thời gian xem', fmt: 'hours', group: 'Lượt xem', kpi: true },
      { col: 'average view duration (sec)', label: 'Thời lượng xem TB (theo lượt xem)', fmt: 'sec', group: 'Lượt xem', agg: { wavg: 'views' } },
      { col: 'unique viewers', label: 'Người xem riêng biệt (cộng các ngày)', fmt: 'int', group: 'Lượt xem' },
      { col: 'impressions', label: 'Lượt hiển thị', fmt: 'int', group: 'Hiển thị', kpi: true },
      { col: 'impressions ctr (%)', label: 'CTR hiển thị (TB theo lượt hiển thị)', fmt: 'pct', group: 'Hiển thị', agg: { wavg: 'impressions' } },
      { col: 'subscribers gained', label: 'Người đăng ký mới', fmt: 'int', group: 'Tương tác', kpi: true },
      { col: 'likes', label: 'Lượt thích', fmt: 'int', group: 'Tương tác' },
      { col: 'comments', label: 'Bình luận', fmt: 'int', group: 'Tương tác' },
      { col: 'shares', label: 'Chia sẻ', fmt: 'int', group: 'Tương tác' },
    ],
    derived: [
      { label: 'Tỉ lệ tương tác ((thích + bình luận + chia sẻ) / lượt xem)', fmt: 'pct', group: 'Tương tác', kpi: true, calc: (s) => d(s('likes') + s('comments') + s('shares'), s('views')) * 100 },
      { label: 'Phút xem / lượt xem', fmt: 'dec', group: 'Lượt xem', calc: (s) => d(s('watch time (hours)') * 60, s('views')) },
    ],
    dims: [
      { col: 'content type (video / shorts / live)', label: 'Loại nội dung' },
      { col: 'youtube channel', label: 'Kênh' },
    ],
  },
  yt_orders: {
    key: 'yt_orders',
    platform: 'YouTube',
    title: 'Đơn hàng YouTube',
    crumbs: ['YouTube', 'Đơn hàng'],
    dateCols: ['order date', 'date'],
    idCol: 'order id',
    statusCol: 'status',
    metrics: ORDER_METRICS(),
    derived: ORDER_DERIVED,
    dims: ORDER_DIMS,
  },
  sp_ads: {
    key: 'sp_ads',
    platform: 'Shopee',
    title: 'Quảng cáo Shopee',
    crumbs: ['Shopee', 'Quảng cáo'],
    // File Marketing của Shopee là tổng cả tháng, không có cột ngày: script nhập thêm "Ngày báo cáo" (ngày đầu kỳ)
    dateCols: ['ngày báo cáo', 'date'],
    // File có dòng "Chiến dịch" và dòng "Sản phẩm" nằm trong chiến dịch; cộng cả hai sẽ gấp đôi
    rowFilter: { col: 'cấp', value: 'Sản phẩm' },
    metrics: [
      { col: 'chi phí', label: 'Chi phí', fmt: 'vnd', group: 'Chi phí & phân phối', kpi: true },
      { col: 'số lượt xem', label: 'Lượt hiển thị', fmt: 'int', group: 'Chi phí & phân phối', kpi: true },
      { col: 'số lượt click', label: 'Lượt nhấp', fmt: 'int', group: 'Chi phí & phân phối' },
      { col: 'lượt chuyển đổi trực tiếp', label: 'Chuyển đổi trực tiếp', fmt: 'int', group: 'Chuyển đổi' },
      { col: 'lượt chuyển đổi', label: 'Chuyển đổi (rộng)', fmt: 'int', group: 'Chuyển đổi', kpi: true },
      { col: 'sản phẩm đã bán trực tiếp', label: 'Sản phẩm bán trực tiếp', fmt: 'int', group: 'Chuyển đổi' },
      { col: 'sản phẩm đã bán', label: 'Sản phẩm bán (rộng)', fmt: 'int', group: 'Chuyển đổi' },
      { col: 'doanh số trực tiếp', label: 'GMV trực tiếp', fmt: 'vnd', group: 'Doanh thu' },
      { col: 'doanh số', label: 'GMV (rộng)', fmt: 'vnd', group: 'Doanh thu', kpi: true },
    ],
    derived: [
      { label: 'CTR', fmt: 'pct', group: 'Chi phí & phân phối', calc: (s) => d(s('số lượt click'), s('số lượt xem')) * 100 },
      { label: 'CPC', fmt: 'vnd', group: 'Chi phí & phân phối', calc: (s) => d(s('chi phí'), s('số lượt click')) },
      { label: 'ROI (GMV rộng / chi phí)', fmt: 'dec', group: 'Doanh thu', kpi: true, calc: (s) => d(s('doanh số'), s('chi phí')) },
      { label: 'ROI trực tiếp', fmt: 'dec', group: 'Doanh thu', calc: (s) => d(s('doanh số trực tiếp'), s('chi phí')) },
      { label: 'ACOS (chi phí / GMV rộng)', fmt: 'pct', group: 'Doanh thu', kpi: true, calc: (s) => d(s('chi phí'), s('doanh số')) * 100 },
      { label: 'Tỷ lệ chuyển đổi (rộng / nhấp)', fmt: 'pct', group: 'Chuyển đổi', calc: (s) => d(s('lượt chuyển đổi'), s('số lượt click')) * 100 },
      { label: 'Chi phí / chuyển đổi', fmt: 'vnd', group: 'Chuyển đổi', calc: (s) => d(s('chi phí'), s('lượt chuyển đổi')) },
    ],
    dims: [
      { col: 'chiến dịch (nhóm)', label: 'Chiến dịch' },
      { col: 'chiến dịch / tên sản phẩm', label: 'Sản phẩm' },
      { col: 'mã sản phẩm', label: 'Mã sản phẩm' },
      { col: 'loại dịch vụ hiển thị', label: 'Loại dịch vụ hiển thị' },
      { col: 'trạng thái', label: 'Trạng thái chiến dịch' },
    ],
  },
  sp_orders: {
    key: 'sp_orders',
    platform: 'Shopee',
    title: 'Đơn hàng Shopee',
    crumbs: ['Shopee', 'Đơn hàng'],
    dateCols: ['ngày đặt hàng'],
    idCol: 'mã đơn hàng',
    statusCol: 'trạng thái đơn hàng',
    metrics: [
      { col: 'tổng giá trị đơn hàng (vnd)', label: 'Người mua thanh toán', fmt: 'vnd', group: 'Doanh số', kpi: true, orderLevel: true },
      { col: 'số lượng', label: 'Số lượng sản phẩm', fmt: 'int', group: 'Doanh số', kpi: true },
      { col: 'tổng số tiền được người bán trợ giá', label: 'Người bán trợ giá', fmt: 'vnd', group: 'Giảm giá' },
      { col: 'được shopee trợ giá', label: 'Shopee trợ giá', fmt: 'vnd', group: 'Giảm giá' },
      { col: 'mã giảm giá của shop', label: 'Mã giảm giá của Shop', fmt: 'vnd', group: 'Giảm giá', orderLevel: true },
      { col: 'mã giảm giá của shopee', label: 'Mã giảm giá của Shopee', fmt: 'vnd', group: 'Giảm giá', orderLevel: true },
      { col: 'phí vận chuyển (dự kiến)', label: 'Phí vận chuyển (dự kiến)', fmt: 'vnd', group: 'Phí', orderLevel: true },
      { col: 'phí cố định', label: 'Phí cố định', fmt: 'vnd', group: 'Phí', orderLevel: true },
      { col: 'phí dịch vụ', label: 'Phí dịch vụ', fmt: 'vnd', group: 'Phí', orderLevel: true },
      { col: 'phí xử lý giao dịch', label: 'Phí xử lý giao dịch', fmt: 'vnd', group: 'Phí', orderLevel: true },
    ],
    derived: [
      { label: 'Số đơn', fmt: 'int', group: 'Đơn hàng', kpi: true, calc: (_s, x) => x.orders },
      { label: 'AOV (người mua thanh toán / đơn)', fmt: 'vnd', group: 'Đơn hàng', kpi: true, calc: (s, x) => d(s('tổng giá trị đơn hàng (vnd)'), x.orders) },
      { label: 'Đơn hủy', fmt: 'int', group: 'Đơn hàng', calc: (_s, x) => x.cancelled },
      { label: 'Tỷ lệ hủy', fmt: 'pct', group: 'Đơn hàng', calc: (_s, x) => d(x.cancelled, x.orders) * 100 },
      { label: 'Tổng phí sàn (cố định + dịch vụ + xử lý giao dịch)', fmt: 'vnd', group: 'Phí', calc: (s) => s('phí cố định') + s('phí dịch vụ') + s('phí xử lý giao dịch') },
      { label: 'Phí sàn / người mua thanh toán', fmt: 'pct', group: 'Phí', calc: (s) => d(s('phí cố định') + s('phí dịch vụ') + s('phí xử lý giao dịch'), s('tổng giá trị đơn hàng (vnd)')) * 100 },
    ],
    dims: [
      { col: 'lý do hủy', label: 'Lý do hủy' },
      { col: 'tên sản phẩm', label: 'Sản phẩm' },
      { col: 'sku sản phẩm', label: 'SKU' },
      { col: 'tên phân loại hàng', label: 'Phân loại' },
      { col: 'tỉnh/thành phố', label: 'Tỉnh / thành' },
      { col: 'phương thức thanh toán', label: 'Phương thức thanh toán' },
      { col: 'đơn vị vận chuyển', label: 'Đơn vị vận chuyển' },
    ],
  },
  sp_live: {
    key: 'sp_live',
    platform: 'Shopee',
    title: 'Shopee Live & Video',
    crumbs: ['Shopee', 'Live & Video'],
    dateCols: ['date'],
    metrics: [
      { col: 'gmv (vnd)', label: 'GMV', fmt: 'vnd', group: 'Doanh thu', kpi: true },
      { col: 'orders', label: 'Đơn hàng', fmt: 'int', group: 'Doanh thu', kpi: true },
      { col: 'items sold', label: 'Sản phẩm bán ra', fmt: 'int', group: 'Doanh thu' },
      { col: 'sessions / videos', label: 'Phiên live / video', fmt: 'int', group: 'Phân phối', kpi: true },
      { col: 'views', label: 'Lượt xem', fmt: 'int', group: 'Phân phối', kpi: true },
      { col: 'peak concurrent viewers', label: 'Người xem cùng lúc cao nhất', fmt: 'int', group: 'Phân phối', agg: 'max' },
      { col: 'ctr', label: 'CTR (TB theo lượt xem)', fmt: 'pct', group: 'Tương tác', agg: { wavg: 'views' } },
      { col: 'likes', label: 'Lượt thích', fmt: 'int', group: 'Tương tác' },
      { col: 'comments', label: 'Bình luận', fmt: 'int', group: 'Tương tác' },
      { col: 'shares', label: 'Chia sẻ', fmt: 'int', group: 'Tương tác' },
    ],
    derived: [
      { label: 'GMV / phiên hoặc video', fmt: 'vnd', group: 'Doanh thu', kpi: true, calc: (s) => d(s('gmv (vnd)'), s('sessions / videos')) },
      { label: 'AOV (GMV / đơn)', fmt: 'vnd', group: 'Doanh thu', calc: (s) => d(s('gmv (vnd)'), s('orders')) },
      { label: 'Đơn / 1.000 lượt xem', fmt: 'dec', group: 'Doanh thu', calc: (s) => d(s('orders'), s('views')) * 1000 },
      { label: 'Tỉ lệ tương tác', fmt: 'pct', group: 'Tương tác', calc: (s) => d(s('likes') + s('comments') + s('shares'), s('views')) * 100 },
    ],
    dims: [
      { col: 'channel (live / video)', label: 'Kênh' },
      { col: 'shop name', label: 'Shop' },
    ],
  },
  sp_finance: {
    key: 'sp_finance',
    platform: 'Shopee',
    title: 'Tài chính Shopee',
    crumbs: ['Shopee', 'Tài chính'],
    dateCols: ['ngày hoàn thành thanh toán', 'ngày đặt hàng'],
    idCol: 'mã đơn hàng',
    // File Income có 2 loại dòng: "Order" (tổng đơn) và "Sku" (chi tiết); cộng cả hai sẽ gấp đôi
    rowFilter: { col: 'đơn hàng / sản phẩm', value: 'Order' },
    metrics: [
      { col: 'tổng tiền đã thanh toán', label: 'Quyết toán về ví', fmt: 'vnd', group: 'Quyết toán', kpi: true },
      { col: 'giá sản phẩm', label: 'Giá sản phẩm', fmt: 'vnd', group: 'Quyết toán', kpi: true },
      { col: 'số tiền hoàn lại', label: 'Số tiền hoàn lại', fmt: 'vnd', group: 'Quyết toán' },
      { col: 'mã ưu đãi do người bán chịu', label: 'Mã ưu đãi do Người Bán chịu', fmt: 'vnd', group: 'Giảm giá' },
      { col: 'mã ưu đãi đồng tài trợ do người bán chịu', label: 'Mã ưu đãi đồng tài trợ do Người Bán chịu', fmt: 'vnd', group: 'Giảm giá' },
      { col: 'phí vận chuyển người mua trả', label: 'Phí vận chuyển người mua trả', fmt: 'vnd', group: 'Vận chuyển' },
      { col: 'phí vận chuyển thực tế', label: 'Phí vận chuyển thực tế', fmt: 'vnd', group: 'Vận chuyển' },
      { col: 'phí vận chuyển được trợ giá từ shopee', label: 'Phí vận chuyển được Shopee trợ giá', fmt: 'vnd', group: 'Vận chuyển' },
      { col: 'phí cố định', label: 'Phí cố định', fmt: 'vnd', group: 'Phí sàn' },
      { col: 'phí dịch vụ', label: 'Phí dịch vụ', fmt: 'vnd', group: 'Phí sàn' },
      { col: 'phí xử lý giao dịch', label: 'Phí xử lý giao dịch', fmt: 'vnd', group: 'Phí sàn' },
      { col: 'phí hoa hồng tiếp thị liên kết', label: 'Hoa hồng tiếp thị liên kết', fmt: 'vnd', group: 'Phí sàn' },
      { col: 'phí dịch vụ piship', label: 'Phí dịch vụ PiShip', fmt: 'vnd', group: 'Phí sàn' },
      { col: 'phí dvht nạp tiền tự động (từ doanh thu đơn hàng)', label: 'Phí DVHT nạp tiền tự động', fmt: 'vnd', group: 'Phí sàn' },
    ],
    derived: [
      { label: 'Số đơn quyết toán', fmt: 'int', group: 'Quyết toán', kpi: true, calc: (_s, x) => x.orders },
      { label: 'Tổng phí sàn', fmt: 'vnd', group: 'Phí sàn', kpi: true, calc: (s) => s('phí cố định') + s('phí dịch vụ') + s('phí xử lý giao dịch') + s('phí hoa hồng tiếp thị liên kết') + s('phí dịch vụ piship') + s('phí dvht nạp tiền tự động (từ doanh thu đơn hàng)') },
      { label: 'Phí sàn / giá sản phẩm', fmt: 'pct', group: 'Phí sàn', kpi: true, calc: (s) => d(Math.abs(s('phí cố định') + s('phí dịch vụ') + s('phí xử lý giao dịch') + s('phí hoa hồng tiếp thị liên kết') + s('phí dịch vụ piship') + s('phí dvht nạp tiền tự động (từ doanh thu đơn hàng)')), s('giá sản phẩm')) * 100 },
      { label: 'Quyết toán / giá sản phẩm', fmt: 'pct', group: 'Quyết toán', calc: (s) => d(s('tổng tiền đã thanh toán'), s('giá sản phẩm')) * 100 },
      { label: 'Chênh lệch phí vận chuyển (thực tế - người mua trả)', fmt: 'vnd', group: 'Vận chuyển', calc: (s) => s('phí vận chuyển thực tế') + s('phí vận chuyển người mua trả') },
    ],
    dims: [
      { col: 'phân loại', label: 'Phân loại' },
      { col: 'phương thức thanh toán', label: 'Phương thức thanh toán' },
      { col: 'đơn vị vận chuyển', label: 'Đơn vị vận chuyển' },
    ],
  },
};

// NFC: tiêu đề từ file Shopee có thể dùng dấu tách rời (ợ = o + dấu), không khớp tên cột viết sẵn nếu không chuẩn hoá
const normKey = (k: string) => k.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();

function resolver(sample: Row | undefined) {
  const keys = sample ? Object.keys(sample) : [];
  return (name: string): string | null =>
    keys.find((k) => normKey(k) === name) ||
    keys.find((k) => normKey(k).startsWith(name + ' ')) ||
    keys.find((k) => normKey(k).endsWith(' ' + name)) ||
    null;
}

export interface MetricOut { label: string; value: number; prev: number | null; fmt: Fmt; note?: string }

export async function buildSourceReport(q: { src: string; from?: string; to?: string; cmp?: string; refresh?: boolean }) {
  const spec = SOURCE_SPECS[q.src];
  if (!spec) return { error: 'Nguồn không hợp lệ' };
  const ds = await loadDataset(null, null, null, q.refresh);
  const src = PLATFORM_SOURCES[q.src];
  const rawAll = ds.raw[q.src] || [];
  const all = (() => {
    const f = spec.rowFilter;
    if (!f || !rawAll.length) return rawAll;
    const k = resolver(rawAll[0])(f.col);
    return k ? rawAll.filter((r) => normKey(String(r[k] || '')) === normKey(f.value)) : rawAll;
  })();
  const meta = {
    key: spec.key,
    title: spec.title,
    crumbs: spec.crumbs,
    tab: src.tab,
    sheetUrl: `https://docs.google.com/spreadsheets/d/${src.sheetId}/edit`,
    error: ds.sourceErrors[q.src] || null,
  };
  const col = resolver(all[0]);
  const c = (name: string) => col(name) || '';
  const dateKey = spec.dateCols.map((n) => col(n)).find(Boolean) || '';
  const isAll = !q.from || q.from <= '2000-01-02';

  const withDate = all.map((r) => {
    let iso = '';
    for (const n of spec.dateCols) {
      const k = col(n);
      const v = k ? toIsoDate(r[k]) : '';
      if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
        iso = v;
        break;
      }
    }
    return { r, date: iso };
  });
  const badDates = withDate.filter((x) => !x.date);
  const rows = withDate.filter((x) => (isAll ? true : x.date && x.date >= q.from! && (!q.to || x.date <= q.to!)));

  const warnings: string[] = [];
  if (all.length && !dateKey) warnings.push(`Không tìm thấy cột ngày (${spec.dateCols.join(' / ')}).`);
  if (badDates.length && dateKey) {
    const sample = String(badDates[0].r[dateKey] || '(trống)');
    warnings.push(`${badDates.length}/${all.length} dòng không đọc được ngày ở cột "${dateKey}" (ví dụ "${sample}"), nên không lọc được theo ngày.`);
  }
  const missingCols = spec.metrics.filter((m) => !col(m.col)).map((m) => m.col);
  if (all.length && missingCols.length) warnings.push(`Không có cột: ${missingCols.join(', ')}.`);

  // Cấp đơn: chỉ dòng đầu của mỗi mã đơn
  const idKey = spec.idCol ? c(spec.idCol) : '';
  const firstOfOrder = new Set<Row>();
  if (idKey) {
    const seen = new Set<string>();
    for (const { r } of withDate) {
      const id = String(r[idKey] || '').trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      firstOfOrder.add(r);
    }
  }

  const aggregate = (list: { r: Row }[], withValid = true): { sums: Record<string, number>; derived: Record<string, number>; ctx: { orders: number; cancelled: number; rows: number }; validSums: Record<string, number> | null } => {
    const sums: Record<string, number> = {};
    for (const m of spec.metrics) {
      const k = col(m.col);
      if (!k) {
        sums[m.col] = 0;
        continue;
      }
      const src2 = m.orderLevel && idKey ? list.filter((x) => firstOfOrder.has(x.r)) : list;
      if (m.agg === 'max') sums[m.col] = src2.reduce((a, x) => Math.max(a, toNum(x.r[k])), 0);
      else if (m.agg && typeof m.agg === 'object') {
        const wk = c(m.agg.wavg);
        const w = src2.reduce((a, x) => a + toNum(x.r[wk]), 0);
        sums[m.col] = w ? src2.reduce((a, x) => a + toNum(x.r[k]) * toNum(x.r[wk]), 0) / w : 0;
      } else sums[m.col] = src2.reduce((a, x) => a + toNum(x.r[k]), 0);
    }
    const ids = idKey ? new Set(list.map((x) => String(x.r[idKey] || '').trim()).filter(Boolean)) : null;
    const statusKey = spec.statusCol ? c(spec.statusCol) : '';
    const cancelledIds = new Set<string>();
    if (idKey && statusKey) {
      for (const x of list) if (/hủy|huỷ|cancel/i.test(String(x.r[statusKey] || ''))) cancelledIds.add(String(x.r[idKey] || '').trim());
    }
    const ctx = { orders: ids ? ids.size : list.length, cancelled: cancelledIds.size, rows: list.length };
    const s = (k: string) => sums[k] || 0;
    const derived: Record<string, number> = {};
    for (const dv of spec.derived || []) derived[dv.label] = dv.calc(s, ctx);
    // Tổng của riêng đơn không hủy, để mọi sàn tính doanh thu đơn cùng một cách
    let validSums: Record<string, number> | null = null;
    if (withValid && idKey && statusKey) validSums = aggregate(list.filter((x) => !cancelledIds.has(String(x.r[idKey] || '').trim())), false).sums;
    return { sums, derived, ctx, validSums };
  };

  // Ngày gần nhất có số liệu khác 0 (không phụ thuộc bộ lọc), dùng cho dòng "cập nhật đến"
  const metricKeys = spec.metrics.map((m) => col(m.col)).filter(Boolean) as string[];
  const lastDate = withDate.reduce((acc, x) => (x.date && x.date > acc && metricKeys.some((k) => toNum(x.r[k]) !== 0) ? x.date : acc), '') || null;
  // Ngày cuối có dòng dữ liệu (kể cả dòng toàn số 0). Chỉ tính khi nguồn đã từng có số thật, để dòng mẫu trống không bị coi là đã nhập.
  const datedAll = withDate.map((x) => x.date).filter(Boolean).sort();
  const dataDate = lastDate ? datedAll[datedAll.length - 1] || lastDate : null;
  // Ngày bị thiếu trong kỳ: chỉ với tab ghi theo ngày (quảng cáo, insights), không áp cho tab đơn hàng vì có ngày không phát sinh đơn
  const gapFrom = isAll ? datedAll[0] || '' : q.from! > (datedAll[0] || '') ? q.from! : datedAll[0] || '';
  const gapTo = dataDate ? (q.to && q.to < dataDate ? q.to : dataDate) : '';
  const gaps = !spec.idCol && dataDate ? missingDays(datedAll, gapFrom, gapTo) : [];

  const tot = aggregate(rows);
  const prevRange = isAll ? null : comparePeriod(q.from, q.to, q.cmp || 'prev');
  const prevTot = prevRange ? aggregate(withDate.filter((x) => x.date && x.date >= prevRange.from && x.date <= prevRange.to)) : null;
  const metricsOut: (MetricOut & { group: string; kpi: boolean })[] = [
    ...spec.metrics.map((m) => ({ label: m.label, value: tot.sums[m.col], prev: prevTot ? prevTot.sums[m.col] : null, fmt: m.fmt, group: m.group, kpi: !!m.kpi, note: m.note })),
    ...(spec.derived || []).map((dv) => ({ label: dv.label, value: tot.derived[dv.label], prev: prevTot ? prevTot.derived[dv.label] : null, fmt: dv.fmt, group: dv.group, kpi: !!dv.kpi })),
  ];
  const allZero = metricsOut.every((m) => !m.value);
  // Chưa có dữ liệu thì vẫn hiện đủ chỉ số với giá trị 0
  const shown = allZero ? metricsOut : metricsOut.filter((m) => m.value !== 0 || (m.prev ?? 0) !== 0);
  const hiddenZero = allZero ? [] : metricsOut.filter((m) => !shown.includes(m)).map((m) => m.label);
  const kpis = shown.filter((m) => m.kpi);
  const groupNames = Array.from(new Set(metricsOut.map((m) => m.group)));
  const groups = groupNames
    .map((g) => ({ title: g, items: shown.filter((m) => m.group === g && !m.kpi) }))
    .filter((g) => g.items.length);

  // Cột hiển thị trong bảng theo ngày / theo nhóm: các chỉ số KPI gốc + KPI tính ra
  const tableCols = [
    ...spec.metrics.filter((m) => m.kpi && !(m.agg && m.agg !== 'sum')).map((m) => ({ key: m.col, label: m.label, fmt: m.fmt })),
    ...(spec.derived || []).filter((dv) => dv.kpi).map((dv) => ({ key: dv.label, label: dv.label, fmt: dv.fmt })),
  ];
  const toRow = (label: string, list: { r: Row }[]) => {
    const a = aggregate(list);
    const out: Record<string, any> = { label, rows: list.length, sums: a.sums, validSums: a.validSums, cntOrders: a.ctx.orders, cntCancelled: a.ctx.cancelled };
    for (const tc of tableCols) out[tc.key] = tc.key in a.sums ? a.sums[tc.key] : a.derived[tc.key];
    return out;
  };

  const dailyMap = new Map<string, { r: Row }[]>();
  for (const x of rows) {
    if (!x.date) continue;
    const arr = dailyMap.get(x.date) || [];
    arr.push(x);
    dailyMap.set(x.date, arr);
  }
  const daily = Array.from(dailyMap.keys()).sort().map((date) => ({ date, ...toRow(date, dailyMap.get(date)!) }));

  const sortKey = tableCols[0]?.key;
  const dims = spec.dims
    .map((dm) => {
      const k = col(dm.col);
      if (!k) return null;
      const m = new Map<string, { r: Row }[]>();
      for (const x of rows) {
        const v = String(x.r[k] || '').trim() || 'Không rõ';
        const arr = m.get(v) || [];
        arr.push(x);
        m.set(v, arr);
      }
      if (m.size === 0) return null;
      const list = Array.from(m.entries()).map(([v, l]) => toRow(v, l));
      list.sort((a, b) => (sortKey ? (b[sortKey] || 0) - (a[sortKey] || 0) : 0) || b.rows - a.rows);
      return { label: dm.label, rows: list };
    })
    .filter(Boolean);

  return {
    meta,
    totals: { ...tot.sums, ...tot.derived } as Record<string, number>,
    count: tot.ctx,
    totalRows: all.length,
    lastDate,
    dataDate,
    gaps,
    validTotals: tot.validSums,
    rows: rows.length,
    allZero,
    prevRange,
    tracked: metricsOut.map((m) => m.label),
    kpiLabels: metricsOut.filter((m) => m.kpi).map((m) => m.label),
    /** Mọi chỉ số của tab (kể cả bằng 0), kèm số kỳ so sánh; dùng cho bảng chi tiết đầy đủ. */
    allMetrics: metricsOut,
    kpis,
    groups,
    hiddenZero,
    tableCols,
    daily,
    dims,
    warnings,
  };
}

/** Tình trạng đọc của mọi nguồn, dùng cho trang Nguồn dữ liệu. */
export async function buildSourceStatus(refresh = false, from = '', to = '') {
  const ds = await loadDataset(null, null, null, refresh);
  const reps = await Promise.all(Object.keys(PLATFORM_SOURCES).map((key) => buildSourceReport({ src: key, from, to }).catch(() => null)));
  return Object.entries(PLATFORM_SOURCES).map(([key, s], i) => ({
    key,
    lastDate: ((reps[i] as any)?.lastDate ?? null) as string | null,
    dataDate: ((reps[i] as any)?.dataDate ?? null) as string | null,
    gaps: ((reps[i] as any)?.gaps ?? []) as string[],
    platform: s.platform,
    tab: s.tab,
    sheetUrl: `https://docs.google.com/spreadsheets/d/${s.sheetId}/edit`,
    rows: (ds.raw[key] || []).length,
    error: ds.sourceErrors[key] || null,
    title: SOURCE_SPECS[key]?.title || key,
  }));
}
