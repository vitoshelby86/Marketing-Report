import { deltaPct, pct } from './format';

export type MnMetric = { label: string; value: number; prev?: number | null; fmt: any };

/** Nhận định tự động từ số liệu: chỉ số tăng, giảm nhiều nhất so với kỳ trước (từ 5% trở lên). */
export function autoInsights(metrics: MnMetric[], fmt: (v: number, f: any) => string): string[] {
  const out: string[] = [];
  const moves = metrics
    .filter((m) => m.prev != null && m.prev !== 0 && m.value !== m.prev)
    .map((m) => ({ m, d: deltaPct(m.value, m.prev as number) as number }))
    .filter((x) => x.d != null && Math.abs(x.d) >= 5);
  const up = [...moves].sort((a, b) => b.d - a.d)[0];
  const down = [...moves].sort((a, b) => a.d - b.d)[0];
  if (up && up.d > 0) out.push(`${up.m.label} tăng nhiều nhất so với kỳ trước: ${fmt(up.m.prev as number, up.m.fmt)} → ${fmt(up.m.value, up.m.fmt)} (${pct(up.d)}).`);
  if (down && down.d < 0) out.push(`${down.m.label} giảm nhiều nhất: ${fmt(down.m.prev as number, down.m.fmt)} → ${fmt(down.m.value, down.m.fmt)} (${pct(Math.abs(down.d))}).`);
  return out;
}
