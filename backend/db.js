// SalonFlow data layer.
//
// Two modes, same pool.query() interface:
//  - DATABASE_URL is set  -> real PostgreSQL (Supabase) via the `pg` Pool.
//  - DATABASE_URL is not set -> in-memory PostgreSQL (pg-mem) loaded with
//    schema.sql + seed.sql, so the prototype runs locally with zero setup.
//    This is the DEMO mode used for the Phase 3 presentation.
require('dotenv').config();
const fs = require('fs');
const path = require('path');

function readSql(name) {
  return fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
}

// Run a multi-statement script one statement at a time.
// Full-line -- comments are stripped first (they would otherwise swallow
// the statement that follows them when splitting on ';').
function runScript(db, sql) {
  // Stop at the Supabase-only section (Row Level Security), which pg-mem
  // cannot parse and does not need.
  const marker = sql.indexOf('-- @supabase-only');
  if (marker !== -1) sql = sql.slice(0, marker);
  const noComments = sql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');
  const statements = noComments
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  for (const stmt of statements) {
    db.public.none(stmt);
  }
}

let pool;

if (process.env.DATABASE_URL) {
  const { Pool, types } = require('pg');
  // Return DATE columns as plain 'YYYY-MM-DD' strings instead of JS Dates at
  // the server's local midnight, so dates never shift by a day.
  types.setTypeParser(1082, (v) => v);
  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    // Supabase requires SSL; a local Postgres (localhost) usually has none.
    ssl: /@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL)
      ? false
      : { rejectUnauthorized: false },
  });
  console.log('DB: PostgreSQL via DATABASE_URL (Supabase)');
} else {
  const { newDb } = require('pg-mem');
  const db = newDb();
  runScript(db, readSql('schema.sql'));
  runScript(db, readSql('seed.sql'));
  const { Pool } = db.adapters.createPg();
  pool = new Pool();
  console.log('DB: in-memory demo database (set DATABASE_URL to use Supabase)');
}

module.exports = pool;
