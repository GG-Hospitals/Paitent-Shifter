// Creates the tables. Pass --fresh to drop everything in the database first.
import { readFileSync } from 'node:fs';
import { pool, query } from '../config/database.js';
import { env } from '../config/env.js';
import { ALL_PRIVILEGES } from '../constants/privileges.js';

/** Adds the cleaning tables to an existing database, and gives the Administrator role the new privileges. */
export async function ensureCleaning() {
  const sql = readFileSync(new URL('./cleaning.sql', import.meta.url), 'utf8').replace(/^--.*$/gm, '');
  for (const statement of sql.split(/;\s*(?:\n|$)/).map((s) => s.trim()).filter(Boolean)) await query(statement);
  const [{ has }] = await query("SELECT COUNT(*) AS has FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'transport_routes' AND column_name = 'distance_m'");
  if (!has) await query('ALTER TABLE transport_routes ADD COLUMN distance_m INT UNSIGNED NULL AFTER minutes');
  const [{ n }] = await query('SELECT COUNT(*) AS n FROM cleaning_items');
  if (!n) {
    const defaults = ['Floor swept and mopped', 'Bed and linen changed', 'Bathroom cleaned and disinfected', 'Surfaces and furniture wiped', 'Waste bins emptied', 'Consumables restocked (soap, tissue, sanitiser)'];
    await query('INSERT INTO cleaning_items (label, sort_order) VALUES ?', [defaults.map((label, i) => [label, i])]);
  }
  const admin = await query("SELECT id, privileges FROM roles WHERE name = 'Administrator'");
  for (const role of admin) {
    const have = typeof role.privileges === 'string' ? JSON.parse(role.privileges) : role.privileges;
    const merged = [...new Set([...have, ...ALL_PRIVILEGES])];
    if (merged.length !== have.length) await query('UPDATE roles SET privileges = ? WHERE id = ?', [JSON.stringify(merged), role.id]);
  }
}

export async function migrate({ fresh = false } = {}) {
  const tables = (await query('SELECT table_name AS name FROM information_schema.tables WHERE table_schema = DATABASE()')).map((t) => t.name);
  if (tables.length && !fresh) return false;
  const conn = await pool.getConnection();
  try {
    if (tables.length) {
      await conn.query('SET FOREIGN_KEY_CHECKS = 0');
      for (const table of tables) await conn.query('DROP TABLE IF EXISTS ??', [table]);
      await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    }
    const sql = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8').replace(/^--.*$/gm, '');
    for (const statement of sql.split(/;\s*(?:\n|$)/).map((s) => s.trim()).filter(Boolean)) await conn.query(statement);
  } finally {
    conn.release();
  }
  await ensureCleaning();
  return true;
}

if (process.argv[1]?.endsWith('migrate.js')) {
  const fresh = process.argv.includes('--fresh');
  if (fresh && env.isProduction) {
    console.error('Refusing to run --fresh with NODE_ENV=production.');
    process.exit(1);
  }
  const created = await migrate({ fresh });
  console.log(created ? `Tables created in "${env.db.database}".` : 'Tables already exist. Use "npm run db:migrate -- --fresh" to drop and recreate them (this deletes all data).');
  await pool.end();
}
