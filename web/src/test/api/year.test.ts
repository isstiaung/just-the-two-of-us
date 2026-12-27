import { describe, it, expect } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { entries, listItems } from '@/lib/schema';
import { GET as yearOf } from '@/app/api/year/route';
import { POST as react } from '@/app/api/entries/[id]/reaction/route';
import { POST as comment } from '@/app/api/entries/[id]/comments/route';
import { POST as tickItem } from '@/app/api/items/[id]/done/route';
import { DELETE as removeEntry } from '@/app/api/entries/[id]/route';
import { request, params, json, createEntry, createList, addItem, rate, type Role } from '@/test/helpers';

const review = async (year: number | string, as: Role | null = 'publisher', offset = 0) =>
  yearOf(await request(`/api/year?year=${year}&offset=${offset}`, { as }));
const look = async (year: number, as: Role = 'publisher', offset = 0) => json(await review(year, as, offset));

// Things are only ever added "now"; these put them where the test needs them.
const moment = async (as: Role, content: string, at: string, extra: Record<string, unknown> = {}) => {
  const e = await createEntry(as, { channel: 'noticing', contentType: 'text', content, ...extra });
  await db.update(entries).set({ createdAt: at, deliverAt: at }).where(eq(entries.id, e.id));
  return e;
};
const song = async (as: Role, id: string, at: string) => {
  const e = await createEntry(as, { channel: 'jukebox', contentType: 'link', content: `https://song.test/${id}` });
  await db.update(entries).set({ createdAt: at, deliverAt: at }).where(eq(entries.id, e.id));
  return e;
};
const item = async (as: Role, listId: string, title: string, at: string) => {
  const i = await addItem(as, listId, title);
  await db.update(listItems).set({ createdAt: at }).where(eq(listItems.id, i.id));
  return i;
};
const photo = (n: number) => `noticing/photo-${String(n).padStart(8, '0')}-1111-4111-8111-111111111111.jpg`;

describe('GET /api/year', () => {
  it('counts the year, who added what, and the busiest month and day', async () => {
    await moment('publisher', 'new year walk', '2025-01-01T09:00:00.000Z');
    await moment('consumer', 'spring', '2025-03-10T09:00:00.000Z');
    await moment('consumer', 'same day', '2025-03-10T18:00:00.000Z');
    await moment('publisher', 'two photos', '2025-03-20T09:00:00.000Z', {
      contentType: 'photo',
      content: '',
      mediaKeys: [photo(1), photo(2)],
    });
    await moment('consumer', 'a voice', '2025-06-01T09:00:00.000Z', {
      contentType: 'voice',
      content: '',
      mediaKey: 'noticing/voice-11111111-1111-4111-8111-111111111111.m4a',
    });
    await song('publisher', 'a', '2025-03-11T09:00:00.000Z');
    await moment('publisher', 'another year', '2024-05-05T09:00:00.000Z');
    const gone = await moment('publisher', 'removed', '2025-07-07T09:00:00.000Z');
    await removeEntry(await request(`/api/entries/${gone.id}`, { method: 'DELETE', as: 'publisher' }), params({ id: gone.id }));

    const y = await look(2025);
    expect(y.year).toBe(2025);
    expect(y.years).toEqual([2025, 2024]);
    expect(y.counts).toMatchObject({ moments: 5, photos: 2, voice: 1, songs: 1, items: 0 });
    expect(y.people).toEqual({
      publisher: { moments: 2, songs: 1, items: 0 },
      consumer: { moments: 3, songs: 0, items: 0 },
    });
    expect(y.busiestMonth).toEqual({ month: '2025-03', count: 4 });
    expect(y.busiestDay).toEqual({ day: '2025-03-10', count: 2 });
    expect(y.first.content).toBe('new year walk');
    expect(y.photos.map((p: any) => p.key)).toEqual([photo(1), photo(2)]);
  });

  it('draws the year where the viewer is', async () => {
    // 01:30 on 1 January 2026 for someone five and a half hours ahead of UTC.
    await moment('consumer', 'just after midnight', '2025-12-31T20:00:00.000Z');
    expect((await look(2026, 'publisher', 330)).counts.moments).toBe(1);
    expect((await look(2025, 'publisher', 330)).counts.moments).toBe(0);
    expect((await look(2025, 'publisher', 0)).counts.moments).toBe(1);
    expect((await look(2026, 'publisher', 330)).busiestMonth).toEqual({ month: '2026-01', count: 1 });
  });

  it('picks out what drew reactions and comments', async () => {
    const quiet = await moment('consumer', 'quiet', '2025-02-01T09:00:00.000Z');
    const loved = await moment('consumer', 'loved', '2025-02-02T09:00:00.000Z');
    const talked = await moment('consumer', 'talked about', '2025-02-03T09:00:00.000Z');
    for (const who of ['publisher', 'consumer'] as const) {
      await react(await request(`/api/entries/${loved.id}/reaction`, { as: who, body: { emoji: '❤️' } }), params({ id: loved.id }));
    }
    await react(await request(`/api/entries/${talked.id}/reaction`, { as: 'publisher', body: { emoji: '😂' } }), params({ id: talked.id }));
    await comment(await request(`/api/entries/${talked.id}/comments`, { as: 'publisher', body: { body: 'ha' } }), params({ id: talked.id }));

    const y = await look(2025);
    expect(y.favourites.map((m: any) => m.content)).toEqual(['loved', 'talked about']);
    expect(y.favourites.map((m: any) => m.id)).not.toContain(quiet.id);
    expect(y.counts).toMatchObject({ reactions: 3, comments: 1 });
    expect(y.emoji).toEqual([{ emoji: '❤️', count: 2 }, { emoji: '😂', count: 1 }]);
  });

  it('counts lists, and names what both loved only once the viewer has rated it', async () => {
    const blind = await createList('publisher', { title: 'Films', ticks: true });
    const seen = await item('publisher', blind.id, 'Seen by both', '2025-04-01T09:00:00.000Z');
    const half = await item('publisher', blind.id, 'Rated by one', '2025-04-02T09:00:00.000Z');
    await item('consumer', blind.id, 'Last year', '2024-04-02T09:00:00.000Z');
    await rate('publisher', seen.id, 5);
    await rate('consumer', seen.id, 4);
    await rate('consumer', half.id, 5);
    await tickItem(await request(`/api/items/${seen.id}/done`, { as: 'publisher', body: { done: true } }), params({ id: seen.id }));

    const mine = await look(2025, 'publisher');
    expect(mine.counts).toMatchObject({ items: 2, ticked: 1 });
    expect(mine.people.publisher.items).toBe(2);
    expect(mine.lists).toEqual([{ id: blind.id, title: 'Films', emoji: blind.emoji ?? null, count: 2 }]);
    expect(mine.bothLoved).toEqual({
      total: 1,
      items: [{ id: seen.id, title: 'Seen by both', listId: blind.id, listTitle: 'Films', listEmoji: blind.emoji ?? null }],
    });
    // No star of any kind is in the answer: a blind list gives nothing away.
    expect(JSON.stringify(mine)).not.toMatch(/votes|rating|avg|theyRated/);

    // Once the other half is rated too, it joins.
    await rate('publisher', half.id, 4);
    expect((await look(2025, 'publisher')).bothLoved.total).toBe(2);
  });

  it('has nothing for an empty year, and says no to a year that is not one', async () => {
    const y = await look(2019);
    expect(y.counts).toMatchObject({ moments: 0, songs: 0, items: 0, dates: 0 });
    expect(y).toMatchObject({ first: null, favourites: [], photos: [], busiestMonth: null, busiestDay: null });
    expect((await review('soon')).status).toBe(400);
    expect((await review(1200)).status).toBe(400);
    expect((await review(2025, null)).status).toBe(401);
  });
});
