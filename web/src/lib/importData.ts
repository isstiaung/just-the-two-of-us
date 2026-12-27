// Reading a downloaded copy back in (see lib/exportData.ts for what one
// holds). Server only.
//
// The rule is "add what is missing, leave what is here alone". Everything is
// matched by its own id (stars and reactions by whose they are): something
// whose id is already in the database is skipped untouched, whether it is in
// view or in the Trash. Nothing is ever changed or removed by an import, so
// reading the same copy in twice adds nothing the second time.
//
// The browser sends a copy in pieces (lib/restore.ts), because one request
// may only run so many statements. Each piece is checked row by row here; a
// row that is not what the app itself would have written is left out and
// counted, never guessed at.
import { inArray } from 'drizzle-orm';
import { v4 as uuid } from 'uuid';
import { db } from './db';
import { comments, entries, entryMedia, itemRatings, listItems, lists, reactions, sharedDates } from './schema';
import { chunk, inBatches } from './chunk';
import { ENTRY_CHANNELS, MAX_PHOTOS, isReactionEmoji } from './shared';
import { isAppMediaKey } from './mediaKeys';
import { MAX_COMMENT_LENGTH } from './comments';
import { readListInput } from './listsDb';
import { LIMITS } from './lists';
import { readDateInput } from './dates';

export const IMPORT_KINDS = ['entries', 'lists', 'items', 'dates'] as const;
export type ImportKind = (typeof IMPORT_KINDS)[number];

// One request carries at most this much: rows, and everything hanging off
// them (photos, reactions, stars, comments). lib/restore.ts cuts to fit.
export const MAX_IMPORT_ROWS = 40;
export const MAX_IMPORT_WEIGHT = 240;
const MAX_TEXT = 20_000;

export type ImportResult = {
  // Newly written, by what it is.
  added: Record<string, number>;
  // Already in the database, left as it was.
  existing: number;
  // Not something this app would have written, so left out.
  skipped: number;
};

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const isId = (v: unknown): v is string => typeof v === 'string' && ID.test(v);
const isPerson = (v: unknown): v is 'publisher' | 'consumer' => v === 'publisher' || v === 'consumer';
const personOrNull = (v: unknown) => (isPerson(v) ? v : null);
const isText = (v: unknown, max = MAX_TEXT): v is string => typeof v === 'string' && v.length <= max;
const textOrNull = (v: unknown, max = MAX_TEXT) => (isText(v, max) && v !== '' ? v : null);
// A time, as the app stamps them. Rewritten in that exact form, because the
// app sorts and compares times as text.
const when = (v: unknown): string | null => {
  if (typeof v !== 'string' || v.length > 40) return null;
  const ms = Date.parse(v);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
};
const list = (v: unknown): any[] => (Array.isArray(v) ? v : []);

// How much one row costs to write: itself and all that hangs off it.
export function importWeight(row: any): number {
  return 1 + list(row?.mediaKeys).length + list(row?.reactions).length + list(row?.ratings).length + list(row?.comments).length;
}

// Rows of `width` columns, as many per statement as D1's cap allows. A row
// that turns out to be there already (someone added it meanwhile) is left.
async function insert(table: any, rows: any[], width: number) {
  for (const batch of chunk(rows, Math.max(1, Math.floor(90 / width)))) {
    await db.insert(table).values(batch).onConflictDoNothing();
  }
}

async function idsIn(table: any, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await inBatches(ids, (batch) => db.select({ id: table.id }).from(table).where(inArray(table.id, batch)));
  return new Set(rows.map((r: any) => r.id));
}

// Comments hang off moments, songs and list items alike. Each has its own id.
async function addComments(parents: { id: string; comments: unknown }[], result: ImportResult) {
  const rows: (typeof comments.$inferInsert)[] = [];
  for (const parent of parents) {
    for (const c of list(parent.comments)) {
      const createdAt = when(c?.createdAt);
      if (!isId(c?.id) || !isPerson(c?.author) || !isText(c?.body, MAX_COMMENT_LENGTH) || !c.body.trim() || !createdAt) {
        result.skipped++;
        continue;
      }
      rows.push({ id: c.id, entryId: parent.id, author: c.author, body: c.body, createdAt, deletedAt: null });
    }
  }
  const here = await idsIn(comments, rows.map((r) => r.id));
  const fresh = rows.filter((r) => !here.has(r.id));
  result.existing += rows.length - fresh.length;
  await insert(comments, fresh, 6);
  result.added.comments = fresh.length;
}

async function importEntries(rows: any[], result: ImportResult) {
  const good: { row: typeof entries.$inferInsert; mediaKeys: string[]; reactions: unknown; comments: unknown }[] = [];
  for (const e of rows) {
    const createdAt = when(e?.createdAt);
    const channel = ENTRY_CHANNELS.find((c) => c === e?.channel);
    const types = channel === 'jukebox' ? ['link'] : ['text', 'photo', 'voice'];
    const mediaKeys = list(e?.mediaKeys);
    const carriesMedia = e?.contentType === 'photo' || e?.contentType === 'voice';
    if (
      !isId(e?.id) || !createdAt || !channel || !types.includes(e?.contentType) || !isText(e?.content) ||
      (!carriesMedia && !e.content.trim()) ||
      mediaKeys.length > MAX_PHOTOS || mediaKeys.some((k) => !isAppMediaKey(k)) || (!carriesMedia && mediaKeys.length > 0)
    ) {
      result.skipped++;
      continue;
    }
    good.push({
      row: {
        id: e.id,
        channel,
        contentType: e.contentType,
        content: e.content,
        note: textOrNull(e.note),
        mediaKey: mediaKeys[0] ?? null,
        createdBy: personOrNull(e.createdBy),
        createdAt,
        deliverAt: createdAt,
        deletedAt: null,
      },
      mediaKeys,
      reactions: e.reactions,
      comments: e.comments,
    });
  }

  const here = await idsIn(entries, good.map((g) => g.row.id as string));
  const fresh = good.filter((g) => !here.has(g.row.id as string));
  result.existing += good.length - fresh.length;

  // Photo rows first, as when a moment is added: a failure in between leaves
  // rows nobody reads, not a moment with half its photos.
  const photoRows = fresh
    .filter((g) => g.row.contentType === 'photo')
    .flatMap((g) =>
      g.mediaKeys.map((mediaKey, position) => ({
        id: uuid(),
        entryId: g.row.id as string,
        mediaKey,
        position,
        createdAt: g.row.createdAt as string,
      }))
    );
  await insert(entryMedia, photoRows, 5);
  await insert(entries, fresh.map((g) => g.row), 10);
  result.added.entries = fresh.length;

  // Reactions: one per person on each. Whoever already has one keeps it.
  const wanted: (typeof reactions.$inferInsert)[] = [];
  for (const g of good) {
    for (const r of list(g.reactions)) {
      const updatedAt = when(r?.updatedAt);
      if (!isPerson(r?.person) || !isReactionEmoji(r?.emoji) || !updatedAt) {
        result.skipped++;
        continue;
      }
      wanted.push({ entryId: g.row.id as string, person: r.person, emoji: r.emoji, updatedAt });
    }
  }
  const parents = [...new Set(wanted.map((r) => r.entryId))];
  const have = new Set(
    (await inBatches(parents, (batch) => db.select().from(reactions).where(inArray(reactions.entryId, batch)))).map(
      (r) => `${r.entryId}|${r.person}`
    )
  );
  const freshReactions = wanted.filter((r) => !have.has(`${r.entryId}|${r.person}`));
  result.existing += wanted.length - freshReactions.length;
  await insert(reactions, freshReactions, 4);
  result.added.reactions = freshReactions.length;

  await addComments(good.map((g) => ({ id: g.row.id as string, comments: g.comments })), result);
}

async function importLists(rows: any[], result: ImportResult) {
  const good: (typeof lists.$inferInsert)[] = [];
  for (const l of rows) {
    const createdAt = when(l?.createdAt);
    const input = readListInput(l);
    if (!isId(l?.id) || !createdAt || typeof input === 'string') {
      result.skipped++;
      continue;
    }
    good.push({
      id: l.id,
      title: input.title,
      emoji: input.emoji,
      labels: JSON.stringify(input.labels),
      fields: JSON.stringify(input.fields),
      stars: input.stars ? 1 : 0,
      blind: input.blind ? 1 : 0,
      pinned: input.pinned ? 1 : 0,
      ticks: input.ticks ? 1 : 0,
      createdBy: personOrNull(l.createdBy),
      createdAt,
      deletedAt: null,
    });
  }
  const here = await idsIn(lists, good.map((g) => g.id as string));
  const fresh = good.filter((g) => !here.has(g.id as string));
  result.existing += good.length - fresh.length;
  await insert(lists, fresh, 12);
  result.added.lists = fresh.length;
}

// Each row is an item with the id of its list: { listId, …item }.
async function importItems(rows: any[], result: ImportResult) {
  const known = await idsIn(lists, [...new Set(rows.map((i) => i?.listId).filter(isId))]);
  const good: { row: typeof listItems.$inferInsert; ratings: unknown; comments: unknown }[] = [];
  for (const i of rows) {
    const createdAt = when(i?.createdAt);
    const fields = i?.fields && typeof i.fields === 'object' && !Array.isArray(i.fields) ? Object.entries(i.fields) : [];
    const doneAt = i?.doneAt == null ? null : when(i.doneAt);
    if (
      !isId(i?.id) || !isId(i?.listId) || !known.has(i.listId) || !createdAt ||
      !isText(i?.title, LIMITS.itemTitle) || !i.title.trim() ||
      fields.length > LIMITS.fields || fields.some(([k, v]) => !isText(k, LIMITS.field) || !isText(v, LIMITS.value)) ||
      (i.doneAt != null && !doneAt)
    ) {
      result.skipped++;
      continue;
    }
    good.push({
      row: {
        id: i.id,
        listId: i.listId,
        title: i.title,
        label: textOrNull(i.label, LIMITS.label),
        note: textOrNull(i.note, LIMITS.note),
        fields: JSON.stringify(Object.fromEntries(fields)),
        doneAt,
        doneBy: doneAt ? personOrNull(i.doneBy) : null,
        createdBy: personOrNull(i.createdBy),
        createdAt,
        deletedAt: null,
      },
      ratings: i.ratings,
      comments: i.comments,
    });
  }
  const here = await idsIn(listItems, good.map((g) => g.row.id as string));
  const fresh = good.filter((g) => !here.has(g.row.id as string));
  result.existing += good.length - fresh.length;
  await insert(listItems, fresh.map((g) => g.row), 11);
  result.added.items = fresh.length;

  // Stars: one row per person on each. Whoever has rated keeps their stars.
  const wanted: (typeof itemRatings.$inferInsert)[] = [];
  for (const g of good) {
    for (const r of list(g.ratings)) {
      const updatedAt = when(r?.updatedAt);
      if (!isPerson(r?.person) || !Number.isInteger(r?.rating) || r.rating < 1 || r.rating > 5 || !updatedAt) {
        result.skipped++;
        continue;
      }
      wanted.push({ itemId: g.row.id as string, person: r.person, rating: r.rating, updatedAt });
    }
  }
  const parents = [...new Set(wanted.map((r) => r.itemId))];
  const have = new Set(
    (await inBatches(parents, (batch) => db.select().from(itemRatings).where(inArray(itemRatings.itemId, batch)))).map(
      (r) => `${r.itemId}|${r.person}`
    )
  );
  const freshRatings = wanted.filter((r) => !have.has(`${r.itemId}|${r.person}`));
  result.existing += wanted.length - freshRatings.length;
  await insert(itemRatings, freshRatings, 4);
  result.added.ratings = freshRatings.length;

  await addComments(good.map((g) => ({ id: g.row.id as string, comments: g.comments })), result);
}

async function importDates(rows: any[], result: ImportResult) {
  const good: (typeof sharedDates.$inferInsert)[] = [];
  for (const d of rows) {
    const createdAt = when(d?.createdAt);
    const input = readDateInput(d);
    if (!isId(d?.id) || !createdAt || typeof input === 'string') {
      result.skipped++;
      continue;
    }
    good.push({
      id: d.id,
      title: input.title,
      date: input.date,
      repeats: input.repeats ? 1 : 0,
      note: input.note,
      createdBy: personOrNull(d.createdBy),
      createdAt,
      deletedAt: null,
    });
  }
  const here = await idsIn(sharedDates, good.map((g) => g.id as string));
  const fresh = good.filter((g) => !here.has(g.id as string));
  result.existing += good.length - fresh.length;
  await insert(sharedDates, fresh, 8);
  result.added.dates = fresh.length;
}

export async function importRows(kind: ImportKind, rows: unknown[]): Promise<ImportResult> {
  const result: ImportResult = { added: {}, existing: 0, skipped: 0 };
  if (kind === 'entries') await importEntries(rows, result);
  if (kind === 'lists') await importLists(rows, result);
  if (kind === 'items') await importItems(rows, result);
  if (kind === 'dates') await importDates(rows, result);
  return result;
}
