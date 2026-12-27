import { describe, it, expect } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { lastSeen } from '@/lib/schema';
import { GET as me } from '@/app/api/me/route';
import { POST as seen } from '@/app/api/seen/route';
import { DELETE as removeEntry } from '@/app/api/entries/[id]/route';
import { DELETE as removeList } from '@/app/api/lists/[id]/route';
import { POST as addDate } from '@/app/api/dates/route';
import { GET as exportAll } from '@/app/api/export/route';
import { request, params, json, createEntry, createList, addItem, type Role } from '@/test/helpers';

const news = async (as: Role) => (await json(await me(await request('/api/me', { as })))).news;
const look = async (as: Role | null, section: unknown) => seen(await request('/api/seen', { as, body: { section } }));
const moment = (as: Role, content: string) => createEntry(as, { channel: 'noticing', contentType: 'text', content });
const song = (as: Role, id: string) =>
  createEntry(as, { channel: 'jukebox', contentType: 'link', content: `https://song.test/${id}` });
// Two things are never stamped in the same millisecond here.
const tick = () => new Promise((r) => setTimeout(r, 3));

describe('new since you last looked', () => {
  it('starts from nothing: what was there before the count began is not new', async () => {
    await moment('consumer', 'from before');
    expect(await news('publisher')).toEqual({ noticing: 0, jukebox: 0, dates: 0, lists: [] });
  });

  it('counts what the other person adds, per section, and never your own', async () => {
    const list = await createList('publisher');
    await news('publisher');
    await tick();

    await moment('consumer', 'one');
    await moment('consumer', 'two');
    await song('consumer', 'a');
    await addDate(await request('/api/dates', { as: 'consumer', body: { title: 'The trip', date: '2027-05-20' } }));
    await addItem('consumer', list.id, 'Noodle bar');
    await moment('publisher', 'my own');
    await addItem('publisher', list.id, 'My own place');

    expect(await news('publisher')).toEqual({
      noticing: 2,
      jukebox: 1,
      dates: 1,
      lists: [{ id: list.id, title: list.title, emoji: list.emoji ?? null, count: 1 }],
    });
  });

  it('looking at a section clears it, says when you last looked, and leaves the others', async () => {
    const list = await createList('publisher');
    const other = await createList('publisher', { title: 'Films' });
    await news('publisher');
    await tick();
    await moment('consumer', 'one');
    await song('consumer', 'a');
    await addItem('consumer', list.id, 'Noodle bar');
    await addItem('consumer', other.id, 'A film');
    await tick();

    const first = await json(await look('publisher', 'noticing'));
    expect(Date.parse(first.since)).not.toBeNaN();
    expect(await news('publisher')).toMatchObject({ noticing: 0, jukebox: 1 });

    await look('publisher', `list:${list.id}`);
    expect((await news('publisher')).lists.map((l: any) => l.title)).toEqual(['Films']);

    // The next look answers with the time of the one before.
    await tick();
    const second = await json(await look('publisher', 'noticing'));
    expect(second.since > first.since).toBe(true);

    // Something added after a look is new again.
    await tick();
    await moment('consumer', 'two');
    expect((await news('publisher')).noticing).toBe(1);
  });

  it('is each person’s own: one looking changes nothing for the other', async () => {
    await news('publisher');
    await news('consumer');
    await tick();
    await moment('consumer', 'for you');
    await moment('publisher', 'and for you');
    await tick();

    await look('publisher', 'noticing');
    expect((await news('publisher')).noticing).toBe(0);
    expect((await news('consumer')).noticing).toBe(1);

    // Nothing about when either looked leaves the server for the other, or in a copy.
    const answer = await json(await me(await request('/api/me', { as: 'consumer' })));
    expect(JSON.stringify(answer)).not.toMatch(/seen|since/i);
    const copy = await json(await exportAll(await request('/api/export', { as: 'consumer' })));
    expect(JSON.stringify(copy)).not.toMatch(/last_seen|seenAt|lastSeen/);
    const rows = await db.select().from(lastSeen).where(eq(lastSeen.person, 'consumer'));
    expect(rows.map((r) => r.section)).toEqual(['*']);
  });

  it('does not count what has been removed, or what is on a removed list', async () => {
    const list = await createList('publisher');
    await news('publisher');
    await tick();
    const gone = await moment('consumer', 'removed');
    await addItem('consumer', list.id, 'Noodle bar');
    await removeEntry(await request(`/api/entries/${gone.id}`, { method: 'DELETE', as: 'consumer' }), params({ id: gone.id }));
    await removeList(await request(`/api/lists/${list.id}`, { method: 'DELETE', as: 'consumer' }), params({ id: list.id }));
    expect(await news('publisher')).toEqual({ noticing: 0, jukebox: 0, dates: 0, lists: [] });
  });

  it('only takes sections that exist, from someone signed in', async () => {
    const list = await createList('publisher');
    expect((await look(null, 'noticing')).status).toBe(401);
    expect((await look('publisher', 'letters')).status).toBe(400);
    expect((await look('publisher', 'list:nope')).status).toBe(400);
    expect((await look('publisher', '*')).status).toBe(400);
    expect((await look('publisher', 42)).status).toBe(400);
    expect((await look('publisher', `list:${list.id}`)).status).toBe(200);
    expect((await look('publisher', 'dates')).status).toBe(200);
  });
});
