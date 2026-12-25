import { describe, it, expect } from 'vitest';
import { request, params, json, createList, addItem, rate, openList } from '@/test/helpers';

// The rule this file guards: on a blind list, the other person's stars never
// reach your browser until you have rated the thing yourself.
describe('rating — blind until you rate', () => {
  it('hides the other person’s stars, and the average, until you have rated', async () => {
    const list = await createList('consumer', { title: 'Films', labels: [], fields: [] });
    const film = await addItem('consumer', list.id, 'The long drive');
    await rate('consumer', film.id, 2);

    const [hidden] = (await openList('publisher', list.id)).items;
    expect(hidden.votes).toEqual({});
    expect(hidden.avg).toBeNull();
    expect(hidden.revealed).toBe(false);
    // Only the fact that they rated, never the score.
    expect(hidden.theyRated).toBe(true);
    expect(JSON.stringify(hidden)).not.toMatch(/"(consumer|rating|avg)":2/);

    // The person who rated sees their own.
    const [mine] = (await openList('consumer', list.id)).items;
    expect(mine.votes).toEqual({ consumer: 2 });
    expect(mine.revealed).toBe(true);
    expect(mine.theyRated).toBe(false);
  });

  it('unlocks both ratings the moment you rate', async () => {
    const list = await createList('consumer');
    const item = await addItem('consumer', list.id, 'Noodle bar');
    await rate('consumer', item.id, 5);

    const res = await rate('publisher', item.id, 3);
    expect(res.status).toBe(200);
    expect(await json(res)).toEqual({ votes: { consumer: 5, publisher: 3 }, avg: 4 });

    const [shown] = (await openList('publisher', list.id)).items;
    expect(shown).toMatchObject({ votes: { consumer: 5, publisher: 3 }, avg: 4, revealed: true, theyRated: true });
  });

  it('changing your stars replaces them', async () => {
    const list = await createList('publisher');
    const item = await addItem('publisher', list.id, 'Noodle bar');
    await rate('publisher', item.id, 1);
    expect(await json(await rate('publisher', item.id, 4))).toEqual({ votes: { publisher: 4 }, avg: 4 });
  });

  it('on a list that is not blind, everything shows straight away', async () => {
    const list = await createList('consumer', { blind: false });
    const item = await addItem('consumer', list.id, 'Noodle bar');
    await rate('consumer', item.id, 2);

    const [seen] = (await openList('publisher', list.id)).items;
    expect(seen).toMatchObject({ votes: { consumer: 2 }, avg: 2, revealed: true, theyRated: true });
  });

  it('making a list blind later hides what you have not rated', async () => {
    const list = await createList('consumer', { blind: false });
    const item = await addItem('consumer', list.id, 'Noodle bar');
    await rate('consumer', item.id, 2);

    const { PATCH } = await import('@/app/api/lists/[id]/route');
    await PATCH(await request(`/api/lists/${list.id}`, { method: 'PATCH', as: 'consumer', body: { blind: true } }), params({ id: list.id }));
    expect((await openList('publisher', list.id)).items[0].votes).toEqual({});
  });

  it('cannot be switched off while that would reveal a rating', async () => {
    const { PATCH } = await import('@/app/api/lists/[id]/route');
    const { DELETE: removeItem } = await import('@/app/api/items/[id]/route');
    const list = await createList('consumer');
    const patch = async (body: unknown, as: 'publisher' | 'consumer' = 'publisher') =>
      PATCH(await request(`/api/lists/${list.id}`, { method: 'PATCH', as, body }), params({ id: list.id }));

    const item = await addItem('consumer', list.id, 'Noodle bar');
    await addItem('consumer', list.id, 'Corner bakery'); // rated by nobody: nothing to reveal
    await rate('consumer', item.id, 2);

    // Neither un-blinding nor dropping the stars gets past it, for either person.
    expect((await patch({ blind: false })).status).toBe(409);
    expect((await patch({ stars: false })).status).toBe(409);
    expect((await patch({ blind: false }, 'consumer')).status).toBe(409);
    expect((await openList('publisher', list.id)).list.blind).toBe(true);
    expect((await openList('publisher', list.id)).items.find((i: any) => i.id === item.id).votes).toEqual({});

    // Everything else about the list can still change, and it stays blind.
    const renamed = await patch({ title: 'Dinner spots', pinned: true });
    expect(renamed.status).toBe(200);
    expect(await json(renamed)).toMatchObject({ title: 'Dinner spots', blind: true });

    // Moving the half-rated thing to the Trash does not open the door: it can come back.
    await removeItem(await request(`/api/items/${item.id}`, { method: 'DELETE', as: 'publisher' }), params({ id: item.id }));
    expect((await patch({ blind: false })).status).toBe(409);

    // Once both have rated it there is nothing left to give away.
    await (await import('@/app/api/items/[id]/restore/route')).POST(
      await request(`/api/items/${item.id}/restore`, { method: 'POST', as: 'publisher' }),
      params({ id: item.id })
    );
    await rate('publisher', item.id, 4);
    const off = await patch({ blind: false });
    expect(off.status).toBe(200);
    expect((await json(off)).blind).toBe(false);
  });

  it('refuses stars outside 1–5, on a list without stars, on nothing, and from nobody', async () => {
    const list = await createList('publisher');
    const item = await addItem('publisher', list.id, 'Noodle bar');
    for (const bad of [0, 6, 2.5, '4', null]) {
      expect((await rate('publisher', item.id, bad as number)).status).toBe(400);
    }
    expect((await rate('publisher', 'nope', 3)).status).toBe(404);
    expect((await rate(null, item.id, 3)).status).toBe(401);

    const plain = await createList('publisher', { title: 'Errands', stars: false });
    const errand = await addItem('publisher', plain.id, 'Fix the tap');
    expect((await rate('publisher', errand.id, 3)).status).toBe(404);
  });
});
