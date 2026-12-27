import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { entries } from '@/lib/schema';
import { eq, and, inArray, isNull } from 'drizzle-orm';
import { ENTRY_CHANNELS } from '@/lib/shared';
import { getRoleFromRequest } from '@/lib/auth';
import { isWebLink } from '@/lib/songEmbed';

export const dynamic = 'force-dynamic';

// Change the words of a moment or a song: { content?, note? }. Only what is
// sent changes. A moment's `content` is its caption (it may be emptied when
// the moment has a photo or a voice note); a song's is its link, and `note`
// is the line under it. Photos, voice notes, reactions, comments, who added
// it and when are left alone.
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await getRoleFromRequest(request))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const [entry] = await db
    .select()
    .from(entries)
    .where(and(eq(entries.id, id), inArray(entries.channel, ENTRY_CHANNELS), isNull(entries.deletedAt)));
  if (!entry) return NextResponse.json({ error: 'Entry not found' }, { status: 404 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Nothing to change' }, { status: 400 });
  }
  const has = (key: string) => Object.prototype.hasOwnProperty.call(body, key);
  const change: { content?: string; note?: string | null } = {};

  if (has('content')) {
    const content = typeof body.content === 'string' ? body.content.trim() : '';
    if (entry.channel === 'jukebox') {
      if (!isWebLink(content)) return NextResponse.json({ error: 'A song must be an http(s) link' }, { status: 400 });
    } else if (!content && entry.contentType === 'text') {
      return NextResponse.json({ error: 'A moment needs some words' }, { status: 400 });
    }
    change.content = content;
  }
  if (has('note')) {
    change.note = typeof body.note === 'string' && body.note.trim() ? body.note.trim() : null;
  }

  if (Object.keys(change).length > 0) await db.update(entries).set(change).where(eq(entries.id, id));
  return NextResponse.json({ ...entry, ...change });
}

// Soft delete: nothing is ever erased. The entry is stamped with deleted_at and
// drops out of every list; the Trash page can restore it. Reactions, comments
// and anything else attached to the entry are left untouched, so a restore is
// complete.
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const result = await db
    .select()
    .from(entries)
    .where(and(eq(entries.id, id), inArray(entries.channel, ENTRY_CHANNELS), isNull(entries.deletedAt)));

  if (result.length === 0) {
    return NextResponse.json({ error: 'Entry not found' }, { status: 404 });
  }

  await db
    .update(entries)
    .set({ deletedAt: new Date().toISOString() })
    .where(eq(entries.id, id));

  return NextResponse.json({ success: true });
}
