import { describe, it, expect } from 'vitest';
import { GET } from '@/app/api/home/route';
import { POST as addDate } from '@/app/api/dates/route';
import { request, json, createEntry, createList, addItem, rate, tick } from '@/test/helpers';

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
});
