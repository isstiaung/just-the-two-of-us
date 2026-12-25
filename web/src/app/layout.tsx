import type { Metadata, Viewport } from 'next';
import { Crimson_Text, DM_Sans } from 'next/font/google';
import './globals.css';
import { APP_NAME, APP_SHORT_NAME } from '@/lib/appName';

const crimsonText = Crimson_Text({
  subsets: ['latin'],
  weight: ['400', '600', '700'],
  variable: '--font-serif',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

export const metadata: Metadata = {
  title: APP_NAME,
  description: 'Good things come to those who wait',
  applicationName: APP_NAME,
  // iOS reads these for "Add to Home Screen"; Android uses the manifest.
  appleWebApp: {
    capable: true,
    title: APP_SHORT_NAME,
    statusBarStyle: 'default',
  },
  icons: {
    icon: '/icon.svg',
    apple: '/icons/apple-touch-icon.png',
  },
  formatDetection: { telephone: false },
  // Private: keep every page, the sign-in page included, out of search engines.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: '#FFF8F0',
  width: 'device-width',
  initialScale: 1,
  // Lets the cream background run under the iPhone notch / home indicator when
  // opened from the home screen.
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${crimsonText.variable} ${dmSans.variable}`}>
      <body className="font-sans">{children}</body>
    </html>
  );
}
