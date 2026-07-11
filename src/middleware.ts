import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { verifyJWT } from './lib/jwt';

export async function middleware(req: NextRequest) {
  const token = req.cookies.get('token')?.value;
  const { pathname } = req.nextUrl;

  // Verify JWT (jose works perfectly in Next.js Edge Middleware)
  const user = token ? await verifyJWT(token) : null;

  const isApiRoute = pathname.startsWith('/api/');
  const isAuthApiRoute = pathname.startsWith('/api/auth/');
  const isAuthPageRoute = pathname === '/login';

  // Paths requiring auth (everything except public static files and public auth endpoints)
  const requiresAuth =
    pathname.startsWith('/board') ||
    pathname.startsWith('/dashboard') ||
    pathname === '/' ||
    (isApiRoute && !isAuthApiRoute);

  // 1. If route requires auth and user is NOT logged in:
  if (requiresAuth && !user) {
    if (isApiRoute) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
    // Redirect HTML pages to login
    const loginUrl = new URL('/login', req.url);
    return NextResponse.redirect(loginUrl);
  }

  // 2. If user IS logged in and tries to access /login:
  if (user && isAuthPageRoute) {
    const boardUrl = new URL('/board', req.url);
    return NextResponse.redirect(boardUrl);
  }

  // 3. Handle root path "/" redirect
  if (pathname === '/') {
    if (user) {
      return NextResponse.redirect(new URL('/board', req.url));
    } else {
      return NextResponse.redirect(new URL('/login', req.url));
    }
  }

  return NextResponse.next();
}

// Next.js Middleware matcher configuration
export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
