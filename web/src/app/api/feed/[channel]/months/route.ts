import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { entries } from '@/lib/schema';
import { ENTRY_CHANNELS } from '@/lib/shared';
import { localShift } from '@/lib/localTime';

export const dynamic = 'force-dynamic';

// The months that have something in them, newest first, with how many:
//   GET /api/feed/noticing/months?offset=<minutes ahead of UTC>
//   → [{ month: '2026-03', count: 12 }, …]
// A month is the viewer's own calendar month, hence the offset. The Moments
// page uses it to jump straight to an older month.
export async function GET(request: NextRequest, { params }: { params: Promise<{ channel: string }> }) {
  const { channel } = await params;
  const known = ENTRY_CHANNELS.find((c) => c === channel);
  if (!known) return NextResponse.json({ error: 'Invalid channel' }, { status: 400 });

  const month = sql<string>`strftime('%Y-%m', ${entries.createdAt}, ${localShift(request.nextUrl.searchParams.get('offset'))})`;
  const rows = await db
    .select({ month, count: sql<number>`count(*)` })
    .from(entries)
    .where(and(eq(entries.channel, known), isNull(entries.deletedAt)))
    .groupBy(month)
    .orderBy(desc(month));
  return NextResponse.json(rows.map((r) => ({ month: r.month, count: Number(r.count) })));
}
