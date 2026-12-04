const d = (iso: string) => new Date(iso + 'T00:00:00Z');
const iso = (x: Date) => x.toISOString().slice(0, 10);
const lastDayOfMonth = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

/**
 * Kỳ so sánh cho một khoảng ngày. Trả null khi đang xem toàn bộ dữ liệu hoặc tắt so sánh (cmp = 'off').
 * - 'yoy': cùng kỳ năm trước.
 * - mặc định: kỳ nằm gọn trong một tháng và bắt đầu từ ngày 1 (Tháng này, Tháng trước) thì so với cùng ngày
 *   của tháng trước, ví dụ 01–03/12 so với 01–03/11; kỳ khác so với số ngày liền trước.
 */
export function comparePeriod(from?: string, to?: string, cmp?: string): { from: string; to: string } | null {
  if (cmp === 'off') return null;
  if (!from || !to || from <= '2000-01-02' || to >= '2099-01-01') return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return null;
  if (cmp === 'yoy') {
    const a = d(from), b = d(to);
    a.setUTCFullYear(a.getUTCFullYear() - 1);
    b.setUTCFullYear(b.getUTCFullYear() - 1);
    return { from: iso(a), to: iso(b) };
  }
  if (from.slice(8) === '01' && from.slice(0, 7) === to.slice(0, 7)) {
    const a = d(from);
    const y = a.getUTCMonth() === 0 ? a.getUTCFullYear() - 1 : a.getUTCFullYear();
    const m = (a.getUTCMonth() + 11) % 12;
    const end = d(to);
    const isFullMonth = end.getUTCDate() === lastDayOfMonth(end.getUTCFullYear(), end.getUTCMonth());
    const day = isFullMonth ? lastDayOfMonth(y, m) : Math.min(end.getUTCDate(), lastDayOfMonth(y, m));
    return { from: iso(new Date(Date.UTC(y, m, 1))), to: iso(new Date(Date.UTC(y, m, day))) };
  }
  const days = Math.round((d(to).getTime() - d(from).getTime()) / 86400000) + 1;
  const end = d(from);
  end.setUTCDate(end.getUTCDate() - 1);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return { from: iso(start), to: iso(end) };
}

/** Các ngày trong [from, to] không có trong danh sách ngày có dữ liệu. */
export function missingDays(dates: Iterable<string>, from: string, to: string): string[] {
  const have = new Set(dates);
  const out: string[] = [];
  if (!from || !to || from > to) return out;
  const cur = d(from);
  const stop = d(to);
  for (let i = 0; cur <= stop && i < 800; i++) {
    const s = iso(cur);
    if (!have.has(s)) out.push(s);
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
}

/** Gắn số kỳ trước vào từng ngày của kỳ này theo cùng vị trí ngày (ngày thứ n của kỳ trước), khoá `prev::…`. Ngày không có số thì để trống. */
export function attachPrevDaily<T extends { date: string }>(daily: T[], prevDaily: { date: string }[], from: string | undefined, prevFrom: string): T[] {
  if (!from) return daily;
  const dayMs = 86400000;
  const base = Date.parse(from + 'T00:00:00Z');
  const pBase = Date.parse(prevFrom + 'T00:00:00Z');
  const pm = new Map(prevDaily.map((d) => [d.date, d as Record<string, any>]));
  return daily.map((d) => {
    const off = Math.round((Date.parse(d.date + 'T00:00:00Z') - base) / dayMs);
    const pd = pm.get(new Date(pBase + off * dayMs).toISOString().slice(0, 10));
    if (!pd) return d;
    const extra: Record<string, number> = {};
    for (const [k, v] of Object.entries(pd)) if (k !== 'date' && typeof v === 'number') extra[`prev::${k}`] = v;
    return { ...d, ...extra };
  });
}
