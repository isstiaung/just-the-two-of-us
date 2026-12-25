// Browser-side photo compression. Phone photos are 4–12 MB; the feed only
// ever shows them at a couple of thousand pixels wide, so we shrink them in the
// browser before upload and store ONLY the compressed copy.
//
// Runs on the client only (uses canvas + createImageBitmap).

export const MAX_EDGE = 2000; // longest side, in pixels
export const JPEG_QUALITY = 0.85;

// Scale (w, h) down so the longest side is at most `max`, keeping the ratio.
// Never scales up.
export function fitWithin(
  width: number,
  height: number,
  max: number = MAX_EDGE
): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= max) return { width, height };
  const scale = max / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

// Formats every browser can show. Anything else (HEIC, mostly) must be
// re-encoded to JPEG before it is stored, or the other person sees an empty box.
const SHOWS_EVERYWHERE = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

// Thrown with a message fit to show when a photo can't be made viewable.
export class PhotoError extends Error {}

function looksLikeImage(file: File): boolean {
  return file.type.startsWith('image/') || /\.(heic|heif)$/i.test(file.name);
}

// The original, when we could not re-encode it — but only if every browser can
// show it as it is.
function original(file: File): File {
  if (SHOWS_EVERYWHERE.has(file.type)) return file;
  throw new PhotoError(
    `“${file.name}” is in a format this browser can’t open. Try a different photo, or a screenshot of it.`
  );
}

export async function compressImage(file: File): Promise<File> {
  if (!looksLikeImage(file)) return file;

  let bitmap: ImageBitmap;
  try {
    // 'from-image' applies the EXIF rotation so portrait phone photos come out
    // the right way up once we redraw them.
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    // The browser can't decode it (HEIC outside Safari, usually).
    return original(file);
  }

  const size = { width: bitmap.width, height: bitmap.height };
  const { width, height } = fitWithin(size.width, size.height);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return original(file);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY)
  );
  if (!blob) return original(file);

  // If re-encoding somehow made it bigger (tiny PNG icons, say), keep the
  // original — it was already small. Never for a format only some browsers show.
  if (blob.size >= file.size && width === size.width && SHOWS_EVERYWHERE.has(file.type)) {
    return file;
  }

  const base = file.name.replace(/\.[^.]+$/, '') || 'photo';
  return new File([blob], `${base}.jpg`, { type: 'image/jpeg' });
}
