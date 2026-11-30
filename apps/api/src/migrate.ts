import './config.js';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createPool, type Db } from './db.js';

export async function runMigrations(
  pool: Db,
  directory = fileURLToPath(new URL('../migrations', import.meta.url))
) {
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock(752491106)');
    await client.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations(name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())'
    );
    const files = (await readdir(directory)).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      const already = await client.query('SELECT 1 FROM schema_migrations WHERE name=$1', [file]);
      if (already.rowCount) continue;
      await client.query('BEGIN');
      try {
        await client.query(await readFile(path.join(directory, file), 'utf8'));
        await client.query('INSERT INTO schema_migrations(name) VALUES($1)', [file]);
        await client.query('COMMIT');
        console.log(`Applied migration ${file}`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock(752491106)');
    client.release();
  }
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
  const pool = createPool(process.env.DATABASE_URL);
  try {
    await runMigrations(pool);
  } finally {
    await pool.end();
  }
}
