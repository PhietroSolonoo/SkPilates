import oracledb from 'oracledb';
import { obterPool } from './pool.js';

// Valores aceitos em binds nomeados do Oracle (inclui descritores de out bind).
export type BindParams = Record<string, any>;

export interface ResultadoConsulta<T> {
  linhas: T[];
  linhasAfetadas: number;
  outBinds?: Record<string, unknown>;
}

const OPCOES_BASE = {
  outFormat: oracledb.OUT_FORMAT_OBJECT,
  fetchAsBuffer: [oracledb.DB_TYPE_BLOB],
};

export async function executarNaConexao<T = Record<string, unknown>>(
  conn: oracledb.Connection,
  sql: string,
  binds: BindParams = {}
): Promise<ResultadoConsulta<T>> {
  const resultado = await conn.execute(sql, binds, {
    ...OPCOES_BASE,
    autoCommit: false,
  });

  return {
    linhas: (resultado.rows ?? []) as unknown as T[],
    linhasAfetadas: resultado.rowsAffected ?? 0,
    outBinds: resultado.outBinds as unknown as Record<string, unknown> | undefined,
  };
}

export async function executar<T = Record<string, unknown>>(
  sql: string,
  binds: BindParams = {},
  autoCommit = true
): Promise<ResultadoConsulta<T>> {
  const conn = await obterPool().getConnection();

  try {
    const resultado = await conn.execute(sql, binds, {
      ...OPCOES_BASE,
      autoCommit,
    });

    return {
      linhas: (resultado.rows ?? []) as unknown as T[],
      linhasAfetadas: resultado.rowsAffected ?? 0,
      outBinds: resultado.outBinds as unknown as Record<string, unknown> | undefined,
    };
  } finally {
    await conn.close();
  }
}

export async function transacao<T>(
  fn: (conn: oracledb.Connection) => Promise<T>
): Promise<T> {
  const conn = await obterPool().getConnection();

  try {
    const resultado = await fn(conn);
    await conn.commit();
    return resultado;
  } catch (erro) {
    try {
      await conn.rollback();
    } catch {
      // Se o rollback falhar, mantemos o erro original.
    }
    throw erro;
  } finally {
    await conn.close();
  }
}