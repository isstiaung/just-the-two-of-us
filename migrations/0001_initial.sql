-- The whole schema. Every statement is "IF NOT EXISTS", so running this file
-- against a database that already has some of these tables changes nothing.
-- Later changes go in new numbered files (0002_…, 0003_…) and only ever add.

-- Moments and songs. channel says which: 'noticing' = a moment, 'jukebox' = a song.
CREATE TABLE IF NOT EXISTS entries (
  id TEXT PRIMARY KEY,
  channel TEXT NOT NULL CHECK(channel IN ('noticing', 'jukebox')),
  content_type TEXT NOT NULL CHECK(content_type IN ('text', 'photo', 'voice', 'link')),
  content TEXT NOT NULL,          -- a moment's caption, or a song's link
  note TEXT,
  media_key TEXT,                 -- a moment's photo (the first of several) or voice note
  created_by TEXT,                -- 'publisher' | 'consumer'
  created_at TEXT NOT NULL,
  deliver_at TEXT NOT NULL,       -- always equal to created_at; nothing reads it
  deleted_at TEXT                 -- soft delete: every read filters on IS NULL
);
CREATE INDEX IF NOT EXISTS idx_entries_channel_created ON entries(channel, created_at);
CREATE INDEX IF NOT EXISTS idx_entries_deleted_at ON entries(deleted_at);

-- A moment can carry several photos (up to 6). One row per photo, in order.
-- entries.media_key holds the first; this table is the full list.
CREATE TABLE IF NOT EXISTS entry_media (
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL,
  media_key TEXT NOT NULL,
  position INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_entry_media_entry ON entry_media(entry_id, position);

-- Reactions on moments and songs. One per (entry, person); tapping a different
-- emoji switches it, tapping the same one again removes the row.
CREATE TABLE IF NOT EXISTS reactions (
  entry_id TEXT NOT NULL,
  person TEXT NOT NULL,           -- 'publisher' | 'consumer'
  emoji TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (entry_id, person)
);
CREATE INDEX IF NOT EXISTS idx_reactions_entry ON reactions(entry_id);

-- Comments on a moment, a song or a list item (entry_id holds either kind of
-- id). Soft-deleted; only the author may remove one.
CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL,
  author TEXT NOT NULL,           -- 'publisher' | 'consumer'
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_comments_entry ON comments(entry_id, created_at);

-- Lists: things the two of you are deciding on together. A list is a title
-- plus a few choices about how it behaves; what a list is FOR is up to you.
CREATE TABLE IF NOT EXISTS lists (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  emoji TEXT,
  labels TEXT NOT NULL DEFAULT '[]',   -- JSON array of strings; an item carries at most one
  fields TEXT NOT NULL DEFAULT '[]',   -- JSON array of extra field names shown on every item
  stars INTEGER NOT NULL DEFAULT 1,    -- 1 = each person rates items 1-5
  blind INTEGER NOT NULL DEFAULT 1,    -- 1 = the other person's stars stay hidden until you rate
  pinned INTEGER NOT NULL DEFAULT 0,   -- 1 = shown in the menu under its own title
  created_by TEXT,
  created_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS list_items (
  id TEXT PRIMARY KEY,
  list_id TEXT NOT NULL,
  title TEXT NOT NULL,
  label TEXT,
  note TEXT,
  fields TEXT NOT NULL DEFAULT '{}',   -- JSON object: field name -> what was typed
  created_by TEXT,
  created_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_list_items_list ON list_items(list_id, created_at);

-- One row per (item, person).
CREATE TABLE IF NOT EXISTS item_ratings (
  item_id TEXT NOT NULL,
  person TEXT NOT NULL,                -- 'publisher' | 'consumer'
  rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (item_id, person)
);

-- Dates that matter to both of you: anniversaries, a trip, first-met day…
-- date is a calendar day (YYYY-MM-DD); repeats=1 means it comes round yearly.
CREATE TABLE IF NOT EXISTS shared_dates (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  repeats INTEGER NOT NULL DEFAULT 1,
  note TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  deleted_at TEXT
);

-- Failed sign-in attempts, so password guessing can be slowed to a stop.
-- key = the caller's IP address, or '*' for the app-wide count. A window opens
-- at the first failure and lasts 15 minutes; a sign-in that succeeds clears
-- that address's row.
CREATE TABLE IF NOT EXISTS login_attempts (
  key TEXT PRIMARY KEY,
  failures INTEGER NOT NULL,
  window_start TEXT NOT NULL
);
