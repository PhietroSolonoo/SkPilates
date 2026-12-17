import { randomUUID } from 'node:crypto';
import oracledb from 'oracledb';
import { executar, executarNaConexao } from '../../db/query.js';

export interface MatriculaRow {
  ID: string;
  ALUNO_ID: string;
  ALUNO_NOME: string;
  TURMA_ID: string;
  TURMA_NOME: string;
  DATA_INICIO: Date;
  DATA_FIM: Date | null;
  ATIVO: number;
  CRIADO_EM: Date;
  ATUALIZADO_EM: Date;
}

export async function listarMatriculas(): Promise<MatriculaRow[]> {
  const resultado = await executar<MatriculaRow>(
    `SELECT m.id, m.aluno_id, a.nome AS aluno_nome,
            m.turma_id, t.nome AS turma_nome,
            m.data_inicio, m.data_fim, m.ativo,
            m.criado_em, m.atualizado_em
       FROM matriculas m
       JOIN alunos a ON a.id = m.aluno_id
       JOIN turmas t ON t.id = m.turma_id
      ORDER BY m.ativo DESC, a.nome`
  );
  return resultado.linhas;
}

export async function listarMatriculasDoAluno(
  alunoId: string
): Promise<MatriculaRow[]> {
  const resultado = await executar<MatriculaRow>(
    `SELECT m.id, m.aluno_id, a.nome AS aluno_nome,
            m.turma_id, t.nome AS turma_nome,
            m.data_inicio, m.data_fim, m.ativo,
            m.criado_em, m.atualizado_em
       FROM matriculas m
       JOIN alunos a ON a.id = m.aluno_id
       JOIN turmas t ON t.id = m.turma_id
      WHERE m.aluno_id = :aluno_id
      ORDER BY m.ativo DESC, t.nome`,
    { aluno_id: alunoId }
  );
  return resultado.linhas;
}

export async function listarMatriculasDaTurma(
  turmaId: string
): Promise<MatriculaRow[]> {
  const resultado = await executar<MatriculaRow>(
    `SELECT m.id, m.aluno_id, a.nome AS aluno_nome,
            m.turma_id, t.nome AS turma_nome,
            m.data_inicio, m.data_fim, m.ativo,
            m.criado_em, m.atualizado_em
       FROM matriculas m
       JOIN alunos a ON a.id = m.aluno_id
       JOIN turmas t ON t.id = m.turma_id
      WHERE m.turma_id = :turma_id
      ORDER BY m.ativo DESC, a.nome`,
    { turma_id: turmaId }
  );
  return resultado.linhas;
}

export async function buscarMatriculaPorId(
  id: string
): Promise<MatriculaRow | null> {
  const resultado = await executar<MatriculaRow>(
    `SELECT m.id, m.aluno_id, a.nome AS aluno_nome,
            m.turma_id, t.nome AS turma_nome,
            m.data_inicio, m.data_fim, m.ativo,
            m.criado_em, m.atualizado_em
       FROM matriculas m
       JOIN alunos a ON a.id = m.aluno_id
       JOIN turmas t ON t.id = m.turma_id
      WHERE m.id = :id`,
    { id }
  );
  return resultado.linhas[0] ?? null;
}

export async function existeMatriculaAtiva(
  alunoId: string,
  turmaId: string
): Promise<boolean> {
  const resultado = await executar<{ TOTAL: number }>(
    `SELECT COUNT(*) AS total
       FROM matriculas
      WHERE aluno_id = :aluno_id
        AND turma_id = :turma_id
        AND ativo = 1`,
    { aluno_id: alunoId, turma_id: turmaId }
  );
  return (resultado.linhas[0]?.TOTAL ?? 0) > 0;
}

export async function criarMatricula(
  dados: {
    alunoId: string;
    turmaId: string;
    dataInicio: string;
  },
  conn?: oracledb.Connection
): Promise<string> {
  const id = randomUUID();
  const sql = `
    INSERT INTO matriculas (id, aluno_id, turma_id, data_inicio, ativo)
    VALUES (:id, :aluno_id, :turma_id, TO_DATE(:data_inicio, 'YYYY-MM-DD'), 1)
  `;
  const binds = {
    id,
    aluno_id: dados.alunoId,
    turma_id: dados.turmaId,
    data_inicio: dados.dataInicio,
  };

  if (conn) {
    await executarNaConexao(conn, sql, binds);
    return id;
  }
  await executar(sql, binds);
  return id;
}

export async function encerrarMatricula(
  id: string,
  dataFim: string,
  conn?: oracledb.Connection
): Promise<number> {
  const sql = `
    UPDATE matriculas
       SET ativo = 0,
           data_fim = TO_DATE(:data_fim, 'YYYY-MM-DD')
     WHERE id = :id
       AND ativo = 1
  `;
  const binds = { id, data_fim: dataFim };

  if (conn) {
    const r = await executarNaConexao(conn, sql, binds);
    return r.linhasAfetadas;
  }
  const r = await executar(sql, binds);
  return r.linhasAfetadas;
}

export async function contarAlunosAtivosNaTurma(
  turmaId: string
): Promise<number> {
  const resultado = await executar<{ TOTAL: number }>(
    `SELECT COUNT(*) AS total
       FROM matriculas
      WHERE turma_id = :turma_id
        AND ativo = 1`,
    { turma_id: turmaId }
  );
  return resultado.linhas[0]?.TOTAL ?? 0;
}