import oracledb from 'oracledb';
import { env } from '../config/env.js';

let pool: oracledb.Pool | null = null;

export async function inicializarPool(): Promise<oracledb.Pool> {
  if (pool) return pool;

  pool = await oracledb.createPool({
    user: env.ORACLE_USER,
    password: env.ORACLE_PASSWORD,
    connectString: env.ORACLE_CONNECT_STRING,
    poolMin: env.ORACLE_POOL_MIN,
    poolMax: env.ORACLE_POOL_MAX,
  });

  return pool;
}

export function obterPool(): oracledb.Pool {
  if (!pool) {
    throw new Error('Pool Oracle nao inicializado. Chame inicializarPool() antes.');
  }
  return pool;
}

export async function fecharPool(): Promise<void> {
  if (!pool) return;
  await pool.close(10);
  pool = null;
}