import mysql from 'mysql2/promise';
import { env } from './env.js';

// All DATETIME values are stored in UTC.
export const pool = mysql.createPool({
  ...env.db,
  timezone: 'Z',
  dateStrings: ['DATE'],
  decimalNumbers: true,
  connectionLimit: 10,
});

// CURRENT_TIMESTAMP follows the session's time zone, so pin that to UTC as well.
pool.on('connection', (connection) => connection.query("SET time_zone = '+00:00'"));

export const query = async (sql, params = [], conn = pool) => (await conn.query(sql, params))[0];
export const queryOne = async (sql, params = [], conn = pool) => (await query(sql, params, conn))[0] ?? null;

export async function transaction(work) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}
