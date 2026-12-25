import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { db } from '@/lib/db';
import { lists } from '@/lib/schema';
import { getRoleFromRequest } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// Who is looking, and which lists are pinned to the menu (the menu shows each
// under its own title).
export async function GET(request: NextRequest) {
  const role = await getRoleFromRequest(request);
  if (!role) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const pinned = await db
    .select({ id: lists.id, title: lists.title, emoji: lists.emoji })
    .from(lists)
    .where(and(eq(lists.pinned, 1), isNull(lists.deletedAt)))
    .orderBy(asc(lists.createdAt));
  return NextResponse.json({ role, lists: pinned });
}
