import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@/styles/tokens.css';
import '@/styles/fonts.css';
import '@/styles/base.css';
import { MapBoundary } from '@/ui/MapBoundary';
import { PasskeyOfferOnArrival } from './_shell/PasskeyOfferOnArrival';

export const metadata: Metadata = {
  title: { default: 'Gaff', template: '%s · Gaff' },
  description: 'Lettings, from first enquiry to signed tenancy.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // UX-NV-4: lets the tab bar's safe-area padding take effect on phones with a home indicator.
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IE">
      <head>
        <link
          rel="preload"
          href="/fonts/dm-sans-latin-opsz-normal.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body>
        {/* BA-5, M119: Google's script stays on the map's pages (src/lib/map-pages.ts). */}
        <MapBoundary />
        {children}
        {/* UX-SI-4: the passkey offer, over the page a person lands on after signing in. */}
        <PasskeyOfferOnArrival />
      </body>
    </html>
  );
}
