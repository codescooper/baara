import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { mkdirSync, chmodSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';

export type SqlResult<T = Record<string, unknown>> = {
  results: T[]; success: true;
  meta: { changes: number; last_row_id: number; duration: number };
};

function parameter(value: unknown): SQLInputValue {
  if (value === null || typeof value === 'string' || typeof value === 'bigint') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  throw new TypeError('Unsupported SQL parameter');
}

export class LocalStatement {
  readonly db: LocalDatabase;
  readonly query: string;
  readonly values: SQLInputValue[];
  constructor(db: LocalDatabase, query: string, values: SQLInputValue[] = []) {
    this.db = db; this.query = query; this.values = values;
  }
  bind(...values: unknown[]) { return new LocalStatement(this.db, this.query, values.map(parameter)); }
  execute<T = Record<string, unknown>>(): SqlResult<T> {
    const start = performance.now();
    const statement = this.db.connection.prepare(this.query);
    const results = statement.all(...this.values).map(row => ({ ...row })) as T[];
    const meta = this.db.connection.prepare('SELECT changes() AS changes, last_insert_rowid() AS last_row_id').get()!;
    return { results, success: true, meta: { changes: Number(meta.changes), last_row_id: Number(meta.last_row_id), duration: performance.now() - start } };
  }
  async all<T = Record<string, unknown>>() { return this.execute<T>(); }
  async run<T = Record<string, unknown>>() { return this.execute<T>(); }
  async first<T = Record<string, unknown>>(column?: string): Promise<T | null> {
    const row = this.db.connection.prepare(this.query).get(...this.values);
    if (!row) return null;
    if (column !== undefined) {
      if (!(column in row)) throw new Error('Unknown result column');
      return row[column] as T;
    }
    return { ...row } as T;
  }
  async raw<T = unknown[]>(options?: { columnNames?: boolean }): Promise<T[]> {
    const statement = this.db.connection.prepare(this.query);
    statement.setReturnArrays(true);
    const rows = statement.all(...this.values) as unknown as T[];
    return options?.columnNames ? [statement.columns().map(c => c.name) as T, ...rows] : rows;
  }
}

export class LocalDatabase {
  readonly connection: DatabaseSync;
  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    this.connection = new DatabaseSync(path);
    this.connection.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');
    if (path !== ':memory:') chmodSync(path, 0o600);
  }
  prepare(query: string) { return new LocalStatement(this, query); }
  async batch<T = Record<string, unknown>>(statements: LocalStatement[]): Promise<SqlResult<T>[]> {
    // No await while a transaction is open: another request cannot interleave.
    if (statements.some(s => s.db !== this)) throw new Error('Cross-database batch rejected');
    this.connection.exec('BEGIN IMMEDIATE');
    try {
      const results = statements.map(s => s.execute<T>());
      this.connection.exec('COMMIT');
      return results;
    } catch (error) {
      this.connection.exec('ROLLBACK');
      throw error;
    }
  }
  close() { this.connection.close(); }
}

function migrationHashes(sql: string) {
  const digest = (value: string) => createHash('sha256').update(value).digest('hex');
  const canonicalSql = sql.replace(/\r\n?/g, '\n');
  return {
    canonical: digest(canonicalSql),
    compatible: new Set([digest(canonicalSql), digest(canonicalSql.replace(/\n/g, '\r\n'))]),
  };
}

export function migrate(db: LocalDatabase, directory: string) {
  const journal = JSON.parse(readFileSync(join(directory, 'meta', '_journal.json'), 'utf8')) as { entries: { tag: string }[] };
  db.connection.exec('CREATE TABLE IF NOT EXISTS awema_schema_migrations (name TEXT PRIMARY KEY, sha256 TEXT NOT NULL, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');
  for (const { tag } of journal.entries) {
    if (!/^\d{4}_[a-z0-9_]+$/.test(tag)) throw new Error('Invalid migration name');
    const sql = readFileSync(join(directory, `${tag}.sql`), 'utf8');
    const hashes = migrationHashes(sql);
    db.connection.exec('BEGIN IMMEDIATE');
    try {
      const previous = db.connection.prepare('SELECT sha256 FROM awema_schema_migrations WHERE name = ?').get(tag);
      if (previous) {
        const storedHash = String(previous.sha256);
        if (!hashes.compatible.has(storedHash)) throw new Error(`Migration checksum mismatch: ${tag}`);
        // Les premières bases KVM4 ont été préparées depuis Windows. On remplace
        // leur empreinte CRLF équivalente par l'empreinte LF canonique de Git.
        if (storedHash !== hashes.canonical) {
          db.connection.prepare('UPDATE awema_schema_migrations SET sha256 = ? WHERE name = ?').run(hashes.canonical, tag);
        }
      } else {
        db.connection.exec(sql);
        db.connection.prepare('INSERT INTO awema_schema_migrations(name, sha256) VALUES (?, ?)').run(tag, hashes.canonical);
      }
      db.connection.exec('COMMIT');
    } catch (error) {
      db.connection.exec('ROLLBACK');
      throw error;
    }
  }
}

