import { describe, it, expect } from 'vitest';
import { POST, GET } from '@/app/api/entries/route';
import { DELETE, PATCH } from '@/app/api/entries/[id]/route';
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

describe('PATCH /api/entries/:id', () => {
  const edit = async (id: string, body: unknown, as: 'publisher' | 'consumer' | null = 'publisher') =>
    PATCH(await request(`/api/entries/${id}`, { method: 'PATCH', as, body }), params({ id }));

  it('changes a moment’s caption, whoever added it, and nothing else', async () => {
    const keys = ['noticing/photo-a.jpg', 'noticing/photo-b.jpg'];
    const moment = await createEntry('consumer', {
      channel: 'noticing', contentType: 'photo', content: 'By teh lake', mediaKey: keys[0], mediaKeys: keys,
    });
    const res = await edit(moment.id, { content: '  By the lake ' });
    expect(res.status).toBe(200);
    expect(await json(res)).toMatchObject({ id: moment.id, content: 'By the lake', createdBy: 'consumer', createdAt: moment.createdAt });

    const [after] = await json(await feed(await request('/api/feed', { as: 'consumer' })));
    expect(after).toMatchObject({ content: 'By the lake', contentType: 'photo', mediaKey: keys[0], createdBy: 'consumer' });

    // A photo or voice moment may lose its caption; one that is only words may not.
    expect((await json(await edit(moment.id, { content: '   ' }))).content).toBe('');
    const words = await createEntry('publisher', { channel: 'noticing', contentType: 'text', content: 'Just words' });
    expect((await edit(words.id, { content: '  ' })).status).toBe(400);
    expect((await json(await edit(words.id, { content: 'Other words' }))).content).toBe('Other words');
  });

  it('changes a song’s link and note, and only what is sent', async () => {
    const song = await createEntry('publisher', {
      channel: 'jukebox', contentType: 'link', content: 'https://song.test/one', note: 'listen at 2:30',
    });
    expect(await json(await edit(song.id, { note: ' the bridge ' }))).toMatchObject({
      content: 'https://song.test/one',
      note: 'the bridge',
    });
    expect(await json(await edit(song.id, { content: 'https://song.test/two', note: '' }))).toMatchObject({
      content: 'https://song.test/two',
      note: null,
    });
    expect((await edit(song.id, { content: 'javascript:alert(1)' })).status).toBe(400);
    expect((await edit(song.id, { content: '' })).status).toBe(400);
    const [after] = await json(await GET(await request('/api/entries?channel=jukebox', { as: 'publisher' })));
    expect(after).toMatchObject({ content: 'https://song.test/two', note: null });
  });

  it('refuses nobody, nothing, an unknown id, and something in the Trash', async () => {
    const moment = await createEntry('publisher', { channel: 'noticing', contentType: 'text', content: 'Here' });
    expect((await edit(moment.id, { content: 'x' }, null)).status).toBe(401);
    expect((await edit(moment.id, ['x'])).status).toBe(400);
    expect((await edit('nope', { content: 'x' })).status).toBe(404);
    await DELETE(await request(`/api/entries/${moment.id}`, { method: 'DELETE', as: 'publisher' }), params({ id: moment.id }));
    expect((await edit(moment.id, { content: 'x' })).status).toBe(404);
  });
});
