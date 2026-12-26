import { headers } from 'next/headers';
import { Barlow_Condensed, Outfit, JetBrains_Mono } from 'next/font/google';
import { getMarket, isSupportedLocale } from '../config/markets.js';
import { ORG_JSON_LD } from '../utils/seo.js';
import '../styles/design-system.css';

const barlowCondensed = Barlow_Condensed({
  subsets: ['latin'],
  weight: ['700', '800'],
  style: ['normal', 'italic'],
  display: 'optional',
  adjustFontFallback: true,
  variable: '--font-barlow-condensed',
});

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
    { media: '(prefers-color-scheme: dark)', color: '#08090d' },
    { media: '(prefers-color-scheme: light)', color: '#f6f5f1' },
  ],
};

export const metadata = {
  metadataBase: new URL('https://bestclothingdeals.com'),
  icons: {
    icon: '/favicon.svg',
    apple: '/logo-512.png',
  },
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('bcd-theme-v1');var theme=t==='light'?'light':'dark';document.documentElement.dataset.theme=theme;var tc=document.querySelector('meta[name="theme-color"]');if(tc)tc.setAttribute('content',theme==='light'?'#f6f5f1':'#08090d');}catch(e){document.documentElement.dataset.theme='dark';}})();`;

export default async function RootLayout({ children }) {
  const hdrs = await headers();
  const rawLoc = hdrs.get('x-bcd-locale') || 'en-ca';
  const locale = isSupportedLocale(rawLoc) ? rawLoc : 'en-ca';
  const market = getMarket(locale);

  return (
    <html
      lang={market.hreflang}
      data-theme="dark"
      suppressHydrationWarning
      className={`${barlowCondensed.variable} ${outfit.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <meta name="theme-color" content="#08090d" />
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
