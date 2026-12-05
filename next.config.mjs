/** @type {import('next').NextConfig} */
const OLD_PAGES = ['khach-hang', 'san-pham', 'tang-truong', 'tinh-thanh', 'theo-camp', 'theo-hinh-thuc', 'theo-ma-media', 'theo-ma-san-pham', 'theo-media', 'theo-nguon', 'theo-page', 'theo-quang-cao', 'theo-tai-khoan'];

export default {
  poweredByHeader: false,
  // Các trang phân tích bản cũ đã gỡ: chuyển link cũ về trang mới tương ứng
  async redirects() {
    return [
      { source: '/ban-hang', destination: '/don-hang', permanent: false },
      { source: '/shopee/live-video', destination: '/organic', permanent: false },
      ...['tong-quan', 'don-hang', 'tai-chinh'].map((p) => ({ source: `/shopee/${p}`, destination: '/shopee/quang-cao', permanent: false })),
      ...OLD_PAGES.map((p) => ({ source: `/${p}`, destination: '/tong-quan', permanent: false })),
    ];
  },
};
