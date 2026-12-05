/**
 * Danh mục chỉ số dùng chung cho mọi trang: chú giải, công thức và chiều tốt/xấu khi tăng giảm.
 * Tra theo tên hiển thị (không phân biệt hoa thường), quy tắc đầu tiên khớp được dùng.
 */

/** up: tăng là tốt · down: giảm là tốt · neutral: tăng giảm không tự nói lên tốt hay xấu (ví dụ chi phí). */
export type Tone = 'up' | 'down' | 'neutral';

export interface MetricDef {
  /** Giải thích ngắn bằng lời thường. */
  note: string;
  tone: Tone;
}

const RULES: [RegExp, MetricDef][] = [
  // Hiệu quả trên chi phí: thấp là tốt
  [/^acos/i, { note: 'ACOS = chi phí quảng cáo ÷ GMV. Càng thấp càng tốt.', tone: 'down' }],
  [/^cpm/i, { note: 'CPM = chi phí cho 1.000 lượt hiển thị.', tone: 'down' }],
  [/^cpc/i, { note: 'CPC = chi phí ÷ lượt nhấp.', tone: 'down' }],
  [/^cpv/i, { note: 'CPV = chi phí ÷ lượt xem.', tone: 'down' }],
  [/^cpa|chi phí \/ (đơn|lượt mua|chuyển đổi)/i, { note: 'Chi phí để có một đơn hoặc một chuyển đổi = chi phí ÷ số đơn (chuyển đổi).', tone: 'down' }],
  [/chi phí \/ tin nhắn/i, { note: 'Chi phí ÷ số cuộc trò chuyện tin nhắn.', tone: 'down' }],
  [/chi phí \/ doanh thu|% tổng doanh thu/i, { note: 'Chi phí quảng cáo ÷ doanh thu. Càng thấp càng tốt.', tone: 'down' }],
  [/hủy|huỷ|hoàn|trả lại/i, { note: 'Đơn hủy, hoàn hoặc trả lại. Càng thấp càng tốt.', tone: 'down' }],
  [/^tạo đơn →|→ (giao|bàn giao)|^rts →|^bàn giao →/i, { note: 'Thời gian xử lý đơn. Càng ngắn càng tốt.', tone: 'down' }],
  [/giảm giá/i, { note: 'Tiền giảm giá trên đơn.', tone: 'neutral' }],
  [/phí vận chuyển|phí sàn|^phí/i, { note: 'Khoản phí trên đơn.', tone: 'neutral' }],

  // Tỉ số hiệu quả: cao là tốt
  [/^roi/i, { note: 'ROI = doanh thu ÷ chi phí quảng cáo (lần), chưa trừ giá vốn. ROI 3 nghĩa là 1₫ quảng cáo mang về 3₫ doanh thu.', tone: 'up' }],
  [/^ctr/i, { note: 'CTR = lượt nhấp ÷ lượt hiển thị.', tone: 'up' }],
  [/^ctor/i, { note: 'CTOR = đơn ÷ lượt nhấp sản phẩm.', tone: 'up' }],
  [/^gpm|gmv \/ 1\.000/i, { note: 'GPM = GMV trên mỗi 1.000 lượt xem.', tone: 'up' }],
  [/^aov|giá trị đơn|doanh thu \/ đơn/i, { note: 'AOV = doanh thu ÷ số đơn: giá trị trung bình một đơn.', tone: 'up' }],
  [/tỉ lệ chuyển đổi|tỷ lệ chuyển đổi/i, { note: 'Số chuyển đổi ÷ lượt nhấp.', tone: 'up' }],
  [/tỉ lệ tương tác/i, { note: 'Lượt tương tác ÷ lượt hiển thị (hoặc lượt xem).', tone: 'up' }],

  // Chi phí: tăng giảm là quyết định ngân sách, không tô xanh đỏ
  [/^(chi phí|chi tiêu|đầu tư tăng trưởng)/i, { note: 'Tiền đã chi cho quảng cáo. Tăng hay giảm là quyết định ngân sách, nên không tô xanh đỏ.', tone: 'neutral' }],
  [/ngân sách/i, { note: 'Ngân sách quảng cáo.', tone: 'neutral' }],

  // Doanh thu và quy mô
  [/^tổng doanh thu/i, { note: 'Tổng doanh thu = doanh thu Organic + doanh thu Paid Media.', tone: 'up' }],
  [/^gmv/i, { note: 'GMV = tổng giá trị hàng bán do nền tảng ghi nhận, trước khi trừ đơn hủy và hoàn.', tone: 'up' }],
  [/tổng tiền khách trả/i, { note: 'Số tiền khách thanh toán cho đơn, theo tab đơn hàng của sàn.', tone: 'up' }],
  [/doanh thu organic/i, { note: 'Doanh thu không đến từ quảng cáo trả tiền: nội dung, video, livestream, tìm kiếm tự nhiên.', tone: 'up' }],
  [/doanh thu paid/i, { note: 'Doanh thu nền tảng quảng cáo ghi nhận cho chiến dịch trả tiền.', tone: 'up' }],
  [/^tỉ trọng|^tỷ trọng/i, { note: 'Phần trăm trên tổng.', tone: 'neutral' }],
  [/tiếp cận/i, { note: 'Số người xem nội dung ít nhất một lần.', tone: 'up' }],
  [/tần suất/i, { note: 'Số lần trung bình mỗi người thấy quảng cáo = hiển thị ÷ tiếp cận.', tone: 'neutral' }],
];

export function metricDef(label: string): MetricDef | null {
  const s = label.trim();
  for (const [re, def] of RULES) if (re.test(s)) return def;
  return null;
}

/** Chiều tốt/xấu của chỉ số; mặc định tăng là tốt. */
export function toneOf(label: string): Tone {
  return metricDef(label)?.tone ?? 'up';
}

export const lowerBetter = (label: string) => toneOf(label) === 'down';

/** Lớp màu cho mũi tên tăng giảm: up (xanh), down (đỏ), flat (trung tính). */
export function deltaClass(label: string, d: number, lowerIsBetter?: boolean): 'up' | 'down' | 'flat' {
  const tone = toneOf(label);
  if (tone === 'neutral' || Math.abs(d) < 0.05) return 'flat';
  const down = lowerIsBetter ?? tone === 'down';
  return (down ? d < 0 : d > 0) ? 'up' : 'down';
}

/** Màu cố định cho từng loại chỉ số trên biểu đồ, để cùng chỉ số luôn cùng màu ở mọi trang. */
const SERIES_COLORS: [RegExp, string][] = [
  [/doanh thu (quảng cáo|paid)|doanh thu gộp|gmv/i, '#0d9488'],
  [/doanh thu/i, '#15803d'],
  [/chi phí|ngân sách/i, '#d97706'],
  [/roi/i, '#0f766e'],
  [/đơn/i, '#0284c7'],
  [/lượt xem|hiển thị/i, '#7c3aed'],
  [/tương tác|thích|bình luận/i, '#db2777'],
];
export function seriesColor(label: string, fallback: string): string {
  return SERIES_COLORS.find(([re]) => re.test(label))?.[1] || fallback;
}

/** Màu cố định của từng kênh trên biểu đồ tỉ trọng (dễ phân biệt hơn màu thương hiệu, vốn trùng nhiều sắc đỏ). */
const CHANNEL_CHART: Record<string, string> = { Facebook: '#1877F2', YouTube: '#dc2626', TikTok: '#0f172a', Shopee: '#ea580c' };
export const channelColor = (name: string, fallback: string) => CHANNEL_CHART[name] || fallback;
