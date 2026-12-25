import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { entries } from '@/lib/schema';
import { and, desc, inArray, isNull } from 'drizzle-orm';
import { attachMedia } from '@/lib/media';
import { attachReactions } from '@/lib/reactions';
import { attachCommentCounts } from '@/lib/comments';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const parsedLimit = parseInt(request.nextUrl.searchParams.get('limit') ?? '', 10);
  const parsedOffset = parseInt(request.nextUrl.searchParams.get('offset') ?? '', 10);
  const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 200) : 20;
  const offset = Number.isFinite(parsedOffset) && parsedOffset > 0 ? parsedOffset : 0;

  const results = await db
    .select()
    .from(entries)
    .where(and(inArray(entries.channel, ['noticing', 'jukebox']), isNull(entries.deletedAt)))
    .orderBy(desc(entries.createdAt))
    .limit(limit)
    .offset(offset);

  return NextResponse.json(await attachCommentCounts(await attachReactions(await attachMedia(results))));
}
