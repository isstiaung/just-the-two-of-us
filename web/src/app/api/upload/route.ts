import { NextRequest, NextResponse } from 'next/server';
import { putMedia } from '@/lib/r2';
import { v4 as uuid } from 'uuid';

export const dynamic = 'force-dynamic';

const MAX_UPLOAD_BYTES = 30 * 1024 * 1024;

type Plan = { key: string; contentType: string } | { error: string; status: number };

// Decide where a file goes and what it is, or why it is refused.
function plan(name: string, type: string, size: number): Plan {
  // Photos are compressed in the browser and voice notes are a few minutes
  // at most, so anything bigger than this is a mistake, not a moment.
  if (!Number.isFinite(size) || size <= 0) return { error: 'No file provided', status: 400 };
  if (size > MAX_UPLOAD_BYTES) return { error: 'That file is too big', status: 413 };
  // Browsers often report no MIME type for audio picked from a file dialog
  // (.m4a/.opus/.amr on Android especially), so fall back to the extension.
  const kind = kindOf(name, type);
  if (!kind) return { error: 'Only photos and audio can be uploaded', status: 415 };

  const ext = extensionFor(name, type);
  // Without parameters ("audio/webm;codecs=opus" → "audio/webm").
  const contentType =
    type.split(';')[0].trim() || MIME_BY_EXT[ext] || (kind === 'image' ? 'image/jpeg' : 'audio/mpeg');

  return { key: `noticing/${kind === 'image' ? 'photo' : 'voice'}-${uuid()}.${ext}`, contentType };
}

// The file is the request body itself, streamed straight into the bucket:
//   POST /api/upload?name=<file name>
//   Content-Type: the file's type      Content-Length: its size
//   → 201 { mediaKey }
// Nothing is held in memory, so a long voice note costs no more than a short
// one. The declared size is checked against the cap here, and the bucket
// write fails unless exactly that many bytes arrive (see lib/r2.ts).
export async function POST(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  const sent = request.headers.get('content-type') ?? '';
  // What the browser sends for a file it cannot name a type for.
  const type = sent.split(';')[0].trim() === 'application/octet-stream' ? '' : sent;
  const length = request.headers.get('content-length');
  const size = length === null ? NaN : Number(length);

  const p = plan(query.get('name') ?? '', type, size);
  if ('error' in p) return NextResponse.json({ error: p.error }, { status: p.status });
  if (!request.body || !Number.isInteger(size)) {
    return NextResponse.json({ error: 'No file provided' }, { status: 400 });
  }

  try {
    await putMedia(p.key, request.body, p.contentType, size);
  } catch {
    // The connection dropped, or the bytes did not match the declared size.
    return NextResponse.json({ error: 'Upload failed — try again?' }, { status: 400 });
  }

  return NextResponse.json({ mediaKey: p.key }, { status: 201 });
}

const EXT_BY_MIME: Record<string, string> = {
  'audio/webm': 'webm',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/heic': 'heic',
  'image/webp': 'webp',
};
const MIME_BY_EXT: Record<string, string> = {
  webm: 'audio/webm', m4a: 'audio/mp4', mp3: 'audio/mpeg', ogg: 'audio/ogg', opus: 'audio/ogg',
  wav: 'audio/wav', aac: 'audio/aac', amr: 'audio/amr', caf: 'audio/x-caf',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', heic: 'image/heic', heif: 'image/heif',
  webp: 'image/webp', gif: 'image/gif',
};

// Browser recordings arrive as "recording" with no extension; pick one from
// the MIME type so the stored key still says what it is.
function extensionFor(name: string, contentType: string): string {
  const fromName = name.includes('.') ? name.split('.').pop() : '';
  if (fromName && /^[A-Za-z0-9]+$/.test(fromName)) return fromName.toLowerCase();
  return EXT_BY_MIME[contentType.split(';')[0]] ?? 'bin';
}

// 'image' | 'audio' from the MIME type, else from the extension, else null.
function kindOf(name: string, contentType: string): 'image' | 'audio' | null {
  const fromType = contentType.split('/')[0];
  if (fromType === 'image' || fromType === 'audio') return fromType;
  const guessed = MIME_BY_EXT[extensionFor(name, '')]?.split('/')[0];
  return guessed === 'image' || guessed === 'audio' ? guessed : null;
}
