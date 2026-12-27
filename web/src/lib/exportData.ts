// Everything the two of you have added, as one object that could be read back
// in: rows keep their ids, who added them and when. Server only.
//
// It is what the person asking can already see in the app, no more:
//   - nothing that has been removed (the Trash is left out);
//   - on a blind list, an item they have not rated yet carries no stars and
//     no comments, and says so with `withheld: true`.
import { asc, isNull } from 'drizzle-orm';
import { db } from './db';
import { comments, entries, entryMedia, itemRatings, listItems, lists, reactions, sharedDates } from './schema';
import { itemView, listView } from './listsDb';
import { isAppMediaKey } from './mediaKeys';
import { serverExtensions } from './extensions/server';
import type { Role } from './auth';
import { EXPORT_FORMAT, EXPORT_VERSION } from './shared';

export { EXPORT_FORMAT, EXPORT_VERSION };

const group = <T>(rows: T[], key: (row: T) => string) => {
  const map = new Map<string, T[]>();
  for (const row of rows) map.set(key(row), [...(map.get(key(row)) ?? []), row]);
  return map;
};

export async function buildExport(viewer: Role) {
  // Whole tables, one statement each: nothing here grows a parameter list.
  const [entryRows, mediaRows, reactionRows, commentRows, listRows, itemRows, ratingRows, dateRows] =
    await Promise.all([
      db.select().from(entries).where(isNull(entries.deletedAt)).orderBy(asc(entries.createdAt)),
      db.select().from(entryMedia).orderBy(asc(entryMedia.position)),
      db.select().from(reactions),
      db.select().from(comments).where(isNull(comments.deletedAt)).orderBy(asc(comments.createdAt)),
      db.select().from(lists).where(isNull(lists.deletedAt)).orderBy(asc(lists.createdAt)),
      db.select().from(listItems).where(isNull(listItems.deletedAt)).orderBy(asc(listItems.createdAt)),
      db.select().from(itemRatings),
      db.select().from(sharedDates).where(isNull(sharedDates.deletedAt)).orderBy(asc(sharedDates.date)),
    ]);

  const mediaOf = group(mediaRows, (m) => m.entryId);
  const reactionsOf = group(reactionRows, (r) => r.entryId);
  const ratingsOf = group(ratingRows, (r) => r.itemId);
  const commentsOf = group(commentRows, (c) => c.entryId);
  const said = (id: string) =>
    (commentsOf.get(id) ?? []).map((c) => ({ id: c.id, author: c.author, body: c.body, createdAt: c.createdAt }));

  const media = new Set<string>();
  const exportedEntries = entryRows
    // Rows from sections that have been retired are not part of the app.
    .filter((e) => e.channel === 'noticing' || e.channel === 'jukebox')
    .map((e) => {
      const own = (mediaOf.get(e.id) ?? []).map((m) => m.mediaKey);
      const mediaKeys = (own.length > 0 ? own : e.mediaKey ? [e.mediaKey] : []).filter((k) => isAppMediaKey(k));
      mediaKeys.forEach((k) => media.add(k));
      return {
        id: e.id,
        channel: e.channel,
        contentType: e.contentType,
        content: e.content,
        note: e.note,
        mediaKeys,
        createdBy: e.createdBy,
        createdAt: e.createdAt,
        reactions: (reactionsOf.get(e.id) ?? []).map((r) => ({ person: r.person, emoji: r.emoji, updatedAt: r.updatedAt })),
        comments: said(e.id),
      };
    });

  const itemsOf = group(itemRows.map(itemView), (i) => i.listId);
  const exportedLists = listRows.map((row) => {
    const { deletedAt: _gone, ...list } = listView(row);
    return {
      ...list,
      items: (itemsOf.get(list.id) ?? []).map(({ deletedAt: _removed, listId: _list, ...item }) => {
        const ratings = (ratingsOf.get(item.id) ?? []).map((r) => ({
          person: r.person,
          rating: r.rating,
          updatedAt: r.updatedAt,
        }));
        // The blind rule, as in lib/ratings.ts and the comments route: until
        // you have rated it yourself, the other person's stars and what was
        // said about it stay on the server.
        if (list.blind && !ratings.some((r) => r.person === viewer)) {
          return { ...item, ratings: [], comments: [], withheld: true };
        }
        return { ...item, ratings, comments: said(item.id) };
      }),
    };
  });

  // Each extension may add what it keeps, under its own name.
  const extensions: Record<string, unknown> = {};
  for (const [id, extension] of serverExtensions) {
    if (extension.exportData) extensions[id] = await extension.exportData({ role: viewer });
  }

  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    exportedBy: viewer,
    entries: exportedEntries,
    lists: exportedLists,
    dates: dateRows.map(({ deletedAt: _gone, repeats, ...d }) => ({ ...d, repeats: !!repeats })),
    extensions,
    // Every photo and voice note the entries above refer to. In the download
    // each one is the file media/<key>.
    media: [...media],
  };
}

export type ExportData = Awaited<ReturnType<typeof buildExport>>;
