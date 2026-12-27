import { describe, it, expect } from 'vitest';
import { GET } from '@/app/api/home/route';
import { POST as addDate } from '@/app/api/dates/route';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { entries } from '@/lib/schema';
import { DELETE as removeEntry } from '@/app/api/entries/[id]/route';
import { request, params, json, createEntry, createList, addItem, rate, tick } from '@/test/helpers';

const home = async (as: 'publisher' | 'consumer' | null) => GET(await request('/api/home', { as }));

describe('GET /api/home', () => {
  it('bundles the latest moments and songs, each list with what awaits your stars, and the dates', async () => {
    for (const c of ['m1', 'm2', 'm3', 'm4']) {
      await createEntry('consumer', { channel: 'noticing', contentType: 'text', content: c });
      await tick();
    }
    await createEntry('consumer', { channel: 'jukebox', contentType: 'link', content: 'https://s' });

    const films = await createList('consumer', { title: 'Films', labels: ['film', 'series'], fields: [], pinned: true });
    const a = await addItem('consumer', films.id, 'The long drive', { label: 'film' });
    await tick();
    const b = await addItem('publisher', films.id, 'Night shift', { label: 'series' });
    await tick();
    await addItem('publisher', films.id, 'Paper boats');
    await rate('publisher', a.id, 5);
    await rate('consumer', b.id, 3);
    // A second list, not in the menu and without stars.
    const errands = await createList('publisher', { title: 'Errands', labels: [], fields: [], stars: false });
    await addItem('publisher', errands.id, 'Fix the tap');
    await addDate(await request('/api/dates', { as: 'consumer', body: { title: 'Anniversary', date: '2018-10-12' } }));

    const data = await json(await home('publisher'));
    expect(data.viewer).toBe('publisher');
    expect(data.moments.map((m: any) => m.content)).toEqual(['m4', 'm3', 'm2']);
    expect(data.moments[0]).toHaveProperty('mediaKeys');
    expect(data.moments[0]).toHaveProperty('reactions');
    expect(data.moments[0]).toHaveProperty('commentCount');
    expect(data.songs).toHaveLength(1);

    expect(data.lists.map((l: any) => l.list.title)).toEqual(['Films', 'Errands']);
    const [f, e] = data.lists;
    expect(f.total).toBe(3);
    expect(f.latest.map((i: any) => i.title)).toEqual(['Paper boats', 'Night shift', 'The long drive']);

    // Rohan rated The long drive only, so the other two are waiting — and
    // Ananya's 3 on Night shift must not be in the payload.
    expect(f.awaiting.count).toBe(2);
    expect(f.awaiting.sample.map((i: any) => i.title).sort()).toEqual(['Night shift', 'Paper boats']);
    const hidden = f.latest.find((i: any) => i.title === 'Night shift');
    expect(hidden.votes).toEqual({});
    expect(hidden.avg).toBeNull();
    expect(hidden.theyRated).toBe(true);
    expect(JSON.stringify(data)).not.toContain('"consumer":3');

    // No stars: nothing waits. Not pinned: nothing shown on Home.
    expect(e.total).toBe(1);
    expect(e.awaiting.count).toBe(0);
    expect(e.latest).toEqual([]);

    expect(data.dates).toHaveLength(1);
    expect(data.dates[0]).toMatchObject({ title: 'Anniversary', repeats: true });
  });

  it('requires a session', async () => {
    expect((await home(null)).status).toBe(401);
  });

  describe('on this day', () => {
    // Something added at a moment in the past (the API only ever adds "now").
    const added = async (channel: 'noticing' | 'jukebox', content: string, at: string) => {
      const entry = await createEntry('consumer', {
        channel,
        contentType: channel === 'noticing' ? 'text' : 'link',
        content,
      });
      await db.update(entries).set({ createdAt: at, deliverAt: at }).where(eq(entries.id, entry.id));
      return entry;
    };
    const past = async (query: string) =>
      (await json(await GET(await request(`/api/home${query}`, { as: 'publisher' })))).onThisDay;
    const texts = (found: any) => [...found.moments, ...found.songs].map((e: any) => e.content);

    it('carries what was added on this date in earlier years, newest first', async () => {
      await added('noticing', 'two years back', '2024-03-10T08:00:00.000Z');
      await added('noticing', 'last year', '2025-03-10T12:00:00.000Z');
      await added('jukebox', 'https://song.test/then', '2025-03-10T18:00:00.000Z');
      await added('noticing', 'a day late', '2025-03-11T12:00:00.000Z');
      await added('noticing', 'earlier today', '2026-03-10T06:00:00.000Z');
      const gone = await added('noticing', 'removed since', '2025-03-10T09:00:00.000Z');
      await removeEntry(await request(`/api/entries/${gone.id}`, { method: 'DELETE', as: 'publisher' }), params({ id: gone.id }));

      const found = await past('?today=2026-03-10&offset=0');
      expect(found.moments.map((m: any) => m.content)).toEqual(['last year', 'two years back']);
      expect(found.songs.map((s: any) => s.content)).toEqual(['https://song.test/then']);
      expect(found.moments[0]).toHaveProperty('mediaKeys');
      expect(found.moments[0]).toHaveProperty('reactions');
      expect(found.songs[0]).toHaveProperty('commentCount');
    });

    it('goes by the day where the viewer is, not the day in UTC', async () => {
      // 01:30 on 10 March for someone five and a half hours ahead of UTC.
      await added('noticing', 'just after midnight', '2025-03-09T20:00:00.000Z');
      expect(texts(await past('?today=2026-03-10&offset=330'))).toEqual(['just after midnight']);
      expect(texts(await past('?today=2026-03-10&offset=0'))).toEqual([]);
      expect(texts(await past('?today=2026-03-09&offset=0'))).toEqual(['just after midnight']);
      // 23:00 on 9 March for someone five hours behind.
      await added('noticing', 'late evening', '2025-03-10T04:00:00.000Z');
      expect(texts(await past('?today=2026-03-09&offset=-300'))).toEqual(['late evening', 'just after midnight']);
    });

    it('remembers 29 February on the 28th in a year that has none', async () => {
      await added('noticing', 'leap day', '2024-02-29T12:00:00.000Z');
      expect(texts(await past('?today=2026-02-28&offset=0'))).toEqual(['leap day']);
      expect(texts(await past('?today=2028-02-28&offset=0'))).toEqual([]);
      expect(texts(await past('?today=2028-02-29&offset=0'))).toEqual(['leap day']);
    });

    it('is empty without a day, or with one that makes no sense', async () => {
      await added('noticing', 'last year', '2025-03-10T12:00:00.000Z');
      expect(await past('')).toEqual({ moments: [], songs: [] });
      expect(await past('?today=10-03-2026')).toEqual({ moments: [], songs: [] });
      expect(await past('?today=2026-03-10%27%20OR%201=1')).toEqual({ moments: [], songs: [] });
      // A nonsense offset counts as none.
      expect(texts(await past('?today=2026-03-10&offset=abc'))).toEqual(['last year']);
      expect(texts(await past('?today=2026-03-10&offset=99999'))).toEqual(['last year']);
    });
  });
});
