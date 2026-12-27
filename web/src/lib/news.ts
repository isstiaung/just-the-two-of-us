// "New since you last looked": what the other person has added to each
// section since this person last opened it. Server only.
//
// It is kept per person and only ever answered for the person asking. Nothing
// here tells one of you when, or whether, the other has looked at something.
import { and, asc, eq, gt, isNull, sql } from 'drizzle-orm';
import { db } from './db';
import { entries, lastSeen, listItems, lists, sharedDates } from './schema';
import type { Role } from './auth';

export type News = {
  noticing: number;
  jukebox: number;
  dates: number;
  // Only the lists that have something new.
  lists: { id: string; title: string; emoji: string | null; count: number }[];
};

// The row that says when a person's count began. Whatever was added before
// that is not new: without it, everything ever added would be on day one.
const START = '*';

async function seenBy(viewer: Role): Promise<{ at: Map<string, string>; start: string }> {
  const rows = await db.select().from(lastSeen).where(eq(lastSeen.person, viewer));
  const at = new Map(rows.map((r) => [r.section, r.seenAt]));
  let start = at.get(START);
  if (!start) {
    start = new Date().toISOString();
    await db.insert(lastSeen).values({ person: viewer, section: START, seenAt: start }).onConflictDoNothing();
  }
  return { at, start };
}

export async function newsFor(viewer: Role): Promise<News> {
  const { at, start } = await seenBy(viewer);
  const other: Role = viewer === 'publisher' ? 'consumer' : 'publisher';
  const since = (section: string) => at.get(section) ?? start;
  // Named, because rows come back keyed by column name (lib/db.ts) and the two
  // counts are otherwise the same text.
  const count = (channel: 'noticing' | 'jukebox') =>
    sql<number>`coalesce(sum(case when ${entries.channel} = ${channel} and ${entries.createdAt} > ${since(channel)} then 1 else 0 end), 0)`.as(
      `new_${channel}`
    );

  const [added] = await db
    .select({ noticing: count('noticing'), jukebox: count('jukebox') })
    .from(entries)
    .where(and(eq(entries.createdBy, other), isNull(entries.deletedAt), gt(entries.createdAt, start)));

  const [dates] = await db
    .select({ count: sql<number>`count(*)` })
    .from(sharedDates)
    .where(
      and(eq(sharedDates.createdBy, other), isNull(sharedDates.deletedAt), gt(sharedDates.createdAt, since('dates')))
    );

  // Each list has its own "last looked", falling back to when the count began.
  const onLists = await db
    .select({ id: lists.id, title: lists.title, emoji: lists.emoji, count: sql<number>`count(*)` })
    .from(listItems)
    .innerJoin(lists, eq(lists.id, listItems.listId))
    .leftJoin(
      lastSeen,
      and(eq(lastSeen.person, viewer), eq(lastSeen.section, sql`'list:' || ${listItems.listId}`))
    )
    .where(
      and(
        eq(listItems.createdBy, other),
        isNull(listItems.deletedAt),
        isNull(lists.deletedAt),
        gt(listItems.createdAt, sql`coalesce(${lastSeen.seenAt}, ${start})`)
      )
    )
    .groupBy(lists.id)
    .orderBy(asc(lists.createdAt));

  return {
    noticing: Number(added?.noticing ?? 0),
    jukebox: Number(added?.jukebox ?? 0),
    dates: Number(dates?.count ?? 0),
    lists: onLists.map((l) => ({ ...l, count: Number(l.count) })),
  };
}

// This person is looking at a section now. Answers when they last did (so the
// page can point out what is new this once) and moves the mark to now.
export async function markSeen(viewer: Role, section: string): Promise<string> {
  const { at, start } = await seenBy(viewer);
  const now = new Date().toISOString();
  await db
    .insert(lastSeen)
    .values({ person: viewer, section, seenAt: now })
    .onConflictDoUpdate({ target: [lastSeen.person, lastSeen.section], set: { seenAt: now } });
  return at.get(section) ?? start;
}
