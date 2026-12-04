import { NextResponse, type NextRequest } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { routing, type AppLocale } from '@/i18n/routing';

const intlMiddleware = createMiddleware(routing);

const ACCESS_TOKEN_COOKIE = 'ch_access_token';
const AUTH_PUBLIC_ROUTES = ['/login', '/accept-invite'];

function extractLocaleAndPath(pathname: string): {
  locale: AppLocale | null;
  subPath: string;
} {
  const segments = pathname.split('/').filter(Boolean);
  const first = segments[0];

  if (first && routing.locales.includes(first as AppLocale)) {
    const rest = `/${segments.slice(1).join('/')}`;
    return {
      locale: first as AppLocale,
      subPath: rest === '' ? '/' : rest,
    };
  }

  return { locale: null, subPath: pathname };
}

export default function middleware(request: NextRequest): NextResponse {
  const intlResponse = intlMiddleware(request);

  if (intlResponse.headers.has('location')) {
    return intlResponse;
  }

  const { locale, subPath } = extractLocaleAndPath(request.nextUrl.pathname);
  if (!locale) {
    return intlResponse;
  }

  const hasAccessToken = Boolean(request.cookies.get(ACCESS_TOKEN_COOKIE)?.value);
  const isAuthPage = AUTH_PUBLIC_ROUTES.some(
    (route) => subPath === route || subPath.startsWith(`${route}/`),
  );

  if (!hasAccessToken && !isAuthPage) {
    const loginUrl = new URL(`/${locale}/login`, request.url);
    const fullTarget = `${subPath}${request.nextUrl.search}`;
    if (fullTarget !== '/') {
      loginUrl.searchParams.set('next', fullTarget);
    }
    return NextResponse.redirect(loginUrl);
  }

  if (hasAccessToken && subPath === '/login') {
    const homeUrl = new URL(`/${locale}`, request.url);
    return NextResponse.redirect(homeUrl);
  }

  return intlResponse;
}

export const config = {
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'],
};
