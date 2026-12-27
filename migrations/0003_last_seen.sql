-- When each person last looked at each section, so the app can point out what
-- the other has added since. One row per (person, section); section is
-- 'noticing', 'jukebox', 'dates', 'list:<id>', or '*' for the moment this
-- person's count began. Only ever read for the person it belongs to.
CREATE TABLE IF NOT EXISTS last_seen (
  person TEXT NOT NULL,
  section TEXT NOT NULL,
  seen_at TEXT NOT NULL,
  PRIMARY KEY (person, section)
);
