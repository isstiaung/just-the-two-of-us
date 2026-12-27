// A zip file, written without compressing anything: photos and voice notes
// are compressed already, and the data file is small. Runs in the browser
// (and under Node, for the tests). No Zip64: up to 65,535 files and just
// under 4 GB in all, which is said out loud rather than written wrong.

const TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export class ZipTooBig extends Error {}

export type ZipEntry = { name: string; data: Blob; crc: number };

// Reads the bytes once for the checksum; the zip itself keeps only the Blob,
// which the browser may hold on disk.
export async function zipEntry(name: string, data: Blob | string): Promise<ZipEntry> {
  const blob = typeof data === 'string' ? new Blob([data]) : data;
  return { name, data: blob, crc: crc32(new Uint8Array(await blob.arrayBuffer())) };
}

const MAX_FILES = 0xffff;
const MAX_BYTES = 0xffffffff;

export function zip(entries: ZipEntry[], when: Date = new Date()): Blob {
  if (entries.length > MAX_FILES) throw new ZipTooBig('Too many files for one zip');

  // MS-DOS date and time, as zip keeps them (local time, two-second steps).
  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1);
  const date = (Math.max(when.getFullYear(), 1980) - 1980) << 9 | ((when.getMonth() + 1) << 5) | when.getDate();
  const encoder = new TextEncoder();

  const parts: BlobPart[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const size = entry.data.size;
    if (size >= MAX_BYTES || offset >= MAX_BYTES) throw new ZipTooBig('Too much for one zip');

    // What both headers share: version 2.0, names in UTF-8, stored as is.
    const common = new DataView(new ArrayBuffer(26));
    common.setUint16(0, 20, true);
    common.setUint16(2, 0x0800, true);
    common.setUint16(4, 0, true);
    common.setUint16(6, time, true);
    common.setUint16(8, date, true);
    common.setUint32(10, entry.crc, true);
    common.setUint32(14, size, true);
    common.setUint32(18, size, true);
    common.setUint16(22, name.length, true);
    common.setUint16(24, 0, true);
    const shared = new Uint8Array(common.buffer);

    const local = new Uint8Array(30 + name.length);
    new DataView(local.buffer).setUint32(0, 0x04034b50, true);
    local.set(shared, 4);
    local.set(name, 30);

    const record = new Uint8Array(46 + name.length);
    const view = new DataView(record.buffer);
    view.setUint32(0, 0x02014b50, true);
    view.setUint16(4, 20, true);
    record.set(shared, 6);
    // comment length, disk number, internal and external attributes: all 0
    view.setUint32(42, offset, true);
    record.set(name, 46);
    central.push(record);

    parts.push(local, entry.data);
    offset += local.length + size;
  }

  const centralSize = central.reduce((n, r) => n + r.length, 0);
  if (offset + centralSize >= MAX_BYTES) throw new ZipTooBig('Too much for one zip');
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);

  return new Blob([...parts, ...central, new Uint8Array(end.buffer)] as BlobPart[], { type: 'application/zip' });
}
