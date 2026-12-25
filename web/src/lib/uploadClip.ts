export class UploadError extends Error {}

// Upload a photo or voice note and return its key. Throws an
// UploadError with a message fit to show, so forms can stop and say so.
//
// The file is the request body, sent as it is; the server streams it into the
// bucket and applies the size and type rules (see /api/upload).
export async function uploadTo(file: File): Promise<string> {
  const query = new URLSearchParams({ name: file.name });
  const res = await fetch(`/api/upload?${query}`, {
    method: 'POST',
    headers: { 'Content-Type': file.type || 'application/octet-stream' },
    body: file,
  }).catch(() => null);
  const data = await res?.json().catch(() => ({}));
  if (!res?.ok || typeof data?.mediaKey !== 'string') {
    throw new UploadError(data?.error || 'Upload failed — try again?');
  }
  return data.mediaKey as string;
}
