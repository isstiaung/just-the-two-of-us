import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { entries, lists, listItems, sharedDates } from '@/lib/schema';
import { and, asc, desc, eq, inArray, isNull, lt, sql } from 'drizzle-orm';
import { getRoleFromRequest } from '@/lib/auth';
import { attachMedia } from '@/lib/media';
import { attachReactions } from '@/lib/reactions';
import { attachCommentCounts } from '@/lib/comments';
import { attachRatings } from '@/lib/ratings';
import { itemView, listView } from '@/lib/listsDb';
import { isIsoDay } from '@/lib/dates';

export const dynamic = 'force-dynamic';

const LATEST = 3;
const AWAITING_SAMPLE = 6;
const ON_THIS_DAY = 6;

// Moments and songs added on today's day and month in an earlier year, newest
// first. "Today" is the viewer's own calendar day: the page sends it together
// with its offset from UTC in minutes, because created_at is kept in UTC and
// something added just after midnight belongs to the local day.
function onThisDay(today: string | null, offset: string | null) {
  if (!isIsoDay(today)) return Promise.resolve([]);
  const minutes = Number(offset);
  const shift = Number.isInteger(minutes) && Math.abs(minutes) <= 14 * 60 ? minutes : 0;
  const local = `${shift < 0 ? '-' : '+'}${Math.abs(shift)} minutes`;

  const [year, month, day] = today.split('-');
  const days = [`${month}-${day}`];
  // 29 Feb is remembered on 28 Feb in a year that has none, as on Dates.
  const leap = new Date(Date.UTC(Number(year), 1, 29)).getUTCMonth() === 1;
  if (days[0] === '02-28' && !leap) days.push('02-29');

  return db
    .select()
    .from(entries)
    .where(
      and(
        isNull(entries.deletedAt),
        inArray(entries.channel, ['noticing', 'jukebox']),
        inArray(sql`strftime('%m-%d', ${entries.createdAt}, ${local})`, days),
        lt(sql`strftime('%Y', ${entries.createdAt}, ${local})`, year)
      )
    )
    .orderBy(desc(entries.createdAt))
    .limit(ON_THIS_DAY);
}

// Everything the Home page shows, in one round trip: the latest few moments
// and songs, every list with what is still waiting for this viewer's stars
// (and, for pinned lists, its latest few items), and every shared date (the
// page picks the next one on the browser's local calendar). With
// ?today=YYYY-MM-DD&offset=<minutes ahead of UTC> it also carries what was
// added on this day in earlier years.
export async function GET(request: NextRequest) {
  const viewer = await getRoleFromRequest(request);
  if (!viewer) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const latest = (channel: 'noticing' | 'jukebox') =>
    db
      .select()
      .from(entries)
      .where(and(eq(entries.channel, channel), isNull(entries.deletedAt)))
      .orderBy(desc(entries.createdAt))
      .limit(LATEST);

  const query = request.nextUrl.searchParams;
  const [momentRows, songRows, listRows, itemRows, dates, pastRows] = await Promise.all([
    latest('noticing'),
    latest('jukebox'),
    db.select().from(lists).where(isNull(lists.deletedAt)).orderBy(asc(lists.createdAt)),
    db.select().from(listItems).where(isNull(listItems.deletedAt)).orderBy(desc(listItems.createdAt)),
    db.select().from(sharedDates).where(isNull(sharedDates.deletedAt)).orderBy(asc(sharedDates.date)),
    onThisDay(query.get('today'), query.get('offset')),
  ]);

  const views = new Map(listRows.map((l) => [l.id, listView(l)]));
  const live = itemRows.map(itemView).filter((i) => views.has(i.listId));

  const [moments, songs, pastMoments, pastSongs, items] = await Promise.all([
    attachCommentCounts(await attachReactions(await attachMedia(momentRows))),
    attachCommentCounts(await attachReactions(songRows)),
    attachCommentCounts(await attachReactions(await attachMedia(pastRows.filter((e) => e.channel === 'noticing')))),
    attachCommentCounts(await attachReactions(pastRows.filter((e) => e.channel === 'jukebox'))),
    attachCommentCounts(await attachRatings(live, viewer, (i) => views.get(i.listId)!.blind)),
  ]);

  return NextResponse.json({
    viewer,
    moments,
    songs,
    onThisDay: { moments: pastMoments, songs: pastSongs },
    lists: [...views.values()].map((list) => {
      const own = items.filter((i) => i.listId === list.id);
      // Waiting for your stars = you have not rated it yet, blind list or not.
      const awaiting = list.stars ? own.filter((i) => i.votes[viewer] == null) : [];
      return {
        list,
        total: own.length,
        latest: list.pinned ? own.slice(0, LATEST) : [],
        awaiting: {
          count: awaiting.length,
          sample: awaiting.slice(0, AWAITING_SAMPLE).map((i) => ({ id: i.id, title: i.title, label: i.label })),
        },
      };
    }),
    dates: dates.map((d) => ({ ...d, repeats: !!d.repeats })),
  });
}
