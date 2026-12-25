import { describe, it, expect } from 'vitest';
import { GET as list, POST as add } from '@/app/api/entries/[id]/comments/route';
import { DELETE as remove } from '@/app/api/comments/[id]/route';
import { GET as feedByChannel } from '@/app/api/feed/[channel]/route';
import { request, params, json, createEntry, createList, addItem, rate, openList } from '@/test/helpers';

type Role = 'publisher' | 'consumer';
const listAs = async (as: Role, id: string) =>
  json(await list(await request(`/api/entries/${id}/comments`, { as }), params({ id })));
const addAs = async (as: Role | null, id: string, body: string) =>
  add(await request(`/api/entries/${id}/comments`, { as, body: { body } }), params({ id }));

describe('comments', () => {
  it('adds and lists comments in order, with the author', async () => {
    const song = await createEntry('publisher', { channel: 'jukebox', contentType: 'link', content: 'https://s' });
    const first = await addAs('consumer', song.id, 'love this');
    expect(first.status).toBe(201);
    await addAs('publisher', song.id, 'me too');

    const data = await listAs('publisher', song.id);
    expect(data.locked).toBe(false);
    expect(data.count).toBe(2);
    expect(data.comments.map((c: any) => [c.author, c.body])).toEqual([
      ['consumer', 'love this'],
      ['publisher', 'me too'],
    ]);

    const [s] = await json(
      await feedByChannel(await request('/api/feed/jukebox', { as: 'publisher' }), params({ channel: 'jukebox' }))
    );
    expect(s.commentCount).toBe(2);
  });

  it('lets you remove only your own comment', async () => {
    const moment = await createEntry('publisher', { channel: 'noticing', contentType: 'text', content: 'x' });
    const mine = await json(await addAs('consumer', moment.id, 'hi'));

    const notMine = await remove(await request(`/api/comments/${mine.id}`, { method: 'DELETE', as: 'publisher' }), params({ id: mine.id }));
    expect(notMine.status).toBe(403);

    const ok = await remove(await request(`/api/comments/${mine.id}`, { method: 'DELETE', as: 'consumer' }), params({ id: mine.id }));
    expect(ok.status).toBe(200);
    expect((await listAs('consumer', moment.id)).count).toBe(0);
  });

  it('keeps comments on a blind list hidden (count only) until you have rated', async () => {
    const films = await createList('consumer', { title: 'Films', labels: [], fields: [] });
    const film = await addItem('consumer', films.id, 'The long drive');
    await rate('consumer', film.id, 4);
    await addAs('consumer', film.id, 'gave it a 4, feels right');

    // Rohan has not rated: cannot read, cannot write, but sees the count.
    const hidden = await listAs('publisher', film.id);
    expect(hidden).toEqual({ locked: true, count: 1, comments: [] });
    expect((await addAs('publisher', film.id, 'what did you give?')).status).toBe(403);
    expect((await openList('publisher', films.id)).items[0].commentCount).toBe(1);

    await rate('publisher', film.id, 5);
    const shown = await listAs('publisher', film.id);
    expect(shown.locked).toBe(false);
    expect(shown.comments[0].body).toBe('gave it a 4, feels right');
  });

  it('leaves comments open on a list that is not blind, and closes them with the list', async () => {
    const open = await createList('consumer', { blind: false });
    const place = await addItem('consumer', open.id, 'Noodle bar');
    await rate('consumer', place.id, 4);
    expect((await addAs('consumer', place.id, 'the broth!')).status).toBe(201);
    // Not rated by Rohan, but nothing is hidden on this list.
    expect((await listAs('publisher', place.id)).comments).toHaveLength(1);
    expect((await addAs('publisher', place.id, 'booking it')).status).toBe(201);

    const { DELETE: removeList } = await import('@/app/api/lists/[id]/route');
    await removeList(await request(`/api/lists/${open.id}`, { method: 'DELETE', as: 'publisher' }), params({ id: open.id }));
    expect((await addAs('publisher', place.id, 'still there?')).status).toBe(404);
  });

  it('rejects empty, too long, anonymous, and comments on missing entries', async () => {
    const moment = await createEntry('publisher', { channel: 'noticing', contentType: 'text', content: 'x' });
    expect((await addAs('publisher', moment.id, '   ')).status).toBe(400);
    expect((await addAs('publisher', moment.id, 'a'.repeat(1001))).status).toBe(400);
    expect((await addAs(null, moment.id, 'hi')).status).toBe(401);
    expect((await addAs('publisher', 'nope', 'hi')).status).toBe(404);
  });
});
