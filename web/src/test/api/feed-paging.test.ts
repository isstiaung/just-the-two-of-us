import { describe, it, expect } from 'vitest';
import { GET as feedByChannel } from '@/app/api/feed/[channel]/route';
import { DELETE } from '@/app/api/entries/[id]/route';
import { request, params, json, createEntry } from '@/test/helpers';

type Row = { id: string; content: string; createdAt: string };

const page = async (after?: Row, limit = 2): Promise<Row[]> => {
  const cursor = after
    ? `&before=${encodeURIComponent(after.createdAt)}&beforeId=${encodeURIComponent(after.id)}`
    : '';
  return json(
    await feedByChannel(
      await request(`/api/feed/noticing?limit=${limit}${cursor}`, { as: 'publisher' }),
      params({ channel: 'noticing' })
    )
  );
};

const all = async (): Promise<Row[]> =>
  json(
    await feedByChannel(await request('/api/feed/noticing', { as: 'publisher' }), params({ channel: 'noticing' }))
  );

const add = (content: string) =>
  createEntry('publisher', { channel: 'noticing', contentType: 'text', content });

describe('paging moments by cursor', () => {
  it('walks every moment exactly once, even ones stamped in the same millisecond', async () => {
    // Created back to back, so several share a createdAt: the id breaks the tie.
    for (let i = 0; i < 7; i++) await add(`m${i}`);
    const whole = await all();
    expect(whole).toHaveLength(7);

    const walked: Row[] = [];
    for (let p = await page(); p.length > 0; p = await page(walked[walked.length - 1])) {
      walked.push(...p);
    }
    expect(walked.map((r) => r.id)).toEqual(whole.map((r) => r.id));
  });

  it('does not skip a moment when one already shown is removed between pages', async () => {
    for (let i = 0; i < 5; i++) await add(`m${i}`);
    const whole = await all();
    const first = await page();
    await DELETE(await request(`/api/entries/${first[0].id}`, { method: 'DELETE', as: 'publisher' }), params({ id: first[0].id }));
    const second = await page(first[1]);
    // An offset of 2 would now start one row too far along and lose whole[2].
    expect(second.map((r) => r.id)).toEqual([whole[2].id, whole[3].id]);
  });

  it('does not repeat a moment when a new one is added between pages', async () => {
    for (let i = 0; i < 4; i++) await add(`m${i}`);
    const whole = await all();
    const first = await page();
    await add('brand new');
    const second = await page(first[1]);
    expect(second.map((r) => r.id)).toEqual([whole[2].id, whole[3].id]);
  });
});
