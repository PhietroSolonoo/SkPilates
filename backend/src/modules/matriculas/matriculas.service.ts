import {
  ErroConflito,
  ErroNaoEncontrado,
  ErroPermissao,
  ErroValidacao,
} from '../../lib/errors.js';
import type { PapelUsuario } from '../auth/auth.repo.js';
import { buscarAlunoPorId, buscarAlunoPorUsuarioId } from '../alunos/alunos.repo.js';
import { buscarTurmaPorId } from '../turmas/turmas.repo.js';
import { buscarInstrutorPorUsuarioId } from '../instrutores/instrutores.repo.js';
import {
  buscarMatriculaPorId,
  contarAlunosAtivosNaTurma,
  criarMatricula as criarMatriculaRepo,
  encerrarMatricula as encerrarMatriculaRepo,
  existeMatriculaAtiva,
  listarMatriculas as listarMatriculasRepo,
  listarMatriculasDaTurma,
  listarMatriculasDoAluno,
  type MatriculaRow,
} from './matriculas.repo.js';

export interface Solicitante {
  id: string;
  papel: PapelUsuario;
}

export interface MatriculaPublica {
  id: string;
  alunoId: string;
  alunoNome: string;
  turmaId: string;
  turmaNome: string;
  dataInicio: Date;
  dataFim: Date | null;
  ativo: boolean;
}

export interface CriarMatriculaInput {
  alunoId: string;
  turmaId: string;
  dataInicio: string;
}

const REGEX_DATA = /^\d{4}-\d{2}-\d{2}$/;

function mapear(row: MatriculaRow): MatriculaPublica {
  return {
    id: row.ID,
    alunoId: row.ALUNO_ID,
    alunoNome: row.ALUNO_NOME,
    turmaId: row.TURMA_ID,
    turmaNome: row.TURMA_NOME,
    dataInicio: row.DATA_INICIO,
    dataFim: row.DATA_FIM,
    ativo: row.ATIVO === 1,
  };
}

function validarData(data: string): void {
  if (!REGEX_DATA.test(data)) {
    throw new ErroValidacao('Data deve estar no formato YYYY-MM-DD');
  }
  const d = new Date(`${data}T00:00:00`);
  if (Number.isNaN(d.getTime())) {
    throw new ErroValidacao('Data invalida');
  }
}

async function instrutorLecionaNaTurma(
  usuarioInstrutorId: string,
  turmaId: string
): Promise<boolean> {
  const instrutor = await buscarInstrutorPorUsuarioId(usuarioInstrutorId);
  if (!instrutor) return false;
  const turma = await buscarTurmaPorId(turmaId);
  return !!turma && turma.INSTRUTOR_ID === instrutor.ID;
}

export async function listarMatriculas(
  solicitante: Solicitante,
  filtros: { turmaId?: string } = {}
): Promise<MatriculaPublica[]> {
  if (solicitante.papel === 'administrador') {
    if (filtros.turmaId) {
      const rows = await listarMatriculasDaTurma(filtros.turmaId);
      return rows.map(mapear);
    }
    const rows = await listarMatriculasRepo();
    return rows.map(mapear);
  }

  if (solicitante.papel === 'instrutor') {
    if (!filtros.turmaId) {
      throw new ErroValidacao('Informe turmaId para listar matriculas como instrutor');
    }
    const permitido = await instrutorLecionaNaTurma(solicitante.id, filtros.turmaId);
    if (!permitido) {
      throw new ErroPermissao('Voce nao leciona para esta turma');
    }
    const rows = await listarMatriculasDaTurma(filtros.turmaId);
    return rows.map(mapear);
  }

  const aluno = await buscarAlunoPorUsuarioId(solicitante.id);
  if (!aluno) return [];
  const rows = await listarMatriculasDoAluno(aluno.ID);
  return rows.map(mapear);
}

export async function buscarMatricula(
  solicitante: Solicitante,
  id: string
): Promise<MatriculaPublica> {
  const row = await buscarMatriculaPorId(id);
  if (!row) throw new ErroNaoEncontrado('Matricula nao encontrada');

  if (solicitante.papel === 'administrador') {
    return mapear(row);
  }

  if (solicitante.papel === 'instrutor') {
    const permitido = await instrutorLecionaNaTurma(solicitante.id, row.TURMA_ID);
    if (!permitido) {
      throw new ErroPermissao('Voce nao leciona para esta turma');
    }
    return mapear(row);
  }

  const aluno = await buscarAlunoPorUsuarioId(solicitante.id);
  if (!aluno || aluno.ID !== row.ALUNO_ID) {
    throw new ErroPermissao('Voce nao pode acessar matricula de outro aluno');
  }
  return mapear(row);
}

export async function criarMatricula(
  solicitante: Solicitante,
  input: CriarMatriculaInput
): Promise<MatriculaPublica> {
  if (solicitante.papel !== 'administrador') {
    throw new ErroPermissao('Apenas administradores criam matriculas');
  }

  const alunoId = (input.alunoId ?? '').trim();
  const turmaId = (input.turmaId ?? '').trim();
  const dataInicio = (input.dataInicio ?? '').trim();

  if (!alunoId) throw new ErroValidacao('Aluno e obrigatorio');
  if (!turmaId) throw new ErroValidacao('Turma e obrigatoria');
  validarData(dataInicio);

  const aluno = await buscarAlunoPorId(alunoId);
  if (!aluno) throw new ErroNaoEncontrado('Aluno nao encontrado');

  const turma = await buscarTurmaPorId(turmaId);
  if (!turma) throw new ErroNaoEncontrado('Turma nao encontrada');
  if (turma.ATIVO !== 1) throw new ErroValidacao('Turma inativa');

  const jaAtiva = await existeMatriculaAtiva(alunoId, turmaId);
  if (jaAtiva) {
    throw new ErroConflito('Aluno ja possui matricula ativa nesta turma');
  }

  const ocupadas = await contarAlunosAtivosNaTurma(turmaId);
  if (ocupadas >= turma.CAPACIDADE) {
    throw new ErroConflito('Turma ja esta com a capacidade maxima de alunos');
  }

  const id = await criarMatriculaRepo({ alunoId, turmaId, dataInicio });
  const row = await buscarMatriculaPorId(id);
  return mapear(row!);
}

export async function encerrarMatricula(
  solicitante: Solicitante,
  id: string,
  dataFim: string
): Promise<MatriculaPublica> {
  if (solicitante.papel !== 'administrador') {
    throw new ErroPermissao('Apenas administradores encerram matriculas');
  }

  validarData(dataFim);

  const row = await buscarMatriculaPorId(id);
  if (!row) throw new ErroNaoEncontrado('Matricula nao encontrada');

  if (row.ATIVO !== 1) {
    return mapear(row);
  }

  const afetadas = await encerrarMatriculaRepo(id, dataFim);
  if (afetadas === 0) {
    throw new ErroConflito('Nao foi possivel encerrar a matricula');
  }

  const atualizado = await buscarMatriculaPorId(id);
  return mapear(atualizado!);
}