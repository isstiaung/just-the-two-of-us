import { describe, it, expect } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { entries } from '@/lib/schema';
import { GET as search } from '@/app/api/search/route';
import { DELETE as removeEntry } from '@/app/api/entries/[id]/route';
import { DELETE as removeItem } from '@/app/api/items/[id]/route';
import { DELETE as removeList } from '@/app/api/lists/[id]/route';
import { POST as addDate, } from '@/app/api/dates/route';
import { POST as comment } from '@/app/api/entries/[id]/comments/route';
import { request, params, json, createEntry, createList, addItem, rate, type Role } from '@/test/helpers';

const find = async (q: string, as: Role | null = 'publisher') =>
  search(await request(`/api/search?q=${encodeURIComponent(q)}`, { as }));
const found = async (q: string, as: Role = 'publisher') => json(await find(q, as));
const moment = (content: string, extra: Record<string, unknown> = {}) =>
  createEntry('consumer', { channel: 'noticing', contentType: 'text', content, ...extra });
const song = (link: string, note?: string) =>
  createEntry('publisher', { channel: 'jukebox', contentType: 'link', content: link, note });
const date = async (title: string, note?: string) =>
  json(await addDate(await request('/api/dates', { as: 'consumer', body: { title, date: '2027-05-20', note } })));

describe('GET /api/search', () => {
  it('finds moments, songs, things on lists and dates by their words', async () => {
    await moment('The café by the lake');
    await moment('Nothing to do with it');
    await song('https://song.test/abc', 'From the lake house weekend');
    const list = await createList('publisher', { title: 'Trips', labels: ['someday'], fields: ['Where'] });
    await addItem('consumer', list.id, 'A week away', { label: 'someday', fields: { Where: 'Lake district' }, note: 'in spring' });
    await addItem('consumer', list.id, 'The city');
    await date('Lake trip', 'pack light');

    const all = await found('lake');
    expect(all.q).toBe('lake');
    expect(all.totals).toEqual({ moments: 1, songs: 1, items: 1, dates: 1 });
    expect(all.moments[0]).toMatchObject({ content: 'The café by the lake', commentCount: 0, reactions: {} });
    expect(all.songs[0].note).toBe('From the lake house weekend');
    expect(all.items[0]).toMatchObject({ title: 'A week away', listId: list.id, listTitle: 'Trips', label: 'someday' });
    expect(all.dates[0]).toMatchObject({ title: 'Lake trip', repeats: true });

    // A label, a note and a song's link are searched too.
    expect((await found('someday')).items).toHaveLength(1);
    expect((await found('spring')).items).toHaveLength(1);
    expect((await found('song.test/abc')).songs).toHaveLength(1);
    expect((await found('pack light')).dates).toHaveLength(1);
  });

  it('needs every word, and ignores case and accents', async () => {
    await moment('The café by the lake');
    expect((await found('CAFE lake')).totals.moments).toBe(1);
    expect((await found('lake café')).totals.moments).toBe(1);
    expect((await found('cafe river')).totals.moments).toBe(0);
  });

  it('asks for at least two letters', async () => {
    await moment('a b c');
    expect((await found('a')).totals).toEqual({ moments: 0, songs: 0, items: 0, dates: 0 });
    expect((await found('  ')).moments).toEqual([]);
  });

  it('does not find what has been removed, or what is on a removed list', async () => {
    const gone = await moment('lake, removed');
    await removeEntry(await request(`/api/entries/${gone.id}`, { method: 'DELETE', as: 'publisher' }), params({ id: gone.id }));
    const list = await createList('publisher');
    const item = await addItem('publisher', list.id, 'Lake cafe');
    await removeItem(await request(`/api/items/${item.id}`, { method: 'DELETE', as: 'publisher' }), params({ id: item.id }));
    const other = await createList('publisher', { title: 'Old' });
    await addItem('publisher', other.id, 'Lake hut');
    await removeList(await request(`/api/lists/${other.id}`, { method: 'DELETE', as: 'publisher' }), params({ id: other.id }));
    expect((await found('lake')).totals).toEqual({ moments: 0, songs: 0, items: 0, dates: 0 });
  });

  it('does not find the filename an early photo carries, or what is in a comment', async () => {
    const photo = await createEntry('consumer', {
      channel: 'noticing',
      contentType: 'photo',
      content: '',
      mediaKey: 'noticing/photo-11111111-1111-4111-8111-111111111111.jpg',
    });
    await db.update(entries).set({ content: 'IMG_lake.jpg', createdAt: '2026-01-01T00:00:00.000Z' }).where(eq(entries.id, photo.id));
    const plain = await moment('Just words');
    await comment(await request(`/api/entries/${plain.id}/comments`, { as: 'publisher', body: { body: 'like the lake' } }), params({ id: plain.id }));
    expect((await found('lake')).totals.moments).toBe(0);
  });

  it('never carries stars, so a blind list gives nothing away', async () => {
    const list = await createList('publisher');
    const item = await addItem('publisher', list.id, 'Lake cafe');
    await rate('consumer', item.id, 5);
    const answer = await found('lake', 'publisher');
    expect(answer.items).toHaveLength(1);
    expect(JSON.stringify(answer.items)).not.toMatch(/votes|rating|avg/);
  });

  it('shows the newest twenty of a kind and says how many there were', async () => {
    for (let i = 0; i < 23; i++) await moment(`lake walk ${i}`);
    const answer = await found('lake');
    expect(answer.totals.moments).toBe(23);
    expect(answer.moments).toHaveLength(20);
  });

  it('is for someone signed in', async () => {
    expect((await find('lake', null)).status).toBe(401);
  });
});
