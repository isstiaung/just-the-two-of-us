import { inArray } from 'drizzle-orm';
import { db } from './db';
import { inBatches } from './chunk';
import { reactions, type Entry } from './schema';

// The emoji set and types live in ./shared so the browser can use them too.
export { REACTION_EMOJIS, isReactionEmoji, type ReactionEmoji, type ReactionMap } from './shared';
import type { ReactionMap } from './shared';

export async function reactionsFor(entryId: string): Promise<ReactionMap> {
  const rows = await db.select().from(reactions).where(inArray(reactions.entryId, [entryId]));
  const map: ReactionMap = {};
  for (const r of rows) map[r.person as 'publisher' | 'consumer'] = r.emoji;
  return map;
}

export async function attachReactions<T extends Pick<Entry, 'id'>>(
  rows: T[]
): Promise<(T & { reactions: ReactionMap })[]> {
  const ids = rows.map((r) => r.id);
  const byEntry = new Map<string, ReactionMap>();
  if (ids.length > 0) {
    const all = await inBatches(ids, (batch) =>
      db.select().from(reactions).where(inArray(reactions.entryId, batch))
    );
    for (const r of all) {
      const map = byEntry.get(r.entryId) ?? {};
      map[r.person as 'publisher' | 'consumer'] = r.emoji;
      byEntry.set(r.entryId, map);
    }
  }
  return rows.map((r) => ({ ...r, reactions: byEntry.get(r.id) ?? {} }));
}
