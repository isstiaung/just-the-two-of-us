import { describe, it, expect } from 'vitest';
import { POST, GET } from '@/app/api/entries/route';
import { DELETE } from '@/app/api/entries/[id]/route';
import { GET as stats } from '@/app/api/entries/stats/route';
import { GET as feed } from '@/app/api/feed/route';
import { request, params, json, createEntry, createList, addItem } from '@/test/helpers';

describe('POST /api/entries', () => {
  it('stores a song only when it is a web link', async () => {
    for (const content of ['javascript:alert(1)', 'data:text/html,hi', 'not a link']) {
      const res = await POST(
        await request('/api/entries', {
          as: 'publisher',
          body: { channel: 'jukebox', contentType: 'link', content },
        })
      );
      expect(res.status).toBe(400);
    }
    const ok = await POST(
      await request('/api/entries', {
        as: 'publisher',
        body: { channel: 'jukebox', contentType: 'link', content: 'https://open.spotify.com/track/abc' },
      })
    );
    expect(ok.status).toBe(201);
  });

  it('creates an entry stamped with who added it', async () => {
    const res = await POST(
      await request('/api/entries', {
        as: 'consumer',
        body: { channel: 'noticing', contentType: 'text', content: 'saw a dog' },
      })
    );
    expect(res.status).toBe(201);
    const body = await json(res);
    expect(body).toMatchObject({
      channel: 'noticing',
      content: 'saw a dog',
      createdBy: 'consumer',
      note: null,
      mediaKey: null,
    });
    expect(body.deliverAt).toBe(body.createdAt);
  });

  it('rejects missing fields and unknown channels', async () => {
    const missing = await POST(
      await request('/api/entries', { as: 'publisher', body: { channel: 'noticing' } })
    );
    expect(missing.status).toBe(400);
    const bad = await POST(
      await request('/api/entries', {
        as: 'publisher',
        body: { channel: 'queue', contentType: 'text', content: 'x' },
      })
    );
    expect(bad.status).toBe(400);
  });
});

describe('GET /api/entries and /api/feed', () => {
  it('lists newest first, optionally by channel', async () => {
    await createEntry('publisher', { channel: 'jukebox', contentType: 'link', content: 'https://a' });
    // Entries are ordered by the millisecond they were made; two made in the
    // same millisecond have no defined order, so keep these apart.
    await new Promise((resolve) => setTimeout(resolve, 5));
    await createEntry('publisher', { channel: 'noticing', contentType: 'text', content: 'b' });
    const all = await json(await GET(await request('/api/entries', { as: 'publisher' })));
    expect(all.map((e: any) => e.content)).toEqual(['b', 'https://a']);

    const songs = await json(
      await GET(await request('/api/entries?channel=jukebox', { as: 'publisher' }))
    );
    expect(songs).toHaveLength(1);
    expect(songs[0].channel).toBe('jukebox');

    const page = await json(await feed(await request('/api/feed?limit=1&offset=1', { as: 'publisher' })));
    expect(page.map((e: any) => e.content)).toEqual(['https://a']);
  });

  it('reports totals per channel', async () => {
    await createEntry('publisher', { channel: 'noticing', contentType: 'text', content: 'a' });
    await createEntry('consumer', { channel: 'noticing', contentType: 'text', content: 'b' });
    const s = await json(await stats());
    expect(s).toEqual({ noticing: { total: 2 }, jukebox: { total: 0 } });
  });

  it('knows only moments and songs: anything else is refused, and list items stay out', async () => {
    const res = await POST(
      await request('/api/entries', {
        as: 'publisher',
        body: { channel: 'name', contentType: 'text', content: 'something' },
      })
    );
    expect(res.status).toBe(400);

    await addItem('publisher', (await createList('publisher')).id, 'Noodle bar');
    expect(await json(await GET(await request('/api/entries', { as: 'publisher' })))).toHaveLength(0);
    expect(await json(await feed(await request('/api/feed', { as: 'publisher' })))).toHaveLength(0);
  });
});

describe('DELETE /api/entries/:id', () => {
  it('removes the entry from every list', async () => {
    const song = await createEntry('publisher', { channel: 'jukebox', contentType: 'link', content: 'https://s' });

    const res = await DELETE(
      await request(`/api/entries/${song.id}`, { method: 'DELETE', as: 'publisher' }),
      params({ id: song.id })
    );
    expect(res.status).toBe(200);

    const left = await json(await GET(await request('/api/entries', { as: 'publisher' })));
    expect(left).toHaveLength(0);
  });

  it('404s for an unknown id', async () => {
    const res = await DELETE(
      await request('/api/entries/nope', { method: 'DELETE', as: 'publisher' }),
      params({ id: 'nope' })
    );
    expect(res.status).toBe(404);
  });
});
