import { describe, it, expect, vi, beforeEach } from 'vitest';

// The bucket, as a Map. putMedia reads the whole stream, like R2 does.
const stored = new Map<string, { bytes: number; contentType: string; declared: number }>();
vi.mock('@/lib/r2', () => ({
  putMedia: vi.fn(async (key: string, body: ReadableStream, contentType: string, size: number) => {
    const bytes = (await new Response(body).arrayBuffer()).byteLength;
    if (bytes !== size) throw new Error('length mismatch');
    stored.set(key, { bytes, contentType, declared: size });
  }),
  getMedia: vi.fn(async () => null),
}));

import { NextRequest } from 'next/server';
import { POST } from '@/app/api/upload/route';
import { createSessionToken } from '@/lib/auth';
import { json } from '@/test/helpers';

beforeEach(() => stored.clear());

// A file sent the way the browser sends it: the body is the file, its name
// rides in the query, its type and size in the headers.
async function upload(
  name: string,
  type: string,
  opts: { bytes?: number; folder?: string; declare?: number | null } = {}
) {
  const bytes = opts.bytes ?? 10;
  const query = new URLSearchParams({ name });
  if (opts.folder) query.set('folder', opts.folder);
  const headers = new Headers({ cookie: `foryou-session=${await createSessionToken('publisher')}` });
  headers.set('content-type', type || 'application/octet-stream');
  const declared = opts.declare === undefined ? bytes : opts.declare;
  if (declared !== null) headers.set('content-length', String(declared));
  return POST(
    new NextRequest(`http://localhost/api/upload?${query}`, {
      method: 'POST',
      headers,
      body: new Uint8Array(bytes),
    })
  );
}

describe('POST /api/upload', () => {
  it('stores photos and audio under the right folder, extension and type', async () => {
    const photo = await json(await upload('IMG_1.jpg', 'image/jpeg', { bytes: 2048 }));
    expect(photo.mediaKey).toMatch(/^noticing\/photo-[0-9a-f-]+\.jpg$/);
    expect(stored.get(photo.mediaKey)).toEqual({ bytes: 2048, contentType: 'image/jpeg', declared: 2048 });

    const clip = await json(await upload('recording', 'audio/webm;codecs=opus'));
    expect(clip.mediaKey).toMatch(/^noticing\/voice-[0-9a-f-]+\.webm$/);
    // Stored without the codec parameter.
    expect(stored.get(clip.mediaKey)?.contentType).toBe('audio/webm');
  });

  it('takes a long voice note in one piece', async () => {
    const res = await upload('walk.m4a', 'audio/mp4', { bytes: 20 * 1024 * 1024 });
    expect(res.status).toBe(201);
    expect(stored.get((await json(res)).mediaKey)?.bytes).toBe(20 * 1024 * 1024);
  });

  it('refuses other types and oversized files, and files everything in one place', async () => {
    expect((await upload('x.pdf', 'application/pdf')).status).toBe(415);
    // Refused on the declared size, before a byte is stored.
    expect((await upload('big.jpg', 'image/jpeg', { bytes: 10, declare: 31 * 1024 * 1024 })).status).toBe(413);
    expect(stored.size).toBe(0);
    expect((await json(await upload('a.jpg', 'image/jpeg', { folder: 'etc' }))).mediaKey).toMatch(/^noticing\//);
  });

  it('refuses a request that does not say how big the file is, or lies about it', async () => {
    expect((await upload('a.jpg', 'image/jpeg', { declare: null })).status).toBe(400);
    expect((await upload('a.jpg', 'image/jpeg', { declare: 0 })).status).toBe(400);
    expect((await upload('a.jpg', 'image/jpeg', { declare: 1.5 })).status).toBe(400);
    // Says 10 bytes, sends 500: the bucket write fails and nothing is kept.
    expect((await upload('a.jpg', 'image/jpeg', { bytes: 500, declare: 10 })).status).toBe(400);
    expect(stored.size).toBe(0);
  });
});

describe('audio with no MIME type', () => {
  it('is accepted when the extension says audio, and refused when nothing does', async () => {
    const m4a = await upload('voice.m4a', '');
    expect(m4a.status).toBe(201);
    const key = (await json(m4a)).mediaKey;
    expect(key).toMatch(/^noticing\/voice-[0-9a-f-]+\.m4a$/);
    expect(stored.get(key)?.contentType).toBe('audio/mp4');
    expect((await json(await upload('rec.AMR', ''))).mediaKey).toMatch(/\.amr$/);
    expect((await upload('mystery', '')).status).toBe(415);
  });
});
