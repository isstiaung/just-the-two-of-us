import { NextRequest, NextResponse } from 'next/server';
import { v4 as uuid } from 'uuid';
import { db } from '@/lib/db';
import { listItems } from '@/lib/schema';
import { getRoleFromRequest } from '@/lib/auth';
import { itemView, listView, liveList, readItemInput } from '@/lib/listsDb';

export const dynamic = 'force-dynamic';

// Add something to a list: { title, label?, note?, fields?: { name: text } }.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getRoleFromRequest(request);
  if (!viewer) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const row = await liveList(id);
  if (!row) return NextResponse.json({ error: 'List not found' }, { status: 404 });
  const list = listView(row);

  const body = await request.json().catch(() => ({}));
  const input = readItemInput(body, list);
  if (typeof input === 'string') return NextResponse.json({ error: input }, { status: 400 });

  const item = {
    id: uuid(),
    listId: id,
    title: input.title,
    label: input.label,
    note: input.note,
    fields: JSON.stringify(input.fields),
    doneAt: null,
    doneBy: null,
    createdBy: viewer,
    createdAt: new Date().toISOString(),
    deletedAt: null,
  };
  await db.insert(listItems).values(item);

  return NextResponse.json(
    { ...itemView(item), votes: {}, avg: null, revealed: !list.blind, theyRated: false, commentCount: 0 },
    { status: 201 }
  );
}
