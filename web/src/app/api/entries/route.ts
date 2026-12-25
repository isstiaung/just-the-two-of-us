import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { entries, entryMedia } from '@/lib/schema';
import { MAX_PHOTOS } from '@/lib/media';
import { isAppMediaKey } from '@/lib/mediaKeys';
import { eq, desc, and, inArray, isNull } from 'drizzle-orm';
import { v4 as uuid } from 'uuid';
import { getRoleFromRequest } from '@/lib/auth';
import { isWebLink } from '@/lib/songEmbed';

export const dynamic = 'force-dynamic';

type Channel = 'noticing' | 'jukebox';
// Only the sections this version knows. A database that has been in use for a
// while may still hold rows from sections that have since been retired; every
// read that is not already for one channel leaves those out.
const VALID_CHANNELS: Channel[] = ['noticing', 'jukebox'];

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { channel, contentType, content, note, mediaKey, mediaKeys } = body;

  // A photo or voice moment may have no caption; everything else needs content.
  const contentText = typeof content === 'string' ? content.trim() : '';
  const mediaOnly = channel === 'noticing' && (contentType === 'photo' || contentType === 'voice');
  if (!channel || !contentType || (!contentText && !mediaOnly)) {
    return NextResponse.json(
      { error: 'channel, contentType, and content are required' },
      { status: 400 }
    );
  }

  if (!VALID_CHANNELS.includes(channel)) {
    return NextResponse.json({ error: 'Invalid channel' }, { status: 400 });
  }

  // A song is a link someone else will tap: web links only.
  if (channel === 'jukebox' && !isWebLink(contentText)) {
    return NextResponse.json({ error: 'A song must be an http(s) link' }, { status: 400 });
  }

  // A photo moment may carry several photos. The first doubles as media_key so
  // single-photo rows and readers stay compatible.
  const photoKeys: string[] = Array.isArray(mediaKeys)
    ? mediaKeys.filter((k: unknown): k is string => typeof k === 'string' && k.length > 0)
    : [];
  // Media on a moment must be something /api/upload wrote for moments.
  if (photoKeys.some((k) => !isAppMediaKey(k, { kind: 'photo' }))) {
    return NextResponse.json({ error: 'Unknown photo' }, { status: 400 });
  }
  // A moment's media lives under noticing/; songs carry none.
  if (mediaKey != null && mediaKey !== '') {
    const ok = channel === 'noticing' && isAppMediaKey(mediaKey);
    if (!ok) return NextResponse.json({ error: 'Unknown media' }, { status: 400 });
  }
  if (photoKeys.length > MAX_PHOTOS) {
    return NextResponse.json(
      { error: `At most ${MAX_PHOTOS} photos per moment` },
      { status: 400 }
    );
  }
  if (photoKeys.length > 0 && contentType !== 'photo') {
    return NextResponse.json(
      { error: 'Only photo moments can carry several photos' },
      { status: 400 }
    );
  }

  // No scheduling — entries are visible immediately. deliver_at is kept equal to
  // created_at purely for backwards compatibility with the existing column.
  const now = new Date().toISOString();

  const entry = {
    id: uuid(),
    channel: channel as Channel,
    contentType: contentType as 'text' | 'photo' | 'voice' | 'link',
    content: contentText,
    note: note || null,
    mediaKey: photoKeys[0] ?? mediaKey ?? null,
    // Records who added it, so cards can say "Added by Rohan".
    createdBy: await getRoleFromRequest(request),
    createdAt: now,
    deliverAt: now,
    deletedAt: null,
  };

  // The photo rows go in FIRST. If the entry insert then fails, they are
  // orphans nobody reads; the other way round would leave a live moment with
  // only its first photo, and a retry would add a second copy beside it.
  if (photoKeys.length > 0) {
    await db.insert(entryMedia).values(
      photoKeys.map((key, position) => ({
        id: uuid(),
        entryId: entry.id,
        mediaKey: key,
        position,
        createdAt: now,
      }))
    );
  }

  await db.insert(entries).values(entry);

  return NextResponse.json(
    { ...entry, mediaKeys: photoKeys.length > 0 ? photoKeys : entry.mediaKey ? [entry.mediaKey] : [] },
    { status: 201 }
  );
}

export async function GET(request: NextRequest) {
  const channel = request.nextUrl.searchParams.get('channel');

  if (channel) {
    if (!VALID_CHANNELS.includes(channel as Channel)) {
      return NextResponse.json({ error: 'Invalid channel' }, { status: 400 });
    }
    const results = await db
      .select()
      .from(entries)
      .where(and(eq(entries.channel, channel as Channel), isNull(entries.deletedAt)))
      .orderBy(desc(entries.createdAt));
    return NextResponse.json(results);
  }

  const results = await db
    .select()
    .from(entries)
    .where(and(inArray(entries.channel, VALID_CHANNELS), isNull(entries.deletedAt)))
    .orderBy(desc(entries.createdAt));
  return NextResponse.json(results);
}
