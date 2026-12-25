import { describe, it, expect } from 'vitest';
import { POST as react } from '@/app/api/entries/[id]/reaction/route';
import { GET as feedByChannel } from '@/app/api/feed/[channel]/route';
import { request, params, json, createEntry, createList, addItem } from '@/test/helpers';

async function send(as: 'publisher' | 'consumer' | null, id: string, emoji: string | null) {
  return react(await request(`/api/entries/${id}/reaction`, { body: { emoji }, as }), params({ id }));
}

describe('reactions', () => {
  it('sets, switches, and toggles off one reaction per person', async () => {
    const song = await createEntry('publisher', { channel: 'jukebox', contentType: 'link', content: 'https://s' });

    expect(await json(await send('consumer', song.id, '❤️'))).toEqual({ reactions: { consumer: '❤️' } });
    expect(await json(await send('consumer', song.id, '😂'))).toEqual({ reactions: { consumer: '😂' } });
    expect(await json(await send('publisher', song.id, '❤️'))).toEqual({
      reactions: { consumer: '😂', publisher: '❤️' },
    });
    // Same emoji again takes it back.
    expect(await json(await send('consumer', song.id, '😂'))).toEqual({ reactions: { publisher: '❤️' } });
    // Explicit clear.
    expect(await json(await send('publisher', song.id, null))).toEqual({ reactions: {} });
  });

  it('shows up on the feed for moments and songs', async () => {
    const moment = await createEntry('publisher', { channel: 'noticing', contentType: 'text', content: 'hey' });
    await send('consumer', moment.id, '😢');
    const [m] = await json(
      await feedByChannel(await request('/api/feed/noticing', { as: 'publisher' }), params({ channel: 'noticing' }))
    );
    expect(m.reactions).toEqual({ consumer: '😢' });
  });

  it('rejects unknown emoji, list items, missing entries, and anonymous requests', async () => {
    const moment = await createEntry('publisher', { channel: 'noticing', contentType: 'text', content: 'hey' });
    expect((await send('publisher', moment.id, '🍕')).status).toBe(400);
    // Reactions are for moments and songs; list items have stars.
    const item = await addItem('publisher', (await createList('publisher')).id, 'Noodle bar');
    expect((await send('publisher', item.id, '❤️')).status).toBe(404);
    expect((await send('publisher', 'nope', '❤️')).status).toBe(404);
    expect((await send(null, moment.id, '❤️')).status).toBe(401);
  });
});
