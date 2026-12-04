import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Be_Vietnam_Pro } from 'next/font/google';
import { Shell } from '@/components/Shell';
import { AuthProvider } from '@/lib/authClient';
import { ReportProvider } from '@/lib/context';
import './globals.css';

const font = Be_Vietnam_Pro({ subsets: ['vietnamese', 'latin'], weight: ['400', '500', '600', '700'] });

export const metadata: Metadata = {
  title: 'Báo cáo Marketing · Trà Dược Việt Nam',
  description: 'Dashboard báo cáo quảng cáo Facebook, TikTok, YouTube & bán hàng kết nối Google Sheets',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body className={font.className} data-platform="facebook">
        <Suspense fallback={null}>
          <AuthProvider>
            <ReportProvider>
              <Shell>{children}</Shell>
            </ReportProvider>
          </AuthProvider>
        </Suspense>
      </body>
    </html>
  );
}
