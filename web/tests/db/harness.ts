// Applies the Supabase shim + every migration to a fresh, throwaway database.
// Set TEST_DATABASE_URL (a superuser connection to a local Postgres with
// pgvector installed), e.g. postgres://postgres@localhost:54329/postgres
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';

export const DB_URL = process.env.TEST_DATABASE_URL ?? '';

export async function freshDatabase(): Promise<{ client: pg.Client; drop: () => Promise<void> }> {
  const admin = new pg.Client({ connectionString: DB_URL });
  await admin.connect();
  const name = `verdict_test_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  await admin.query(`create database ${name}`);
  const url = new URL(DB_URL);
  url.pathname = `/${name}`;
  const client = new pg.Client({ connectionString: url.toString() });
  await client.connect();
  await client.query(readFileSync(join(__dirname, 'supabase-shim.sql'), 'utf8'));
  const dir = join(__dirname, '..', '..', '..', 'supabase', 'migrations');
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
    try {
      await client.query(readFileSync(join(dir, f), 'utf8'));
    } catch (e) {
      throw new Error(`Migration ${f} failed: ${(e as Error).message}`);
    }
  }
  return {
    client,
    drop: async () => {
      await client.end();
      await admin.query(`drop database if exists ${name} with (force)`);
      await admin.end();
    },
  };
}

/** Run `fn` as an end user: role authenticated (or anon) with the given JWT claims, inside a rolled-back transaction. */
export async function asUser<T>(client: pg.Client, claims: Record<string, unknown> | null, fn: () => Promise<T>): Promise<T> {
  await client.query('begin');
  try {
    await client.query(`select set_config('request.jwt.claims', $1, true)`, [claims ? JSON.stringify(claims) : '']);
    await client.query(`set local role ${claims ? 'authenticated' : 'anon'}`);
    return await fn();
  } finally {
    await client.query('rollback');
  }
}
