-- Apply only on the registry after 002-session-generations.sql.
ALTER TABLE slots ADD COLUMN recovery_hash TEXT;
-- statement-breakpoint
CREATE UNIQUE INDEX slots_recovery_hash_unique ON slots(recovery_hash);
-- statement-breakpoint
CREATE TABLE retired_recovery_hashes (hash TEXT PRIMARY KEY);
-- statement-breakpoint
CREATE TRIGGER slots_retire_recovery
AFTER UPDATE OF recovery_hash ON slots
WHEN OLD.recovery_hash IS NOT NULL AND OLD.recovery_hash IS NOT NEW.recovery_hash
BEGIN
 INSERT OR IGNORE INTO retired_recovery_hashes(hash) VALUES(OLD.recovery_hash);
END;
-- statement-breakpoint
CREATE TRIGGER slots_clear_recovery
AFTER UPDATE OF owner_hash ON slots
WHEN NEW.owner_hash IS NULL AND OLD.owner_hash IS NOT NULL
BEGIN
 UPDATE slots SET recovery_hash=NULL WHERE id=NEW.id;
END;
-- statement-breakpoint
CREATE TABLE recovery_budget (id INTEGER PRIMARY KEY CHECK(id=1), day INTEGER NOT NULL, hits INTEGER NOT NULL);
-- statement-breakpoint
CREATE TABLE recovery_clients (client TEXT PRIMARY KEY, hour INTEGER NOT NULL, hits INTEGER NOT NULL);
