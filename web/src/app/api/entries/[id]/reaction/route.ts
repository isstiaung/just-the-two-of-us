import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { entries, reactions } from '@/lib/schema';
import { and, eq, isNull } from 'drizzle-orm';
import { getRoleFromRequest } from '@/lib/auth';
import { isReactionEmoji, reactionsFor } from '@/lib/reactions';

export const dynamic = 'force-dynamic';

// Set, switch, or clear the current person's reaction on a moment or song.
// Body: { emoji } to set/switch, { emoji: null } to clear. Sending the emoji
// that is already set clears it too, so a single tap toggles.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const person = await getRoleFromRequest(request);
  if (!person) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const emoji = body?.emoji ?? null;
  if (emoji !== null && !isReactionEmoji(emoji)) {
    return NextResponse.json({ error: 'Unknown reaction' }, { status: 400 });
  }

  const [entry] = await db
    .select()
    .from(entries)
    .where(and(eq(entries.id, id), isNull(entries.deletedAt)));
  // Reactions are for moments and songs.
  if (!entry || (entry.channel !== 'noticing' && entry.channel !== 'jukebox')) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const current = await reactionsFor(id);
  const clearing = emoji === null || current[person] === emoji;

  if (clearing) {
    await db
      .delete(reactions)
      .where(and(eq(reactions.entryId, id), eq(reactions.person, person)));
  } else {
    const now = new Date().toISOString();
    await db
      .insert(reactions)
      .values({ entryId: id, person, emoji, updatedAt: now })
      .onConflictDoUpdate({
        target: [reactions.entryId, reactions.person],
        set: { emoji, updatedAt: now },
      });
  }

  return NextResponse.json({ reactions: await reactionsFor(id) });
}
