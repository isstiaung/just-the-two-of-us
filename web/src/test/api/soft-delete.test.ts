import { describe, it, expect } from 'vitest';
import { GET as listEntries } from '@/app/api/entries/route';
import { DELETE } from '@/app/api/entries/[id]/route';
import { POST as restore } from '@/app/api/entries/[id]/restore/route';
import { GET as trash } from '@/app/api/trash/route';
import { GET as stats } from '@/app/api/entries/stats/route';
import { GET as feed } from '@/app/api/feed/route';
import { GET as feedByChannel } from '@/app/api/feed/[channel]/route';
import { POST as react } from '@/app/api/entries/[id]/reaction/route';
import { request, params, json, createEntry } from '@/test/helpers';

async function remove(id: string) {
  return DELETE(await request(`/api/entries/${id}`, { method: 'DELETE', as: 'publisher' }), params({ id }));
}

const songs = async () =>
  json(await feedByChannel(await request('/api/feed/jukebox', { as: 'publisher' }), params({ channel: 'jukebox' })));

const song = (as: 'publisher' | 'consumer', content = 'https://s') =>
  createEntry(as, { channel: 'jukebox', contentType: 'link', content });

describe('soft delete', () => {
  it('hides a removed entry from every list without erasing it', async () => {
    const gone = await song('publisher');
    const moment = await createEntry('consumer', { channel: 'noticing', contentType: 'text', content: 'hi' });
    expect((await remove(gone.id)).status).toBe(200);

    expect(await json(await listEntries(await request('/api/entries', { as: 'publisher' })))).toHaveLength(1);
    expect(await json(await feed(await request('/api/feed', { as: 'publisher' })))).toHaveLength(1);
    expect(await songs()).toHaveLength(0);
    expect((await json(await stats())).jukebox.total).toBe(0);

    const binned = await json(await trash());
    expect(binned.map((e: any) => e.id)).toEqual([gone.id]);
    expect(binned[0].deletedAt).toBeTruthy();
    expect(moment.id).not.toBe(gone.id);
  });

  it('cannot remove the same entry twice', async () => {
    const gone = await song('publisher');
    await remove(gone.id);
    expect((await remove(gone.id)).status).toBe(404);
  });

  it('restores an entry with its reactions intact', async () => {
    const back = await song('consumer');
    const send = async (as: 'publisher' | 'consumer', emoji: string) =>
      react(await request(`/api/entries/${back.id}/reaction`, { as, body: { emoji } }), params({ id: back.id }));
    await send('consumer', '❤️');
    await remove(back.id);

    // Reacting to a removed song is refused.
    expect((await send('publisher', '😂')).status).toBe(404);

    const res = await restore(await request(`/api/entries/${back.id}/restore`, { method: 'POST', as: 'consumer' }), params({ id: back.id }));
    expect(res.status).toBe(200);
    expect((await json(res)).deletedAt).toBeNull();

    const [again] = await songs();
    expect(again.id).toBe(back.id);
    expect(again.reactions).toEqual({ consumer: '❤️' });
    expect(await json(await trash())).toHaveLength(0);
  });

  it('refuses to restore something that is not in the trash', async () => {
    const live = await song('consumer');
    const res = await restore(await request(`/api/entries/${live.id}/restore`, { method: 'POST', as: 'consumer' }), params({ id: live.id }));
    expect(res.status).toBe(404);
  });
});
