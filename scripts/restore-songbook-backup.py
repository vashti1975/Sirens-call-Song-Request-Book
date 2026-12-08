"""Verify a private songbook backup and restore it to a NEW SQLite database.

Never opens a live database or overwrites an existing file. Keep both files private.
Usage: python scripts/restore-songbook-backup.py backup.json recovered.sqlite
"""
import hashlib
import json
import re
import sqlite3
import sys
from pathlib import Path


def restore(source, target, materialize_catalog=False):
    source, target = Path(source), Path(target)
    if source.stat().st_size > 20 * 1024 * 1024:
        raise ValueError('Backup exceeds the 20 MB recovery limit.')
    value = json.loads(source.read_text(encoding='utf-8'))
    payload = value.get('payload', '')
    if not isinstance(payload, str) or hashlib.sha256(payload.encode('utf-8')).hexdigest() != value.get('sha256'):
        raise ValueError('Backup checksum failed; no database was created.')
    snapshot = json.loads(payload)
    if snapshot.get('format') != 'songbook-backup' or snapshot.get('version') != 1:
        raise ValueError('Unsupported backup format.')
    names = [table['name'] for table in snapshot['tables']]
    if not names or len(names) > 100 or len(set(names)) != len(names) or any(not re.fullmatch(r'[a-zA-Z][a-zA-Z0-9_]*', name) for name in names):
        raise ValueError('Invalid table names.')
    # Exclusive creation, including on empty existing files.
    with target.open('xb'):
        pass
    try:
        db = sqlite3.connect(target)
        with db:
            for item in snapshot['schema']:
                if item['type'] == 'table':
                    if item['name'] not in names or not re.match(r'^CREATE TABLE\b', item['sql'], re.I):
                        raise ValueError('Invalid table schema.')
                    db.execute(item['sql'])
            for table in snapshot['tables']:
                allowed = {row[1] for row in db.execute('PRAGMA table_info("' + table['name'] + '")')}
                for row in table['rows']:
                    if not row or not set(row) <= allowed:
                        raise ValueError('Invalid row columns.')
                    columns = list(row)
                    db.execute('INSERT INTO "' + table['name'] + '" (' + ','.join('"'+col+'"' for col in columns) + ') VALUES (' + ','.join('?' for _ in columns) + ')', [row[col] for col in columns])
            # Restore indexes and triggers after data, avoiding artificial events during recovery.
            for item in snapshot['schema']:
                if item['type'] in ('index', 'trigger'):
                    if item['tbl_name'] not in names or not re.match(r'^CREATE (?:UNIQUE )?(?:INDEX|TRIGGER)\b', item['sql'], re.I):
                        raise ValueError('Invalid index or trigger.')
                    db.execute(item['sql'])
            added = 0
            if materialize_catalog:
                for song in snapshot.get('builtInSongs', []):
                    added += db.execute('INSERT OR IGNORE INTO song_edits(id,title,artist,song_set,note,updated_at) VALUES(?,?,?,?,?,0)', (song['id'],song['title'],song['artist'],song['set'],song.get('note',''))).rowcount
            if db.execute('PRAGMA integrity_check').fetchone()[0] != 'ok' or db.execute('PRAGMA foreign_key_check').fetchall():
                raise ValueError('Restored database failed integrity checks.')
            for table in snapshot['tables']:
                if db.execute('SELECT COUNT(*) FROM "'+table['name']+'"').fetchone()[0] != len(table['rows']) + (added if table['name'] == 'song_edits' else 0):
                    raise ValueError('Restored row count mismatch.')
        db.close()
    except Exception:
        if 'db' in locals():
            db.close()
        target.unlink(missing_ok=True)
        raise
    return {'tables': len(names), 'rows': sum(len(table['rows']) for table in snapshot['tables'])}


if __name__ == '__main__':
    if len(sys.argv) not in (3, 4) or (len(sys.argv) == 4 and sys.argv[3] != '--materialize-catalog'):
        raise SystemExit(__doc__)
    print(json.dumps(restore(sys.argv[1], sys.argv[2], len(sys.argv) == 4)))
