// Puts a copy of everything into one zip, in the browser: the data from
// /api/export as data.json, and each photo and voice note it refers to as
// media/<key>, fetched from /api/media. Browser only.
import { getJson } from './getJson';
import { zip, zipEntry, type ZipEntry } from './zip';
import type { ExportData } from './exportData';

export type Backup = {
  blob: Blob;
  // How many photos and voice notes are in it, and which could not be found.
  files: number;
  missing: string[];
};

const AT_ONCE = 3;

export async function buildBackup(onProgress: (done: number, total: number) => void): Promise<Backup> {
  const data = await getJson<ExportData>('/api/export');
  const keys = data.media;
  const entries: ZipEntry[] = [];
  const missing: string[] = [];
  let done = 0;
  onProgress(0, keys.length);

  // A few at a time, in order. A file that is not there any more is noted
  // and skipped; anything else going wrong stops the whole thing, so a copy
  // with holes in it is never handed over as if it were complete.
  const queue = keys.map((key, index) => ({ key, index }));
  const fetched: (ZipEntry | null)[] = new Array(keys.length).fill(null);
  async function worker() {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const res = await fetch(`/api/media/${encodeURIComponent(next.key)}`);
      if (res.status === 404) missing.push(next.key);
      else if (!res.ok) throw new Error(`A file would not download (${res.status})`);
      else fetched[next.index] = await zipEntry(`media/${next.key}`, await res.blob());
      onProgress(++done, keys.length);
    }
  }
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, keys.length) }, worker));
  for (const entry of fetched) if (entry) entries.push(entry);

  const json = JSON.stringify({ ...data, missingMedia: missing.sort() }, null, 2);
  return {
    blob: zip([await zipEntry('data.json', json), ...entries]),
    files: entries.length,
    missing,
  };
}

// "Our Place" + 2026-03-10 → "our-place-2026-03-10.zip"
export function backupName(appName: string, day: string): string {
  const slug = appName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'copy'}-${day}.zip`;
}

export function megabytes(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
