/**
 * Tỉ giá USD → VND lấy từ trang tỉ giá Vietcombank (https://www.vietcombank.com.vn/vi-VN/KHCN/Cong-cu-Tien-ich/Ty-gia).
 * Dùng giá BÁN RA (cột "Bán") vì doanh nghiệp mua USD để trả chi phí quảng cáo.
 */

export const FALLBACK_USD_TO_VND = 25400;

export interface FxInfo {
  rate: number;
  /** Ngày áp dụng tỉ giá (YYYY-MM-DD) */
  date: string;
  /** Thời điểm VCB cập nhật */
  updated: string;
  ok: boolean;
  source: string;
  note: string;
}

const TTL_OK = 60 * 60 * 1000;
const TTL_FAIL = 5 * 60 * 1000;
let cache: { ts: number; info: FxInfo } | null = null;
let lastGood: FxInfo | null = null;

const vnDate = (offsetDays = 0) => {
  const d = new Date(Date.now() + 7 * 3600 * 1000 - offsetDays * 86400 * 1000);
  return d.toISOString().slice(0, 10);
};

async function fetchVcb(date: string): Promise<FxInfo | null> {
  const res = await fetch(`https://www.vietcombank.com.vn/api/exchangerates?date=${date}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
  if (!res.ok) return null;
  const j = await res.json();
  const usd = (j?.Data || []).find((x: any) => x?.currencyCode === 'USD');
  const rate = Number(String(usd?.sell || '').replace(/,/g, ''));
  if (!rate || !Number.isFinite(rate)) return null;
  return {
    rate,
    date: String(j.Date || date).slice(0, 10),
    updated: String(j.UpdatedDate || ''),
    ok: true,
    source: 'Vietcombank',
    note: `Tỉ giá bán USD của Vietcombank ngày ${String(j.Date || date).slice(0, 10)}: ${rate.toLocaleString('vi-VN')}₫`,
  };
}

export async function getUsdVnd(): Promise<FxInfo> {
  if (cache && Date.now() - cache.ts < (cache.info.ok ? TTL_OK : TTL_FAIL)) return cache.info;
  let info: FxInfo | null = null;
  for (let i = 0; i < 4 && !info; i++) {
    try {
      info = await fetchVcb(vnDate(i));
    } catch {
      info = null;
    }
  }
  if (info) lastGood = info;
  const out: FxInfo =
    info ||
    (lastGood
      ? { ...lastGood, note: `Không cập nhật được tỉ giá Vietcombank, đang dùng tỉ giá gần nhất (${lastGood.date}): ${lastGood.rate.toLocaleString('vi-VN')}₫` }
      : {
          rate: FALLBACK_USD_TO_VND,
          date: '',
          updated: '',
          ok: false,
          source: 'Dự phòng',
          note: `Không lấy được tỉ giá Vietcombank, đang tạm dùng ${FALLBACK_USD_TO_VND.toLocaleString('vi-VN')}₫/USD`,
        });
  cache = { ts: Date.now(), info: out };
  return out;
}
