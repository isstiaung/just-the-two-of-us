import { describe, it, expect } from 'vitest';
import { proxy } from '@/proxy';
import { request } from '@/test/helpers';

describe('proxy', () => {
  it('protects API routes even when the path looks like a file', async () => {
    const res = await proxy(await request('/api/media/noticing%2Fphoto-1.jpg'));
    expect(res.status).toBe(401);
    const ok = await proxy(await request('/api/media/noticing%2Fphoto-1.jpg', { as: 'publisher' }));
    expect(ok.status).toBe(200);
  });

  it('lets static assets and the login flow through, and sends a signed-in visitor on / to Home', async () => {
    for (const path of ['/icons/icon-192.png', '/manifest.webmanifest', '/icon.svg', '/', '/api/auth']) {
      expect((await proxy(await request(path))).status, path).toBe(200);
    }
    const home = await proxy(await request('/', { as: 'consumer' }));
    expect(home.status).toBe(307);
    expect(home.headers.get('location')).toBe('http://localhost/home');
    const page = await proxy(await request('/lists'));
    expect(page.status).toBe(307);
    expect(page.headers.get('location')).toBe('http://localhost/');
  });

  it('sends www.<address> to the plain address, keeping the path', async () => {
    const { NextRequest } = await import('next/server');
    const res = await proxy(new NextRequest('https://www.example.test/lists?sort=top'));
    expect(res.status).toBe(308);
    expect(res.headers.get('location')).toBe('https://example.test/lists?sort=top');
    // Before any sign-in check: an API call on www is redirected too, not refused.
    const api = await proxy(new NextRequest('https://www.example.test/api/me'));
    expect(api.status).toBe(308);
    // The plain address is left alone.
    expect((await proxy(new NextRequest('https://example.test/'))).status).toBe(200);
  });

  it('asks search engines to stay away on every answer', async () => {
    const { NextRequest } = await import('next/server');
    const answers = [
      await proxy(await request('/')),
      await proxy(await request('/icons/icon-192.png')),
      await proxy(await request('/lists')),
      await proxy(await request('/api/me')),
      await proxy(await request('/home', { as: 'publisher' })),
      await proxy(new NextRequest('https://www.example.test/')),
    ];
    for (const res of answers) {
      expect(res.headers.get('x-robots-tag'), String(res.status)).toBe('noindex, nofollow');
    }
  });
});
