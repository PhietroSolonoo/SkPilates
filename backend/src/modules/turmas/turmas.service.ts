import {
  ErroNaoEncontrado,
  ErroPermissao,
  ErroValidacao,
} from '../../lib/errors.js';
import type { PapelUsuario } from '../auth/auth.repo.js';
import {
  buscarTurmaPorId,
  criarTurma as criarTurmaRepo,
  listarTurmas as listarTurmasRepo,
  listarTurmasDoInstrutor,
  atualizarTurma as atualizarTurmaRepo,
  type TurmaRow,
} from './turmas.repo.js';

export interface Solicitante {
  id: string;
  papel: PapelUsuario;
}

export interface TurmaPublica {
  id: string;
  nome: string;
  instrutorId: string;
  instrutorNome: string;
  diaSemana: number;
  horarioInicio: string;
  horarioFim: string;
  capacidade: number;
  ativo: boolean;
}

export interface CriarTurmaInput {
  nome: string;
  instrutorId: string;
  diaSemana: number;
  horarioInicio: string;
  horarioFim: string;
  capacidade: number;
}

export interface AtualizarTurmaInput {
  nome?: string;
  instrutorId?: string;
  diaSemana?: number;
  horarioInicio?: string;
  horarioFim?: string;
  capacidade?: number;
  ativo?: boolean;
}

const REGEX_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

function mapear(row: TurmaRow): TurmaPublica {
  return {
    id: row.ID,
    nome: row.NOME,
    instrutorId: row.INSTRUTOR_ID,
    instrutorNome: row.INSTRUTOR_NOME,
    diaSemana: row.DIA_SEMANA,
    horarioInicio: row.HORARIO_INICIO,
    horarioFim: row.HORARIO_FIM,
    capacidade: row.CAPACIDADE,
    ativo: row.ATIVO === 1,
  };
}

function validarHorarios(inicio: string, fim: string): void {
  if (!REGEX_HORA.test(inicio) || !REGEX_HORA.test(fim)) {
    throw new ErroValidacao('Horario deve estar no formato HH:MM');
  }
  if (fim <= inicio) {
    throw new ErroValidacao('Horario de fim deve ser posterior ao de inicio');
  }
}

export async function listarTurmas(
  solicitante: Solicitante
): Promise<TurmaPublica[]> {
  if (solicitante.papel === 'administrador') {
    const rows = await listarTurmasRepo();
    return rows.map(mapear);
  }
  if (solicitante.papel === 'instrutor') {
    const rows = await listarTurmasDoInstrutor(solicitante.id);
    return rows.map(mapear);
  }
  const rows = await listarTurmasRepo();
  return rows.filter((r) => r.ATIVO === 1).map(mapear);
}

export async function buscarTurma(id: string): Promise<TurmaPublica> {
  const row = await buscarTurmaPorId(id);
  if (!row) throw new ErroNaoEncontrado('Turma nao encontrada');
  return mapear(row);
}

export async function criarTurma(
  solicitante: Solicitante,
  input: CriarTurmaInput
): Promise<TurmaPublica> {
  if (solicitante.papel !== 'administrador') {
    throw new ErroPermissao('Apenas administradores criam turmas');
  }

  const nome = (input.nome ?? '').trim();
  if (!nome) throw new ErroValidacao('Nome e obrigatorio');

  if (!input.instrutorId) {
    throw new ErroValidacao('Instrutor e obrigatorio');
  }

  if (!Number.isInteger(input.diaSemana) || input.diaSemana < 0 || input.diaSemana > 6) {
    throw new ErroValidacao('Dia da semana deve estar entre 0 e 6');
  }

  validarHorarios(input.horarioInicio, input.horarioFim);

  if (
    !Number.isInteger(input.capacidade) ||
    input.capacidade < 1 ||
    input.capacidade > 4
  ) {
    throw new ErroValidacao('Capacidade deve estar entre 1 e 4');
  }

  const id = await criarTurmaRepo({
    nome,
    instrutorId: input.instrutorId,
    diaSemana: input.diaSemana,
    horarioInicio: input.horarioInicio,
    horarioFim: input.horarioFim,
    capacidade: input.capacidade,
  });

  const row = await buscarTurmaPorId(id);
  return mapear(row!);
}

export async function atualizarTurma(
  solicitante: Solicitante,
  id: string,
  input: AtualizarTurmaInput
): Promise<TurmaPublica> {
  if (solicitante.papel !== 'administrador') {
    throw new ErroPermissao('Apenas administradores alteram turmas');
  }

  const atual = await buscarTurmaPorId(id);
  if (!atual) throw new ErroNaoEncontrado('Turma nao encontrada');

  const nome = input.nome !== undefined ? input.nome.trim() : atual.NOME;
  if (!nome) throw new ErroValidacao('Nome e obrigatorio');

  const instrutorId = input.instrutorId ?? atual.INSTRUTOR_ID;
  const diaSemana = input.diaSemana ?? atual.DIA_SEMANA;
  if (!Number.isInteger(diaSemana) || diaSemana < 0 || diaSemana > 6) {
    throw new ErroValidacao('Dia da semana deve estar entre 0 e 6');
  }

  const horarioInicio = input.horarioInicio ?? atual.HORARIO_INICIO;
  const horarioFim = input.horarioFim ?? atual.HORARIO_FIM;
  validarHorarios(horarioInicio, horarioFim);

  const capacidade = input.capacidade ?? atual.CAPACIDADE;
  if (!Number.isInteger(capacidade) || capacidade < 1 || capacidade > 4) {
    throw new ErroValidacao('Capacidade deve estar entre 1 e 4');
  }

  const ativo = input.ativo !== undefined ? input.ativo : atual.ATIVO === 1;

  await atualizarTurmaRepo(id, {
    nome,
    instrutorId,
    diaSemana,
    horarioInicio,
    horarioFim,
    capacidade,
    ativo,
  });

  const row = await buscarTurmaPorId(id);
  return mapear(row!);
}