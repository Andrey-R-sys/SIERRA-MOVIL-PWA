import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';

// SQLite permite ejecutar la entrega local; PostgreSQL conserva los datos en hosts gratuitos.
export async function openStore({ databaseUrl, databasePath = 'data/sierra.sqlite' } = {}) {
  let pool;
  let db;
  if (databaseUrl) {
    pool = new pg.Pool({ connectionString: databaseUrl, max: 3 });
    await pool.query('CREATE SCHEMA IF NOT EXISTS sierra_pwa');
  }
  else {
    if (databasePath !== ':memory:') mkdirSync(path.dirname(databasePath), { recursive: true });
    db = new DatabaseSync(databasePath);
    db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');
  }
  async function query(sql, params = []) {
    if (pool) return (await pool.query(sql.replaceAll('sierra_pwa_store', 'sierra_pwa.store'), params)).rows;
    return db.prepare(sql.replace(/\$\d+/g, '?')).all(...params);
  }
  await query(`CREATE TABLE IF NOT EXISTS sierra_pwa_store (
    collection TEXT NOT NULL, key TEXT NOT NULL, payload TEXT NOT NULL,
    PRIMARY KEY (collection, key)
  )`);
  // El esquema privado no se expone por la API pública de Supabase.
  if (pool) await pool.query('ALTER TABLE sierra_pwa.store ENABLE ROW LEVEL SECURITY');
  return {
    kind: pool ? 'postgresql' : 'sqlite',
    async get(collection, key) {
      const [row] = await query('SELECT payload FROM sierra_pwa_store WHERE collection=$1 AND key=$2', [collection, key]);
      return row ? JSON.parse(row.payload) : null;
    },
    async all(collection) {
      return (await query('SELECT payload FROM sierra_pwa_store WHERE collection=$1 ORDER BY key', [collection])).map(r => JSON.parse(r.payload));
    },
    async insert(collection, key, value) {
      const rows = await query('INSERT INTO sierra_pwa_store (collection,key,payload) VALUES ($1,$2,$3) ON CONFLICT (collection,key) DO NOTHING RETURNING key', [collection, key, JSON.stringify(value)]);
      return rows.length === 1;
    },
    async put(collection, key, value) {
      await query('INSERT INTO sierra_pwa_store (collection,key,payload) VALUES ($1,$2,$3) ON CONFLICT (collection,key) DO UPDATE SET payload=excluded.payload RETURNING key', [collection, key, JSON.stringify(value)]);
    },
    async delete(collection, key) {
      await query('DELETE FROM sierra_pwa_store WHERE collection=$1 AND key=$2 RETURNING key', [collection, key]);
    },
    async close() { if (pool) await pool.end(); else db.close(); }
  };
}
