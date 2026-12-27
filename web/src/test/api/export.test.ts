import { describe, it, expect, vi } from 'vitest';
import { GET } from '@/app/api/export/route';
import { POST as addDate } from '@/app/api/dates/route';
import { DELETE as removeDate } from '@/app/api/dates/[id]/route';
import { DELETE as removeEntry } from '@/app/api/entries/[id]/route';
import { POST as react } from '@/app/api/entries/[id]/reaction/route';
import { POST as comment } from '@/app/api/entries/[id]/comments/route';
import { DELETE as removeComment } from '@/app/api/comments/[id]/route';
import { DELETE as removeItem } from '@/app/api/items/[id]/route';
import { DELETE as removeList } from '@/app/api/lists/[id]/route';
import { request, params, json, createEntry, createList, addItem, rate, tick, type Role } from '@/test/helpers';

// A stand-in for whatever is in web/extensions/ at build time.
vi.mock('@/lib/extensions/server', () => ({
  serverExtensions: new Map<string, unknown>([
    ['keeper', { exportData: async ({ role }: { role: string }) => ({ kept: ['a', 'b'], askedBy: role }) }],
    ['silent', {}],
  ]),
}));

const exported = async (as: Role) => json(await GET(await request('/api/export', { as })));
const say = async (as: Role, id: string, body: string) =>
  json(await comment(await request(`/api/entries/${id}/comments`, { as, body: { body } }), params({ id })));
const remove = async (handler: typeof removeEntry, path: string, id: string) =>
  handler(await request(`${path}/${id}`, { method: 'DELETE', as: 'publisher' }), params({ id }));

describe('GET /api/export', () => {
  it('requires a session', async () => {
    expect((await GET(await request('/api/export'))).status).toBe(401);
  });

  it('carries moments and songs with their photos, reactions and comments, oldest first', async () => {
    const keys = ['noticing/photo-a.jpg', 'noticing/photo-b.jpg'];
    const photo = await createEntry('consumer', {
      channel: 'noticing', contentType: 'photo', content: 'By the lake', mediaKey: keys[0], mediaKeys: keys,
    });
    await tick();
    const voice = await createEntry('publisher', {
      channel: 'noticing', contentType: 'voice', content: '', mediaKey: 'noticing/voice-c.m4a',
    });
    await tick();
    const song = await createEntry('publisher', {
      channel: 'jukebox', contentType: 'link', content: 'https://song.test/one', note: 'listen at 2:30',
    });
    await react(await request(`/api/entries/${photo.id}/reaction`, { as: 'publisher', body: { emoji: '❤️' } }), params({ id: photo.id }));
    const kept = await say('publisher', photo.id, 'that light');
    const taken = await say('consumer', photo.id, 'typo');
    await removeComment(await request(`/api/comments/${taken.id}`, { method: 'DELETE', as: 'consumer' }), params({ id: taken.id }));

    const data = await exported('consumer');
    expect(data).toMatchObject({ format: 'two-of-us-export', version: 1, exportedBy: 'consumer' });
    expect(Date.parse(data.exportedAt)).not.toBeNaN();
    expect(data.entries.map((e: any) => e.id)).toEqual([photo.id, voice.id, song.id]);
    expect(data.entries[0]).toMatchObject({
      channel: 'noticing',
      contentType: 'photo',
      content: 'By the lake',
      mediaKeys: keys,
      createdBy: 'consumer',
      createdAt: photo.createdAt,
      comments: [{ id: kept.id, author: 'publisher', body: 'that light' }],
    });
    expect(data.entries[0].reactions).toMatchObject([{ person: 'publisher', emoji: '❤️' }]);
    expect(data.entries[2]).toMatchObject({ channel: 'jukebox', content: 'https://song.test/one', note: 'listen at 2:30', mediaKeys: [] });
    // Every file the data refers to, once each.
    expect(data.media).toEqual([...keys, 'noticing/voice-c.m4a']);
    expect(JSON.stringify(data)).not.toContain('typo');
  });

  it('carries lists with their items, stars and comments, and the dates', async () => {
    const list = await createList('publisher', { title: 'Places to eat', emoji: '🍜', fields: ['Area'], blind: false, pinned: true });
    const item = await addItem('consumer', list.id, 'Noodle bar', { label: 'been', note: 'go hungry', fields: { Area: 'old town' } });
    await rate('consumer', item.id, 5);
    await rate('publisher', item.id, 4);
    await say('publisher', item.id, 'the broth');
    await addDate(await request('/api/dates', { as: 'consumer', body: { title: 'Anniversary', date: '2018-10-12', note: 'the pier' } }));
    await addDate(await request('/api/dates', { as: 'consumer', body: { title: 'The move', date: '2027-01-05', repeats: false } }));

    const data = await exported('publisher');
    expect(data.lists).toHaveLength(1);
    expect(data.lists[0]).toMatchObject({
      id: list.id, title: 'Places to eat', emoji: '🍜', labels: ['want to go', 'been'], fields: ['Area'],
      stars: true, blind: false, pinned: true, createdBy: 'publisher',
    });
    const [got] = data.lists[0].items;
    expect(got).toMatchObject({
      id: item.id, title: 'Noodle bar', label: 'been', note: 'go hungry', fields: { Area: 'old town' },
      createdBy: 'consumer', createdAt: item.createdAt,
      comments: [{ author: 'publisher', body: 'the broth' }],
    });
    expect(got.ratings.map((r: any) => [r.person, r.rating]).sort()).toEqual([['consumer', 5], ['publisher', 4]]);
    expect(got.ratings[0].updatedAt).toBeTruthy();
    expect(got).not.toHaveProperty('withheld');
    expect(data.dates.map((d: any) => [d.title, d.date, d.repeats, d.note])).toEqual([
      ['Anniversary', '2018-10-12', true, 'the pier'],
      ['The move', '2027-01-05', false, null],
    ]);
  });

  it('keeps the blind rule: stars and comments still hidden from you are not in it', async () => {
    const list = await createList('publisher', { title: 'Films' });
    const both = await addItem('publisher', list.id, 'Seen by both');
    const theirs = await addItem('publisher', list.id, 'Rated by her only');
    const mine = await addItem('publisher', list.id, 'Rated by me only');
    await rate('publisher', both.id, 4);
    await rate('consumer', both.id, 2);
    await rate('consumer', theirs.id, 5);
    await rate('publisher', mine.id, 3);
    await say('consumer', both.id, 'not for me');
    // She can comment on what she has rated; he cannot read it until he rates.
    await say('consumer', theirs.id, 'I gave it five');

    const his = await exported('publisher');
    const item = (title: string, data: any) => data.lists[0].items.find((i: any) => i.title === title);
    expect(item('Seen by both', his).ratings).toHaveLength(2);
    expect(item('Seen by both', his).comments).toHaveLength(1);
    expect(item('Rated by her only', his)).toMatchObject({ ratings: [], comments: [], withheld: true });
    expect(item('Rated by me only', his).ratings.map((r: any) => [r.person, r.rating])).toEqual([['publisher', 3]]);
    expect(JSON.stringify(his)).not.toContain('I gave it five');
    expect(JSON.stringify(his.lists)).not.toContain('"rating":5');

    // The same list, asked for by her: the other way round.
    const hers = await exported('consumer');
    expect(item('Rated by her only', hers).ratings.map((r: any) => [r.person, r.rating])).toEqual([['consumer', 5]]);
    expect(item('Rated by her only', hers).comments).toHaveLength(1);
    expect(item('Rated by me only', hers)).toMatchObject({ ratings: [], comments: [], withheld: true });
    expect(JSON.stringify(hers.lists)).not.toContain('"rating":3');
  });

  it('leaves out everything that has been removed', async () => {
    const gone = await createEntry('publisher', {
      channel: 'noticing', contentType: 'photo', content: 'removed moment', mediaKey: 'noticing/photo-gone.jpg',
    });
    await createEntry('publisher', { channel: 'noticing', contentType: 'text', content: 'still here' });
    const kept = await createList('publisher', { title: 'Kept', blind: false });
    await addItem('publisher', kept.id, 'stays');
    const dropped = await addItem('publisher', kept.id, 'removed item');
    const binned = await createList('publisher', { title: 'Removed list' });
    await addItem('publisher', binned.id, 'went with its list');
    const date = await json(await addDate(await request('/api/dates', { as: 'publisher', body: { title: 'Removed date', date: '2020-01-01' } })));

    await remove(removeEntry, '/api/entries', gone.id);
    await remove(removeItem, '/api/items', dropped.id);
    await remove(removeList, '/api/lists', binned.id);
    await remove(removeDate, '/api/dates', date.id);

    const data = await exported('publisher');
    expect(data.entries.map((e: any) => e.content)).toEqual(['still here']);
    expect(data.lists.map((l: any) => [l.title, l.items.map((i: any) => i.title)])).toEqual([['Kept', ['stays']]]);
    expect(data.dates).toEqual([]);
    expect(data.media).toEqual([]);
    expect(JSON.stringify(data)).not.toMatch(/removed|went with its list|deletedAt/i);
  });

  it('adds what each extension keeps, under its own name', async () => {
    const data = await exported('consumer');
    expect(data.extensions).toEqual({ keeper: { kept: ['a', 'b'], askedBy: 'consumer' } });
  });
});
