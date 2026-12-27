import { env } from 'cloudflare:workers';

// Photos and voice notes live in an R2 bucket the Worker reaches through its
// own binding (MEDIA in cloudflare.config.ts). No access keys and no signed
// links: every upload and every view passes through the app, behind sign-in.

export type StoredMedia = {
  // null when the browser's cached copy is still current (answer 304).
  body: ReadableStream | null;
  // Size of the whole file, whatever part was asked for.
  size: number;
  // Set when only part of the file is returned (audio seeking asks for ranges).
  range?: { offset: number; length: number };
  etag: string;
  contentType?: string;
};

// Store a file. `size` must be the exact number of bytes in `body`: R2 needs
// the length up front, and the stream fails if the sender delivers more or
// fewer, so nobody can declare a small file and send a huge one.
export async function putMedia(
  key: string,
  body: ReadableStream,
  contentType: string,
  size: number
): Promise<void> {
  const exact = new FixedLengthStream(size);
  const copied = body.pipeTo(exact.writable);
  await Promise.all([
    env.MEDIA.put(key, exact.readable, { httpMetadata: { contentType } }),
    copied,
  ]);
}

// Fetch a file, or the part of it the request's Range header asks for.
// Returns null when there is no such file. Throws on a range R2 cannot serve.
export async function getMedia(key: string, requestHeaders: Headers): Promise<StoredMedia | null> {
  const object = await env.MEDIA.get(key, { range: requestHeaders, onlyIf: requestHeaders });
  if (!object) return null;

  let range: StoredMedia['range'];
  if (object.range && 'body' in object) {
    const r = object.range;
    if (r.suffix !== undefined) {
      const length = Math.min(r.suffix, object.size);
      range = { offset: object.size - length, length };
    } else {
      const offset = r.offset ?? 0;
      range = { offset, length: r.length ?? object.size - offset };
    }
    // "The whole file" is not a partial answer.
    if (range.offset === 0 && range.length === object.size) range = undefined;
  }

  return {
    body: 'body' in object ? object.body : null,
    size: object.size,
    range,
    etag: object.httpEtag,
    contentType: object.httpMetadata?.contentType,
  };
}

// Is there a file under this key?
export async function hasMedia(key: string): Promise<boolean> {
  return (await env.MEDIA.head(key)) !== null;
}
