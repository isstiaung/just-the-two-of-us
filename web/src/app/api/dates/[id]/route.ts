import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { sharedDates } from '@/lib/schema';
import { and, eq, isNull } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

// Soft delete — the Trash page can bring it back.
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const [row] = await db
    .select()
    .from(sharedDates)
    .where(and(eq(sharedDates.id, id), isNull(sharedDates.deletedAt)));
  if (!row) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  await db
    .update(sharedDates)
    .set({ deletedAt: new Date().toISOString() })
    .where(eq(sharedDates.id, id));
  return NextResponse.json({ success: true });
}
