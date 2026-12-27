import { and, eq, isNull } from 'drizzle-orm';
import { db } from './db';
import { lists, listItems, type List, type ListItem } from './schema';
import { LIMITS, type ListView } from './lists';

const strings = (json: string): string[] => {
  try {
    const value = JSON.parse(json);
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
};

export function listView(row: List): ListView {
  return {
    id: row.id,
    title: row.title,
    emoji: row.emoji,
    labels: strings(row.labels),
    fields: strings(row.fields),
    stars: !!row.stars,
    blind: !!row.stars && !!row.blind,
    pinned: !!row.pinned,
    ticks: !!row.ticks,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
    deletedAt: row.deletedAt,
  };
}

export function itemFields(json: string): Record<string, string> {
  try {
    const value = JSON.parse(json);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value).filter((e): e is [string, string] => typeof e[1] === 'string')
    );
  } catch {
    return {};
  }
}

export function itemView(row: ListItem) {
  return {
    id: row.id,
    listId: row.listId,
    title: row.title,
    label: row.label,
    note: row.note,
    fields: itemFields(row.fields),
    doneAt: row.doneAt ?? null,
    doneBy: row.doneBy ?? null,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
    deletedAt: row.deletedAt,
  };
}

export async function liveList(id: string): Promise<List | null> {
  const [row] = await db.select().from(lists).where(and(eq(lists.id, id), isNull(lists.deletedAt)));
  return row ?? null;
}

// A list item that can be seen: neither it nor its list has been removed.
export async function liveItem(id: string): Promise<{ item: ListItem; list: List } | null> {
  const [item] = await db
    .select()
    .from(listItems)
    .where(and(eq(listItems.id, id), isNull(listItems.deletedAt)));
  if (!item) return null;
  const list = await liveList(item.listId);
  return list ? { item, list } : null;
}

// --- what a list may be made of, checked the same way on create and on edit

const cleanStrings = (value: unknown, max: number, maxLength: number): string[] | null => {
  if (value === undefined) return [];
  if (!Array.isArray(value)) return null;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of value) {
    if (typeof v !== 'string') return null;
    const text = v.trim();
    if (!text) continue;
    if (text.length > maxLength) return null;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out.length > max ? null : out;
};

export type ListInput = {
  title: string;
  emoji: string | null;
  labels: string[];
  fields: string[];
  stars: boolean;
  blind: boolean;
  pinned: boolean;
  ticks: boolean;
};

// Returns the cleaned settings, or a message saying what is wrong.
export function readListInput(body: any, base?: ListInput): ListInput | string {
  const has = (key: string) => body != null && Object.prototype.hasOwnProperty.call(body, key);
  const title = has('title') ? (typeof body.title === 'string' ? body.title.trim() : '') : base?.title ?? '';
  if (!title) return 'A list needs a title';
  if (title.length > LIMITS.title) return 'That title is a little long';

  let emoji = base?.emoji ?? null;
  if (has('emoji')) {
    emoji = typeof body.emoji === 'string' && body.emoji.trim() ? body.emoji.trim() : null;
    if (emoji && emoji.length > LIMITS.emoji) return 'Just one emoji';
  }

  const labels = has('labels') ? cleanStrings(body.labels, LIMITS.labels, LIMITS.label) : base?.labels ?? [];
  if (!labels) return `Up to ${LIMITS.labels} short labels`;
  const fields = has('fields') ? cleanStrings(body.fields, LIMITS.fields, LIMITS.field) : base?.fields ?? [];
  if (!fields) return `Up to ${LIMITS.fields} short extra fields`;

  const flag = (key: 'stars' | 'blind' | 'pinned' | 'ticks', fallback: boolean) =>
    has(key) ? body[key] === true : fallback;
  const stars = flag('stars', base?.stars ?? true);
  return {
    title,
    emoji,
    labels,
    fields,
    stars,
    // Hidden stars only mean something when there are stars.
    blind: stars && flag('blind', base?.blind ?? true),
    pinned: flag('pinned', base?.pinned ?? false),
    ticks: flag('ticks', base?.ticks ?? false),
  };
}

// --- what one thing on a list may hold, checked the same way on add and on edit

export type ItemInput = {
  title: string;
  label: string | null;
  note: string | null;
  fields: Record<string, string>;
};

// Returns the cleaned values, or a message saying what is wrong. With `base`
// (the item as it is now) only what is sent changes.
export function readItemInput(body: any, list: ListView, base?: ItemInput): ItemInput | string {
  const has = (key: string) => body != null && Object.prototype.hasOwnProperty.call(body, key);
  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
  const sent = (key: string) => !base || has(key);

  const title = sent('title') ? text(body?.title) : base!.title;
  if (!title) return 'It needs a name';
  if (title.length > LIMITS.itemTitle) return 'That is a little long';

  // A label must be one of the list's own, or the one the item already
  // carries (the list may have dropped it since).
  const label = sent('label') ? text(body?.label) || null : base!.label;
  if (label && !list.labels.includes(label) && label !== base?.label) return 'Unknown label';

  const note = sent('note') ? text(body?.note) || null : base!.note;
  if (note && note.length > LIMITS.note) return 'That note is a little long';

  // Only the list's own extra fields can be set; anything else sent is
  // dropped. An empty value clears the field. What an item holds under a
  // field the list has dropped since stays where it is.
  const fields: Record<string, string> = { ...(base?.fields ?? {}) };
  for (const name of list.fields) {
    const value = body?.fields?.[name];
    if (value === undefined) continue;
    if (typeof value !== 'string' || !value.trim()) {
      delete fields[name];
      continue;
    }
    if (value.trim().length > LIMITS.value) return `${name} is a little long`;
    fields[name] = value.trim();
  }

  return { title, label, note, fields };
}
