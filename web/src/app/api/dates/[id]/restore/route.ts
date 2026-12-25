import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { sharedDates } from '@/lib/schema';
import { and, eq, isNotNull } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const [row] = await db
    .select()
    .from(sharedDates)
    .where(and(eq(sharedDates.id, id), isNotNull(sharedDates.deletedAt)));
  if (!row) return NextResponse.json({ error: 'Nothing to restore' }, { status: 404 });

  await db.update(sharedDates).set({ deletedAt: null }).where(eq(sharedDates.id, id));
  return NextResponse.json({ ...row, deletedAt: null, repeats: !!row.repeats });
}
