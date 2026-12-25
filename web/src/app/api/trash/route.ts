import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { entries } from '@/lib/schema';
import { and, desc, inArray, isNotNull } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

// Every moment and song either person has removed, most recently removed
// first. Removed lists, list items and dates have their own routes.
export async function GET() {
  const results = await db
    .select()
    .from(entries)
    .where(and(inArray(entries.channel, ['noticing', 'jukebox']), isNotNull(entries.deletedAt)))
    .orderBy(desc(entries.deletedAt));
  return NextResponse.json(results);
}
