import { randomUUID } from 'node:crypto';
import oracledb from 'oracledb';
import { executar, executarNaConexao } from '../../db/query.js';

export type StatusPagamento = 'pendente' | 'pago' | 'atrasado' | 'cancelado';

export interface PagamentoRow {
  ID: string;
  ALUNO_ID: string;
  ALUNO_NOME: string;
  COMPETENCIA: string;
  VALOR_CENTAVOS: number;
  VENCIMENTO: Date;
  STATUS: StatusPagamento;
  PAGO_EM: Date | null;
  CRIADO_EM: Date;
  ATUALIZADO_EM: Date;
}

export async function listarPagamentos(): Promise<PagamentoRow[]> {
  const resultado = await executar<PagamentoRow>(
    `SELECT p.id, p.aluno_id, a.nome AS aluno_nome, p.competencia,
            p.valor_centavos, p.vencimento, p.status, p.pago_em,
            p.criado_em, p.atualizado_em
       FROM pagamentos p
       JOIN alunos a ON a.id = p.aluno_id
      ORDER BY p.vencimento DESC, a.nome`
  );
  return resultado.linhas;
}

export async function listarPagamentosDoAluno(
  alunoId: string
): Promise<PagamentoRow[]> {
  const resultado = await executar<PagamentoRow>(
    `SELECT p.id, p.aluno_id, a.nome AS aluno_nome, p.competencia,
            p.valor_centavos, p.vencimento, p.status, p.pago_em,
            p.criado_em, p.atualizado_em
       FROM pagamentos p
       JOIN alunos a ON a.id = p.aluno_id
      WHERE p.aluno_id = :aluno_id
      ORDER BY p.vencimento DESC`,
    { aluno_id: alunoId }
  );
  return resultado.linhas;
}

export async function buscarPagamentoPorId(
  id: string
): Promise<PagamentoRow | null> {
  const resultado = await executar<PagamentoRow>(
    `SELECT p.id, p.aluno_id, a.nome AS aluno_nome, p.competencia,
            p.valor_centavos, p.vencimento, p.status, p.pago_em,
            p.criado_em, p.atualizado_em
       FROM pagamentos p
       JOIN alunos a ON a.id = p.aluno_id
      WHERE p.id = :id`,
    { id }
  );
  return resultado.linhas[0] ?? null;
}

export async function existePagamentoNaCompetencia(
  alunoId: string,
  competencia: string
): Promise<boolean> {
  const resultado = await executar<{ TOTAL: number }>(
    `SELECT COUNT(*) AS total
       FROM pagamentos
      WHERE aluno_id = :aluno_id
        AND competencia = :competencia`,
    { aluno_id: alunoId, competencia }
  );
  return (resultado.linhas[0]?.TOTAL ?? 0) > 0;
}

export async function criarPagamento(
  dados: {
    alunoId: string;
    competencia: string;
    valorCentavos: number;
    vencimento: string;
  },
  conn?: oracledb.Connection
): Promise<string> {
  const id = randomUUID();
  const sql = `
    INSERT INTO pagamentos (
      id, aluno_id, competencia, valor_centavos, vencimento, status
    ) VALUES (
      :id, :aluno_id, :competencia, :valor_centavos,
      TO_DATE(:vencimento, 'YYYY-MM-DD'), 'pendente'
    )
  `;
  const binds = {
    id,
    aluno_id: dados.alunoId,
    competencia: dados.competencia,
    valor_centavos: dados.valorCentavos,
    vencimento: dados.vencimento,
  };

  if (conn) {
    await executarNaConexao(conn, sql, binds);
    return id;
  }
  await executar(sql, binds);
  return id;
}

export async function atualizarStatusPagamento(
  id: string,
  status: StatusPagamento,
  conn?: oracledb.Connection
): Promise<void> {
  const sql = `
    UPDATE pagamentos
       SET status = :status,
           pago_em = CASE WHEN :status = 'pago' THEN SYSTIMESTAMP ELSE pago_em END
     WHERE id = :id
  `;
  const binds = { id, status };

  if (conn) {
    await executarNaConexao(conn, sql, binds);
    return;
  }
  await executar(sql, binds);
}

export async function marcarAtrasadosVencidos(): Promise<number> {
  const resultado = await executar(
    `UPDATE pagamentos
        SET status = 'atrasado'
      WHERE status = 'pendente'
        AND vencimento < TRUNC(SYSDATE)`
  );
  return resultado.linhasAfetadas;
}

export async function contarPendentesDoAluno(
  alunoId: string
): Promise<number> {
  const resultado = await executar<{ TOTAL: number }>(
    `SELECT COUNT(*) AS total
       FROM pagamentos
      WHERE aluno_id = :aluno_id
        AND status IN ('pendente', 'atrasado')`,
    { aluno_id: alunoId }
  );
  return resultado.linhas[0]?.TOTAL ?? 0;
}