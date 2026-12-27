-- A list can have a checkbox on each item ("tick things off"), one tick shared
-- by both people. Additive: existing lists have no checkboxes, existing items
-- are not ticked.
ALTER TABLE lists ADD COLUMN ticks INTEGER NOT NULL DEFAULT 0;
ALTER TABLE list_items ADD COLUMN done_at TEXT;
ALTER TABLE list_items ADD COLUMN done_by TEXT;
