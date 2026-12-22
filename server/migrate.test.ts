// What happens to data that an earlier version of the app saved.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jung-migrar-'));
process.env.JUNG_DATA_DIR = dataDir;
process.env.NODE_ENV = 'test';

let closeDb: () => void;

afterAll(() => {
  closeDb?.();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

describe('data saved by an earlier version', () => {
  it('clears an answer that is neither man nor woman, so the app asks again, and changes nothing else', async () => {
    const { db, getUser, migrate, nowIso } = await import('./db');
    closeDb = () => db.close();
    migrate();
    const latest = db.pragma('user_version', { simple: true }) as number;

    // The database as version 2 left it, when the question had four answers.
    db.pragma('user_version = 2');
    const add = db.prepare(
      "INSERT INTO users (id, email, password_hash, name, gender, attracted_to, stage, memory_summary, created_at) VALUES (?, ?, 'x', ?, ?, ?, 'pronto', 'O que já contou.', ?)",
    );
    add.run('ana', 'ana@example.com', 'Ana', 'mulher', 'homens', nowIso());
    add.run('rui', 'rui@example.com', 'Rui', 'homem', 'todos', nowIso());
    add.run('alex', 'alex@example.com', 'Alex', 'nd', 'nd', nowIso());
    add.run('sam', 'sam@example.com', 'Sam', 'nao_binario', 'mulheres', nowIso());

    migrate();
    expect(db.pragma('user_version', { simple: true })).toBe(latest);
    expect(['ana', 'rui', 'alex', 'sam'].map((id) => getUser(id)?.gender)).toEqual(['mulher', 'homem', null, null]);
    // Where they were, and everything they had written, stays.
    expect(getUser('sam')).toMatchObject({ name: 'Sam', attracted_to: 'mulheres', stage: 'pronto', memory_summary: 'O que já contou.' });
  });
});
