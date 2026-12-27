import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { lists, listItems, itemRatings } from '@/lib/schema';
import { getRoleFromRequest } from '@/lib/auth';
import { itemView, listView, liveList, readListInput } from '@/lib/listsDb';
import { attachRatings } from '@/lib/ratings';
import { attachCommentCounts } from '@/lib/comments';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

// The list and everything on it, newest first. On a blind list each item
// obeys the blind rule (see lib/ratings.ts).
export async function GET(request: NextRequest, { params }: Context) {
  const { id } = await params;
  const viewer = await getRoleFromRequest(request);
  if (!viewer) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const row = await liveList(id);
  if (!row) return NextResponse.json({ error: 'List not found' }, { status: 404 });
  const list = listView(row);

  const rows = await db
    .select()
    .from(listItems)
    .where(and(eq(listItems.listId, id), isNull(listItems.deletedAt)))
    .orderBy(desc(listItems.createdAt), desc(listItems.id));
  const items = await attachCommentCounts(await attachRatings(rows.map(itemView), viewer, () => list.blind));

  return NextResponse.json({ list, items });
}

// Change a list's settings. Only what is sent changes. A blind list cannot be
// made un-blind while that would reveal anything (see below).
export async function PATCH(request: NextRequest, { params }: Context) {
  const { id } = await params;
  const viewer = await getRoleFromRequest(request);
  if (!viewer) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const row = await liveList(id);
  if (!row) return NextResponse.json({ error: 'List not found' }, { status: 404 });

  const before = listView(row);
  const input = readListInput(await request.json().catch(() => ({})), before);
  if (typeof input === 'string') return NextResponse.json({ error: input }, { status: 400 });

  // Switching hidden stars off (or stars off altogether, which does the same)
  // must never be a way to see a rating you have not earned. While anything on
  // the list has been rated by only one person, that rating is still hidden
  // from the other, so the switch is refused. Removed items count too: they
  // can be restored.
  if (before.blind && !input.blind) {
    const half = await db
      .select({ itemId: itemRatings.itemId })
      .from(itemRatings)
      .innerJoin(listItems, eq(listItems.id, itemRatings.itemId))
      .where(eq(listItems.listId, id))
      .groupBy(itemRatings.itemId)
      .having(sql`count(*) = 1`)
      .limit(1);
    if (half.length > 0) {
      return NextResponse.json(
        {
          error:
            'Some things on this list have only been rated by one of you. Hidden stars can be switched off once you have both rated them.',
        },
        { status: 409 }
      );
    }
  }

  const changes = {
    title: input.title,
    emoji: input.emoji,
    labels: JSON.stringify(input.labels),
    fields: JSON.stringify(input.fields),
    stars: input.stars ? 1 : 0,
    blind: input.blind ? 1 : 0,
    pinned: input.pinned ? 1 : 0,
    ticks: input.ticks ? 1 : 0,
  };
  await db.update(lists).set(changes).where(eq(lists.id, id));
  return NextResponse.json(listView({ ...row, ...changes }));
}

// Soft delete: the list and everything on it drop out of sight, and come back
// together from the Trash.
export async function DELETE(_request: NextRequest, { params }: Context) {
  const { id } = await params;
  const row = await liveList(id);
  if (!row) return NextResponse.json({ error: 'List not found' }, { status: 404 });
  await db.update(lists).set({ deletedAt: new Date().toISOString() }).where(eq(lists.id, id));
  return NextResponse.json({ success: true });
}
