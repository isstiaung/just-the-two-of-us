import { inArray } from 'drizzle-orm';
import { db } from './db';
import { inBatches } from './chunk';
import { itemRatings } from './schema';

export type WithRatings<T> = T & {
  votes: Record<string, number>;
  avg: number | null;
  revealed: boolean;
  theyRated: boolean;
};

// Attach each person's stars and the average to items. On a blind list, until
// this viewer has rated an item themselves, the other person's score never
// leaves the server — and neither does the average, which would give it away
// when only one of them has rated. `blindFor` says whether an item's list is
// blind.
export async function attachRatings<T extends { id: string }>(
  rows: T[],
  viewer: string | null,
  blindFor: (row: T) => boolean
): Promise<WithRatings<T>[]> {
  const ids = rows.map((r) => r.id);
  const byItem = new Map<string, Record<string, number>>();
  if (ids.length > 0) {
    const all = await inBatches(ids, (batch) =>
      db.select().from(itemRatings).where(inArray(itemRatings.itemId, batch))
    );
    for (const r of all) {
      const map = byItem.get(r.itemId) ?? {};
      map[r.person] = r.rating;
      byItem.set(r.itemId, map);
    }
  }
  return rows.map((row) => {
    const votes = byItem.get(row.id) ?? {};
    const theyRated = Object.keys(votes).some((p) => p !== viewer);
    const mine = viewer != null && votes[viewer] != null;
    if (blindFor(row) && !mine) {
      return { ...row, votes: {}, avg: null, revealed: false, theyRated };
    }
    const ratings = Object.values(votes);
    const avg = ratings.length > 0 ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null;
    return { ...row, votes, avg, revealed: true, theyRated };
  });
}
