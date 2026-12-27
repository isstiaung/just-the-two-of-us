import type { Metadata, Viewport } from 'next';
import { Crimson_Text, DM_Sans } from 'next/font/google';
import './globals.css';
import { APP_NAME, APP_SHORT_NAME, APP_TAGLINE } from '@/lib/appName';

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
  description: APP_TAGLINE,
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
  // The colour of the browser's own bars: the page background, light or dark
  // (--c-cream-100 in globals.css).
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FFF8F0' },
    { media: '(prefers-color-scheme: dark)', color: '#1B1714' },
  ],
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
