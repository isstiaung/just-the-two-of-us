import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { entries, entryMedia } from '@/lib/schema';
import { createSessionToken } from '@/lib/auth';
import { resetTestDatabase } from '@/test/d1.sqlite';
import { GET as exportAll } from '@/app/api/export/route';
import { POST as importPiece } from '@/app/api/import/route';
import { POST as askMedia, PUT as putBack } from '@/app/api/import/media/route';
import { PATCH as editEntry, DELETE as removeEntry } from '@/app/api/entries/[id]/route';
import { POST as react } from '@/app/api/entries/[id]/reaction/route';
import { POST as comment } from '@/app/api/entries/[id]/comments/route';
import { POST as addDate } from '@/app/api/dates/route';
import { GET as trash } from '@/app/api/trash/route';
import { GET as feed } from '@/app/api/feed/[channel]/route';
import { request, params, json, createEntry, createList, addItem, rate, openList, type Role } from '@/test/helpers';
import { POST as tickItem } from '@/app/api/items/[id]/done/route';
import { zip, zipEntry, unzip } from '@/lib/zip';
import { openCopy, restore, pieces, describeCopy, NotACopy } from '@/lib/restore';

// The bucket, as a map.
const bucket = vi.hoisted(() => new Map<string, { bytes: Uint8Array; contentType: string }>());
vi.mock('@/lib/r2', () => ({
  hasMedia: async (key: string) => bucket.has(key),
  putMedia: async (key: string, body: ReadableStream, contentType: string, size: number) => {
    const bytes = new Uint8Array(await new Response(body).arrayBuffer());
    if (bytes.length !== size) throw new Error('size does not match');
    bucket.set(key, { bytes, contentType });
  },
  getMedia: vi.fn(),
}));

const kept = vi.hoisted(() => ({ calls: [] as unknown[] }));
vi.mock('@/lib/extensions/server', () => ({
  serverExtensions: new Map<string, unknown>([
    [
      'keeper',
      {
        exportData: async () => ({ kept: ['a', 'b'] }),
        importData: async (data: unknown, { role }: { role: string }) => {
          kept.calls.push({ data, role });
          return { added: 2 };
        },
      },
    ],
    ['silent', {}],
  ]),
}));

beforeEach(() => {
  bucket.clear();
  kept.calls = [];
});

const PHOTO_A = 'noticing/photo-aaaaaaaa-1111-4111-8111-111111111111.jpg';
const PHOTO_B = 'noticing/photo-bbbbbbbb-1111-4111-8111-111111111111.jpg';
const VOICE = 'noticing/voice-cccccccc-1111-4111-8111-111111111111.m4a';

const exported = async (as: Role = 'publisher') => json(await exportAll(await request('/api/export', { as })));
const send = async (kind: string, rows: unknown[], as: Role | null = 'publisher') =>
  importPiece(await request('/api/import', { as, body: { kind, rows } }));
const say = async (as: Role, id: string, body: string) =>
  comment(await request(`/api/entries/${id}/comments`, { as, body: { body } }), params({ id }));

// Run the browser's side (lib/restore.ts) against the real routes.
function browserAs(as: Role) {
  vi.stubGlobal('fetch', async (path: string, init: RequestInit = {}) => {
    const url = new URL(path, 'http://localhost');
    const cookie = `foryou-session=${await createSessionToken(as)}`;
    if (url.pathname === '/api/import') {
      return importPiece(await request(path, { as, body: JSON.parse(init.body as string) }));
    }
    if (url.pathname === '/api/import/media' && init.method === 'POST') {
      return askMedia(await request(path, { as, body: JSON.parse(init.body as string) }));
    }
    if (url.pathname === '/api/import/media' && init.method === 'PUT') {
      const body = init.body as Blob;
      return putBack(
        new NextRequest(url, {
          method: 'PUT',
          headers: { cookie, 'content-length': String(body.size) },
          body,
          duplex: 'half',
        } as any)
      );
    }
    throw new Error(`unexpected request: ${path}`);
  });
}

// A copy, as the Download page makes one.
async function copyOf(data: any, files: Record<string, string>) {
  return zip([
    await zipEntry('data.json', JSON.stringify(data)),
    ...(await Promise.all(Object.entries(files).map(([key, text]) => zipEntry(`media/${key}`, new Blob([text]))))),
  ]);
}

// Everything in a copy except the order things came out in and when it was made.
function settled(data: any) {
  const byId = (a: any, b: any) => String(a.id ?? a.person).localeCompare(String(b.id ?? b.person));
  const tidy = (thing: any) => ({
    ...thing,
    ...(thing.reactions ? { reactions: [...thing.reactions].sort(byId) } : {}),
    ...(thing.ratings ? { ratings: [...thing.ratings].sort(byId) } : {}),
    ...(thing.comments ? { comments: [...thing.comments].sort(byId) } : {}),
  });
  return {
    entries: data.entries.map(tidy).sort(byId),
    lists: data.lists.map((l: any) => ({ ...l, items: l.items.map(tidy).sort(byId) })).sort(byId),
    dates: [...data.dates].sort(byId),
    media: [...data.media].sort(),
  };
}

// A little of everything, with both people's hands in it.
async function fill() {
  const words = await createEntry('consumer', { channel: 'noticing', contentType: 'text', content: 'Thought of you' });
  const photos = await createEntry('publisher', {
    channel: 'noticing',
    contentType: 'photo',
    content: 'Two of them',
    mediaKeys: [PHOTO_A, PHOTO_B],
  });
  const voice = await createEntry('consumer', { channel: 'noticing', contentType: 'voice', content: '', mediaKey: VOICE });
  const song = await createEntry('publisher', {
    channel: 'jukebox',
    contentType: 'link',
    content: 'https://song.test/abc',
    note: 'listen at 2:30',
  });
  for (const who of ['publisher', 'consumer'] as const) {
    await react(await request(`/api/entries/${words.id}/reaction`, { as: who, body: { emoji: '❤️' } }), params({ id: words.id }));
  }
  await say('publisher', words.id, 'me too');
  await say('consumer', song.id, 'this one');

  const list = await createList('publisher', { title: 'Places', labels: ['been'], fields: ['Area'], blind: false, ticks: true, pinned: true, emoji: '🍜' });
  const item = await addItem('consumer', list.id, 'Noodle bar', { label: 'been', note: 'the corner one', fields: { Area: 'Old town' } });
  const other = await addItem('publisher', list.id, 'Bakery');
  await rate('publisher', item.id, 5);
  await rate('consumer', item.id, 4);
  await tickItem(await request(`/api/items/${item.id}/done`, { as: 'consumer', body: { done: true } }), params({ id: item.id }));
  await say('publisher', item.id, 'again soon');
  await addDate(await request('/api/dates', { as: 'consumer', body: { title: 'The day', date: '2020-02-29', note: 'ours' } }));
  await addDate(await request('/api/dates', { as: 'publisher', body: { title: 'The trip', date: '2027-05-20', repeats: false } }));
  return { words, photos, voice, song, list, item, other };
}

describe('reading a downloaded copy back in', () => {
  it('puts everything back into an empty app, exactly as it was', async () => {
    await fill();
    const before = await exported();
    const copy = await copyOf(before, { [PHOTO_A]: 'photo a', [PHOTO_B]: 'photo b', [VOICE]: 'a voice' });

    resetTestDatabase();
    expect((await exported()).entries).toEqual([]);

    browserAs('consumer');
    const opened = await openCopy(copy);
    expect(describeCopy(opened)).toMatchObject({ moments: 3, songs: 1, lists: 1, items: 2, dates: 2, files: 3, absent: 0 });
    const steps: string[] = [];
    const result = await restore(opened, (step) => steps.push(step));

    expect(result.added).toEqual({ entries: 4, reactions: 2, comments: 3, lists: 1, items: 2, ratings: 2, dates: 2 });
    expect(result).toMatchObject({ existing: 0, skipped: 0, media: { added: 3, kept: 0, absent: 0 } });
    expect(steps).toContain('media');
    expect(steps).toContain('data');
    expect(settled(await exported())).toEqual(settled(before));

    // The files are back under their own keys, typed by their endings.
    expect(new TextDecoder().decode(bucket.get(PHOTO_A)!.bytes)).toBe('photo a');
    expect(bucket.get(PHOTO_A)!.contentType).toBe('image/jpeg');
    expect(bucket.get(VOICE)!.contentType).toBe('audio/mp4');
    // A photo moment has its photos in order again.
    const moments = await json(await feed(await request('/api/feed/noticing', { as: 'publisher' }), params({ channel: 'noticing' })));
    expect(moments.find((m: any) => m.content === 'Two of them').mediaKeys).toEqual([PHOTO_A, PHOTO_B]);
    // Each extension that reads copies back was handed its own part.
    expect(kept.calls).toEqual([{ data: { kept: ['a', 'b'] }, role: 'consumer' }]);
    expect(result.extensions).toEqual({ keeper: { added: 2 } });
    // One that does not read copies back says so, and nothing breaks.
    expect(await json(await importPiece(await request('/api/import', { as: 'consumer', body: { kind: 'extension', id: 'silent', data: {} } })))).toEqual({ skipped: true });
    expect(await json(await importPiece(await request('/api/import', { as: 'consumer', body: { kind: 'extension', id: 'gone', data: {} } })))).toEqual({ skipped: true });
  });

  it('adds nothing the second time', async () => {
    await fill();
    const before = await exported();
    for (const key of [PHOTO_A, PHOTO_B, VOICE]) bucket.set(key, { bytes: new Uint8Array([1]), contentType: 'x/kept' });
    browserAs('publisher');
    const result = await restore(await openCopy(await copyOf(before, { [PHOTO_A]: 'new bytes', [PHOTO_B]: 'b', [VOICE]: 'v' })), () => {});

    expect(Object.values(result.added).every((n) => n === 0)).toBe(true);
    expect(result.existing).toBe(4 + 2 + 3 + 1 + 2 + 2 + 2);
    expect(result.media).toEqual({ added: 0, kept: 3, absent: 0 });
    // A file that is here is never written over.
    expect(bucket.get(PHOTO_A)).toEqual({ bytes: new Uint8Array([1]), contentType: 'x/kept' });
    expect(settled(await exported())).toEqual(settled(before));
    expect(await db.select().from(entryMedia)).toHaveLength(2);
  });

  it('leaves what is here alone: changed since, in the Trash, or added since', async () => {
    const { words, song, item } = await fill();
    const copy = await exported();

    await editEntry(await request(`/api/entries/${words.id}`, { method: 'PATCH', as: 'consumer', body: { content: 'Changed since' } }), params({ id: words.id }));
    await removeEntry(await request(`/api/entries/${song.id}`, { method: 'DELETE', as: 'publisher' }), params({ id: song.id }));
    await rate('publisher', item.id, 1);
    const newer = await createEntry('publisher', { channel: 'noticing', contentType: 'text', content: 'Added since' });

    const answer = await json(await send('entries', copy.entries));
    expect(answer.added).toEqual({ entries: 0, reactions: 0, comments: 0 });
    await send('items', copy.lists.flatMap((l: any) => l.items.map((i: any) => ({ ...i, listId: l.id }))));

    const now = await exported();
    expect(now.entries.find((e: any) => e.id === words.id).content).toBe('Changed since');
    expect(now.entries.some((e: any) => e.id === newer.id)).toBe(true);
    // Still in the Trash: not brought back, not doubled.
    expect(now.entries.some((e: any) => e.id === song.id)).toBe(false);
    expect((await json(await trash())).map((e: any) => e.id)).toEqual([song.id]);
    // Stars someone has given are theirs to keep.
    expect((await openList('publisher', item.listId ?? copy.lists[0].id)).items.find((i: any) => i.id === item.id).votes.publisher).toBe(1);
  });

  it('adds only the missing part of something that is half here', async () => {
    const { words } = await fill();
    const copy = await exported();
    const entry = copy.entries.find((e: any) => e.id === words.id);
    const extra = { ...entry, comments: [...entry.comments, { id: 'from-the-copy', author: 'consumer', body: 'said elsewhere', createdAt: '2026-01-01T00:00:00.000Z' }] };
    expect(await json(await send('entries', [extra]))).toEqual({ added: { entries: 0, reactions: 0, comments: 1 }, existing: 4, skipped: 0 });
    expect((await exported()).entries.find((e: any) => e.id === words.id).comments.map((c: any) => c.body)).toContain('said elsewhere');
  });

  it('leaves out what the app would never have written', async () => {
    const list = await createList('publisher');
    const at = '2026-01-01T00:00:00.000Z';
    const good = { id: 'ok-1', channel: 'noticing', contentType: 'text', content: 'fine', createdBy: 'consumer', createdAt: at };
    const answer = await json(
      await send('entries', [
        good,
        { ...good, id: 'bad id with spaces' },
        { ...good, id: 'ok-2', channel: 'letters' },
        { ...good, id: 'ok-3', channel: 'jukebox', contentType: 'text' },
        { ...good, id: 'ok-4', createdAt: 'yesterday' },
        { ...good, id: 'ok-5', content: '   ' },
        { ...good, id: 'ok-6', contentType: 'photo', mediaKeys: ['../../etc/passwd'] },
        { ...good, id: 'ok-7', mediaKeys: [PHOTO_A] },
        { ...good, id: 'ok-8', reactions: [{ person: 'someone', emoji: '❤️', updatedAt: at }, { person: 'consumer', emoji: '🔥', updatedAt: at }] },
        { ...good, id: 'ok-9', createdBy: 'someone else', comments: [{ id: 'c-1', author: 'nobody', body: 'x', createdAt: at }] },
        null,
      ])
    );
    // ok-1, ok-8 (without its reactions) and ok-9 (nobody's, without its comment).
    expect(answer).toEqual({ added: { entries: 3, reactions: 0, comments: 0 }, existing: 0, skipped: 11 });
    expect((await db.select().from(entries).where(eq(entries.id, 'ok-9')))[0].createdBy).toBeNull();

    const items = await json(
      await send('items', [
        { id: 'i-1', listId: list.id, title: 'Fine', createdAt: at, ratings: [{ person: 'consumer', rating: 9, updatedAt: at }] },
        { id: 'i-2', listId: 'no-such-list', title: 'Lost', createdAt: at },
        { id: 'i-3', listId: list.id, title: '', createdAt: at },
      ])
    );
    expect(items).toEqual({ added: { items: 1, ratings: 0, comments: 0 }, existing: 0, skipped: 3 });
    expect(await json(await send('dates', [{ id: 'd-1', title: 'A day', date: 'soon', createdAt: at }]))).toMatchObject({ skipped: 1 });
    expect(await json(await send('lists', [{ id: 'l-1', title: '', createdAt: at }]))).toMatchObject({ skipped: 1 });
  });

  it('takes one piece at a time, from someone signed in', async () => {
    const row = (n: number) => ({ id: `e-${n}`, channel: 'noticing', contentType: 'text', content: 'x', createdAt: '2026-01-01T00:00:00.000Z' });
    expect((await send('entries', Array.from({ length: 41 }, (_, n) => row(n)))).status).toBe(413);
    const chatty = { ...row(1), comments: Array.from({ length: 300 }, (_, n) => ({ id: `c-${n}`, author: 'consumer', body: 'hi', createdAt: '2026-01-01T00:00:00.000Z' })) };
    expect((await send('entries', [chatty])).status).toBe(413);
    expect((await send('entries', [row(1)], null)).status).toBe(401);
    expect((await send('everything', [row(1)])).status).toBe(400);
    expect((await importPiece(await request('/api/import', { as: 'publisher', body: { kind: 'entries' } }))).status).toBe(400);

    // The browser cuts a long thread into several pieces, and it all arrives.
    const cut = pieces([chatty]);
    expect(cut.length).toBeGreaterThan(1);
    browserAs('publisher');
    const result = await restore({ data: { entries: [chatty] }, files: new Map(), absent: [] }, () => {});
    expect(result).toMatchObject({ added: { entries: 1, comments: 300 }, existing: 0, skipped: 0 });
  });
});

describe('putting photos and voice notes back', () => {
  const put = async (key: string, text: string, as: Role | null = 'publisher', length?: number) => {
    const headers: Record<string, string> = { 'content-length': String(length ?? text.length) };
    if (as) headers.cookie = `foryou-session=${await createSessionToken(as)}`;
    return putBack(
      new NextRequest(`http://localhost/api/import/media?key=${encodeURIComponent(key)}`, { method: 'PUT', headers, body: text, duplex: 'half' } as any)
    );
  };
  const ask = async (keys: unknown, as: Role | null = 'publisher') => askMedia(await request('/api/import/media', { as, body: { keys } }));

  it('says which files are missing, stores those, and never writes over one', async () => {
    bucket.set(PHOTO_A, { bytes: new Uint8Array([1]), contentType: 'image/jpeg' });
    expect(await json(await ask([PHOTO_A, PHOTO_B]))).toEqual({ missing: [PHOTO_B] });

    const stored = await put(PHOTO_B, 'bytes');
    expect(stored.status).toBe(201);
    expect(bucket.get(PHOTO_B)!.contentType).toBe('image/jpeg');
    const again = await put(PHOTO_B, 'other bytes');
    expect(again.status).toBe(200);
    expect(await json(again)).toEqual({ key: PHOTO_B, kept: true });
    expect(new TextDecoder().decode(bucket.get(PHOTO_B)!.bytes)).toBe('bytes');
  });

  it('only takes this app’s own keys, of a kind it stores, within the size cap', async () => {
    expect((await put('../secrets.txt', 'x')).status).toBe(400);
    expect((await put('lists/photo-1.jpg', 'x')).status).toBe(400);
    expect((await put('noticing/photo-11111111-1111-4111-8111-111111111111.html', '<script>')).status).toBe(415);
    expect((await put(PHOTO_A, 'x', 'publisher', 31 * 1024 * 1024)).status).toBe(413);
    expect((await put(PHOTO_A, 'x', null)).status).toBe(401);
    expect((await ask(['../secrets.txt'])).status).toBe(400);
    expect((await ask([])).status).toBe(400);
    expect((await ask(Array.from({ length: 26 }, () => PHOTO_A))).status).toBe(400);
    expect((await ask([PHOTO_A], null)).status).toBe(401);
    expect(bucket.size).toBe(0);
  });
});

describe('opening a copy', () => {
  it('reads a zip back, one made here or one packed again in a folder', async () => {
    const made = await copyOf({ format: 'two-of-us-export', version: 1, media: [PHOTO_A, PHOTO_B] }, { [PHOTO_A]: 'photo a' });
    const files = await unzip(made);
    expect(files.map((f) => f.name)).toEqual(['data.json', `media/${PHOTO_A}`]);
    expect(await (await files[1].blob()).text()).toBe('photo a');

    const opened = await openCopy(made);
    expect([...opened.files.keys()]).toEqual([PHOTO_A]);
    expect(opened.absent).toEqual([PHOTO_B]);

    const nested = zip([
      await zipEntry('__MACOSX/copy/._data.json', 'junk'),
      await zipEntry('copy/data.json', JSON.stringify({ format: 'two-of-us-export', version: 1, media: [PHOTO_A] })),
      await zipEntry(`copy/media/${PHOTO_A}`, 'photo a'),
    ]);
    expect([...(await openCopy(nested)).files.keys()]).toEqual([PHOTO_A]);
  });

  it('says no to anything else', async () => {
    await expect(openCopy(new Blob(['hello']))).rejects.toBeInstanceOf(NotACopy);
    await expect(openCopy(zip([await zipEntry('notes.txt', 'hi')]))).rejects.toBeInstanceOf(NotACopy);
    await expect(openCopy(zip([await zipEntry('data.json', '{"format":"something else","version":1}')]))).rejects.toBeInstanceOf(NotACopy);
    await expect(openCopy(zip([await zipEntry('data.json', '{"format":"two-of-us-export","version":99}')]))).rejects.toThrow(/newer/);
    await expect(openCopy(zip([await zipEntry('data.json', '{not json')]))).rejects.toBeInstanceOf(NotACopy);
  });
});
