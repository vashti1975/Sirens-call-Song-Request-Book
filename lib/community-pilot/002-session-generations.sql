-- One-time additive registry migration. Never apply to a band database.
-- Back up the registry first; deploy only after migration verification.
ALTER TABLE slots ADD COLUMN claim_generation TEXT;
-- statement-breakpoint
ALTER TABLE slots ADD COLUMN owner_generation TEXT;
-- statement-breakpoint
UPDATE slots SET claim_generation=lower(hex(randomblob(32))), owner_generation=lower(hex(randomblob(32))) WHERE owner_hash IS NOT NULL;
-- statement-breakpoint
CREATE TRIGGER slots_session_generation_insert
AFTER INSERT ON slots WHEN NEW.owner_hash IS NOT NULL
BEGIN
 UPDATE slots SET claim_generation=lower(hex(randomblob(32))), owner_generation=lower(hex(randomblob(32))) WHERE id=NEW.id;
END;
-- statement-breakpoint
CREATE TRIGGER slots_session_generation_update
AFTER UPDATE OF owner_hash, claimed_at ON slots
WHEN OLD.owner_hash IS NOT NEW.owner_hash OR OLD.claimed_at IS NOT NEW.claimed_at
BEGIN
 UPDATE slots SET
   claim_generation=CASE
     WHEN NEW.owner_hash IS NULL THEN NULL
     WHEN OLD.owner_hash IS NULL OR OLD.claimed_at IS NOT NEW.claimed_at THEN lower(hex(randomblob(32)))
     ELSE OLD.claim_generation END,
   owner_generation=CASE
     WHEN NEW.owner_hash IS NULL THEN NULL
     ELSE lower(hex(randomblob(32))) END
 WHERE id=NEW.id;
END;
