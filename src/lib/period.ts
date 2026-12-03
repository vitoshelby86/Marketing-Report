/** Kỳ so sánh cho một khoảng ngày: kỳ liền trước cùng số ngày, hoặc cùng kỳ năm trước. Trả null khi đang xem toàn bộ dữ liệu. */
export function comparePeriod(from?: string, to?: string, cmp?: string): { from: string; to: string } | null {
  if (!from || !to || from <= '2000-01-02' || to >= '2099-01-01') return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return null;
  const d = (iso: string) => new Date(iso + 'T00:00:00Z');
  const iso = (x: Date) => x.toISOString().slice(0, 10);
  if (cmp === 'yoy') {
    const a = d(from), b = d(to);
    a.setUTCFullYear(a.getUTCFullYear() - 1);
    b.setUTCFullYear(b.getUTCFullYear() - 1);
    return { from: iso(a), to: iso(b) };
  }
  const days = Math.round((d(to).getTime() - d(from).getTime()) / 86400000) + 1;
  const end = d(from);
  end.setUTCDate(end.getUTCDate() - 1);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return { from: iso(start), to: iso(end) };
}
