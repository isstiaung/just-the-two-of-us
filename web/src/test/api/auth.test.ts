import { describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import { POST as login } from '@/app/api/auth/route';
import { GET as me } from '@/app/api/me/route';
import { request, json } from '@/test/helpers';

describe('POST /api/auth', () => {
  it('maps each password to its person and sets the session cookie', async () => {
    const res = await login(await request('/api/auth', { body: { password: 'rohan-pass' } }));
    expect(res.status).toBe(200);
    expect(await json(res)).toEqual({ role: 'publisher' });
    expect(res.cookies.get('foryou-session')?.value).toBeTruthy();

    const res2 = await login(await request('/api/auth', { body: { password: 'ananya-pass' } }));
    expect(await json(res2)).toEqual({ role: 'consumer' });
  });

  it('rejects a wrong or missing password', async () => {
    expect((await login(await request('/api/auth', { body: { password: 'nope' } }))).status).toBe(401);
    expect((await login(await request('/api/auth', { body: {} }))).status).toBe(400);
  });
});

describe('GET /api/me', () => {
  it('returns the viewer from the cookie, or 401', async () => {
    const res = await me(await request('/api/me', { as: 'consumer' }));
    expect(await json(res)).toEqual({
      role: 'consumer',
      lists: [],
      news: { noticing: 0, jukebox: 0, dates: 0, lists: [] },
    });
    expect((await me(await request('/api/me'))).status).toBe(401);
  });
});

describe('sign-in lockout', () => {
  // Cloudflare puts the visitor's address in CF-Connecting-IP. `forwarded`
  // plays a caller who also sends a made-up X-Forwarded-For.
  const attempt = (password: string, ip: string, forwarded?: string) =>
    login(
      new NextRequest('http://localhost/api/auth', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'cf-connecting-ip': ip,
          ...(forwarded ? { 'x-forwarded-for': forwarded } : {}),
        },
        body: JSON.stringify({ password }),
      })
    );

  it('locks an address out after 10 wrong passwords, even for the right one', async () => {
    for (let i = 0; i < 10; i++) expect((await attempt('nope', '1.1.1.1')).status).toBe(401);
    expect((await attempt('rohan-pass', '1.1.1.1')).status).toBe(429);
    // Someone else is unaffected.
    expect((await attempt('ananya-pass', '2.2.2.2')).status).toBe(200);
  });

  it('forgets earlier mistakes once you sign in', async () => {
    for (let i = 0; i < 9; i++) await attempt('nope', '3.3.3.3');
    expect((await attempt('rohan-pass', '3.3.3.3')).status).toBe(200);
    for (let i = 0; i < 9; i++) expect((await attempt('nope', '3.3.3.3')).status).toBe(401);
    expect((await attempt('rohan-pass', '3.3.3.3')).status).toBe(200);
  });

  it('is not fooled by a made-up forwarded address', async () => {
    for (let i = 0; i < 10; i++) {
      // A new fake address in X-Forwarded-For every time.
      expect((await attempt('nope', '6.6.6.6', `203.0.113.${i}`)).status).toBe(401);
    }
    expect((await attempt('rohan-pass', '6.6.6.6', '203.0.113.99')).status).toBe(429);
  });

  it('stops guessing from many addresses with the app-wide cap', async () => {
    for (let i = 0; i < 100; i++) await attempt('nope', `9.9.${Math.floor(i / 5)}.${i % 5}`);
    expect((await attempt('rohan-pass', '4.4.4.4')).status).toBe(429);
  });
});

describe('lockout window', () => {
  it('ends 15 minutes after the first failure', async () => {
    const { isLockedOut, recordFailure, WINDOW_MS } = await import('@/lib/loginLimit');
    const t0 = new Date('2026-12-23T10:00:00Z');
    for (let i = 0; i < 10; i++) await recordFailure('5.5.5.5', t0);
    expect(await isLockedOut('5.5.5.5', new Date(t0.getTime() + WINDOW_MS - 1000))).toBe(true);
    const later = new Date(t0.getTime() + WINDOW_MS + 1000);
    expect(await isLockedOut('5.5.5.5', later)).toBe(false);
    // A failure after the window starts a fresh count at 1.
    await recordFailure('5.5.5.5', later);
    expect(await isLockedOut('5.5.5.5', later)).toBe(false);
  });
});

describe('clientAddress', () => {
  it('takes the address Cloudflare reports, never one the caller wrote', async () => {
    const { clientAddress } = await import('@/lib/loginLimit');
    expect(clientAddress(new Headers({ 'cf-connecting-ip': '1.2.3.4' }))).toBe('1.2.3.4');
    expect(clientAddress(new Headers({ 'cf-connecting-ip': '1.2.3.4', 'x-forwarded-for': '9.9.9.9, 8.8.8.8' }))).toBe('1.2.3.4');
    // No Cloudflare in front (local dev): one shared bucket, whatever the caller claims.
    expect(clientAddress(new Headers({ 'x-forwarded-for': '9.9.9.9' }))).toBe('unknown');
    expect(clientAddress(new Headers())).toBe('unknown');
  });
});
