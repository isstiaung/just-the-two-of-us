import { NextRequest, NextResponse } from 'next/server';
import { and, desc, inArray, isNull } from 'drizzle-orm';
import { db } from '@/lib/db';
import { entries, listItems, lists, sharedDates } from '@/lib/schema';
import { getRoleFromRequest } from '@/lib/auth';
import { ENTRY_CHANNELS } from '@/lib/shared';
import { matchesWords } from '@/lib/lists';
import { itemFields } from '@/lib/listsDb';
import { momentCaption } from '@/lib/moments';
import { attachMedia } from '@/lib/media';
import { attachReactions } from '@/lib/reactions';
import { attachCommentCounts } from '@/lib/comments';

export const dynamic = 'force-dynamic';

// How many of each kind come back; `totals` says how many matched.
const SHOWN = 20;
const MAX_QUERY = 100;

// Search everything the two of you have added: GET /api/search?q=words
//   → { q, moments[], songs[], items[], dates[], totals: { moments, songs, items, dates } }
// Every word has to be somewhere in the thing, whatever its case or accents:
// a moment's caption, a song's link or note, a list item's title, note, label
// or extra fields, a date's title or note. Comments are not searched, and
// nothing removed is found.
//
// The matching is done here, not in SQL: SQLite's LIKE only folds case for
// plain a-z, and "cafe" should find "Café". Two people's worth of words is a
// small thing to read through.
export async function GET(request: NextRequest) {
  const viewer = await getRoleFromRequest(request);
  if (!viewer) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const q = (request.nextUrl.searchParams.get('q') ?? '').trim().slice(0, MAX_QUERY);
  if (q.length < 2) {
    return NextResponse.json({ q, moments: [], songs: [], items: [], dates: [], totals: { moments: 0, songs: 0, items: 0, dates: 0 } });
  }

  const added = await db
    .select()
    .from(entries)
    .where(and(inArray(entries.channel, ENTRY_CHANNELS), isNull(entries.deletedAt)))
    .orderBy(desc(entries.createdAt), desc(entries.id));
  const moments = added.filter((e) => {
    if (e.channel !== 'noticing') return false;
    // What the card prints, so the filename an early photo carries is not found.
    const { caption, note } = momentCaption(e);
    return matchesWords([caption, note], q);
  });
  const songs = added.filter((e) => e.channel === 'jukebox' && matchesWords([e.content, e.note], q));

  // Only what an item says. Stars are not searched or sent, so a blind list
  // gives nothing away here.
  // Two reads, not a join: rows come back keyed by column name (lib/db.ts),
  // and a list and an item both have a "title".
  const [onLists, liveLists] = await Promise.all([
    db
      .select()
      .from(listItems)
      .where(isNull(listItems.deletedAt))
      .orderBy(desc(listItems.createdAt), desc(listItems.id)),
    db.select({ id: lists.id, title: lists.title, emoji: lists.emoji }).from(lists).where(isNull(lists.deletedAt)),
  ]);
  const listOf = new Map(liveLists.map((l) => [l.id, l]));
  const items = onLists
    .filter((i) => listOf.has(i.listId))
    .map((i) => ({
      id: i.id,
      listId: i.listId,
      listTitle: listOf.get(i.listId)!.title,
      listEmoji: listOf.get(i.listId)!.emoji,
      title: i.title,
      label: i.label,
      note: i.note,
      fields: itemFields(i.fields),
      createdBy: i.createdBy,
      createdAt: i.createdAt,
    }))
    .filter((i) => matchesWords([i.title, i.note, i.label, ...Object.values(i.fields)], q));

  const days = await db.select().from(sharedDates).where(isNull(sharedDates.deletedAt)).orderBy(desc(sharedDates.createdAt));
  const dates = days.filter((d) => matchesWords([d.title, d.note], q)).map((d) => ({ ...d, repeats: !!d.repeats }));

  return NextResponse.json({
    q,
    moments: await attachReactions(await attachMedia(await attachCommentCounts(moments.slice(0, SHOWN)))),
    songs: await attachReactions(await attachCommentCounts(songs.slice(0, SHOWN))),
    items: items.slice(0, SHOWN),
    dates: dates.slice(0, SHOWN),
    totals: { moments: moments.length, songs: songs.length, items: items.length, dates: dates.length },
  });
}
