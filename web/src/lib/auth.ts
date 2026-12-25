import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';

// The two people. Both have full access — the role only identifies *who* is
// logged in (used to attribute what each person adds and rates). Passwords: lib/passwords.ts.
export type Role = 'publisher' | 'consumer';

const COOKIE_NAME = 'foryou-session';
const NINETY_DAYS = 90 * 24 * 60 * 60;

function getSecret() {
  return new TextEncoder().encode(process.env.JWT_SECRET!);
}

export async function createSessionToken(role: Role): Promise<string> {
  return new SignJWT({ role })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${NINETY_DAYS}s`)
    .sign(getSecret());
}

export async function verifySessionToken(
  token: string
): Promise<{ role: Role } | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    if (payload.role === 'publisher' || payload.role === 'consumer') {
      return { role: payload.role };
    }
    return null;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<{ role: Role } | null> {
  const cookieStore = await cookies();
  const cookie = cookieStore.get(COOKIE_NAME);
  if (!cookie?.value) return null;
  return verifySessionToken(cookie.value);
}

// Reads the session from the cookie. Used in API route handlers to attribute
// ratings, reactions and comments to the person who is logged in.
export async function getRoleFromRequest(
  request: NextRequest
): Promise<Role | null> {
  const cookie = request.cookies.get(COOKIE_NAME)?.value;
  const session = await verifySessionToken(cookie || '');
  return session?.role ?? null;
}

export function sessionCookieOptions(token: string) {
  return {
    name: COOKIE_NAME,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    maxAge: NINETY_DAYS,
    path: '/',
  };
}
