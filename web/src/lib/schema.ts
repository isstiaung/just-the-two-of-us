import {
  sqliteTable,
  text,
  integer,
  index,
  primaryKey,
} from 'drizzle-orm/sqlite-core';

export const entries = sqliteTable(
  'entries',
  {
    id: text('id').primaryKey(),
    channel: text('channel', { enum: ['noticing', 'jukebox'] }).notNull(),
    contentType: text('content_type', { enum: ['text', 'photo', 'voice', 'link'] }).notNull(),
    content: text('content').notNull(),
    note: text('note'),
    mediaKey: text('media_key'),
    // Who added this: 'publisher' or 'consumer' (the two logins). Null for rows
    // created before attribution existed.
    createdBy: text('created_by'),
    createdAt: text('created_at').notNull(),
    // Always set equal to created_at; nothing reads it. Kept because the column
    // is required in databases that have been in use for a while.
    deliverAt: text('deliver_at').notNull(),
    // Soft delete. Set when either person removes the entry; every read
    // filters on IS NULL, and the Trash page clears it to restore.
    deletedAt: text('deleted_at'),
  },
  (table) => ({
    channelCreatedIdx: index('idx_entries_channel_created').on(table.channel, table.createdAt),
    deletedAtIdx: index('idx_entries_deleted_at').on(table.deletedAt),
  })
);

// Extra photos on a moment (up to 6), in display order. entries.media_key
// always equals the first one, so single-photo rows created before this table
// existed need no backfill.
export const entryMedia = sqliteTable(
  'entry_media',
  {
    id: text('id').primaryKey(),
    entryId: text('entry_id').notNull(),
    mediaKey: text('media_key').notNull(),
    position: integer('position').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => ({
    entryIdx: index('idx_entry_media_entry').on(table.entryId, table.position),
  })
);

// One reaction per (entry, person) on moments and songs.
export const reactions = sqliteTable(
  'reactions',
  {
    entryId: text('entry_id').notNull(),
    person: text('person').notNull(),
    emoji: text('emoji').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.entryId, table.person] }),
    entryIdx: index('idx_reactions_entry').on(table.entryId),
  })
);

// Comments on any entry or list item (entry_id holds either id). Soft-deleted; only the author may remove one.
export const comments = sqliteTable(
  'comments',
  {
    id: text('id').primaryKey(),
    entryId: text('entry_id').notNull(),
    author: text('author').notNull(),
    body: text('body').notNull(),
    createdAt: text('created_at').notNull(),
    deletedAt: text('deleted_at'),
  },
  (table) => ({
    entryIdx: index('idx_comments_entry').on(table.entryId, table.createdAt),
  })
);

// A list of things the two of you are deciding on. labels and fields are
// JSON arrays of strings; the flags are 0/1. Soft-deleted.
export const lists = sqliteTable('lists', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  emoji: text('emoji'),
  labels: text('labels').notNull().default('[]'),
  fields: text('fields').notNull().default('[]'),
  stars: integer('stars').notNull().default(1),
  blind: integer('blind').notNull().default(1),
  pinned: integer('pinned').notNull().default(0),
  // 1 = each item has a checkbox, one tick shared by both people.
  ticks: integer('ticks').notNull().default(0),
  createdBy: text('created_by'),
  createdAt: text('created_at').notNull(),
  deletedAt: text('deleted_at'),
});

// One thing on a list. fields is a JSON object: field name -> text. Soft-deleted.
export const listItems = sqliteTable(
  'list_items',
  {
    id: text('id').primaryKey(),
    listId: text('list_id').notNull(),
    title: text('title').notNull(),
    label: text('label'),
    note: text('note'),
    fields: text('fields').notNull().default('{}'),
    // Ticked off, on a list with checkboxes: when, and by whom.
    doneAt: text('done_at'),
    doneBy: text('done_by'),
    createdBy: text('created_by'),
    createdAt: text('created_at').notNull(),
    deletedAt: text('deleted_at'),
  },
  (table) => ({
    listIdx: index('idx_list_items_list').on(table.listId, table.createdAt),
  })
);

// One row per (item, person): that person's 1-5 stars.
export const itemRatings = sqliteTable(
  'item_ratings',
  {
    itemId: text('item_id').notNull(),
    person: text('person').notNull(),
    rating: integer('rating').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.itemId, table.person] }),
  })
);

// Dates that matter to both people. `date` is a calendar day (YYYY-MM-DD);
// repeats = 1 means yearly. Soft-deleted.
export const sharedDates = sqliteTable('shared_dates', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  date: text('date').notNull(),
  repeats: integer('repeats').notNull().default(1),
  note: text('note'),
  createdBy: text('created_by'),
  createdAt: text('created_at').notNull(),
  deletedAt: text('deleted_at'),
});

export type SharedDate = typeof sharedDates.$inferSelect;
export type Entry = typeof entries.$inferSelect;
export type List = typeof lists.$inferSelect;
export type ListItem = typeof listItems.$inferSelect;
export type Comment = typeof comments.$inferSelect;
export type Reaction = typeof reactions.$inferSelect;
export type EntryMedia = typeof entryMedia.$inferSelect;
export type NewEntry = typeof entries.$inferInsert;

// When each person last looked at each section ('noticing', 'jukebox',
// 'dates', 'list:<id>'; '*' = when their count began). Read only for the
// person it belongs to: the other never learns when anything was seen.
export const lastSeen = sqliteTable(
  'last_seen',
  {
    person: text('person').notNull(),
    section: text('section').notNull(),
    seenAt: text('seen_at').notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.person, table.section] }),
  })
);
