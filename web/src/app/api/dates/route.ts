import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { sharedDates } from '@/lib/schema';
import { asc, desc, isNotNull, isNull } from 'drizzle-orm';
import { v4 as uuid } from 'uuid';
import { getRoleFromRequest } from '@/lib/auth';
import { isIsoDay } from '@/lib/dates';

export const dynamic = 'force-dynamic';

// ?deleted=1 lists the removed ones (for the Trash page).
export async function GET(request: NextRequest) {
  const deleted = request.nextUrl.searchParams.get('deleted') === '1';
  const rows = deleted
    ? await db.select().from(sharedDates).where(isNotNull(sharedDates.deletedAt)).orderBy(desc(sharedDates.deletedAt))
    : await db.select().from(sharedDates).where(isNull(sharedDates.deletedAt)).orderBy(asc(sharedDates.date));
  return NextResponse.json(rows.map((r) => ({ ...r, repeats: !!r.repeats })));
}

export async function POST(request: NextRequest) {
  const person = await getRoleFromRequest(request);
  if (!person) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const title = typeof body?.title === 'string' ? body.title.trim() : '';
  if (!title) return NextResponse.json({ error: 'title is required' }, { status: 400 });
  if (title.length > 120) return NextResponse.json({ error: 'title is too long' }, { status: 400 });
  if (!isIsoDay(body?.date)) {
    return NextResponse.json({ error: 'date must be YYYY-MM-DD' }, { status: 400 });
  }
  const repeats = body?.repeats === undefined ? true : !!body.repeats;
  const note = typeof body?.note === 'string' && body.note.trim() ? body.note.trim() : null;

  const row = {
    id: uuid(),
    title,
    date: body.date as string,
    repeats: repeats ? 1 : 0,
    note,
    createdBy: person,
    createdAt: new Date().toISOString(),
    deletedAt: null,
  };
  await db.insert(sharedDates).values(row);
  return NextResponse.json({ ...row, repeats }, { status: 201 });
}
