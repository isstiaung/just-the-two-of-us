import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { db } from './db';
import { inBatches } from './chunk';
import { comments, itemRatings } from './schema';

export const MAX_COMMENT_LENGTH = 1000;

export type CommentView = {
  id: string;
  author: 'publisher' | 'consumer';
  body: string;
  createdAt: string;
};

export async function commentsFor(entryId: string): Promise<CommentView[]> {
  const rows = await db
    .select()
    .from(comments)
    .where(and(eq(comments.entryId, entryId), isNull(comments.deletedAt)))
    .orderBy(asc(comments.createdAt));
  return rows.map((c) => ({
    id: c.id,
    author: c.author as CommentView['author'],
    body: c.body,
    createdAt: c.createdAt,
  }));
}

// Blind rule: on a blind list, comments could give a rating away ("I gave it
// 5!"), so they stay hidden until the viewer has rated the item themselves.
// Moments and songs are never locked.
export async function commentsLockedFor(
  target: { itemId: string; blind: boolean } | null,
  viewer: string
): Promise<boolean> {
  if (!target?.blind) return false;
  const [mine] = await db
    .select()
    .from(itemRatings)
    .where(and(eq(itemRatings.itemId, target.itemId), eq(itemRatings.person, viewer)));
  return !mine;
}

// The count is never hidden — only the words are.
export async function attachCommentCounts<T extends { id: string }>(
  rows: T[]
): Promise<(T & { commentCount: number })[]> {
  const ids = rows.map((r) => r.id);
  const counts = new Map<string, number>();
  if (ids.length > 0) {
    const all = await inBatches(ids, (batch) =>
      db
        .select({ entryId: comments.entryId })
        .from(comments)
        .where(and(inArray(comments.entryId, batch), isNull(comments.deletedAt)))
    );
    for (const c of all) counts.set(c.entryId, (counts.get(c.entryId) ?? 0) + 1);
  }
  return rows.map((r) => ({ ...r, commentCount: counts.get(r.id) ?? 0 }));
}
