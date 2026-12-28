import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const migrationsDir = path.join(__dirname, 'migrations');

export async function runMigrations(connectionString) {
  if (!connectionString) {
    throw new Error('DATABASE_URL is required to run PostgreSQL migrations.');
  }
  const pool = new Pool({ connectionString });
  try {
    const client = await pool.connect();
    try {
      await client.query(`create table if not exists schema_migrations (
        version text primary key,
        applied_at timestamptz not null default now()
      )`);
      const appliedRes = await client.query('select version from schema_migrations');
      const applied = new Set(appliedRes.rows.map((row) => row.version));
      const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
      const appliedNow = [];
      for (const file of files) {
        if (applied.has(file)) continue;
        const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
        try {
          await client.query('begin');
          await client.query(sql);
          await client.query('insert into schema_migrations (version) values ($1)', [file]);
          await client.query('commit');
          appliedNow.push(file);
        } catch (err) {
          await client.query('rollback');
          throw new Error(`Migration ${file} failed: ${err.message}`);
        }
      }
      return appliedNow;
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error('DATABASE_URL is required to run PostgreSQL migrations.');
    process.exit(1);
  }
  try {
    const applied = await runMigrations(connectionString);
    if (applied.length === 0) console.log('migrations up to date');
    for (const file of applied) console.log(`applied ${file}`);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
