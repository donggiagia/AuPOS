import pg from 'pg';
export const { Pool, Client } = pg;
export type Db = pg.Pool;
export type Tx = pg.PoolClient;
export function createPool(connectionString: string): Db {
  const pool = new pg.Pool({
    connectionString,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
    statement_timeout: 15000,
    idle_in_transaction_session_timeout: 15000,
  });
  pool.on('error', (err) => console.error('PostgreSQL idle connection error:', err.message));
  return pool;
}
export async function transaction<T>(pool: Db, action: (tx: Tx) => Promise<T>): Promise<T> {
  const tx = await pool.connect();
  try {
    await tx.query('BEGIN');
    const result = await action(tx);
    await tx.query('COMMIT');
    return result;
  } catch (error) {
    await tx.query('ROLLBACK');
    throw error;
  } finally {
    tx.release();
  }
}
export async function notify(tx: Tx, tenantId: string, branchId: string | null, type: string) {
  await tx.query("SELECT pg_notify('pos_changes', $1)", [JSON.stringify({ tenantId, branchId, type })]);
}
