import { NextResponse } from 'next/server';

const SUPPORTED_LOCALE_RE = /^\/(en-ca|fr-ca|en-us|en-gb|pt-pt|it-it)(\/|$)/i;
const STATIC_ASSET_RE =
  /^\/(_next\/|api\/|favicon\.svg$|logo-512\.png$|robots\.txt$|sitemap\.xml$|images\/)/i;

export function middleware(request) {
  const { pathname, search } = request.nextUrl;

  if (pathname === '/' || STATIC_ASSET_RE.test(pathname)) {
    return NextResponse.next();
  }

  // Canonical 301 redirects for .html suffix, trailing slashes, and uppercase locales
  let nextPath = pathname;
  let changed = false;

  if (nextPath !== '/index.html' && nextPath.endsWith('.html')) {
    nextPath = nextPath.slice(0, -5) || '/';
    changed = true;
  }
  if (nextPath.length > 1 && nextPath.endsWith('/')) {
    nextPath = nextPath.replace(/\/+$/, '') || '/';
    changed = true;
  }
  const locMatch = SUPPORTED_LOCALE_RE.exec(nextPath);
  if (locMatch && locMatch[1] !== locMatch[1].toLowerCase()) {
    nextPath = `/${locMatch[1].toLowerCase()}${nextPath.slice(locMatch[1].length + 1)}`;
    changed = true;
  }

  if (changed) {
    return NextResponse.redirect(new URL(`${nextPath}${search}`, request.url), 301);
  }

  // Propagate resolved locale into SSR layout so <html lang="..."> matches immediately
  const resolvedLocale = locMatch ? locMatch[1].toLowerCase() : 'en-ca';
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-bcd-locale', resolvedLocale);
  requestHeaders.set('x-bcd-pathname', pathname);

  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

export const config = {
  matcher: ['/((?!_next/static|_next/image).*)'],
};
