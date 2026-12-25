import { NextRequest, NextResponse } from 'next/server';
import { desc, isNotNull } from 'drizzle-orm';
import { db } from '@/lib/db';
import { lists, listItems } from '@/lib/schema';
import { itemView } from '@/lib/listsDb';

export const dynamic = 'force-dynamic';

// ?deleted=1: every removed list item, most recently removed first, each with
// the title of the list it came from. This is what the Trash shows.
export async function GET(request: NextRequest) {
  if (request.nextUrl.searchParams.get('deleted') !== '1') {
    return NextResponse.json({ error: 'Ask a list for its items' }, { status: 400 });
  }
  const [rows, allLists] = await Promise.all([
    db.select().from(listItems).where(isNotNull(listItems.deletedAt)).orderBy(desc(listItems.deletedAt)),
    db.select({ id: lists.id, title: lists.title }).from(lists),
  ]);
  const titles = new Map(allLists.map((l) => [l.id, l.title]));
  return NextResponse.json(rows.map((r) => ({ ...itemView(r), listTitle: titles.get(r.listId) ?? null })));
}
