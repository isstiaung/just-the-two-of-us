import { describe, it, expect } from 'vitest';
import { POST } from '@/app/api/entries/route';
import { GET as feedByChannel } from '@/app/api/feed/[channel]/route';
import { GET as feed } from '@/app/api/feed/route';
import { request, params, json, createEntry, tick } from '@/test/helpers';

async function moments(query = '') {
  return json(
    await feedByChannel(await request(`/api/feed/noticing${query}`, { as: 'publisher' }), params({ channel: 'noticing' }))
  );
}

describe('moments with several photos', () => {
  it('stores the photo list in order and mirrors the first into media_key', async () => {
    const keys = ['noticing/photo-a.jpg', 'noticing/photo-b.jpg', 'noticing/photo-c.jpg'];
    const created = await createEntry('consumer', {
      channel: 'noticing',
      contentType: 'photo',
      content: '3 photos',
      mediaKeys: keys,
    });
    expect(created.mediaKey).toBe(keys[0]);
    expect(created.mediaKeys).toEqual(keys);

    const [m] = await moments();
    expect(m.mediaKeys).toEqual(keys);
    const [f] = await json(await feed(await request('/api/feed', { as: 'publisher' })));
    expect(f.mediaKeys).toEqual(keys);
  });

  it('still returns a single-photo row (created the old way) as a one-item list', async () => {
    await createEntry('consumer', {
      channel: 'noticing',
      contentType: 'photo',
      content: 'old',
      mediaKey: 'noticing/photo-old.jpg',
    });
    const [m] = await moments();
    expect(m.mediaKeys).toEqual(['noticing/photo-old.jpg']);

    await createEntry('consumer', { channel: 'noticing', contentType: 'text', content: 'plain' });
    const [t] = await moments();
    expect(t.mediaKeys).toEqual([]);
  });

  it('caps at six photos and only allows them on photo moments', async () => {
    const seven = Array.from({ length: 7 }, (_, i) => `noticing/photo-${i}.jpg`);
    const tooMany = await POST(
      await request('/api/entries', {
        as: 'publisher',
        body: { channel: 'noticing', contentType: 'photo', content: 'x', mediaKeys: seven },
      })
    );
    expect(tooMany.status).toBe(400);

    const wrongType = await POST(
      await request('/api/entries', {
        as: 'publisher',
        body: { channel: 'noticing', contentType: 'text', content: 'x', mediaKeys: ['noticing/photo-1.jpg'] },
      })
    );
    expect(wrongType.status).toBe(400);
  });

  it('pages the moments feed with limit and offset', async () => {
    for (const c of ['one', 'two', 'three']) {
      await createEntry('publisher', { channel: 'noticing', contentType: 'text', content: c });
      await tick();
    }
    expect((await moments('?limit=2&offset=0')).map((m: any) => m.content)).toEqual(['three', 'two']);
    expect((await moments('?limit=2&offset=2')).map((m: any) => m.content)).toEqual(['one']);
  });
});

describe('media key validation on entries', () => {
  it('rejects keys the upload route never produced', async () => {
    for (const body of [
      { channel: 'noticing', contentType: 'photo', content: 'x', mediaKeys: ['whatever'] },
      { channel: 'noticing', contentType: 'photo', content: 'x', mediaKeys: ['elsewhere/photo-1.jpg'] },
      { channel: 'noticing', contentType: 'voice', content: 'x', mediaKey: '../../etc' },
    ]) {
      const res = await POST(await request('/api/entries', { as: 'publisher', body }));
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    const legacy = await POST(
      await request('/api/entries', {
        as: 'publisher',
        body: { channel: 'noticing', contentType: 'photo', content: 'x', mediaKey: 'noticing/photo-AB12.JPG' },
      })
    );
    expect(legacy.status).toBe(201);
  });

  it('falls back to defaults for junk limit/offset instead of failing', async () => {
    await createEntry('publisher', { channel: 'noticing', contentType: 'text', content: 'one' });
    expect(await moments('?limit=10&offset=abc')).toHaveLength(1);
    expect(await moments('?limit=abc')).toHaveLength(1);
    expect(await json(await feed(await request('/api/feed?limit=x&offset=-3', { as: 'publisher' })))).toHaveLength(1);
  });
});
