import { describe, it, expect } from 'vitest';
import { crc32, zip, zipEntry, ZipTooBig } from '@/lib/zip';

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

// Reads a zip back the way an unzip tool does: from the record at the end,
// through the central directory, to each file's own header and bytes.
async function unzip(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const end = bytes.length - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  const count = view.getUint16(end + 10, true);
  expect(view.getUint16(end + 8, true)).toBe(count);
  const centralSize = view.getUint32(end + 12, true);
  let at = view.getUint32(end + 16, true);
  expect(at + centralSize).toBe(end);

  const files: { name: string; data: Uint8Array; crc: number }[] = [];
  for (let i = 0; i < count; i++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    expect(view.getUint16(at + 10, true)).toBe(0); // stored, not compressed
    const crc = view.getUint32(at + 16, true);
    const size = view.getUint32(at + 24, true);
    expect(view.getUint32(at + 20, true)).toBe(size);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = text(bytes.subarray(at + 46, at + 46 + nameLength));

    // The file's own header has to say the same.
    expect(view.getUint32(local, true)).toBe(0x04034b50);
    expect(view.getUint32(local + 14, true)).toBe(crc);
    expect(view.getUint32(local + 18, true)).toBe(size);
    expect(text(bytes.subarray(local + 30, local + 30 + nameLength))).toBe(name);
    const start = local + 30 + nameLength + view.getUint16(local + 28, true);
    files.push({ name, data: bytes.subarray(start, start + size), crc });
    at += 46 + nameLength;
  }
  return files;
}

describe('zip', () => {
  it('computes the checksum zip uses', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });

  it('writes files that read back whole, with the right names and checksums', async () => {
    const photo = new Uint8Array(70_000).map((_, i) => (i * 31) % 251);
    const made = zip([
      await zipEntry('data.json', '{"moments":["café ☕"]}'),
      await zipEntry('media/noticing/photo-a.jpg', new Blob([photo])),
      await zipEntry('media/noticing/voice-b.m4a', new Blob([])),
    ]);
    expect(made.type).toBe('application/zip');

    const files = await unzip(made);
    expect(files.map((f) => f.name)).toEqual(['data.json', 'media/noticing/photo-a.jpg', 'media/noticing/voice-b.m4a']);
    expect(text(files[0].data)).toBe('{"moments":["café ☕"]}');
    expect(files[1].data).toEqual(photo);
    expect(files[2].data).toHaveLength(0);
    for (const f of files) expect(crc32(f.data)).toBe(f.crc);
  });

  it('writes an empty zip, and refuses more files than a zip can list', async () => {
    expect(await unzip(zip([]))).toEqual([]);
    const one = await zipEntry('a', 'a');
    expect(() => zip(Array.from({ length: 65_536 }, () => one))).toThrow(ZipTooBig);
  });
});
