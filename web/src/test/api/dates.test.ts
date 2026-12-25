import { describe, it, expect } from 'vitest';
import { GET, POST } from '@/app/api/dates/route';
import { DELETE } from '@/app/api/dates/[id]/route';
import { POST as restore } from '@/app/api/dates/[id]/restore/route';
import { request, params, json } from '@/test/helpers';

const add = async (body: Record<string, unknown>, as: 'publisher' | 'consumer' | null = 'consumer') =>
  POST(await request('/api/dates', { as, body }));
const list = async (q = '') => json(await GET(await request(`/api/dates${q}`, { as: 'publisher' })));

describe('shared dates', () => {
  it('adds, lists by date, soft-deletes, and restores', async () => {
    const res = await add({ title: 'Our anniversary', date: '2018-10-12', repeats: true, note: 'by the lake' });
    expect(res.status).toBe(201);
    const a = await json(res);
    expect(a).toMatchObject({ title: 'Our anniversary', date: '2018-10-12', repeats: true, note: 'by the lake', createdBy: 'consumer' });

    await add({ title: 'The trip', date: '2027-05-20', repeats: false });
    await add({ title: 'First met', date: '2016-04-09' }); // repeats defaults to yearly
    let rows = await list();
    expect(rows.map((r: any) => r.title)).toEqual(['First met', 'Our anniversary', 'The trip']);
    expect(rows[0].repeats).toBe(true);

    expect((await DELETE(await request(`/api/dates/${a.id}`, { method: 'DELETE', as: 'publisher' }), params({ id: a.id }))).status).toBe(200);
    expect((await list()).map((r: any) => r.id)).not.toContain(a.id);
    expect((await list('?deleted=1')).map((r: any) => r.id)).toEqual([a.id]);

    expect((await restore(await request(`/api/dates/${a.id}/restore`, { method: 'POST', as: 'publisher' }), params({ id: a.id }))).status).toBe(200);
    rows = await list();
    expect(rows).toHaveLength(3);
  });

  it('validates input', async () => {
    expect((await add({ title: '', date: '2026-01-01' })).status).toBe(400);
    expect((await add({ title: 'x', date: '01/01/2026' })).status).toBe(400);
    expect((await add({ title: 'x', date: '2026-02-30' })).status).toBe(400);
    expect((await add({ title: 'x', date: '2026-01-01' }, null)).status).toBe(401);
  });
});
