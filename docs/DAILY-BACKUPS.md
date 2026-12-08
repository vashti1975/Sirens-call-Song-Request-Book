# Daily songbook backups

Backups live in the Site's private R2 `BUCKET`, separately from the live D1 database and GitHub code. Each includes the database tables, indexes and triggers, request history, profiles, collections, books, catalog edits, lengths, settings and saved matching records. Downloaded copies contain private listener data and pairing-key hashes; keep them private.

The owner can open **More tools → Setup → Backups** to make a manual copy or download a retained copy. Every saved object is read back and checksum-verified before older backups are pruned. Retain the latest 14 daily copies and 5 manual copies. A failed copy never prunes existing backups. Each copy is limited to 20 MB and 50,000 rows per table; exceeding a limit reports a failure without deleting earlier backups.

Built-in songs from the application source are included too. For recovery into an empty-catalog copy, add `--materialize-catalog` to the restore command; this adds missing built-in songs to the recovered database while preserving edits and removal records.

## Unattended run

A linked Site task runs daily at 4:00 AM America/Chicago. It uses supported existing Site service access and a separately configured application check; no credential belongs in source or the task prompt.

1. Call Sites `get_site` for the Site ID supplied to the task. Use its exact `current_live_url` and existing `siwc_bypass_bearer_token`; never create or rotate a token merely to run a backup.
2. Run `scripts/run-daily-backup.py` with that live URL. Pass the service token through its hidden stdin prompt, never a shell argument, URL, file, task output or log.
3. The script POSTs to `/api/backups` on that same Site with the platform service-access header and the application's create-only backup header. The server independently checks the SHA-256 hash against the secret `SONGBOOK_BACKUP_KEY_HASH` before writing. This key cannot list or download backups, restore data, edit profiles, change songs or control playback.
4. A successful response includes the saved name, timestamp, row count and checksum after readback verification. Repeat runs on the same UTC date reuse the verified daily copy. Do not redeploy or change live data for routine backups.
5. On failure, report the failed backup and leave existing copies alone. A rotated Site service token requires updating the application hash through the native secret tool; do not disable authorization to make a job succeed.

Authoring must verify the writer after publishing before creating the schedule. A saved schedule alone is not evidence that a backup ran.

## Restore check

Use Python 3 to restore a downloaded copy into a **new local SQLite file**:

```bash
python scripts/restore-songbook-backup.py songbook-backup.json recovered.sqlite
```

The tool validates the exact payload checksum, recreates tables and records, then indexes and triggers, and checks database integrity, foreign keys and table row counts. It refuses to overwrite an existing file. Automated tests compare every recovered record with its original and reject corrupted downloads.

This command does not replace the live Site database. Before a live recovery, preserve a current backup, stop new requests, select the intended recovery point, and apply the recovered data through an authorized hosting recovery process. Live recovery is a separate deliberate operation; a daily task must never restore or delete live records.
