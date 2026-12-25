import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { entries } from '@/lib/schema';
import { and, or, eq, lt, desc, isNull, type SQL } from 'drizzle-orm';
import { attachMedia } from '@/lib/media';
import { attachReactions } from '@/lib/reactions';
import { attachCommentCounts } from '@/lib/comments';

export const dynamic = 'force-dynamic';

const CHANNELS = ['noticing', 'jukebox'] as const;
type Channel = (typeof CHANNELS)[number];

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ channel: string }> }
) {
  const { channel } = await params;
  if (!(CHANNELS as readonly string[]).includes(channel)) {
    return NextResponse.json({ error: 'Invalid channel' }, { status: 400 });
  }

  const conditions: SQL[] = [
    eq(entries.channel, channel as Channel),
    isNull(entries.deletedAt),
  ];

  // Paging by cursor: "everything older than the last one I have". Unlike an
  // offset, it cannot skip or repeat a row when something is added or removed
  // between pages. `before` is that entry's createdAt, `beforeId` its id (the
  // tie-break for two entries stamped in the same millisecond).
  const before = request.nextUrl.searchParams.get('before');
  const beforeId = request.nextUrl.searchParams.get('beforeId');
  if (before) {
    conditions.push(
      beforeId
        ? or(
            lt(entries.createdAt, before),
            and(eq(entries.createdAt, before), lt(entries.id, beforeId))
          )!
        : lt(entries.createdAt, before)
    );
  }

  const limitParam = request.nextUrl.searchParams.get('limit');
  const offsetParam = request.nextUrl.searchParams.get('offset');
  // A junk value falls back to the default rather than binding NaN.
  const parsedLimit = parseInt(limitParam ?? '', 10);
  const parsedOffset = parseInt(offsetParam ?? '', 10);
  const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 200) : null;
  const offset = Number.isFinite(parsedOffset) && parsedOffset > 0 ? parsedOffset : 0;

  const query = db
    .select()
    .from(entries)
    .where(and(...conditions))
    .orderBy(desc(entries.createdAt), desc(entries.id));
  const rows = limit ? await query.limit(limit).offset(offset) : await query;
  // Every card shows how many comments an entry has (the words themselves
  // come from /api/entries/:id/comments).
  const results = await attachCommentCounts(rows);

  // Moments carry their full photo list; moments and songs carry reactions.
  if (channel === 'noticing') {
    return NextResponse.json(await attachReactions(await attachMedia(results)));
  }
  return NextResponse.json(await attachReactions(results));
}
