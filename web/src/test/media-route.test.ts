import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET } from '@/app/api/media/[key]/route';
import { request, params } from '@/test/helpers';

// The bucket, reduced to what the route needs from it.
const getMedia = vi.fn();
vi.mock('@/lib/r2', () => ({ getMedia: (...args: unknown[]) => getMedia(...args), putMedia: vi.fn() }));

const stream = (text: string) => new Response(text).body;
const get = async (key: string, headers?: Record<string, string>) => {
  const req = await request(`/api/media/${encodeURIComponent(key)}`, { as: 'publisher' });
  for (const [k, v] of Object.entries(headers ?? {})) req.headers.set(k, v);
  return GET(req, params({ key: encodeURIComponent(key) }));
};

beforeEach(() => getMedia.mockReset());

describe('GET /api/media/:key', () => {
  it('refuses keys the app never writes, without touching the bucket', async () => {
    for (const key of ['../secret', 'other/photo-1.jpg', 'noticing/photo-1', 'noticing/../x.jpg', 'noticing/photo-1.jpg/../../y.jpg']) {
      expect((await get(key)).status, key).toBe(404);
    }
    expect(getMedia).not.toHaveBeenCalled();
  });

  it('serves a stored file with its type, and tells the browser to keep it', async () => {
    getMedia.mockResolvedValueOnce({ body: stream('hello'), size: 5, etag: '"abc"', contentType: 'image/jpeg' });
    const res = await get('noticing/photo-1.jpg');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('hello');
    expect(res.headers.get('content-type')).toBe('image/jpeg');
    expect(res.headers.get('content-length')).toBe('5');
    expect(res.headers.get('etag')).toBe('"abc"');
    expect(res.headers.get('cache-control')).toBe('private, max-age=31536000, immutable');
    expect(res.headers.get('accept-ranges')).toBe('bytes');
  });

  it('never lets an upload run as a page of its own', async () => {
    getMedia.mockResolvedValueOnce({ body: stream('<svg onload=alert(1)>'), size: 21, etag: '"s"', contentType: 'image/svg+xml' });
    const res = await get('noticing/photo-2.svg');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('content-security-policy')).toBe("default-src 'none'; sandbox");
  });

  it('answers a Range request with just that part (audio seeking)', async () => {
    getMedia.mockResolvedValueOnce({ body: stream('ell'), size: 5, range: { offset: 1, length: 3 }, etag: '"abc"', contentType: 'audio/mp4' });
    const res = await get('noticing/voice-1.m4a', { range: 'bytes=1-3' });
    expect(res.status).toBe(206);
    expect(res.headers.get('content-range')).toBe('bytes 1-3/5');
    expect(res.headers.get('content-length')).toBe('3');
    expect(await res.text()).toBe('ell');
    // The Range header reached the bucket.
    expect((getMedia.mock.calls[0][1] as Headers).get('range')).toBe('bytes=1-3');
  });

  it('says "not modified" when the browser already has it', async () => {
    getMedia.mockResolvedValueOnce({ body: null, size: 5, etag: '"abc"', contentType: 'image/jpeg' });
    const res = await get('noticing/photo-1.jpg', { 'if-none-match': '"abc"' });
    expect(res.status).toBe(304);
    expect(res.headers.get('etag')).toBe('"abc"');
  });

  it('answers 404 for a file that is not in the bucket, 416 for a range it cannot serve', async () => {
    getMedia.mockResolvedValueOnce(null);
    expect((await get('noticing/photo-9.jpg')).status).toBe(404);
    getMedia.mockRejectedValueOnce(new Error('range not satisfiable'));
    expect((await get('noticing/voice-1.m4a', { range: 'bytes=999-' })).status).toBe(416);
  });
});

describe('media keys from before the batch', () => {
  it('still serves keys that kept an uppercase camera-roll extension or the old file- prefix', async () => {
    const { isAppMediaKey } = await import('@/lib/mediaKeys');
    expect(isAppMediaKey('noticing/photo-0b3c-4d5e.JPG')).toBe(true);
    expect(isAppMediaKey('noticing/voice-0b3c.M4A')).toBe(true);
    expect(isAppMediaKey('noticing/file-0b3c.bin')).toBe(true);
    expect(isAppMediaKey('noticing/voice-1.webm', { kind: 'voice' })).toBe(true);
    expect(isAppMediaKey('noticing/voice-1.webm', { kind: 'photo' })).toBe(false);
    expect(isAppMediaKey('elsewhere/voice-1.webm')).toBe(false);
    expect(isAppMediaKey('noticing/photo-1.jpg?x=1')).toBe(false);
  });
});
