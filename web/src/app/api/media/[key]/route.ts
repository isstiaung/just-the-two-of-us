import { NextRequest, NextResponse } from 'next/server';
import { getMedia } from '@/lib/r2';
import { isAppMediaKey } from '@/lib/mediaKeys';

export const dynamic = 'force-dynamic';

// Serves a photo or voice note from the bucket. The proxy has already checked
// the session, so media is only ever seen by someone signed in.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ key: string }> }
) {
  const { key } = await params;

  // The key comes URL-encoded from the path; decode the full nested path
  const decodedKey = decodeURIComponent(key);
  // Only keys the app wrote itself — never an arbitrary object.
  if (!isAppMediaKey(decodedKey)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  let media;
  try {
    media = await getMedia(decodedKey, request.headers);
  } catch {
    // A Range the file cannot satisfy (past its end, malformed).
    return new NextResponse(null, { status: 416 });
  }
  if (!media) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const headers = new Headers({
    ETag: media.etag,
    // A key never gets new contents (each upload has its own), so the browser
    // may keep its copy. `private`: this is behind sign-in, not for shared caches.
    'Cache-Control': 'private, max-age=31536000, immutable',
    'Accept-Ranges': 'bytes',
    // Uploads are served from the app's own address. Whatever the bytes really
    // are, the browser must treat them as the stored type and run nothing.
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  });

  // The browser's copy is still current.
  if (!media.body) return new NextResponse(null, { status: 304, headers });

  headers.set('Content-Type', media.contentType || 'application/octet-stream');
  if (media.range) {
    const { offset, length } = media.range;
    headers.set('Content-Range', `bytes ${offset}-${offset + length - 1}/${media.size}`);
    headers.set('Content-Length', String(length));
    return new NextResponse(media.body, { status: 206, headers });
  }
  headers.set('Content-Length', String(media.size));
  return new NextResponse(media.body, { status: 200, headers });
}
