// A year, looked back on: counts and a few things picked out by plain rules
// (most reacted to, both loved, the first). Server only. Nothing here writes,
// guesses or summarises: every line is a count or one of your own things.
import { and, desc, gte, inArray, isNull, lt, sql } from 'drizzle-orm';
import { db } from './db';
import { entries, listItems, lists, sharedDates } from './schema';
import type { Role } from './auth';
import { ENTRY_CHANNELS } from './shared';
import { attachMedia } from './media';
import { attachReactions } from './reactions';
import { attachCommentCounts } from './comments';
import { attachRatings } from './ratings';
import { itemView, listView } from './listsDb';
import { bothLove } from './lists';
import { localIso, localShift, offsetMinutes, yearBounds } from './localTime';

const PHOTOS = 9;
const FAVOURITES = 3;
const LOVED = 8;
const TOP_LISTS = 5;

const PERSONS = ['publisher', 'consumer'] as const;
type PerPerson = Record<(typeof PERSONS)[number], { moments: number; songs: number; items: number }>;

// `n` picked evenly from across a list, first and last included.
function spread<T>(all: T[], n: number): T[] {
  if (all.length <= n) return all;
  return Array.from({ length: n }, (_, i) => all[Math.round((i * (all.length - 1)) / (n - 1))]);
}

function most<K extends string>(counts: Map<K, number>): { key: K; count: number } | null {
  let best: { key: K; count: number } | null = null;
  // Earliest wins a tie: the map is filled oldest first.
  for (const [key, count] of counts) if (!best || count > best.count) best = { key, count };
  return best;
}

export async function yearReview(viewer: Role, year: number, offset: string | null) {
  const minutes = offsetMinutes(offset);
  const [from, to] = yearBounds(year, minutes);
  const inYear = (column: typeof entries.createdAt | typeof listItems.createdAt | typeof sharedDates.createdAt) =>
    and(gte(column, from), lt(column, to));

  // Which years there is anything to look back on, newest first.
  const shift = localShift(offset);
  const yearsOf = async (table: typeof entries | typeof listItems) => {
    const y = sql<string>`strftime('%Y', ${table.createdAt}, ${shift})`;
    const rows = await db.select({ y }).from(table).where(isNull(table.deletedAt)).groupBy(y);
    return rows.map((r) => Number(r.y));
  };
  const years = [...new Set([...(await yearsOf(entries)), ...(await yearsOf(listItems))])]
    .filter((y) => Number.isInteger(y) && y > 2000)
    .sort((a, b) => b - a);

  // Oldest first, so "the first" and tie-breaks read naturally.
  const added = (
    await db
      .select()
      .from(entries)
      .where(and(inArray(entries.channel, ENTRY_CHANNELS), isNull(entries.deletedAt), inYear(entries.createdAt)))
      .orderBy(desc(entries.createdAt), desc(entries.id))
  ).reverse();
  const moments = await attachReactions(
    await attachMedia(await attachCommentCounts(added.filter((e) => e.channel === 'noticing')))
  );
  const songs = await attachReactions(await attachCommentCounts(added.filter((e) => e.channel === 'jukebox')));

  const liveLists = (await db.select().from(lists).where(isNull(lists.deletedAt))).map(listView);
  const listOf = new Map(liveLists.map((l) => [l.id, l]));
  const itemRows = (
    await db
      .select()
      .from(listItems)
      .where(and(isNull(listItems.deletedAt), inYear(listItems.createdAt)))
      .orderBy(desc(listItems.createdAt), desc(listItems.id))
  ).filter((i) => listOf.has(i.listId));
  // Stars obey the blind rule here as everywhere: what this viewer has not
  // rated on a blind list comes back without them, and is never "both loved".
  const items = await attachCommentCounts(
    await attachRatings(itemRows.map(itemView), viewer, (i) => listOf.get(i.listId)!.blind)
  );

  const [dates] = await db
    .select({ count: sql<number>`count(*)` })
    .from(sharedDates)
    .where(and(isNull(sharedDates.deletedAt), inYear(sharedDates.createdAt)));

  const people: PerPerson = {
    publisher: { moments: 0, songs: 0, items: 0 },
    consumer: { moments: 0, songs: 0, items: 0 },
  };
  const by = (who: string | null) => (who === 'publisher' || who === 'consumer' ? people[who] : null);
  for (const m of moments) { const p = by(m.createdBy); if (p) p.moments++; }
  for (const s of songs) { const p = by(s.createdBy); if (p) p.songs++; }
  for (const i of items) { const p = by(i.createdBy); if (p) p.items++; }

  // The busiest month and day, by the viewer's calendar.
  const perMonth = new Map<string, number>();
  const perDay = new Map<string, number>();
  for (const e of [...moments, ...songs].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const local = localIso(e.createdAt, minutes);
    perMonth.set(local.slice(0, 7), (perMonth.get(local.slice(0, 7)) ?? 0) + 1);
    perDay.set(local.slice(0, 10), (perDay.get(local.slice(0, 10)) ?? 0) + 1);
  }
  const month = most(perMonth);
  const day = most(perDay);

  const emoji = new Map<string, number>();
  let reactions = 0;
  for (const e of [...moments, ...songs]) {
    for (const used of Object.values(e.reactions ?? {})) {
      if (!used) continue;
      reactions++;
      emoji.set(used, (emoji.get(used) ?? 0) + 1);
    }
  }
  const comments =
    [...moments, ...songs].reduce((n, e) => n + (e.commentCount ?? 0), 0) +
    items.reduce((n, i) => n + (i.commentCount ?? 0), 0);

  const photoMoments = moments.filter((m) => m.contentType === 'photo');
  const photoKeys = photoMoments.flatMap((m) =>
    (m.mediaKeys.length > 0 ? m.mediaKeys : m.mediaKey ? [m.mediaKey] : []).map((key) => ({ entryId: m.id, key }))
  );

  // The moments that drew the most from the two of you: reactions, then comments.
  const warmth = (m: (typeof moments)[number]) => Object.keys(m.reactions ?? {}).length * 2 + (m.commentCount ?? 0);
  const favourites = moments
    .filter((m) => warmth(m) > 0)
    .sort((a, b) => warmth(b) - warmth(a) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, FAVOURITES);

  const loved = items.filter(bothLove).reverse();
  const perList = new Map<string, number>();
  for (const i of items) perList.set(i.listId, (perList.get(i.listId) ?? 0) + 1);

  return {
    year,
    years,
    counts: {
      moments: moments.length,
      photos: photoKeys.length,
      voice: moments.filter((m) => m.contentType === 'voice').length,
      songs: songs.length,
      items: items.length,
      ticked: items.filter((i) => i.doneAt && listOf.get(i.listId)!.ticks).length,
      dates: Number(dates?.count ?? 0),
      reactions,
      comments,
    },
    people,
    busiestMonth: month && { month: month.key, count: month.count },
    busiestDay: day && day.count > 1 ? { day: day.key, count: day.count } : null,
    emoji: [...emoji].map(([e, count]) => ({ emoji: e, count })).sort((a, b) => b.count - a.count),
    first: moments[0] ?? null,
    favourites,
    photos: spread(photoKeys, PHOTOS),
    bothLoved: {
      total: loved.length,
      items: loved.slice(0, LOVED).map((i) => {
        const list = listOf.get(i.listId)!;
        return { id: i.id, title: i.title, listId: list.id, listTitle: list.title, listEmoji: list.emoji };
      }),
    },
    lists: [...perList]
      .map(([id, count]) => ({ id, title: listOf.get(id)!.title, emoji: listOf.get(id)!.emoji, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, TOP_LISTS),
  };
}

export type YearReview = Awaited<ReturnType<typeof yearReview>>;
