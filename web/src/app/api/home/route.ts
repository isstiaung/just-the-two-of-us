import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { entries, lists, listItems, sharedDates } from '@/lib/schema';
import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { getRoleFromRequest } from '@/lib/auth';
import { attachMedia } from '@/lib/media';
import { attachReactions } from '@/lib/reactions';
import { attachCommentCounts } from '@/lib/comments';
import { attachRatings } from '@/lib/ratings';
import { itemView, listView } from '@/lib/listsDb';

export const dynamic = 'force-dynamic';

const LATEST = 3;
const AWAITING_SAMPLE = 6;

// Everything the Home page shows, in one round trip: the latest few moments
// and songs, every list with what is still waiting for this viewer's stars
// (and, for pinned lists, its latest few items), and every shared date (the
// page picks the next one on the browser's local calendar).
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

  const [momentRows, songRows, listRows, itemRows, dates] = await Promise.all([
    latest('noticing'),
    latest('jukebox'),
    db.select().from(lists).where(isNull(lists.deletedAt)).orderBy(asc(lists.createdAt)),
    db.select().from(listItems).where(isNull(listItems.deletedAt)).orderBy(desc(listItems.createdAt)),
    db.select().from(sharedDates).where(isNull(sharedDates.deletedAt)).orderBy(asc(sharedDates.date)),
  ]);

  const views = new Map(listRows.map((l) => [l.id, listView(l)]));
  const live = itemRows.map(itemView).filter((i) => views.has(i.listId));

  const [moments, songs, items] = await Promise.all([
    attachCommentCounts(await attachReactions(await attachMedia(momentRows))),
    attachCommentCounts(await attachReactions(songRows)),
    attachCommentCounts(await attachRatings(live, viewer, (i) => views.get(i.listId)!.blind)),
  ]);

  return NextResponse.json({
    viewer,
    moments,
    songs,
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
