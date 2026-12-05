import { DatabaseSync } from 'node:sqlite';
import { generateKey, hashKey, keyPrefix } from './keys.js';

interface KeyRow {
  id: number;
  name: string;
  prefix: string;
  createdAt: number;
  lastUsedAt: number | null;
  revokedAt: number | null;
}

const publicColumns = 'id, name, prefix, createdAt, lastUsedAt, revokedAt';

export class KeyStore {
  private readonly db: DatabaseSync;
  private readonly now: () => number;
  private readonly generate: () => string;

  constructor({ db = new DatabaseSync(':memory:'), now = Date.now, generate = generateKey } = {}) {
    this.db = db;
    this.now = now;
    this.generate = generate;
    db.exec(`
      CREATE TABLE IF NOT EXISTS sdk_keys (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        prefix TEXT NOT NULL,
        hash TEXT NOT NULL UNIQUE,
        createdAt INTEGER NOT NULL,
        lastUsedAt INTEGER,
        revokedAt INTEGER
      )
    `);
  }

  create(name: string) {
    const secret = this.generate();
    const row = this.db.prepare(`
      INSERT INTO sdk_keys (name, prefix, hash, createdAt)
      VALUES (?, ?, ?, ?) RETURNING ${publicColumns}
    `).get(name, keyPrefix(secret), hashKey(secret), this.now()) as unknown as KeyRow;
    return { key: this.publicKey(row), secret };
  }

  list() {
    const rows = this.db.prepare(`SELECT ${publicColumns} FROM sdk_keys ORDER BY id`).all();
    return (rows as unknown as KeyRow[]).map((row) => this.publicKey(row));
  }

  verify(secret: string) {
    const row = this.db.prepare(`
      UPDATE sdk_keys SET lastUsedAt = ? WHERE hash = ? AND revokedAt IS NULL
      RETURNING ${publicColumns}
    `).get(this.now(), hashKey(secret)) as unknown as KeyRow | undefined;
    return row && this.publicKey(row);
  }

  isActive(id: string): boolean {
    return this.db.prepare('SELECT 1 FROM sdk_keys WHERE id = ? AND revokedAt IS NULL')
      .get(id.slice(4)) !== undefined;
  }

  revoke(id: string): boolean {
    if (!/^key_[1-9]\d*$/.test(id)) return false;
    return this.db.prepare('UPDATE sdk_keys SET revokedAt = COALESCE(revokedAt, ?) WHERE id = ?')
      .run(this.now(), id.slice(4)).changes > 0;
  }

  private publicKey(row: KeyRow) {
    return { ...row, id: `key_${row.id}` };
  }
}
