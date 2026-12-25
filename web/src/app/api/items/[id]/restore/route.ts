import { NextRequest, NextResponse } from 'next/server';
import { and, eq, isNotNull } from 'drizzle-orm';
import { db } from '@/lib/db';
import { listItems } from '@/lib/schema';
import { itemView } from '@/lib/listsDb';

export const dynamic = 'force-dynamic';

// Bring a removed list item back from the Trash.
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [row] = await db.select().from(listItems).where(and(eq(listItems.id, id), isNotNull(listItems.deletedAt)));
  if (!row) return NextResponse.json({ error: 'Nothing to restore' }, { status: 404 });
  await db.update(listItems).set({ deletedAt: null }).where(eq(listItems.id, id));
  return NextResponse.json(itemView({ ...row, deletedAt: null }));
}
