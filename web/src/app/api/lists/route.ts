import { NextRequest, NextResponse } from 'next/server';
import { asc, desc, eq, isNotNull, isNull } from 'drizzle-orm';
import { v4 as uuid } from 'uuid';
import { db } from '@/lib/db';
import { lists, listItems, itemRatings } from '@/lib/schema';
import { getRoleFromRequest } from '@/lib/auth';
import { listView, readListInput } from '@/lib/listsDb';

export const dynamic = 'force-dynamic';

// Every list, oldest first, each with how many things are on it and how many
// of those are still waiting for this viewer's stars. ?deleted=1 gives the
// removed lists instead, for the Trash.
export async function GET(request: NextRequest) {
  const viewer = await getRoleFromRequest(request);
  if (!viewer) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  if (request.nextUrl.searchParams.get('deleted') === '1') {
    const removed = await db.select().from(lists).where(isNotNull(lists.deletedAt)).orderBy(desc(lists.deletedAt));
    return NextResponse.json(removed.map(listView));
  }

  const [rows, items, mine] = await Promise.all([
    db.select().from(lists).where(isNull(lists.deletedAt)).orderBy(asc(lists.createdAt)),
    db.select({ id: listItems.id, listId: listItems.listId }).from(listItems).where(isNull(listItems.deletedAt)),
    db.select({ itemId: itemRatings.itemId }).from(itemRatings).where(eq(itemRatings.person, viewer)),
  ]);
  const rated = new Set(mine.map((r) => r.itemId));

  return NextResponse.json(
    rows.map((row) => {
      const view = listView(row);
      const own = items.filter((i) => i.listId === row.id);
      return {
        ...view,
        total: own.length,
        awaiting: view.stars ? own.filter((i) => !rated.has(i.id)).length : 0,
      };
    })
  );
}

export async function POST(request: NextRequest) {
  const viewer = await getRoleFromRequest(request);
  if (!viewer) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const input = readListInput(await request.json().catch(() => ({})));
  if (typeof input === 'string') return NextResponse.json({ error: input }, { status: 400 });

  const row = {
    id: uuid(),
    title: input.title,
    emoji: input.emoji,
    labels: JSON.stringify(input.labels),
    fields: JSON.stringify(input.fields),
    stars: input.stars ? 1 : 0,
    blind: input.blind ? 1 : 0,
    pinned: input.pinned ? 1 : 0,
    ticks: input.ticks ? 1 : 0,
    createdBy: viewer,
    createdAt: new Date().toISOString(),
    deletedAt: null,
  };
  await db.insert(lists).values(row);
  return NextResponse.json({ ...listView(row), total: 0, awaiting: 0 }, { status: 201 });
}
