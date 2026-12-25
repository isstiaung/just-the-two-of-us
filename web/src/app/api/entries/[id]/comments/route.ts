import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { entries, comments } from '@/lib/schema';
import { and, eq, isNull, inArray } from 'drizzle-orm';
import { ENTRY_CHANNELS } from '@/lib/shared';
import { v4 as uuid } from 'uuid';
import { getRoleFromRequest } from '@/lib/auth';
import { commentsFor, commentsLockedFor, MAX_COMMENT_LENGTH } from '@/lib/comments';
import { liveItem } from '@/lib/listsDb';

export const dynamic = 'force-dynamic';

// What is being commented on: a moment or song, or a list item. Comments on
// both live in one table, keyed by the id. For a list item this also says
// whether its list is blind, which is what can lock the thread.
async function target(id: string): Promise<{ lock: { itemId: string; blind: boolean } | null } | null> {
  const [entry] = await db
    .select()
    .from(entries)
    .where(and(eq(entries.id, id), inArray(entries.channel, ENTRY_CHANNELS), isNull(entries.deletedAt)));
  if (entry) return { lock: null };
  const found = await liveItem(id);
  return found ? { lock: { itemId: id, blind: !!found.list.stars && !!found.list.blind } } : null;
}

// The comments on an entry or list item. On a blind list item the viewer has
// not rated yet, only the count comes back — the words stay on the server.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const viewer = await getRoleFromRequest(request);
  if (!viewer) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const found = await target(id);
  if (!found) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const list = await commentsFor(id);
  if (await commentsLockedFor(found.lock, viewer)) {
    return NextResponse.json({ locked: true, count: list.length, comments: [] });
  }
  return NextResponse.json({ locked: false, count: list.length, comments: list });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const author = await getRoleFromRequest(request);
  if (!author) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const found = await target(id);
  if (!found) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const payload = await request.json().catch(() => ({}));
  const body = typeof payload?.body === 'string' ? payload.body.trim() : '';
  if (!body) return NextResponse.json({ error: 'Say something first' }, { status: 400 });
  if (body.length > MAX_COMMENT_LENGTH) {
    return NextResponse.json({ error: 'That one is a little long' }, { status: 400 });
  }

  // On a blind list you can only comment on what you have rated — the same
  // rule as reading.
  if (await commentsLockedFor(found.lock, author)) {
    return NextResponse.json({ error: 'Rate this first' }, { status: 403 });
  }

  const comment = {
    id: uuid(),
    entryId: id,
    author,
    body,
    createdAt: new Date().toISOString(),
    deletedAt: null,
  };
  await db.insert(comments).values(comment);

  return NextResponse.json(
    { id: comment.id, author, body, createdAt: comment.createdAt },
    { status: 201 }
  );
}
