import { headers } from 'next/headers';
import { Outfit, JetBrains_Mono } from 'next/font/google';
import { getMarket, isSupportedLocale } from '../config/markets.js';
import { ORG_JSON_LD } from '../utils/seo.js';
import '../styles/design-system.css';

const outfit = Outfit({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  display: 'optional',
  adjustFontFallback: true,
  variable: '--font-outfit',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  display: 'optional',
  adjustFontFallback: true,
  variable: '--font-jetbrains-mono',
});

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0a0a0a' },
  ],
};

export const metadata = {
  metadataBase: new URL('https://bestclothingdeals.com'),
  icons: {
    icon: '/favicon.svg',
    apple: '/logo-512.png',
  },
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('bcd-theme-v1');var theme=t==='dark'?'dark':'light';document.documentElement.dataset.theme=theme;var tc=document.querySelector('meta[name="theme-color"]');if(tc)tc.setAttribute('content',theme==='dark'?'#0a0a0a':'#ffffff');}catch(e){document.documentElement.dataset.theme='light';}})();`;

export default async function RootLayout({ children }) {
  const hdrs = await headers();
  const rawLoc = hdrs.get('x-bcd-locale') || 'en-ca';
  const locale = isSupportedLocale(rawLoc) ? rawLoc : 'en-ca';
  const market = getMarket(locale);

  return (
    <html
      lang={market.hreflang}
      data-theme="light"
      suppressHydrationWarning
      className={`${outfit.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <meta name="theme-color" content="#ffffff" />
        <script
          id="bcd-org-ld"
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(ORG_JSON_LD) }}
        />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
