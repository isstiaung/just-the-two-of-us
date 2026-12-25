import { NextRequest, NextResponse } from 'next/server';
import { and, eq, isNotNull } from 'drizzle-orm';
import { db } from '@/lib/db';
import { lists } from '@/lib/schema';
import { listView } from '@/lib/listsDb';

export const dynamic = 'force-dynamic';

// Bring a removed list back from the Trash, with everything that was on it.
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [row] = await db.select().from(lists).where(and(eq(lists.id, id), isNotNull(lists.deletedAt)));
  if (!row) return NextResponse.json({ error: 'Nothing to restore' }, { status: 404 });
  await db.update(lists).set({ deletedAt: null }).where(eq(lists.id, id));
  return NextResponse.json(listView({ ...row, deletedAt: null }));
}
