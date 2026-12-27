import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { sharedDates } from '@/lib/schema';
import { and, eq, isNull } from 'drizzle-orm';
import { getRoleFromRequest } from '@/lib/auth';
import { readDateInput } from '@/lib/dates';

export const dynamic = 'force-dynamic';

// Change it: { title?, date?, repeats?, note? }. Only what is sent changes.
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await getRoleFromRequest(request))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const [row] = await db
    .select()
    .from(sharedDates)
    .where(and(eq(sharedDates.id, id), isNull(sharedDates.deletedAt)));
  if (!row) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Nothing to change' }, { status: 400 });
  }
  const input = readDateInput(body, { title: row.title, date: row.date, repeats: !!row.repeats, note: row.note });
  if (typeof input === 'string') return NextResponse.json({ error: input }, { status: 400 });

  await db
    .update(sharedDates)
    .set({ title: input.title, date: input.date, repeats: input.repeats ? 1 : 0, note: input.note })
    .where(eq(sharedDates.id, id));
  return NextResponse.json({ ...row, ...input });
}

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
