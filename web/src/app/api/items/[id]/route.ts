import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { listItems } from '@/lib/schema';
import { getRoleFromRequest } from '@/lib/auth';
import { itemView, listView, liveItem, readItemInput } from '@/lib/listsDb';

export const dynamic = 'force-dynamic';

// Change what it says: { title?, label?, note?, fields?: { name: text } }.
// Only what is sent changes; its stars and comments are left alone.
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await getRoleFromRequest(request))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const found = await liveItem(id);
  if (!found) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const current = itemView(found.item);

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Nothing to change' }, { status: 400 });
  }
  const input = readItemInput(body, listView(found.list), current);
  if (typeof input === 'string') return NextResponse.json({ error: input }, { status: 400 });

  await db
    .update(listItems)
    .set({ title: input.title, label: input.label, note: input.note, fields: JSON.stringify(input.fields) })
    .where(eq(listItems.id, id));
  return NextResponse.json({ ...current, ...input });
}

// Soft delete. Its stars and comments are left alone, so a restore is complete.
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await liveItem(id))) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  await db.update(listItems).set({ deletedAt: new Date().toISOString() }).where(eq(listItems.id, id));
  return NextResponse.json({ success: true });
}
