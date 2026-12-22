// The database stand-in must behave like better-sqlite3 in the ways the server code
// relies on, and must hand out a file that can be saved at any quiet moment.
//
// In this test run "node:fs" is itself a stand-in (see vite.browser.config.ts), so the real
// one is asked for by its older name.
import { readFileSync } from 'fs';
import { beforeAll, describe, expect, it } from 'vitest';
import Database, { exportDatabase, prepareDatabase } from './better-sqlite3';

const wasmBinary = readFileSync('node_modules/sql.js/dist/sql-wasm.wasm');
let changes = 0;
let db: Database;

beforeAll(async () => {
  expect(await prepareDatabase({ wasmBinary, onChange: () => changes++ })).toBe(true);
  db = new Database('ignored.sqlite');
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  db.exec(`
    CREATE TABLE people (id TEXT PRIMARY KEY, name TEXT NOT NULL, adult INTEGER NOT NULL DEFAULT 0, note TEXT);
    CREATE TABLE notes (id INTEGER PRIMARY KEY, person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE, text TEXT NOT NULL);
  `);
});

describe('the database stand-in', () => {
  it('reads and writes rows the way better-sqlite3 does', () => {
    const added = db.prepare('INSERT INTO people (id, name, adult, note) VALUES (?, ?, ?, ?)').run('a', 'Ana', true, undefined);
    expect(added.changes).toBe(1);
    db.prepare('INSERT INTO people (id, name) VALUES (?, ?)').run(['b', 'Rui']);

    expect(db.prepare('SELECT * FROM people WHERE id = ?').get('a')).toEqual({ id: 'a', name: 'Ana', adult: 1, note: null });
    expect(db.prepare('SELECT * FROM people WHERE id = ?').get('ninguem')).toBeUndefined();
    expect(db.prepare('SELECT name FROM people ORDER BY name').all()).toEqual([{ name: 'Ana' }, { name: 'Rui' }]);
    expect(db.prepare('SELECT name FROM people WHERE id = ?').all('ninguem')).toEqual([]);
    expect(db.prepare('UPDATE people SET note = ? WHERE adult = ?').run('ok', 0).changes).toBe(1);
    expect(db.prepare('DELETE FROM people WHERE id = ?').run('ninguem').changes).toBe(0);
  });

  it('updates a row in place when it already exists', () => {
    const upsert = db.prepare('INSERT INTO people (id, name) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name');
    upsert.run('b', 'Rui Manuel');
    expect(db.prepare('SELECT name FROM people WHERE id = ?').get('b')).toEqual({ name: 'Rui Manuel' });
  });

  it('keeps all of a transaction or none of it', () => {
    const both = db.transaction((first: string, second: string) => {
      db.prepare('INSERT INTO notes (person_id, text) VALUES (?, ?)').run('a', first);
      db.prepare('INSERT INTO notes (person_id, text) VALUES (?, ?)').run('a', second);
      return 2;
    });
    expect(both('uma', 'duas')).toBe(2);
    expect(db.prepare('SELECT count(*) AS n FROM notes').get()).toEqual({ n: 2 });

    const broken = db.transaction(() => {
      db.prepare('INSERT INTO notes (person_id, text) VALUES (?, ?)').run('a', 'três');
      throw new Error('a meio');
    });
    expect(() => broken()).toThrow('a meio');
    expect(db.prepare('SELECT count(*) AS n FROM notes').get()).toEqual({ n: 2 });

    // One inside another is one transaction: the inner failure undoes the outer work too.
    const outer = db.transaction(() => {
      db.prepare('INSERT INTO notes (person_id, text) VALUES (?, ?)').run('a', 'quatro');
      broken();
    });
    expect(() => outer()).toThrow('a meio');
    expect(db.prepare('SELECT count(*) AS n FROM notes').get()).toEqual({ n: 2 });
  });

  it('reads and sets the schema version', () => {
    expect(db.pragma('user_version', { simple: true })).toBe(0);
    db.transaction(() => db.pragma('user_version = 3'))();
    expect(db.pragma('user_version', { simple: true })).toBe(3);
    expect(db.pragma('user_version')).toEqual([{ user_version: 3 }]);
  });

  it('enforces links between tables, also after the database was handed out as a file', () => {
    const orphan = () => db.prepare('INSERT INTO notes (person_id, text) VALUES (?, ?)').run('ninguem', 'sem dono');
    expect(orphan).toThrow(/FOREIGN KEY/i);

    const bytes = exportDatabase();
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(new TextDecoder().decode(bytes!.subarray(0, 15))).toBe('SQLite format 3');
    // Handing out the file reopens the database. The setting must survive that.
    expect(db.pragma('foreign_keys', { simple: true })).toBe(1);
    expect(orphan).toThrow(/FOREIGN KEY/i);

    db.prepare('DELETE FROM people WHERE id = ?').run('a');
    expect(db.prepare('SELECT count(*) AS n FROM notes').get()).toEqual({ n: 0 });
  });

  it('never hands out a half-written file', () => {
    let inside: Uint8Array | null | undefined;
    db.transaction(() => {
      db.prepare('INSERT INTO people (id, name) VALUES (?, ?)').run('c', 'Clara');
      inside = exportDatabase();
    })();
    expect(inside).toBeNull();
    expect(exportDatabase()).toBeInstanceOf(Uint8Array);
  });

  it('says when something changed, once per transaction', () => {
    const before = changes;
    db.prepare('UPDATE people SET note = ? WHERE id = ?').run('x', 'b');
    expect(changes).toBe(before + 1);
    db.transaction(() => {
      db.prepare('UPDATE people SET note = ? WHERE id = ?').run('y', 'b');
      db.prepare('UPDATE people SET note = ? WHERE id = ?').run('z', 'b');
    })();
    expect(changes).toBe(before + 2);
  });

  it('opens a saved file again with everything in it', async () => {
    const bytes = exportDatabase() as Uint8Array;
    expect(await prepareDatabase({ wasmBinary, bytes })).toBe(true);
    const again = new Database('ignored.sqlite');
    expect(again.prepare('SELECT name FROM people ORDER BY id').all()).toEqual([{ name: 'Rui Manuel' }, { name: 'Clara' }]);
    expect(again.pragma('user_version', { simple: true })).toBe(3);
  });

  it('starts empty, and says so, when the saved file cannot be read', async () => {
    const rubbish = new TextEncoder().encode('isto não é uma base de dados, por muito que o nome o diga');
    expect(await prepareDatabase({ wasmBinary, bytes: rubbish })).toBe(false);
    const empty = new Database('ignored.sqlite');
    expect(empty.prepare('SELECT count(*) AS n FROM sqlite_master').get()).toEqual({ n: 0 });
  });
});
