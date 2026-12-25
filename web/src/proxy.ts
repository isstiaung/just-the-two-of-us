import { NextRequest, NextResponse } from 'next/server';
import { verifySessionToken } from './lib/auth';

const PUBLIC_PATHS = ['/', '/api/auth'];

// A private space for two: nothing here belongs in a search engine. Every
// answer the app gives says so, whatever it is (page, redirect, icon, 401).
export async function proxy(request: NextRequest) {
  const response = await route(request);
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return response;
}

async function route(request: NextRequest) {
  // One address only. If the app is also reachable as www.<address>, send
  // that to the plain one, keeping the path — otherwise each would hold its
  // own sign-in cookie and its own home-screen install.
  if (request.nextUrl.hostname.startsWith('www.')) {
    const plain = request.nextUrl.clone();
    plain.hostname = plain.hostname.slice('www.'.length);
    return NextResponse.redirect(plain, 308);
  }

  const { pathname } = request.nextUrl;

  // Public paths — no auth needed. Someone already signed in who lands on the
  // login page goes straight to Home.
  if (PUBLIC_PATHS.includes(pathname)) {
    if (pathname === '/') {
      const token = request.cookies.get('foryou-session')?.value;
      if (token && (await verifySessionToken(token))) {
        return NextResponse.redirect(new URL('/home', request.url));
      }
    }
    return NextResponse.next();
  }

  // Static assets (files with an extension outside /api) — skip. API routes
  // always need a session, even when the path carries a file name, such as
  // /api/media/noticing%2Fphoto-….jpg.
  if (pathname.startsWith('/_next') || (!pathname.startsWith('/api/') && pathname.includes('.'))) {
    return NextResponse.next();
  }

  const token = request.cookies.get('foryou-session')?.value;
  const session = await verifySessionToken(token || '');

  if (!session) {
    // API routes return 401
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    // Pages redirect to login
    return NextResponse.redirect(new URL('/', request.url));
  }

  // Both people have full access — any valid session can reach every page and
  // API route. Identity (session.role) only says who added or rated something.
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
