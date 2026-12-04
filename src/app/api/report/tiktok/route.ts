import { NextRequest, NextResponse } from 'next/server';
import { buildTikTokFinance, buildTikTokGmv, buildTikTokLive, buildTikTokOrders } from '@/lib/tiktok';
import { comparePeriod } from '@/lib/period';

export const dynamic = 'force-dynamic';

const BUILDERS = {
  gmv: buildTikTokGmv,
  live: buildTikTokLive,
  orders: buildTikTokOrders,
  finance: buildTikTokFinance,
} as const;

type M = { label: string; value: number };

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const view = (p.get('view') || 'orders') as keyof typeof BUILDERS;
  const build = BUILDERS[view] as (q: { sheetId: string | null; from: string; to: string; refresh: boolean }) => Promise<any>;
  if (!build) return NextResponse.json({ error: 'view không hợp lệ' }, { status: 400 });
  const from = p.get('from') || '';
  const to = p.get('to') || '';
  const sheetId = p.get('sheetId');
  const data = await build({ sheetId, from, to, refresh: p.get('refresh') === '1' });
  const pr = comparePeriod(from, to, p.get('cmp') || 'prev');
  if (!pr || data?.error || !Array.isArray(data?.kpis)) return NextResponse.json({ ...data, prevRange: null });

  // Kỳ trước: lấy cùng chỉ số theo tên. Chỉ số bị ẩn vì bằng 0 ở kỳ trước tính là 0; kỳ trước không có dòng nào thì để trống.
  const prev = await build({ sheetId, from: pr.from, to: pr.to, refresh: false });
  const prevHasRows = !prev?.error && (prev?.rows ?? 0) > 0;
  const pm = new Map<string, number>();
  for (const m of [...(prev?.kpis || []), ...((prev?.groups || []) as { items: M[] }[]).flatMap((g) => g.items)] as M[]) pm.set(m.label, m.value);
  const withPrev = (m: M) => ({ ...m, prev: pm.has(m.label) ? pm.get(m.label)! : prevHasRows ? 0 : null });
  return NextResponse.json({
    ...data,
    kpis: (data.kpis as M[]).map(withPrev),
    groups: ((data.groups || []) as { title: string; items: M[] }[]).map((g) => ({ ...g, items: g.items.map(withPrev) })),
    prevRange: pr,
  });
}
