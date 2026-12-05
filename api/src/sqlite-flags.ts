import type { DatabaseSync } from 'node:sqlite';
import type { Flag, Snapshot } from './types.js';

export class SqliteFlags {
  constructor(private readonly db: DatabaseSync) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS flags (key TEXT PRIMARY KEY, body TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS flag_version (id INTEGER PRIMARY KEY, version INTEGER NOT NULL);
      INSERT OR IGNORE INTO flag_version VALUES (1, 0);
      CREATE TRIGGER IF NOT EXISTS flags_created AFTER INSERT ON flags
      BEGIN UPDATE flag_version SET version = version + 1 WHERE id = 1; END;
      CREATE TRIGGER IF NOT EXISTS flags_updated AFTER UPDATE ON flags
      BEGIN UPDATE flag_version SET version = version + 1 WHERE id = 1; END;
      CREATE TRIGGER IF NOT EXISTS flags_deleted AFTER DELETE ON flags
      BEGIN UPDATE flag_version SET version = version + 1 WHERE id = 1; END;
    `);
  }

  get version(): number {
    return Number(this.db.prepare('SELECT version FROM flag_version WHERE id = 1').get()?.version);
  }

  list(): Flag[] {
    return this.db.prepare('SELECT body FROM flags ORDER BY rowid').all()
      .map(({ body }) => JSON.parse(String(body)) as Flag);
  }

  get(key: string): Flag | undefined {
    const row = this.db.prepare('SELECT body FROM flags WHERE key = ?').get(key);
    return row && JSON.parse(String(row.body)) as Flag;
  }

  create(flag: Flag): boolean {
    return this.db.prepare('INSERT OR IGNORE INTO flags VALUES (?, ?)')
      .run(flag.key, JSON.stringify(flag)).changes > 0;
  }

  update(key: string, flag: Flag): boolean {
    return this.db.prepare('UPDATE flags SET body = ? WHERE key = ?')
      .run(JSON.stringify({ ...flag, key }), key).changes > 0;
  }

  delete(key: string): boolean {
    return this.db.prepare('DELETE FROM flags WHERE key = ?').run(key).changes > 0;
  }

  snapshot(): Snapshot {
    const row = this.db.prepare(`
      SELECT version, (SELECT json_group_object(key, json(body)) FROM flags) AS flags
      FROM flag_version WHERE id = 1
    `).get();
    return { version: Number(row?.version), flags: JSON.parse(String(row?.flags)) };
  }
}
