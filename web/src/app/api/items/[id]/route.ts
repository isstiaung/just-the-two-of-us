import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { listItems } from '@/lib/schema';
import { liveItem } from '@/lib/listsDb';

export const dynamic = 'force-dynamic';

// Soft delete. Its stars and comments are left alone, so a restore is complete.
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await liveItem(id))) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  await db.update(listItems).set({ deletedAt: new Date().toISOString() }).where(eq(listItems.id, id));
  return NextResponse.json({ success: true });
}
