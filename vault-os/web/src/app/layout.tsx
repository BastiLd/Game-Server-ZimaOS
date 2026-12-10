import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { DEFAULT_THEME, OS_NAME, SERVER_NAME } from '@/config/brand';
import '@/theme/fonts.css';
import '@/theme/tokens.css';
import '@/theme/effects.css';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: `${OS_NAME} – ${SERVER_NAME}`,
  description: 'Klickbarer Prototyp eines Retro-Ermittlungs-Betriebssystems. Alle Daten sind erfunden.',
  robots: { index: false, follow: false },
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
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
