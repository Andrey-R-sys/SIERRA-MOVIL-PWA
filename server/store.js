import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const createTable = 'CREATE TABLE IF NOT EXISTS sierra_pwa_store (collection TEXT NOT NULL, key TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (collection, key))';
const selectValue = 'SELECT payload FROM sierra_pwa_store WHERE collection=$1 AND key=$2';
const insertValue = 'INSERT INTO sierra_pwa_store (collection,key,payload) VALUES ($1,$2,$3) ON CONFLICT (collection,key) DO NOTHING RETURNING key';
const postgresSql = (sql) => sql.replaceAll('sierra_pwa_store', 'sierra_pwa.store');
const sqliteSql = (sql) => sql.replace(/\$\d+/g, '?');

async function withPostgresLock(pool, key, work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [key]);
    const value = await work(client);
    await client.query('COMMIT');
    return value;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

// SQLite permite ejecutar la entrega local. PostgreSQL conserva los datos en hosts gratuitos.
export async function openStore({ databaseUrl, databasePath = 'data/sierra.sqlite' } = {}) {
  let pool;
  let db;
  if (databaseUrl) {
    pool = new pg.Pool({ connectionString: databaseUrl, max: 3, connectionTimeoutMillis: 10000 });
    pool.on('error', () => console.error('Se cerró una conexión inactiva de PostgreSQL.'));
    try {
      await withPostgresLock(pool, 'sierra-pwa:init', async (client) => {
        await client.query('CREATE SCHEMA IF NOT EXISTS sierra_pwa');
        await client.query(postgresSql(createTable));
        await client.query('ALTER TABLE sierra_pwa.store ENABLE ROW LEVEL SECURITY');
      });
    } catch (error) {
      await pool.end();
      throw error;
    }
  } else {
    if (databasePath !== ':memory:') mkdirSync(path.dirname(databasePath), { recursive: true });
    db = new DatabaseSync(databasePath);
    db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');
    db.exec(createTable);
  }

  async function query(sql, params = []) {
    if (pool) return (await pool.query(postgresSql(sql), params)).rows;
    return db.prepare(sqliteSql(sql)).all(...params);
  }

  return {
    kind: pool ? 'postgresql' : 'sqlite',
    async get(collection, key) {
      const [row] = await query(selectValue, [collection, key]);
      return row ? JSON.parse(row.payload) : null;
    },
    async all(collection) {
      return (await query('SELECT payload FROM sierra_pwa_store WHERE collection=$1 ORDER BY key', [collection])).map(r => JSON.parse(r.payload));
    },
    async count(collection) {
      const [row] = await query('SELECT COUNT(*) AS total FROM sierra_pwa_store WHERE collection=$1', [collection]);
      return Number(row.total);
    },
    async insert(collection, key, value) {
      const rows = await query(insertValue, [collection, key, JSON.stringify(value)]);
      return rows.length === 1;
    },
    async getOrCreate(collection, key, create) {
      if (pool) {
        const lockName = JSON.stringify(['sierra-pwa:settings', collection, key]);
        return withPostgresLock(pool, lockName, async (client) => {
          const { rows: [row] } = await client.query(postgresSql(selectValue), [collection, key]);
          if (row) return JSON.parse(row.payload);
          const value = create();
          await client.query(postgresSql(insertValue), [collection, key, JSON.stringify(value)]);
          return value;
        });
      }
      db.exec('BEGIN IMMEDIATE');
      try {
        const row = db.prepare(sqliteSql(selectValue)).get(collection, key);
        const value = row ? JSON.parse(row.payload) : create();
        if (!row) db.prepare(sqliteSql(insertValue)).run(collection, key, JSON.stringify(value));
        db.exec('COMMIT');
        return value;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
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
