-- Registry only: each provisioned slot must have its own independent Songbook
-- Worker and D1 database. Never insert a private production origin here.
CREATE TABLE IF NOT EXISTS slots (
  id INTEGER PRIMARY KEY CHECK(id BETWEEN 1 AND 5),
  origin TEXT NOT NULL UNIQUE,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
  name TEXT,
  name_key TEXT UNIQUE,
  owner_hash TEXT UNIQUE,
  claimed_at INTEGER,
  CHECK ((owner_hash IS NULL AND name IS NULL AND name_key IS NULL AND claimed_at IS NULL)
      OR (owner_hash IS NOT NULL AND name IS NOT NULL AND name_key IS NOT NULL AND claimed_at IS NOT NULL))
);
