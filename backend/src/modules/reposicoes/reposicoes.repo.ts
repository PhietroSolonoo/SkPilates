import { randomUUID } from 'node:crypto';
import oracledb from 'oracledb';
import { executar, executarNaConexao } from '../../db/query.js';

export type MotivoReposicao = 'falta_avisada' | 'cancelamento_studio' | 'outro';
export type StatusReposicao =
  | 'disponivel'
  | 'agendada'
  | 'usada'
  | 'expirada'
  | 'cancelada';

export interface ReposicaoRow {
  ID: string;
  ALUNO_ID: string;
  AULA_ORIGEM_ID: string;
  MOTIVO: MotivoReposicao;
  STATUS: StatusReposicao;
  AULA_REPOSICAO_ID: string | null;
  VALIDA_ATE: Date;
  CRIADO_EM: Date;
  ATUALIZADO_EM: Date;
}

export async function listarReposicoesDoAluno(
  alunoId: string
): Promise<ReposicaoRow[]> {
  const resultado = await executar<ReposicaoRow>(
    `SELECT id, aluno_id, aula_origem_id, motivo, status,
            aula_reposicao_id, valida_ate, criado_em, atualizado_em
       FROM reposicoes
      WHERE aluno_id = :aluno_id
      ORDER BY criado_em DESC`,
    { aluno_id: alunoId }
  );
  return resultado.linhas;
}

export async function listarTodasReposicoes(): Promise<ReposicaoRow[]> {
  const resultado = await executar<ReposicaoRow>(
    `SELECT id, aluno_id, aula_origem_id, motivo, status,
            aula_reposicao_id, valida_ate, criado_em, atualizado_em
       FROM reposicoes
      ORDER BY criado_em DESC`
  );
  return resultado.linhas;
}

export async function buscarReposicaoPorId(
  id: string
): Promise<ReposicaoRow | null> {
  const resultado = await executar<ReposicaoRow>(
    `SELECT id, aluno_id, aula_origem_id, motivo, status,
            aula_reposicao_id, valida_ate, criado_em, atualizado_em
       FROM reposicoes
      WHERE id = :id`,
    { id }
  );
  return resultado.linhas[0] ?? null;
}

export async function listarDisponiveisDoAluno(
  alunoId: string
): Promise<ReposicaoRow[]> {
  const resultado = await executar<ReposicaoRow>(
    `SELECT id, aluno_id, aula_origem_id, motivo, status,
            aula_reposicao_id, valida_ate, criado_em, atualizado_em
       FROM reposicoes
      WHERE aluno_id = :aluno_id
        AND status = 'disponivel'
        AND valida_ate >= TRUNC(SYSDATE)
      ORDER BY valida_ate`,
    { aluno_id: alunoId }
  );
  return resultado.linhas;
}

export async function criarReposicao(
  dados: {
    alunoId: string;
    aulaOrigemId: string;
    motivo: MotivoReposicao;
    validaAte: Date;
  },
  conn?: oracledb.Connection
): Promise<string> {
  const id = randomUUID();
  const sql = `
    INSERT INTO reposicoes (
      id, aluno_id, aula_origem_id, motivo, status, valida_ate
    ) VALUES (
      :id, :aluno_id, :aula_origem_id, :motivo, 'disponivel', :valida_ate
    )
  `;
  const binds = {
    id,
    aluno_id: dados.alunoId,
    aula_origem_id: dados.aulaOrigemId,
    motivo: dados.motivo,
    valida_ate: dados.validaAte,
  };

  if (conn) {
    await executarNaConexao(conn, sql, binds);
    return id;
  }
  await executar(sql, binds);
  return id;
}

export async function marcarReposicaoUsadaNaTransacao(
  conn: oracledb.Connection,
  reposicaoId: string,
  aulaReposicaoId: string
): Promise<void> {
  await executarNaConexao(
    conn,
    `UPDATE reposicoes
        SET status = 'usada',
            aula_reposicao_id = :aula_reposicao_id
      WHERE id = :id
        AND status = 'disponivel'`,
    { id: reposicaoId, aula_reposicao_id: aulaReposicaoId }
  );
}

export async function cancelarReposicaoNaTransacao(
  conn: oracledb.Connection,
  reposicaoId: string
): Promise<void> {
  await executarNaConexao(
    conn,
    `UPDATE reposicoes
        SET status = 'cancelada'
      WHERE id = :id
        AND status IN ('disponivel','agendada')`,
    { id: reposicaoId }
  );
}

export async function expirarReposicoesVencidas(): Promise<number> {
  const resultado = await executar(
    `UPDATE reposicoes
        SET status = 'expirada'
      WHERE status = 'disponivel'
        AND valida_ate < TRUNC(SYSDATE)`,
    {}
  );
  return resultado.linhasAfetadas;
}

export async function existeReposicaoParaOrigem(
  conn: oracledb.Connection,
  alunoId: string,
  aulaOrigemId: string
): Promise<boolean> {
  const resultado = await executarNaConexao<{ TOTAL: number }>(
    conn,
    `SELECT COUNT(*) AS total
       FROM reposicoes
      WHERE aluno_id = :aluno_id
        AND aula_origem_id = :aula_origem_id`,
    { aluno_id: alunoId, aula_origem_id: aulaOrigemId }
  );
  return (resultado.linhas[0]?.TOTAL ?? 0) > 0;
}

export async function buscarReposicaoPorIdParaAtualizar(
  conn: oracledb.Connection,
  id: string
): Promise<ReposicaoRow | null> {
  const resultado = await executarNaConexao<ReposicaoRow>(
    conn,
    `SELECT id, aluno_id, aula_origem_id, motivo, status,
            aula_reposicao_id, valida_ate, criado_em, atualizado_em
       FROM reposicoes
      WHERE id = :id
        FOR UPDATE`,
    { id }
  );
  return resultado.linhas[0] ?? null;
}