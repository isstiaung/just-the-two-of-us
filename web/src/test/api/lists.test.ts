import { describe, it, expect } from 'vitest';
import { GET as allLists, POST as makeList } from '@/app/api/lists/route';
import { PATCH, DELETE as removeList } from '@/app/api/lists/[id]/route';
import { POST as restoreList } from '@/app/api/lists/[id]/restore/route';
import { POST as addTo } from '@/app/api/lists/[id]/items/route';
import { GET as removedItems } from '@/app/api/items/route';
import { DELETE as removeItem, PATCH as editItem } from '@/app/api/items/[id]/route';
import { POST as restoreItem } from '@/app/api/items/[id]/restore/route';
import { POST as tickItem } from '@/app/api/items/[id]/done/route';
import { GET as exportAll } from '@/app/api/export/route';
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

  const edit = async (id: string, body: unknown, as: Role | null = 'publisher') =>
    editItem(await request(`/api/items/${id}`, { method: 'PATCH', as, body }), params({ id }));

  it('changes what something says, whoever added it, and leaves its stars alone', async () => {
    const list = await createList('publisher', { fields: ['Area', 'Link'] });
    const item = await addItem('consumer', list.id, 'Nodle bar', { label: 'want to go', fields: { Area: 'by the lake' } });
    await rate('consumer', item.id, 5);
    await rate('publisher', item.id, 4);

    const res = await edit(item.id, {
      title: '  Noodle bar ',
      label: 'been',
      note: ' go hungry ',
      fields: { Area: 'old town', Link: 'https://example.test/menu', Secret: 'dropped' },
    });
    expect(res.status).toBe(200);
    expect(await json(res)).toMatchObject({ id: item.id, title: 'Noodle bar', label: 'been', note: 'go hungry' });

    const [after] = (await openList('consumer', list.id)).items;
    expect(after).toMatchObject({
      title: 'Noodle bar',
      label: 'been',
      note: 'go hungry',
      fields: { Area: 'old town', Link: 'https://example.test/menu' },
      createdBy: 'consumer',
      createdAt: item.createdAt,
      votes: { consumer: 5, publisher: 4 },
    });
    expect(after.fields).not.toHaveProperty('Secret');
  });

  it('changes only what is sent, and an emptied box clears it', async () => {
    const list = await createList('publisher', { fields: ['Area', 'Link'] });
    const item = await addItem('publisher', list.id, 'Noodle bar', {
      label: 'been',
      note: 'go hungry',
      fields: { Area: 'by the lake', Link: 'https://example.test/menu' },
    });

    expect(await json(await edit(item.id, { title: 'Noodle house' }))).toMatchObject({
      title: 'Noodle house',
      label: 'been',
      note: 'go hungry',
      fields: { Area: 'by the lake', Link: 'https://example.test/menu' },
    });

    const cleared = await json(await edit(item.id, { label: null, note: '  ', fields: { Area: '' } }));
    expect(cleared).toMatchObject({ title: 'Noodle house', label: null, note: null });
    expect(cleared.fields).toEqual({ Link: 'https://example.test/menu' });
  });

  it('keeps a label and a field the list has dropped since', async () => {
    const list = await createList('publisher', { fields: ['Area'] });
    const item = await addItem('publisher', list.id, 'Noodle bar', { label: 'been', fields: { Area: 'by the lake' } });
    await patch(list.id, { labels: ['want to go'], fields: ['Link'] });

    // The edit form sends back the label the item already carries.
    const res = await edit(item.id, { title: 'Noodle house', label: 'been', fields: { Link: '' } });
    expect(res.status).toBe(200);
    // Nothing the list no longer shows was lost: put the field back and it is there.
    await patch(list.id, { fields: ['Area'] });
    expect((await openList('publisher', list.id)).items[0]).toMatchObject({
      title: 'Noodle house',
      label: 'been',
      fields: { Area: 'by the lake' },
    });
    // A label that was never the item's own is still refused.
    expect((await edit(item.id, { label: 'closed' })).status).toBe(400);
  });

  it('refuses an edit with no title, an unknown label, too much text, or from nobody', async () => {
    const list = await createList('publisher');
    const item = await addItem('publisher', list.id, 'Noodle bar');
    const status = async (body: unknown, id = item.id, as: Role | null = 'publisher') => (await edit(id, body, as)).status;

    expect(await status({ title: '  ' })).toBe(400);
    expect(await status({ title: 'x'.repeat(121) })).toBe(400);
    expect(await status({ label: 'closed' })).toBe(400);
    expect(await status({ note: 'x'.repeat(501) })).toBe(400);
    expect(await status({ fields: { Area: 'x'.repeat(301) } })).toBe(400);
    expect(await status(['not', 'an', 'item'])).toBe(400);
    expect(await status({ title: 'ok' }, 'nope')).toBe(404);
    expect(await status({ title: 'ok' }, item.id, null)).toBe(401);
    expect((await openList('publisher', list.id)).items[0].title).toBe('Noodle bar');

    // Something in the Trash cannot be changed.
    await removeItem(await request(`/api/items/${item.id}`, { method: 'DELETE', as: 'publisher' }), params({ id: item.id }));
    expect(await status({ title: 'ok' })).toBe(404);
  });
});

describe('ticking things off', () => {
  const tick = async (id: string, done: unknown, as: Role | null = 'publisher') =>
    tickItem(await request(`/api/items/${id}/done`, { as, body: { done } }), params({ id }));

  it('is a setting of the list, off unless asked for', async () => {
    expect((await createList('publisher')).ticks).toBe(false);
    const list = await createList('publisher', { title: 'Shopping', stars: false, ticks: true });
    expect(list.ticks).toBe(true);
    expect(await json(await patch(list.id, { title: 'Groceries' }))).toMatchObject({ title: 'Groceries', ticks: true });
    expect((await json(await patch(list.id, { ticks: false }))).ticks).toBe(false);
  });

  it('ticks and unticks one shared checkbox, remembering who ticked it first', async () => {
    const list = await createList('publisher', { title: 'Shopping', stars: false, ticks: true });
    const milk = await addItem('publisher', list.id, 'Milk');
    expect(milk).toMatchObject({ doneAt: null, doneBy: null });

    const first = await json(await tick(milk.id, true, 'consumer'));
    expect(first.doneBy).toBe('consumer');
    expect(Date.parse(first.doneAt)).not.toBeNaN();
    // The other person sees it ticked; ticking again changes nothing.
    expect((await openList('publisher', list.id)).items[0]).toMatchObject(first);
    expect(await json(await tick(milk.id, true, 'publisher'))).toEqual(first);

    expect(await json(await tick(milk.id, false, 'publisher'))).toEqual({ doneAt: null, doneBy: null });
    expect((await openList('consumer', list.id)).items[0]).toMatchObject({ doneAt: null, doneBy: null });
  });

  it('keeps a tick through an edit, a trip to the Trash, and into a downloaded copy', async () => {
    const list = await createList('publisher', { title: 'Shopping', stars: false, ticks: true });
    const milk = await addItem('publisher', list.id, 'Milk');
    const ticked = await json(await tick(milk.id, true));
    await editItem(await request(`/api/items/${milk.id}`, { method: 'PATCH', as: 'consumer', body: { title: 'Oat milk' } }), params({ id: milk.id }));
    await removeItem(await request(`/api/items/${milk.id}`, { method: 'DELETE', as: 'publisher' }), params({ id: milk.id }));
    await restoreItem(await request(`/api/items/${milk.id}/restore`, { method: 'POST', as: 'publisher' }), params({ id: milk.id }));
    expect((await openList('publisher', list.id)).items[0]).toMatchObject({ title: 'Oat milk', ...ticked });

    const copy = await json(await exportAll(await request('/api/export', { as: 'publisher' })));
    const saved = copy.lists.find((l: any) => l.id === list.id);
    expect(saved.ticks).toBe(true);
    expect(saved.items[0]).toMatchObject({ title: 'Oat milk', ...ticked });
  });

  it('refuses a list without checkboxes, a bad answer, something removed, and nobody', async () => {
    const plain = await createList('publisher');
    const item = await addItem('publisher', plain.id, 'Noodle bar');
    expect((await tick(item.id, true)).status).toBe(404);

    const list = await createList('publisher', { title: 'Shopping', ticks: true });
    const milk = await addItem('publisher', list.id, 'Milk');
    expect((await tick(milk.id, 'yes')).status).toBe(400);
    expect((await tick(milk.id, true, null)).status).toBe(401);
    expect((await tick('nope', true)).status).toBe(404);
    await removeItem(await request(`/api/items/${milk.id}`, { method: 'DELETE', as: 'publisher' }), params({ id: milk.id }));
    expect((await tick(milk.id, true)).status).toBe(404);
  });
});
