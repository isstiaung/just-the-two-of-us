import { inArray, asc } from 'drizzle-orm';
import { db } from './db';
import { inBatches } from './chunk';
import { entryMedia, type Entry } from './schema';

export { MAX_PHOTOS } from './shared';

export type WithMedia<T extends Pick<Entry, 'id' | 'mediaKey'>> = T & {
  mediaKeys: string[];
};

// Attach the ordered list of photo keys to each entry. Rows from before
// entry_media existed fall back to their single media_key.
export async function attachMedia<T extends Pick<Entry, 'id' | 'mediaKey'>>(
  rows: T[]
): Promise<WithMedia<T>[]> {
  const ids = rows.map((r) => r.id);
  const byEntry = new Map<string, string[]>();
  if (ids.length > 0) {
    const media = await inBatches(ids, (batch) =>
      db
        .select()
        .from(entryMedia)
        .where(inArray(entryMedia.entryId, batch))
        .orderBy(asc(entryMedia.position))
    );
    for (const m of media) {
      const list = byEntry.get(m.entryId) ?? [];
      list.push(m.mediaKey);
      byEntry.set(m.entryId, list);
    }
  }
  return rows.map((r) => {
    const keys = byEntry.get(r.id);
    return {
      ...r,
      mediaKeys: keys && keys.length > 0 ? keys : r.mediaKey ? [r.mediaKey] : [],
    };
  });
}
