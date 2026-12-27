import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { listItems } from '@/lib/schema';
import { getRoleFromRequest } from '@/lib/auth';
import { liveItem } from '@/lib/listsDb';

export const dynamic = 'force-dynamic';

// Tick something off, or untick it: { done: true | false }. There is one tick
// per item, shared by both people; it remembers who ticked it and when.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const person = await getRoleFromRequest(request);
  if (!person) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  if (typeof body?.done !== 'boolean') {
    return NextResponse.json({ error: 'done must be true or false' }, { status: 400 });
  }

  const found = await liveItem(id);
  if (!found || !found.list.ticks) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  // Ticking what is already ticked keeps the first tick: who did it and when.
  const change =
    body.done && found.item.doneAt
      ? { doneAt: found.item.doneAt, doneBy: found.item.doneBy }
      : body.done
        ? { doneAt: new Date().toISOString(), doneBy: person as string }
        : { doneAt: null, doneBy: null };
  await db.update(listItems).set(change).where(eq(listItems.id, id));
  return NextResponse.json(change);
}
