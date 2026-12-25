import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { itemRatings } from '@/lib/schema';
import { getRoleFromRequest } from '@/lib/auth';
import { liveItem } from '@/lib/listsDb';

export const dynamic = 'force-dynamic';

// Set or change the current person's 1-5 stars on a list item. Rating is what
// unlocks an item on a blind list, so the answer carries both people's stars.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const person = await getRoleFromRequest(request);
  if (!person) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const rating = body?.rating;
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return NextResponse.json({ error: 'rating must be an integer 1-5' }, { status: 400 });
  }

  const found = await liveItem(id);
  if (!found || !found.list.stars) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const now = new Date().toISOString();
  await db
    .insert(itemRatings)
    .values({ itemId: id, person, rating, updatedAt: now })
    .onConflictDoUpdate({
      target: [itemRatings.itemId, itemRatings.person],
      set: { rating, updatedAt: now },
    });

  const rows = await db.select().from(itemRatings).where(eq(itemRatings.itemId, id));
  const votes: Record<string, number> = {};
  for (const r of rows) votes[r.person] = r.rating;
  const ratings = Object.values(votes);
  return NextResponse.json({ votes, avg: ratings.reduce((a, b) => a + b, 0) / ratings.length });
}
