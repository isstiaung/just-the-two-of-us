import { NextRequest, NextResponse } from 'next/server';
import { v4 as uuid } from 'uuid';
import { db } from '@/lib/db';
import { listItems } from '@/lib/schema';
import { getRoleFromRequest } from '@/lib/auth';
import { itemView, listView, liveList } from '@/lib/listsDb';
import { LIMITS } from '@/lib/lists';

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
  const title = typeof body?.title === 'string' ? body.title.trim() : '';
  if (!title) return NextResponse.json({ error: 'It needs a name' }, { status: 400 });
  if (title.length > LIMITS.itemTitle) return NextResponse.json({ error: 'That is a little long' }, { status: 400 });

  // A label must be one of the list's own.
  const label = typeof body?.label === 'string' && body.label.trim() ? body.label.trim() : null;
  if (label && !list.labels.includes(label)) {
    return NextResponse.json({ error: 'Unknown label' }, { status: 400 });
  }

  const note = typeof body?.note === 'string' && body.note.trim() ? body.note.trim() : null;
  if (note && note.length > LIMITS.note) return NextResponse.json({ error: 'That note is a little long' }, { status: 400 });

  // Only the list's own extra fields are kept; anything else sent is dropped.
  const fields: Record<string, string> = {};
  for (const name of list.fields) {
    const value = body?.fields?.[name];
    if (typeof value !== 'string' || !value.trim()) continue;
    if (value.trim().length > LIMITS.value) {
      return NextResponse.json({ error: `${name} is a little long` }, { status: 400 });
    }
    fields[name] = value.trim();
  }

  const item = {
    id: uuid(),
    listId: id,
    title,
    label,
    note,
    fields: JSON.stringify(fields),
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
