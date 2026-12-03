export type PlatformId = 'facebook' | 'tiktok' | 'youtube';

export interface PlatformMeta {
  id: PlatformId;
  name: string;
  shortName: string;
  subtitle: string;
  logoChar: string;
  primaryColor: string;
  secondaryColor: string;
  pageLabel: string;
  pageEntity: string;
  pagePlural: string;
  dailyLineKey: 'roas' | 'roi' | 'cpv';
  dailyLineLabel: string;
  dailyLineDecimals: number;
}

export const PLATFORM_META: Record<PlatformId, PlatformMeta> = {
  facebook: {
    id: 'facebook',
    name: 'Facebook Ads',
    shortName: 'Facebook',
    subtitle: 'Meta Ads · ROAS & Mess',
    logoChar: 'f',
    primaryColor: '#1877F2',
    secondaryColor: '#93c5fd',
    pageLabel: 'Theo page',
    pageEntity: 'Page',
    pagePlural: 'page',
    dailyLineKey: 'roas',
    dailyLineLabel: 'ROAS',
    dailyLineDecimals: 2,
  },
  tiktok: {
    id: 'tiktok',
    name: 'TikTok Ads',
    shortName: 'TikTok',
    subtitle: 'TikTok Ads · ROI & Video',
    logoChar: '♪',
    primaryColor: '#fe2c55',
    secondaryColor: '#fda4af',
    pageLabel: 'Theo kênh TikTok',
    pageEntity: 'Kênh TikTok',
    pagePlural: 'kênh TikTok',
    dailyLineKey: 'roi',
    dailyLineLabel: 'ROI (%)',
    dailyLineDecimals: 1,
  },
  youtube: {
    id: 'youtube',
    name: 'YouTube Ads',
    shortName: 'YouTube',
    subtitle: 'Google Video · CPV & Views',
    logoChar: '▶',
    primaryColor: '#dc2626',
    secondaryColor: '#fca5a5',
    pageLabel: 'Theo kênh YouTube',
    pageEntity: 'Kênh YouTube',
    pagePlural: 'kênh YouTube',
    dailyLineKey: 'cpv',
    dailyLineLabel: 'CPV',
    dailyLineDecimals: 0,
  },
};

export function normalizePlatform(raw?: string | null): PlatformId {
  const v = String(raw || '').toLowerCase().trim();
  if (v === 'tiktok' || v === 'tt') return 'tiktok';
  if (v === 'youtube' || v === 'yt') return 'youtube';
  return 'facebook';
}

/** Kênh đang xem trên thanh chọn kênh: 'all' gộp cả 4 kênh. */
export type ChannelId = 'all' | 'facebook' | 'youtube' | 'tiktok' | 'shopee';
export const CHANNELS: { id: ChannelId; label: string; color: string }[] = [
  { id: 'all', label: 'Tất cả kênh', color: '#0e7a48' },
  { id: 'facebook', label: 'Facebook', color: '#1877F2' },
  { id: 'youtube', label: 'YouTube', color: '#dc2626' },
  { id: 'tiktok', label: 'TikTok', color: '#fe2c55' },
  { id: 'shopee', label: 'Shopee', color: '#ee4d2d' },
];
export function normalizeChannel(raw?: string | null): ChannelId {
  const v = String(raw || '').toLowerCase().trim();
  return (CHANNELS.find((c) => c.id === v)?.id || 'all') as ChannelId;
}
