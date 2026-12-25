import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { asset, DEFAULT_THEME, OS_NAME } from '@/config/brand';
import { LIVE } from '@/config/live';
import '@/theme/fonts.css';
import '@/theme/tokens.css';
import '@/theme/effects.css';
import './globals.css';
import { Providers } from './providers';

const TITLE = LIVE ? OS_NAME : `${OS_NAME} (Alpha)`;
const DESCRIPTION = LIVE
  ? 'Was VaultLog auf diesem Minecraft-Server aufzeichnet.'
  : 'Klickbarer Prototyp eines Retro-Ermittlungs-Betriebssystems. Alle Daten sind erfunden.';
/** (Opus 5.5) Stage 10, B6: preview picture for link previews, 1200 × 630, in public/. */
const OG_IMAGE = asset('/og-image.png');
/**
 * (Opus 5.5) Full address of the published page (docs/DEPLOY.md). Link previews need an
 * absolute picture address; without it the tags below keep a relative path.
 */
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? '';
// Resolved like a link: works with the bare host (https://name.github.io) and with the folder.
const OG_IMAGE_URL = SITE_URL ? new URL(OG_IMAGE, SITE_URL).toString() : OG_IMAGE;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  // Alpha: not listed by search engines (docs/DEPLOY.md says how to change it).
  robots: { index: false, follow: false },
  // All icons are listed here with the base path: Next drops the link of src/app/icon.svg once
  // `icons` is set, and a favicon.ico in src/app is not linked below a base path.
  icons: {
    icon: [
      { url: asset('/favicon.ico'), sizes: '16x16 32x32 48x48' },
      { url: asset('/icon.svg'), type: 'image/svg+xml' },
    ],
    apple: asset('/apple-touch-icon.png'),
  },
  ...(SITE_URL && !LIVE
    ? {
        metadataBase: new URL(SITE_URL),
        openGraph: {
          type: 'website',
          title: TITLE,
          description: DESCRIPTION,
          images: [{ url: OG_IMAGE_URL, width: 1200, height: 630 }],
        },
        twitter: {
          card: 'summary_large_image',
          title: TITLE,
          description: DESCRIPTION,
          images: [OG_IMAGE_URL],
        },
      }
    : {}),
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

// Applies the stored theme before the first paint so there is no flash of the
// default theme. Only the theme name is read, wrapped in try/catch (PLAN 6).
const themeBootstrap = `(function(){try{var q=new URLSearchParams(location.search).get('theme');var s=localStorage.getItem('vaultos.theme');var t=q||s;if(t==='realistic'||t==='watercolor'||t==='pixel'){document.documentElement.setAttribute('data-theme',t);}}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="de" data-theme={DEFAULT_THEME} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
        {SITE_URL || LIVE ? null : (
          <>
            {/* Without NEXT_PUBLIC_SITE_URL the metadata API would fill in a fallback origin. */}
            <meta property="og:type" content="website" />
            <meta property="og:title" content={TITLE} />
            <meta property="og:description" content={DESCRIPTION} />
            <meta property="og:image" content={OG_IMAGE} />
            <meta property="og:image:width" content="1200" />
            <meta property="og:image:height" content="630" />
            <meta name="twitter:card" content="summary_large_image" />
            <meta name="twitter:title" content={TITLE} />
            <meta name="twitter:description" content={DESCRIPTION} />
            <meta name="twitter:image" content={OG_IMAGE} />
          </>
        )}
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
