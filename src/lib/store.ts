/**
 * Kho dữ liệu Upstash Redis qua REST (nối từ Vercel Marketplace). Chỉ chạy ở server.
 * Chưa nối kho thì storeEnabled() = false và app chạy như trước, không cần đăng nhập.
 */
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';

export const storeEnabled = () => !!(URL_ && TOKEN);

export async function redis<T = any>(...args: (string | number)[]): Promise<T> {
  if (!storeEnabled()) throw new Error('Chưa nối kho dữ liệu (Upstash Redis).');
  const res = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args.map(String)),
    cache: 'no-store',
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.error) throw new Error(j.error || `Redis lỗi ${res.status}`);
  return j.result as T;
}

/** Đọc toàn bộ một hash, giá trị là JSON. */
export async function hGetAllJson<T>(key: string): Promise<Record<string, T>> {
  const flat = (await redis<string[] | null>('HGETALL', key)) || [];
  const out: Record<string, T> = {};
  for (let i = 0; i + 1 < flat.length; i += 2) {
    try {
      out[flat[i]] = JSON.parse(flat[i + 1]);
    } catch {
      /* bỏ qua giá trị hỏng */
    }
  }
  return out;
}

export async function hGetJson<T>(key: string, field: string): Promise<T | null> {
  const v = await redis<string | null>('HGET', key, field);
  if (!v) return null;
  try {
    return JSON.parse(v) as T;
  } catch {
    return null;
  }
}

export const hSetJson = (key: string, field: string, value: unknown) => redis('HSET', key, field, JSON.stringify(value));
export const hDel = (key: string, field: string) => redis('HDEL', key, field);
