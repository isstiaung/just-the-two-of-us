import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { entries } from '@/lib/schema';
import { eq, and, inArray, isNotNull } from 'drizzle-orm';
import { ENTRY_CHANNELS } from '@/lib/shared';

export const dynamic = 'force-dynamic';

// Bring a removed entry back from the Trash.
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const [entry] = await db
    .select()
    .from(entries)
    .where(and(eq(entries.id, id), inArray(entries.channel, ENTRY_CHANNELS), isNotNull(entries.deletedAt)));

  if (!entry) {
    return NextResponse.json({ error: 'Nothing to restore' }, { status: 404 });
  }

  await db.update(entries).set({ deletedAt: null }).where(eq(entries.id, id));

  return NextResponse.json({ ...entry, deletedAt: null });
}
