import { transacao } from '../../db/query.js';
import { registrarAuditoria } from '../../lib/auditoria.js';
import {
  ErroConflito,
  ErroNaoEncontrado,
  ErroPermissao,
  ErroValidacao,
} from '../../lib/errors.js';
import type { PapelUsuario } from '../auth/auth.repo.js';
import {
  buscarAlunoPorId,
  buscarAlunoPorUsuarioId,
} from '../alunos/alunos.repo.js';
import { buscarAulaPorId } from '../aulas/aulas.repo.js';
import { buscarInstrutorPorUsuarioId } from '../instrutores/instrutores.repo.js';
import { buscarTurmaPorId } from '../turmas/turmas.repo.js';
import { existeMatriculaAtiva } from '../matriculas/matriculas.repo.js';
import {
  buscarPresencaPorId,
  listarPresencasPorAluno,
  listarPresencasPorAula,
  reservarVagaNaAula,
  type PresencaRow,
  type StatusPresenca,
} from './presencas.repo.js';
import {
  buscarReposicaoPorIdParaAtualizar,
  criarReposicao,
  existeReposicaoParaOrigem,
  marcarReposicaoUsadaNaTransacao,
} from '../reposicoes/reposicoes.repo.js';

export interface Solicitante {
  id: string;
  papel: PapelUsuario;
}

export interface PresencaPublica {
  id: string;
  aulaId: string;
  aulaData: Date;
  alunoId: string;
  alunoNome: string;
  status: StatusPresenca;
  confirmadoEm: Date | null;
  registradoPor: string | null;
}

export interface ListarPresencasFiltros {
  aulaId?: string;
  alunoId?: string;
}

export interface RegistrarPresencaInput {
  aulaId: string;
  alunoId: string;
  status: StatusPresenca;
}

export interface ConfirmarPresencaInput {
  aulaId: string;
}

export interface AvisarFaltaInput {
  aulaId: string;
}

export interface AgendarReposicaoInput {
  reposicaoId: string;
  aulaId: string;
}

const VALIDADE_REPOSICAO_DIAS = 30;
const STATUS_REGISTRAVEIS: StatusPresenca[] = [
  'presente',
  'falta_avisada',
  'falta_nao_avisada',
];

function mapear(row: PresencaRow): PresencaPublica {
  return {
    id: row.ID,
    aulaId: row.AULA_ID,
    aulaData: row.AULA_DATA,
    alunoId: row.ALUNO_ID,
    alunoNome: row.ALUNO_NOME,
    status: row.STATUS,
    confirmadoEm: row.CONFIRMADO_EM,
    registradoPor: row.REGISTRADO_POR,
  };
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

function hojeSemHora(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function adicionarDias(data: Date, dias: number): Date {
  const d = new Date(data);
  d.setDate(d.getDate() + dias);
  return d;
}

function tratarErroCapacidade(erro: unknown): never {
  const codigo = (erro as { codigo?: string }).codigo;
  if (codigo === 'CAPACIDADE_EXCEDIDA') {
    throw new ErroConflito('Turma lotada. Nao ha vagas disponiveis.');
  }
  throw erro;
}

export async function listarPresencas(
  solicitante: Solicitante,
  filtros: ListarPresencasFiltros = {}
): Promise<PresencaPublica[]> {
  if (solicitante.papel === 'aluno') {
    const aluno = await buscarAlunoPorUsuarioId(solicitante.id);
    if (!aluno) return [];
    const rows = await listarPresencasPorAluno(aluno.ID);
    return rows.map(mapear);
  }

  if (solicitante.papel === 'instrutor') {
    if (!filtros.aulaId) {
      throw new ErroValidacao('Informe aulaId para listar presencas');
    }
    const aula = await buscarAulaPorId(filtros.aulaId);
    if (!aula) throw new ErroNaoEncontrado('Aula nao encontrada');
    const permitido = await instrutorLecionaNaTurma(
      solicitante.id,
      aula.TURMA_ID
    );
    if (!permitido) {
      throw new ErroPermissao('Voce nao leciona para esta turma');
    }
    const rows = await listarPresencasPorAula(aula.ID);
    return rows.map(mapear);
  }

  if (filtros.aulaId) {
    const rows = await listarPresencasPorAula(filtros.aulaId);
    return rows.map(mapear);
  }
  if (filtros.alunoId) {
    const rows = await listarPresencasPorAluno(filtros.alunoId);
    return rows.map(mapear);
  }
  throw new ErroValidacao('Informe aulaId ou alunoId para listar presencas');
}

export async function registrarPresenca(
  solicitante: Solicitante,
  input: RegistrarPresencaInput
): Promise<PresencaPublica> {
  if (solicitante.papel === 'aluno') {
    throw new ErroPermissao('Alunos nao registram presencas diretamente');
  }

  const aulaId = (input.aulaId ?? '').trim();
  const alunoId = (input.alunoId ?? '').trim();
  if (!aulaId) throw new ErroValidacao('Aula e obrigatoria');
  if (!alunoId) throw new ErroValidacao('Aluno e obrigatorio');
  if (!STATUS_REGISTRAVEIS.includes(input.status)) {
    throw new ErroValidacao('Status invalido para registro de presenca');
  }

  const aula = await buscarAulaPorId(aulaId);
  if (!aula) throw new ErroNaoEncontrado('Aula nao encontrada');

  if (solicitante.papel === 'instrutor') {
    const permitido = await instrutorLecionaNaTurma(
      solicitante.id,
      aula.TURMA_ID
    );
    if (!permitido) {
      throw new ErroPermissao('Voce nao leciona para esta turma');
    }
  }

  const aluno = await buscarAlunoPorId(alunoId);
  if (!aluno) throw new ErroNaoEncontrado('Aluno nao encontrado');

  let presencaId: string | null = null;
  try {
    presencaId = await transacao(async (conn) => {
      const resultado = await reservarVagaNaAula(conn, {
        aulaId,
        alunoId,
        status: input.status,
        registradoPor: solicitante.id,
      });
      return resultado.presencaId;
    });
  } catch (erro) {
    tratarErroCapacidade(erro);
  }

  if (!presencaId) {
    throw new ErroNaoEncontrado('Nao foi possivel registrar a presenca');
  }

  const row = await buscarPresencaPorId(presencaId);
  await registrarAuditoria({
    usuarioId: solicitante.id,
    acao: 'registrar_presenca',
    entidade: 'presencas',
    entidadeId: presencaId,
  });
  return mapear(row!);
}

export async function confirmarPresenca(
  solicitante: Solicitante,
  input: ConfirmarPresencaInput
): Promise<PresencaPublica> {
  if (solicitante.papel !== 'aluno') {
    throw new ErroPermissao('Apenas o proprio aluno confirma a presenca');
  }

  const aulaId = (input.aulaId ?? '').trim();
  if (!aulaId) throw new ErroValidacao('Aula e obrigatoria');

  const aluno = await buscarAlunoPorUsuarioId(solicitante.id);
  if (!aluno) throw new ErroNaoEncontrado('Cadastro de aluno nao encontrado');

  const aula = await buscarAulaPorId(aulaId);
  if (!aula) throw new ErroNaoEncontrado('Aula nao encontrada');
  if (aula.STATUS !== 'agendada') {
    throw new ErroValidacao('Aula nao esta disponivel para confirmacao');
  }

  const matriculado = await existeMatriculaAtiva(aluno.ID, aula.TURMA_ID);
  if (!matriculado) {
    throw new ErroPermissao('Aluno nao matriculado nesta turma');
  }

  let presencaId: string | null = null;
  try {
    presencaId = await transacao(async (conn) => {
      const resultado = await reservarVagaNaAula(conn, {
        aulaId,
        alunoId: aluno.ID,
        status: 'confirmada',
        registradoPor: null,
      });
      return resultado.presencaId;
    });
  } catch (erro) {
    tratarErroCapacidade(erro);
  }

  if (!presencaId) {
    throw new ErroNaoEncontrado('Nao foi possivel confirmar a presenca');
  }

  const row = await buscarPresencaPorId(presencaId);
  await registrarAuditoria({
    usuarioId: solicitante.id,
    acao: 'confirmar_presenca',
    entidade: 'presencas',
    entidadeId: presencaId,
  });
  return mapear(row!);
}

export async function avisarFalta(
  solicitante: Solicitante,
  input: AvisarFaltaInput
): Promise<PresencaPublica> {
  if (solicitante.papel !== 'aluno') {
    throw new ErroPermissao('Apenas o proprio aluno avisa falta');
  }

  const aulaId = (input.aulaId ?? '').trim();
  if (!aulaId) throw new ErroValidacao('Aula e obrigatoria');

  const aluno = await buscarAlunoPorUsuarioId(solicitante.id);
  if (!aluno) throw new ErroNaoEncontrado('Cadastro de aluno nao encontrado');

  const aula = await buscarAulaPorId(aulaId);
  if (!aula) throw new ErroNaoEncontrado('Aula nao encontrada');
  if (aula.STATUS !== 'agendada') {
    throw new ErroValidacao('Aula nao esta disponivel para avisar falta');
  }

  const matriculado = await existeMatriculaAtiva(aluno.ID, aula.TURMA_ID);
  if (!matriculado) {
    throw new ErroPermissao('Aluno nao matriculado nesta turma');
  }

  const presencaId = await transacao(async (conn) => {
    const resultado = await reservarVagaNaAula(conn, {
      aulaId,
      alunoId: aluno.ID,
      status: 'falta_avisada',
      registradoPor: null,
    });

    const jaExisteCredito = await existeReposicaoParaOrigem(
      conn,
      aluno.ID,
      aula.ID
    );
    if (!jaExisteCredito) {
      const validaAte = adicionarDias(hojeSemHora(), VALIDADE_REPOSICAO_DIAS);
      await criarReposicao(
        {
          alunoId: aluno.ID,
          aulaOrigemId: aula.ID,
          motivo: 'falta_avisada',
          validaAte,
        },
        conn
      );
    }

    return resultado.presencaId;
  });

  const row = await buscarPresencaPorId(presencaId);
  await registrarAuditoria({
    usuarioId: solicitante.id,
    acao: 'avisar_falta',
    entidade: 'presencas',
    entidadeId: presencaId,
  });
  return mapear(row!);
}

export async function agendarReposicao(
  solicitante: Solicitante,
  input: AgendarReposicaoInput
): Promise<PresencaPublica> {
  if (solicitante.papel !== 'aluno') {
    throw new ErroPermissao('Apenas o proprio aluno agenda reposicao');
  }

  const reposicaoId = (input.reposicaoId ?? '').trim();
  const aulaId = (input.aulaId ?? '').trim();
  if (!reposicaoId) throw new ErroValidacao('Reposicao e obrigatoria');
  if (!aulaId) throw new ErroValidacao('Aula e obrigatoria');

  const aluno = await buscarAlunoPorUsuarioId(solicitante.id);
  if (!aluno) throw new ErroNaoEncontrado('Cadastro de aluno nao encontrado');

  const aula = await buscarAulaPorId(aulaId);
  if (!aula) throw new ErroNaoEncontrado('Aula nao encontrada');
  if (aula.STATUS !== 'agendada') {
    throw new ErroValidacao('Aula destino nao esta agendada');
  }

  let presencaId: string | null = null;
  try {
    presencaId = await transacao(async (conn) => {
      const reposicao = await buscarReposicaoPorIdParaAtualizar(
        conn,
        reposicaoId
      );
      if (!reposicao) {
        throw new ErroNaoEncontrado('Reposicao nao encontrada');
      }
      if (reposicao.ALUNO_ID !== aluno.ID) {
        throw new ErroPermissao('Reposicao pertence a outro aluno');
      }
      if (reposicao.STATUS !== 'disponivel') {
        throw new ErroConflito('Reposicao nao esta disponivel para uso');
      }
      if (aula.ID === reposicao.AULA_ORIGEM_ID) {
        throw new ErroValidacao(
          'Nao e possivel usar reposicao na mesma aula de origem'
        );
      }

      const resultado = await reservarVagaNaAula(conn, {
        aulaId,
        alunoId: aluno.ID,
        status: 'reposicao',
        registradoPor: null,
      });

      await marcarReposicaoUsadaNaTransacao(conn, reposicao.ID, aulaId);

      return resultado.presencaId;
    });
  } catch (erro) {
    tratarErroCapacidade(erro);
  }

  if (!presencaId) {
    throw new ErroNaoEncontrado('Nao foi possivel agendar a reposicao');
  }

  const row = await buscarPresencaPorId(presencaId);
  await registrarAuditoria({
    usuarioId: solicitante.id,
    acao: 'agendar_reposicao',
    entidade: 'presencas',
    entidadeId: presencaId,
  });
  return mapear(row!);
}