import type oracledb from 'oracledb';
import { executar, executarNaConexao } from '../db/query.js';

export interface DadosAuditoria {
  usuarioId?: string | null;
  acao: string;
  entidade: string;
  entidadeId?: string | null;
  dadosAnteriores?: unknown;
  dadosNovos?: unknown;
  ip?: string | null;
  userAgent?: string | null;
}

function serializarJson(valor: unknown): string | null {
  if (valor === undefined || valor === null) return null;
  if (typeof valor === 'string') return valor;
  try {
    return JSON.stringify(valor);
  } catch {
    return null;
  }
}

function truncar(valor: string | null | undefined, limite: number): string | null {
  if (!valor) return null;
  return valor.length > limite ? valor.slice(0, limite) : valor;
}

const SQL_INSERT_AUDITORIA = `
  INSERT INTO auditoria (
    usuario_id,
    acao,
    entidade,
    entidade_id,
    dados_anteriores,
    dados_novos,
    ip,
    user_agent
  ) VALUES (
    :usuario_id,
    :acao,
    :entidade,
    :entidade_id,
    :dados_anteriores,
    :dados_novos,
    :ip,
    :user_agent
  )
`;

function montarBinds(dados: DadosAuditoria) {
  return {
    usuario_id: dados.usuarioId ?? null,
    acao: truncar(dados.acao, 100),
    entidade: truncar(dados.entidade, 100),
    entidade_id: truncar(dados.entidadeId ?? null, 100),
    dados_anteriores: serializarJson(dados.dadosAnteriores),
    dados_novos: serializarJson(dados.dadosNovos),
    ip: truncar(dados.ip ?? null, 45),
    user_agent: truncar(dados.userAgent ?? null, 500),
  };
}

export async function registrarAuditoria(
  dados: DadosAuditoria,
  conn?: oracledb.Connection
): Promise<void> {
  const binds = montarBinds(dados);

  if (conn) {
    await executarNaConexao(conn, SQL_INSERT_AUDITORIA, binds);
    return;
  }

  await executar(SQL_INSERT_AUDITORIA, binds);
}