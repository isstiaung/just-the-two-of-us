import { describe, it, expect } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { entries } from '@/lib/schema';
import { GET as months } from '@/app/api/feed/[channel]/months/route';
import { GET as feedByChannel } from '@/app/api/feed/[channel]/route';
import { DELETE } from '@/app/api/entries/[id]/route';
import { request, params, json, createEntry } from '@/test/helpers';
import { monthEndIso, monthLabel } from '@/lib/dates';

// A moment added at a time in the past (the API only ever adds "now").
const added = async (content: string, at: string, channel: 'noticing' | 'jukebox' = 'noticing') => {
  const entry = await createEntry('consumer', {
    channel,
    contentType: channel === 'noticing' ? 'text' : 'link',
    content: channel === 'noticing' ? content : `https://song.test/${content}`,
  });
  await db.update(entries).set({ createdAt: at, deliverAt: at }).where(eq(entries.id, entry.id));
  return entry;
};
const monthsOf = async (query = '', channel = 'noticing') =>
  months(await request(`/api/feed/${channel}/months${query}`, { as: 'publisher' }), params({ channel }));

describe('GET /api/feed/:channel/months', () => {
  it('lists the months that have moments, newest first, with how many', async () => {
    await added('a', '2026-03-10T12:00:00.000Z');
    await added('b', '2026-03-02T08:00:00.000Z');
    await added('c', '2026-01-20T08:00:00.000Z');
    await added('d', '2025-11-05T08:00:00.000Z');
    await added('a song', '2026-02-01T08:00:00.000Z', 'jukebox');
    const gone = await added('removed', '2025-08-01T08:00:00.000Z');
    await DELETE(await request(`/api/entries/${gone.id}`, { method: 'DELETE', as: 'publisher' }), params({ id: gone.id }));

    expect(await json(await monthsOf('?offset=0'))).toEqual([
      { month: '2026-03', count: 2 },
      { month: '2026-01', count: 1 },
      { month: '2025-11', count: 1 },
    ]);
    expect(await json(await monthsOf('?offset=0', 'jukebox'))).toEqual([{ month: '2026-02', count: 1 }]);
    expect((await monthsOf('', 'letters')).status).toBe(400);
  });

  it('counts a moment in the month it was where the viewer is', async () => {
    // 01:30 on 1 April for someone five and a half hours ahead of UTC.
    await added('just after midnight', '2026-03-31T20:00:00.000Z');
    expect(await json(await monthsOf('?offset=330'))).toEqual([{ month: '2026-04', count: 1 }]);
    expect(await json(await monthsOf('?offset=0'))).toEqual([{ month: '2026-03', count: 1 }]);
    expect(await json(await monthsOf('?offset=nonsense'))).toEqual([{ month: '2026-03', count: 1 }]);
    expect(await json(await monthsOf())).toEqual([{ month: '2026-03', count: 1 }]);
  });

  it('jumping to a month starts the feed at the end of that month', async () => {
    await added('april', '2026-04-15T12:00:00.000Z');
    await added('late march', '2026-03-28T12:00:00.000Z');
    await added('early march', '2026-03-03T12:00:00.000Z');
    await added('january', '2026-01-10T12:00:00.000Z');

    const before = encodeURIComponent(monthEndIso('2026-03'));
    const page = await json(
      await feedByChannel(
        await request(`/api/feed/noticing?limit=2&before=${before}`, { as: 'publisher' }),
        params({ channel: 'noticing' })
      )
    );
    expect(page.map((m: any) => m.content)).toEqual(['late march', 'early march']);
  });
});

describe('months on the calendar', () => {
  it('ends a month at the first moment of the next, here', () => {
    expect(new Date(monthEndIso('2026-03')).getTime()).toBe(new Date(2026, 3, 1).getTime());
    expect(new Date(monthEndIso('2026-12')).getTime()).toBe(new Date(2027, 0, 1).getTime());
  });

  it('names a month', () => {
    expect(monthLabel('2026-03')).toBe('March 2026');
    expect(monthLabel('2025-12')).toBe('December 2025');
  });
});
