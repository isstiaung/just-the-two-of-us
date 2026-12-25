import { describe, it, expect } from 'vitest';
import { GET as allLists, POST as makeList } from '@/app/api/lists/route';
import { PATCH, DELETE as removeList } from '@/app/api/lists/[id]/route';
import { POST as restoreList } from '@/app/api/lists/[id]/restore/route';
import { POST as addTo } from '@/app/api/lists/[id]/items/route';
import { GET as removedItems } from '@/app/api/items/route';
import { DELETE as removeItem } from '@/app/api/items/[id]/route';
import { POST as restoreItem } from '@/app/api/items/[id]/restore/route';
import { GET as me } from '@/app/api/me/route';
import { request, params, json, createList, addItem, rate, openList, tick } from '@/test/helpers';

type Role = 'publisher' | 'consumer';
const listsAs = async (as: Role, query = '') => json(await allLists(await request(`/api/lists${query}`, { as })));
const patch = async (id: string, body: unknown) =>
  PATCH(await request(`/api/lists/${id}`, { method: 'PATCH', as: 'publisher', body }), params({ id }));

describe('lists', () => {
  it('makes a list with its labels, extra fields and settings', async () => {
    const list = await createList('publisher', { title: '  Places to eat ', emoji: '🍜', pinned: true });
    expect(list).toMatchObject({
      title: 'Places to eat',
      emoji: '🍜',
      labels: ['want to go', 'been'],
      fields: ['Area'],
      stars: true,
      blind: true,
      pinned: true,
      createdBy: 'publisher',
      total: 0,
      awaiting: 0,
    });
  });

  it('refuses a list without a title, with too much, or from nobody', async () => {
    const post = async (body: unknown, as: Role | null = 'publisher') =>
      (await makeList(await request('/api/lists', { as, body }))).status;
    expect(await post({ title: '   ' })).toBe(400);
    expect(await post({ title: 'x'.repeat(81) })).toBe(400);
    expect(await post({ title: 'ok', labels: Array.from({ length: 9 }, (_, i) => `l${i}`) })).toBe(400);
    expect(await post({ title: 'ok', labels: 'not a list' })).toBe(400);
    expect(await post({ title: 'ok', fields: [1, 2] })).toBe(400);
    expect(await post({ title: 'ok' }, null)).toBe(401);
  });

  it('a list without stars is never blind', async () => {
    const list = await createList('publisher', { stars: false, blind: true });
    expect(list.stars).toBe(false);
    expect(list.blind).toBe(false);
  });

  it('counts what is on each list and what is waiting for your stars', async () => {
    const films = await createList('consumer', { title: 'Films', labels: [], fields: [] });
    const a = await addItem('consumer', films.id, 'The long drive');
    await addItem('consumer', films.id, 'Night shift');
    await rate('publisher', a.id, 4);
    await tick();
    const errands = await createList('consumer', { title: 'Errands', labels: [], fields: [], stars: false });
    await addItem('consumer', errands.id, 'Fix the tap');

    expect((await listsAs('publisher')).map((l: any) => [l.title, l.total, l.awaiting])).toEqual([
      ['Films', 2, 1],
      ['Errands', 1, 0],
    ]);
    expect((await listsAs('consumer')).map((l: any) => l.awaiting)).toEqual([2, 0]);
  });

  it('changes only what is sent, and tells the menu which lists are pinned', async () => {
    const list = await createList('publisher', { title: 'Trips', emoji: '🧭' });
    const viewer = async () => json(await me(await request('/api/me', { as: 'consumer' })));
    expect((await viewer()).lists).toEqual([]);

    const res = await patch(list.id, { pinned: true, labels: ['someday', 'done'] });
    expect(res.status).toBe(200);
    expect(await json(res)).toMatchObject({ title: 'Trips', emoji: '🧭', labels: ['someday', 'done'], fields: ['Area'], pinned: true });
    expect((await viewer()).lists).toEqual([{ id: list.id, title: 'Trips', emoji: '🧭' }]);

    expect((await patch(list.id, { title: '' })).status).toBe(400);
    expect((await patch('nope', { title: 'x' })).status).toBe(404);
  });

  it('removes a list with everything on it, and brings it all back', async () => {
    const list = await createList('publisher', { pinned: true });
    const item = await addItem('publisher', list.id, 'Noodle bar');
    await rate('publisher', item.id, 5);

    const gone = await removeList(await request(`/api/lists/${list.id}`, { method: 'DELETE', as: 'consumer' }), params({ id: list.id }));
    expect(gone.status).toBe(200);
    expect(await listsAs('publisher')).toHaveLength(0);
    expect((await json(await me(await request('/api/me', { as: 'publisher' })))).lists).toEqual([]);
    // Nothing on a removed list can be added to, rated or removed.
    expect((await addTo(await request(`/api/lists/${list.id}/items`, { as: 'publisher', body: { title: 'x' } }), params({ id: list.id }))).status).toBe(404);
    expect((await rate('consumer', item.id, 3)).status).toBe(404);
    expect((await removeItem(await request(`/api/items/${item.id}`, { method: 'DELETE', as: 'publisher' }), params({ id: item.id }))).status).toBe(404);

    expect((await listsAs('publisher', '?deleted=1')).map((l: any) => l.id)).toEqual([list.id]);
    const back = await restoreList(await request(`/api/lists/${list.id}/restore`, { method: 'POST', as: 'consumer' }), params({ id: list.id }));
    expect(back.status).toBe(200);
    const { items } = await openList('publisher', list.id);
    expect(items[0].votes).toEqual({ publisher: 5 });
    // Not in the Trash: nothing to restore.
    expect((await restoreList(await request(`/api/lists/${list.id}/restore`, { method: 'POST', as: 'consumer' }), params({ id: list.id }))).status).toBe(404);
  });
});

describe('list items', () => {
  it('keeps the title, label, note and the list’s own extra fields', async () => {
    const list = await createList('publisher', { fields: ['Area', 'Link'] });
    const item = await addItem('consumer', list.id, '  Noodle bar ', {
      label: 'been',
      note: ' go hungry ',
      fields: { Area: ' by the lake ', Link: 'https://example.test/menu', Secret: 'dropped' },
    });
    expect(item).toMatchObject({
      title: 'Noodle bar',
      label: 'been',
      note: 'go hungry',
      fields: { Area: 'by the lake', Link: 'https://example.test/menu' },
      createdBy: 'consumer',
      commentCount: 0,
    });
    expect(item.fields).not.toHaveProperty('Secret');
    expect((await openList('publisher', list.id)).items[0].fields.Area).toBe('by the lake');
  });

  it('refuses a missing title, an unknown label, too much text, and a missing list', async () => {
    const list = await createList('publisher');
    const add = async (body: unknown, id = list.id, as: Role | null = 'publisher') =>
      (await addTo(await request(`/api/lists/${id}/items`, { as, body }), params({ id }))).status;
    expect(await add({ title: ' ' })).toBe(400);
    expect(await add({ title: 'x'.repeat(121) })).toBe(400);
    expect(await add({ title: 'ok', label: 'closed' })).toBe(400);
    expect(await add({ title: 'ok', note: 'x'.repeat(501) })).toBe(400);
    expect(await add({ title: 'ok', fields: { Area: 'x'.repeat(301) } })).toBe(400);
    expect(await add({ title: 'ok' }, 'nope')).toBe(404);
    expect(await add({ title: 'ok' }, list.id, null)).toBe(401);
  });

  it('lists the newest first', async () => {
    const list = await createList('publisher');
    for (const title of ['first', 'second', 'third']) {
      await addItem('publisher', list.id, title);
      await tick();
    }
    expect((await openList('consumer', list.id)).items.map((i: any) => i.title)).toEqual(['third', 'second', 'first']);
  });

  it('removes one thing to the Trash and restores it with its stars', async () => {
    const list = await createList('publisher', { title: 'Films' });
    const item = await addItem('consumer', list.id, 'The long drive');
    await rate('consumer', item.id, 5);
    await rate('publisher', item.id, 4);

    const del = async () => removeItem(await request(`/api/items/${item.id}`, { method: 'DELETE', as: 'publisher' }), params({ id: item.id }));
    expect((await del()).status).toBe(200);
    expect((await del()).status).toBe(404);
    expect((await openList('publisher', list.id)).items).toHaveLength(0);
    // Rating something that has been removed is refused.
    expect((await rate('publisher', item.id, 2)).status).toBe(404);

    const binned = await json(await removedItems(await request('/api/items?deleted=1', { as: 'publisher' })));
    expect(binned).toHaveLength(1);
    expect(binned[0]).toMatchObject({ id: item.id, title: 'The long drive', listTitle: 'Films' });

    const res = await restoreItem(await request(`/api/items/${item.id}/restore`, { method: 'POST', as: 'consumer' }), params({ id: item.id }));
    expect(res.status).toBe(200);
    expect((await openList('publisher', list.id)).items[0].votes).toEqual({ consumer: 5, publisher: 4 });
    expect((await restoreItem(await request(`/api/items/${item.id}/restore`, { method: 'POST', as: 'consumer' }), params({ id: item.id }))).status).toBe(404);
  });
});
