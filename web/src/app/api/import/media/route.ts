import { NextRequest, NextResponse } from 'next/server';
import { hasMedia, putMedia } from '@/lib/r2';
import { getRoleFromRequest } from '@/lib/auth';
import { isAppMediaKey } from '@/lib/mediaKeys';
import { MAX_UPLOAD_BYTES, mediaTypeFor } from '@/lib/shared';

export const dynamic = 'force-dynamic';

// How many keys one question may hold: each is a look in the bucket.
const MAX_KEYS = 25;

// Putting a downloaded copy's photos and voice notes back.
//
//   POST /api/import/media { keys: [...] } → { missing: [...] }
// which of these files the bucket does not have, so only those are sent.
export async function POST(request: NextRequest) {
  if (!(await getRoleFromRequest(request))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await request.json().catch(() => null);
  const keys: unknown[] = Array.isArray(body?.keys) ? body.keys : [];
  if (keys.length === 0 || keys.length > MAX_KEYS || keys.some((k) => !isAppMediaKey(k))) {
    return NextResponse.json({ error: `Between 1 and ${MAX_KEYS} of this app's media keys` }, { status: 400 });
  }
  const missing: string[] = [];
  for (const key of keys as string[]) if (!(await hasMedia(key))) missing.push(key);
  return NextResponse.json({ missing });
}

//   PUT /api/import/media?key=<key>      body = the file itself
//   → 201 { key } stored, or 200 { key, kept: true } when it was there already
// Unlike /api/upload, the file goes back under the key it had, because the
// moments in the copy refer to it by that key. The key has to be one this app
// writes, what it is follows from the key's own ending (never from what the
// sender says), and a file that is already there is never written over.
export async function PUT(request: NextRequest) {
  if (!(await getRoleFromRequest(request))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const key = request.nextUrl.searchParams.get('key');
  if (!isAppMediaKey(key)) return NextResponse.json({ error: 'Unknown media' }, { status: 400 });
  const contentType = mediaTypeFor(key);
  if (!contentType) return NextResponse.json({ error: 'Only photos and audio can be put back' }, { status: 415 });

  const length = request.headers.get('content-length');
  const size = length === null ? NaN : Number(length);
  if (!request.body || !Number.isInteger(size) || size <= 0) {
    return NextResponse.json({ error: 'No file provided' }, { status: 400 });
  }
  if (size > MAX_UPLOAD_BYTES) return NextResponse.json({ error: 'That file is too big' }, { status: 413 });

  if (await hasMedia(key)) return NextResponse.json({ key, kept: true });
  try {
    await putMedia(key, request.body, contentType, size);
  } catch {
    return NextResponse.json({ error: 'Upload failed — try again?' }, { status: 400 });
  }
  return NextResponse.json({ key }, { status: 201 });
}
