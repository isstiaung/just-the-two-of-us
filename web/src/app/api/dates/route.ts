import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { sharedDates } from '@/lib/schema';
import { asc, desc, isNotNull, isNull } from 'drizzle-orm';
import { v4 as uuid } from 'uuid';
import { getRoleFromRequest } from '@/lib/auth';
import { readDateInput } from '@/lib/dates';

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
  const input = readDateInput(body);
  if (typeof input === 'string') return NextResponse.json({ error: input }, { status: 400 });
  const { title, date, repeats, note } = input;

  const row = {
    id: uuid(),
    title,
    date,
    repeats: repeats ? 1 : 0,
    note,
    createdBy: person,
    createdAt: new Date().toISOString(),
    deletedAt: null,
  };
  await db.insert(sharedDates).values(row);
  return NextResponse.json({ ...row, repeats }, { status: 201 });
}
