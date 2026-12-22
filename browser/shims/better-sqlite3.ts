// Stands in for better-sqlite3 in the browser-only build: the same few calls the server
// code makes, answered by SQLite compiled to WebAssembly (sql.js). The database lives in
// memory; `exportDatabase` hands out its bytes so they can be saved on the device.
//
// Two things to know about sql.js:
// - a statement must be freed, so each call here prepares, runs and frees its own;
// - exporting closes and reopens the database, which forgets per-connection settings and
//   would abandon a transaction in progress. Hence `settle` and the `open` counter.
import initSqlJs, { type SqlJsDatabase, type SqlJsStatic, type SqlValue } from 'sql.js';

let SQL: SqlJsStatic | null = null;
let savedBytes: Uint8Array | null = null;
let onChange: () => void = () => undefined;
let current: Database | null = null;

export interface PrepareOptions {
  /** Where the browser finds sql.js's WebAssembly file. */
  wasmUrl?: string;
  /** The WebAssembly file itself, for places that cannot fetch it (the automated tests). */
  wasmBinary?: ArrayBuffer | Uint8Array;
  /** A database saved earlier. */
  bytes?: Uint8Array | null;
  /** Called after anything that may have changed the database. */
  onChange?: () => void;
}

/**
 * Must finish before the server code is loaded: that code opens its database as it loads.
 * Returns false when a saved database was given and cannot be read; the app then starts
 * with an empty one, and the caller decides what becomes of the unreadable copy.
 */
export async function prepareDatabase(options: PrepareOptions = {}): Promise<boolean> {
  SQL ??= await initSqlJs({
    ...(options.wasmBinary ? { wasmBinary: options.wasmBinary } : {}),
    ...(options.wasmUrl ? { locateFile: () => options.wasmUrl as string } : {}),
  });
  onChange = options.onChange ?? (() => undefined);
  savedBytes = options.bytes ?? null;
  if (!savedBytes) return true;
  try {
    const probe = new SQL.Database(savedBytes);
    try {
      probe.exec('SELECT count(*) FROM sqlite_master');
    } finally {
      probe.close();
    }
    return true;
  } catch {
    savedBytes = null;
    return false;
  }
}

/** The database as a file, or null while that cannot be done safely (inside a transaction, or before it exists). */
export function exportDatabase(): Uint8Array | null {
  return current ? current.export() : null;
}

type Param = SqlValue | boolean | undefined;
type Row = Record<string, SqlValue>;

function bindable(params: unknown[]): SqlValue[] {
  // better-sqlite3 takes the values one by one, or all of them in one array.
  const list = params.length === 1 && Array.isArray(params[0]) ? (params[0] as Param[]) : (params as Param[]);
  return list.map((value) => (typeof value === 'boolean' ? Number(value) : value === undefined ? null : value));
}

class Statement {
  constructor(
    private readonly owner: Database,
    private readonly sql: string,
  ) {}

  get(...params: unknown[]): Row | undefined {
    const statement = this.owner.raw.prepare(this.sql);
    try {
      statement.bind(bindable(params));
      return statement.step() ? statement.getAsObject() : undefined;
    } finally {
      statement.free();
    }
  }

  all(...params: unknown[]): Row[] {
    const statement = this.owner.raw.prepare(this.sql);
    const rows: Row[] = [];
    try {
      statement.bind(bindable(params));
      while (statement.step()) rows.push(statement.getAsObject());
    } finally {
      statement.free();
    }
    return rows;
  }

  /** `changes` only: the server code never asks for the id of a new row. */
  run(...params: unknown[]): { changes: number } {
    const statement = this.owner.raw.prepare(this.sql);
    try {
      statement.bind(bindable(params));
      while (statement.step()) {
        /* a statement that returns rows is run to its end, as better-sqlite3 does */
      }
    } finally {
      statement.free();
    }
    const changes = this.owner.raw.getRowsModified();
    this.owner.changed();
    return { changes };
  }
}

export default class Database {
  raw: SqlJsDatabase;
  /** Transactions in progress. */
  private open = 0;
  /** Per-connection settings, set again each time the database is reopened. */
  private readonly settings: string[] = [];

  constructor(_file?: string) {
    if (!SQL) throw new Error('A base de dados ainda não foi preparada (prepareDatabase).');
    this.raw = new SQL.Database(savedBytes);
    savedBytes = null;
    current = this;
  }

  changed(): void {
    if (this.open === 0) onChange();
  }

  /** `PRAGMA name` reads, `PRAGMA name = value` writes. Only what the server code uses. */
  pragma(text: string, options?: { simple?: boolean }): unknown {
    const [name, value] = text.split('=').map((part) => part.trim());
    if (value !== undefined) {
      // Journal modes and lock timeouts are about files shared between programs: no meaning here.
      if (name === 'journal_mode' || name === 'busy_timeout') return undefined;
      this.raw.run(`PRAGMA ${name} = ${value}`);
      if (name === 'foreign_keys') this.settings.push(`PRAGMA ${name} = ${value}`);
      this.changed();
      return undefined;
    }
    const result = this.raw.exec(`PRAGMA ${name}`)[0];
    if (options?.simple) return result?.values[0]?.[0];
    return result ? result.values.map((row) => Object.fromEntries(result.columns.map((column, i) => [column, row[i]]))) : [];
  }

  prepare(sql: string): Statement {
    return new Statement(this, sql);
  }

  exec(sql: string): this {
    this.raw.exec(sql);
    this.changed();
    return this;
  }

  /** All of `work` or none of it. Inside another transaction it simply takes part in that one. */
  transaction<Args extends unknown[], Result>(work: (...args: Args) => Result): (...args: Args) => Result {
    return (...args: Args): Result => {
      if (this.open > 0) return work(...args);
      this.raw.run('BEGIN');
      this.open++;
      let result: Result;
      try {
        result = work(...args);
        this.raw.run('COMMIT');
      } catch (error) {
        try {
          this.raw.run('ROLLBACK');
        } catch {
          /* SQLite had already rolled back */
        }
        throw error;
      } finally {
        this.open--;
      }
      this.changed();
      return result;
    };
  }

  export(): Uint8Array | null {
    if (this.open > 0) return null;
    const bytes = this.raw.export();
    for (const setting of this.settings) this.raw.run(setting);
    return bytes;
  }

  close(): void {
    this.raw.close();
    if (current === this) current = null;
  }
}
