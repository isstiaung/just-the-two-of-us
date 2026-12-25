import { describe, it, expect } from 'vitest';
import { chunk, inBatches } from '@/lib/chunk';
import { createList, addItem, rate, openList } from '@/test/helpers';

describe('chunk / inBatches', () => {
  it('splits into batches under the D1 parameter limit and joins the results', async () => {
    const ids = Array.from({ length: 205 }, (_, i) => i);
    expect(chunk(ids).map((b) => b.length)).toEqual([90, 90, 25]);
    expect(chunk([])).toEqual([]);
    const seen: number[] = [];
    const rows = await inBatches(ids, async (b) => {
      seen.push(b.length);
      return b.map((i) => i * 2);
    });
    expect(seen).toEqual([90, 90, 25]);
    expect(rows).toHaveLength(205);
    expect(rows[204]).toBe(408);
  });

  it('keeps ratings and counts correct on a list longer than 100', async () => {
    const list = await createList('publisher');
    const ids: string[] = [];
    for (let i = 0; i < 120; i++) ids.push((await addItem('publisher', list.id, `Place ${i}`)).id);
    await rate('publisher', ids[0], 5);
    await rate('publisher', ids[119], 4);
    const { items } = await openList('publisher', list.id);
    expect(items).toHaveLength(120);
    expect(items.filter((i: any) => i.revealed)).toHaveLength(2);
  });
});
