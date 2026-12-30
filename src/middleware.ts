import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { sanitizeNextPath } from '@/lib/auth/constants';

const LEGACY_REDIRECTS: Record<string, string> = {
  '/landing': '/',
  '/dashboard': '/app',
  '/invoices': '/app/invoices',
  '/reconcile': '/app/reconcile',
  '/settings': '/app/settings',
};

function isStrictAuthPath(pathname: string): boolean {
  return (
    pathname === '/app/checkout' ||
    pathname.startsWith('/app/checkout/') ||
    pathname === '/app/support' ||
    pathname.startsWith('/app/support/') ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/')
  );
}

function isGuestOnlyAuthPath(pathname: string): boolean {
  return pathname === '/sign-in' || pathname === '/sign-up';
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // 1. Redirect 308 cho toàn bộ đường dẫn cũ (giữ nguyên query string)
  const legacyTarget = LEGACY_REDIRECTS[pathname];
  if (legacyTarget) {
    const targetUrl = request.nextUrl.clone();
    targetUrl.pathname = legacyTarget;
    return NextResponse.redirect(targetUrl, 308);
  }

  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Nếu chưa cấu hình biến môi trường Supabase ở local dev, chỉ cho đi qua các route công khai
  if (!supabaseUrl || !supabaseKey) {
    if (isStrictAuthPath(pathname)) {
      const signInUrl = request.nextUrl.clone();
      signInUrl.pathname = '/sign-in';
      signInUrl.search = `?next=${encodeURIComponent(pathname + search)}`;
      return NextResponse.redirect(signInUrl);
    }
    return supabaseResponse;
  }

  // 2. Làm mới cookie phiên và xác thực JWT bằng getClaims() (KHÔNG tin getSession())
  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
        if (headers) {
          Object.entries(headers).forEach(([key, value]) =>
            supabaseResponse.headers.set(key, value)
          );
        }
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const isAuthenticated = Boolean(claims?.sub);

  // 3. Route bắt buộc đăng nhập (/app/checkout*, /app/support*, /admin*)
  if (!isAuthenticated && isStrictAuthPath(pathname)) {
    const signInUrl = request.nextUrl.clone();
    signInUrl.pathname = '/sign-in';
    signInUrl.search = `?next=${encodeURIComponent(pathname + search)}`;
    const redirectRes = NextResponse.redirect(signInUrl);
    supabaseResponse.cookies.getAll().forEach((c) => redirectRes.cookies.set(c));
    return redirectRes;
  }

  // 4. Đã đăng nhập thì chuyển thẳng vào ứng dụng khi vào /sign-in hoặc /sign-up
  if (isAuthenticated && isGuestOnlyAuthPath(pathname)) {
    const nextParam = sanitizeNextPath(request.nextUrl.searchParams.get('next'), '/app');
    const appUrl = new URL(nextParam, request.url);
    const redirectRes = NextResponse.redirect(appUrl);
    supabaseResponse.cookies.getAll().forEach((c) => redirectRes.cookies.set(c));
    return redirectRes;
  }

  // 5. Dọn cookie Supabase rác từ project khác trên cùng localhost hoặc -code-verifier cũ (tránh lỗi HTTP 431)
  const currentRefMatch = supabaseUrl.match(/^https?:\/\/([a-z0-9-]+)\.supabase\.co/i);
  const currentSbPrefix = currentRefMatch
    ? `sb-${currentRefMatch[1].toLowerCase()}-`
    : null;
  if (currentSbPrefix) {
    for (const c of request.cookies.getAll()) {
      if (
        c.name.startsWith('sb-') &&
        (!c.name.startsWith(currentSbPrefix) || c.name.includes('-code-verifier'))
      ) {
        supabaseResponse.cookies.set(c.name, '', { path: '/', maxAge: 0 });
      }
    }
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|api/payos/webhook|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp4|mjs|ico)$).*)',
  ],
};
