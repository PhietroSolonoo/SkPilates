import { randomUUID } from 'node:crypto';
import oracledb from 'oracledb';
import { executar, executarNaConexao } from '../../db/query.js';
import type { StatusPresenca } from '../presencas/presencas.repo.js';

export type StatusAula = 'agendada' | 'realizada' | 'cancelada';

export interface AulaRow {
  ID: string;
  TURMA_ID: string;
  TURMA_NOME: string;
  INSTRUTOR_NOME: string;
  DATA: Date;
  STATUS: StatusAula;
  CRIADO_EM: Date;
  ATUALIZADO_EM: Date;
}

export interface AulaComPresencaRow extends AulaRow {
  PRESENCA_ID: string | null;
  PRESENCA_STATUS: StatusPresenca | null;
}

export interface OcupacaoAulaRow {
  AULA_ID: string;
  CAPACIDADE: number;
  OCUPADAS: number;
  VAGAS_LIVRES: number;
}

export interface FiltrosAula {
  dataInicio?: string;
  dataFim?: string;
  turmaId?: string;
}

function montarFiltros(
  filtros: FiltrosAula,
  prefixoAlias = 'a'
): { clausulas: string[]; binds: Record<string, unknown> } {
  const clausulas: string[] = [];
  const binds: Record<string, unknown> = {};

  if (filtros.dataInicio) {
    clausulas.push(`${prefixoAlias}.data >= TO_DATE(:data_inicio, 'YYYY-MM-DD')`);
    binds.data_inicio = filtros.dataInicio;
  }
  if (filtros.dataFim) {
    clausulas.push(`${prefixoAlias}.data <= TO_DATE(:data_fim, 'YYYY-MM-DD')`);
    binds.data_fim = filtros.dataFim;
  }
  if (filtros.turmaId) {
    clausulas.push(`${prefixoAlias}.turma_id = :turma_id`);
    binds.turma_id = filtros.turmaId;
  }

  return { clausulas, binds };
}

export async function listarAulas(filtros: FiltrosAula = {}): Promise<AulaRow[]> {
  const { clausulas, binds } = montarFiltros(filtros);
  const where = clausulas.length > 0 ? `WHERE ${clausulas.join(' AND ')}` : '';

  const resultado = await executar<AulaRow>(
    `SELECT a.id, a.turma_id, t.nome AS turma_nome,
            i.nome AS instrutor_nome, a.data, a.status,
            a.criado_em, a.atualizado_em
       FROM aulas a
       JOIN turmas t ON t.id = a.turma_id
       JOIN instrutores i ON i.id = t.instrutor_id
       ${where}
      ORDER BY a.data, t.horario_inicio`,
    binds
  );
  return resultado.linhas;
}

export async function listarAulasDoInstrutor(
  usuarioInstrutorId: string,
  filtros: FiltrosAula = {}
): Promise<AulaRow[]> {
  const { clausulas, binds } = montarFiltros(filtros);
  clausulas.push('i.usuario_id = :usuario_id');
  binds.usuario_id = usuarioInstrutorId;

  const where = `WHERE ${clausulas.join(' AND ')}`;

  const resultado = await executar<AulaRow>(
    `SELECT a.id, a.turma_id, t.nome AS turma_nome,
            i.nome AS instrutor_nome, a.data, a.status,
            a.criado_em, a.atualizado_em
       FROM aulas a
       JOIN turmas t ON t.id = a.turma_id
       JOIN instrutores i ON i.id = t.instrutor_id
       ${where}
      ORDER BY a.data, t.horario_inicio`,
    binds
  );
  return resultado.linhas;
}

export async function listarAulasDoAluno(
  usuarioId: string
): Promise<AulaComPresencaRow[]> {
  const resultado = await executar<AulaComPresencaRow>(
    `SELECT a.id, a.turma_id, t.nome AS turma_nome,
            i.nome AS instrutor_nome, a.data, a.status,
            a.criado_em, a.atualizado_em,
            p.id AS presenca_id, p.status AS presenca_status
       FROM aulas a
       JOIN turmas t ON t.id = a.turma_id
       JOIN instrutores i ON i.id = t.instrutor_id
       JOIN matriculas m ON m.turma_id = t.id AND m.ativo = 1
       JOIN alunos al ON al.id = m.aluno_id
       LEFT JOIN presencas p ON p.aula_id = a.id AND p.aluno_id = al.id
      WHERE al.usuario_id = :usuario_id
        AND a.data >= TRUNC(SYSDATE)
      ORDER BY a.data, t.horario_inicio`,
    { usuario_id: usuarioId }
  );
  return resultado.linhas;
}

export async function buscarAulaPorId(id: string): Promise<AulaRow | null> {
  const resultado = await executar<AulaRow>(
    `SELECT a.id, a.turma_id, t.nome AS turma_nome,
            i.nome AS instrutor_nome, a.data, a.status,
            a.criado_em, a.atualizado_em
       FROM aulas a
       JOIN turmas t ON t.id = a.turma_id
       JOIN instrutores i ON i.id = t.instrutor_id
      WHERE a.id = :id`,
    { id }
  );
  return resultado.linhas[0] ?? null;
}

export async function criarAula(
  dados: { turmaId: string; data: string },
  conn?: oracledb.Connection
): Promise<string> {
  const id = randomUUID();
  const sql = `
    INSERT INTO aulas (id, turma_id, data, status)
    VALUES (:id, :turma_id, TO_DATE(:data, 'YYYY-MM-DD'), 'agendada')
  `;
  const binds = { id, turma_id: dados.turmaId, data: dados.data };

  if (conn) {
    await executarNaConexao(conn, sql, binds);
    return id;
  }
  await executar(sql, binds);
  return id;
}

export async function atualizarStatusAula(
  id: string,
  status: StatusAula,
  conn?: oracledb.Connection
): Promise<void> {
  const sql = `UPDATE aulas SET status = :status WHERE id = :id`;
  const binds = { id, status };

  if (conn) {
    await executarNaConexao(conn, sql, binds);
    return;
  }
  await executar(sql, binds);
}

export async function buscarOcupacaoAula(
  aulaId: string
): Promise<OcupacaoAulaRow | null> {
  const resultado = await executar<OcupacaoAulaRow>(
    `SELECT aula_id, capacidade, ocupadas, vagas_livres
       FROM vw_ocupacao_aula
      WHERE aula_id = :aula_id`,
    { aula_id: aulaId }
  );
  return resultado.linhas[0] ?? null;
}