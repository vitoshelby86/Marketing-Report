/** Vai trò và quyền xem. Dùng được cả ở server, middleware và trình duyệt. */

export type Role = 'ceo' | 'truong_phong';
export type ChannelKey = 'facebook' | 'youtube' | 'tiktok' | 'shopee';

export const ROLES: { id: Role; label: string; desc: string }[] = [
  { id: 'ceo', label: 'CEO', desc: 'Xem mọi trang, quản lý tài khoản, cài đặt chỉ số cho mọi vai trò.' },
  { id: 'truong_phong', label: 'Trưởng phòng', desc: 'Chỉ xem các kênh được giao (Organic, Paid Media, Bán hàng của kênh đó). Không xem Tổng quan toàn công ty. Chỉ ẩn hoặc sắp xếp lại chỉ số cho riêng mình.' },
];
export const roleLabel = (r?: string) => ROLES.find((x) => x.id === r)?.label || r || '';

export const ALL_CHANNELS: { id: ChannelKey; label: string }[] = [
  { id: 'facebook', label: 'Facebook' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'tiktok', label: 'TikTok' },
  { id: 'shopee', label: 'Shopee' },
];

/** Thông tin phiên đăng nhập (ký trong cookie). */
export interface SessionUser { u: string; n: string; r: Role; c: ChannelKey[]; v: number }

export const isCeo = (s?: SessionUser | null) => !s || s.r === 'ceo';

/** Trang chủ theo vai trò. */
export const homeFor = (s?: SessionUser | null) => (isCeo(s) ? '/tong-quan' : '/organic');

// Trang chỉ CEO xem: tổng quan toàn công ty, Poscake (link trang cũ đã chuyển về Tổng quan)
const CEO_ONLY = ['/tong-quan', '/poscake'];

/** Trang thuộc kênh nào (theo đường dẫn); null là trang chung. */
export function channelOfPath(path: string): ChannelKey | null {
  if (path.startsWith('/facebook')) return 'facebook';
  if (path.startsWith('/youtube')) return 'youtube';
  if (path.startsWith('/tiktok') || path.startsWith('/video-organic')) return 'tiktok';
  if (path.startsWith('/shopee')) return 'shopee';
  return null;
}

export function canSeePath(s: SessionUser | null | undefined, path: string): boolean {
  if (isCeo(s)) return true;
  if (path === '/' || CEO_ONLY.some((p) => path === p || path.startsWith(p.endsWith('-') ? p : p + '/'))) return false;
  const ch = channelOfPath(path);
  return !ch || s!.c.includes(ch);
}

/** Kênh của một nguồn dữ liệu theo tiền tố khoá (fb_, yt_, tt_, sp_). */
export function channelOfSource(src: string): ChannelKey | null {
  const p = src.slice(0, 3);
  return p === 'fb_' ? 'facebook' : p === 'yt_' ? 'youtube' : p === 'tt_' ? 'tiktok' : p === 'sp_' ? 'shopee' : null;
}

/** Các kênh người dùng được xem; CEO (hoặc khi chưa bật đăng nhập) xem tất cả. */
export const allowedChannels = (s?: SessionUser | null): ChannelKey[] => (isCeo(s) ? ALL_CHANNELS.map((c) => c.id) : s!.c);
