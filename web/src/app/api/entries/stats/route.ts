import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { entries } from '@/lib/schema';
import { eq, count, and, isNull } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

// Simple totals per channel. No queue/delivery distinction anymore — everything
// added is live, so there is only one count that matters.
export async function GET() {
  const channels = ['noticing', 'jukebox'] as const;
  const stats: Record<string, { total: number }> = {};

  for (const channel of channels) {
    const [row] = await db
      .select({ count: count() })
      .from(entries)
      .where(and(eq(entries.channel, channel), isNull(entries.deletedAt)));
    stats[channel] = { total: row.count };
  }

  return NextResponse.json(stats);
}
