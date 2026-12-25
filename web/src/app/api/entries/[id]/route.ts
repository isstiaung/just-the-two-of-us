import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { entries } from '@/lib/schema';
import { eq, and, inArray, isNull } from 'drizzle-orm';
import { ENTRY_CHANNELS } from '@/lib/shared';

export const dynamic = 'force-dynamic';

// Soft delete: nothing is ever erased. The entry is stamped with deleted_at and
// drops out of every list; the Trash page can restore it. Reactions, comments
// and anything else attached to the entry are left untouched, so a restore is
// complete.
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const result = await db
    .select()
    .from(entries)
    .where(and(eq(entries.id, id), inArray(entries.channel, ENTRY_CHANNELS), isNull(entries.deletedAt)));

  if (result.length === 0) {
    return NextResponse.json({ error: 'Entry not found' }, { status: 404 });
  }

  await db
    .update(entries)
    .set({ deletedAt: new Date().toISOString() })
    .where(eq(entries.id, id));

  return NextResponse.json({ success: true });
}
