import { randomUUID } from 'node:crypto';
import oracledb from 'oracledb';
import { executar, executarNaConexao } from '../../db/query.js';

export interface TurmaRow {
  ID: string;
  NOME: string;
  INSTRUTOR_ID: string;
  INSTRUTOR_NOME: string;
  DIA_SEMANA: number;
  HORARIO_INICIO: string;
  HORARIO_FIM: string;
  CAPACIDADE: number;
  ATIVO: number;
  CRIADO_EM: Date;
  ATUALIZADO_EM: Date;
}

export async function listarTurmas(): Promise<TurmaRow[]> {
  const resultado = await executar<TurmaRow>(
    `SELECT t.id, t.nome, t.instrutor_id, i.nome AS instrutor_nome,
            t.dia_semana, t.horario_inicio, t.horario_fim,
            t.capacidade, t.ativo, t.criado_em, t.atualizado_em
       FROM turmas t
       JOIN instrutores i ON i.id = t.instrutor_id
      ORDER BY t.dia_semana, t.horario_inicio, t.nome`
  );
  return resultado.linhas;
}

export async function listarTurmasDoInstrutor(
  usuarioInstrutorId: string
): Promise<TurmaRow[]> {
  const resultado = await executar<TurmaRow>(
    `SELECT t.id, t.nome, t.instrutor_id, i.nome AS instrutor_nome,
            t.dia_semana, t.horario_inicio, t.horario_fim,
            t.capacidade, t.ativo, t.criado_em, t.atualizado_em
       FROM turmas t
       JOIN instrutores i ON i.id = t.instrutor_id
      WHERE i.usuario_id = :usuario_id
      ORDER BY t.dia_semana, t.horario_inicio, t.nome`,
    { usuario_id: usuarioInstrutorId }
  );
  return resultado.linhas;
}

export async function buscarTurmaPorId(id: string): Promise<TurmaRow | null> {
  const resultado = await executar<TurmaRow>(
    `SELECT t.id, t.nome, t.instrutor_id, i.nome AS instrutor_nome,
            t.dia_semana, t.horario_inicio, t.horario_fim,
            t.capacidade, t.ativo, t.criado_em, t.atualizado_em
       FROM turmas t
       JOIN instrutores i ON i.id = t.instrutor_id
      WHERE t.id = :id`,
    { id }
  );
  return resultado.linhas[0] ?? null;
}

export async function criarTurma(
  dados: {
    nome: string;
    instrutorId: string;
    diaSemana: number;
    horarioInicio: string;
    horarioFim: string;
    capacidade: number;
  },
  conn?: oracledb.Connection
): Promise<string> {
  const id = randomUUID();
  const sql = `
    INSERT INTO turmas (
      id, nome, instrutor_id, dia_semana,
      horario_inicio, horario_fim, capacidade, ativo
    ) VALUES (
      :id, :nome, :instrutor_id, :dia_semana,
      :horario_inicio, :horario_fim, :capacidade, 1
    )
  `;
  const binds = {
    id,
    nome: dados.nome,
    instrutor_id: dados.instrutorId,
    dia_semana: dados.diaSemana,
    horario_inicio: dados.horarioInicio,
    horario_fim: dados.horarioFim,
    capacidade: dados.capacidade,
  };

  if (conn) {
    await executarNaConexao(conn, sql, binds);
    return id;
  }
  await executar(sql, binds);
  return id;
}

export async function atualizarTurma(
  id: string,
  dados: {
    nome: string;
    instrutorId: string;
    diaSemana: number;
    horarioInicio: string;
    horarioFim: string;
    capacidade: number;
    ativo: boolean;
  },
  conn?: oracledb.Connection
): Promise<void> {
  const sql = `
    UPDATE turmas
       SET nome = :nome,
           instrutor_id = :instrutor_id,
           dia_semana = :dia_semana,
           horario_inicio = :horario_inicio,
           horario_fim = :horario_fim,
           capacidade = :capacidade,
           ativo = :ativo
     WHERE id = :id
  `;
  const binds = {
    id,
    nome: dados.nome,
    instrutor_id: dados.instrutorId,
    dia_semana: dados.diaSemana,
    horario_inicio: dados.horarioInicio,
    horario_fim: dados.horarioFim,
    capacidade: dados.capacidade,
    ativo: dados.ativo ? 1 : 0,
  };

  if (conn) {
    await executarNaConexao(conn, sql, binds);
    return;
  }
  await executar(sql, binds);
}