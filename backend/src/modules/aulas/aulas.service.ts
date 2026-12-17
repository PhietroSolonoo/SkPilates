import {
  ErroConflito,
  ErroNaoEncontrado,
  ErroPermissao,
  ErroValidacao,
} from '../../lib/errors.js';
import type { PapelUsuario } from '../auth/auth.repo.js';
import { buscarTurmaPorId } from '../turmas/turmas.repo.js';
import { buscarInstrutorPorUsuarioId } from '../instrutores/instrutores.repo.js';
import {
  atualizarStatusAula,
  buscarAulaPorId,
  buscarOcupacaoAula,
  criarAula as criarAulaRepo,
  listarAulas as listarAulasRepo,
  listarAulasDoAluno,
  listarAulasDoInstrutor,
  type AulaRow,
  type FiltrosAula,
  type StatusAula,
} from './aulas.repo.js';
import type { StatusPresenca } from '../presencas/presencas.repo.js';

export interface Solicitante {
  id: string;
  papel: PapelUsuario;
}

export interface AulaPublica {
  id: string;
  turmaId: string;
  turmaNome: string;
  instrutorNome: string;
  data: Date;
  status: StatusAula;
}

export interface AulaDoAlunoPublica extends AulaPublica {
  presencaId: string | null;
  presencaStatus: StatusPresenca | null;
}

export interface CriarAulaInput {
  turmaId: string;
  data: string;
}

export interface OcupacaoPublica {
  aulaId: string;
  capacidade: number;
  ocupadas: number;
  vagasLivres: number;
}

const REGEX_DATA = /^\d{4}-\d{2}-\d{2}$/;
const STATUS_VALIDOS: StatusAula[] = ['agendada', 'realizada', 'cancelada'];

function mapear(row: AulaRow): AulaPublica {
  return {
    id: row.ID,
    turmaId: row.TURMA_ID,
    turmaNome: row.TURMA_NOME,
    instrutorNome: row.INSTRUTOR_NOME,
    data: row.DATA,
    status: row.STATUS,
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

async function instrutorEhDonoDaTurma(
  usuarioInstrutorId: string,
  turmaId: string
): Promise<boolean> {
  const instrutor = await buscarInstrutorPorUsuarioId(usuarioInstrutorId);
  if (!instrutor) return false;
  const turma = await buscarTurmaPorId(turmaId);
  return !!turma && turma.INSTRUTOR_ID === instrutor.ID;
}

export async function listarAulas(
  solicitante: Solicitante,
  filtros: FiltrosAula
): Promise<AulaPublica[]> {
  if (solicitante.papel === 'aluno') {
    throw new ErroPermissao('Alunos devem usar GET /aulas/minhas');
  }
  if (solicitante.papel === 'instrutor') {
    const rows = await listarAulasDoInstrutor(solicitante.id, filtros);
    return rows.map(mapear);
  }
  const rows = await listarAulasRepo(filtros);
  return rows.map(mapear);
}

export async function listarMinhasAulas(
  solicitante: Solicitante
): Promise<AulaDoAlunoPublica[]> {
  if (solicitante.papel !== 'aluno') {
    throw new ErroPermissao('Apenas alunos usam esta listagem');
  }
  const rows = await listarAulasDoAluno(solicitante.id);
  return rows.map((r) => ({
    ...mapear(r),
    presencaId: r.PRESENCA_ID ?? null,
    presencaStatus: r.PRESENCA_STATUS ?? null,
  }));
}

export async function buscarAula(
  solicitante: Solicitante,
  id: string
): Promise<AulaPublica> {
  const row = await buscarAulaPorId(id);
  if (!row) throw new ErroNaoEncontrado('Aula nao encontrada');

  if (solicitante.papel === 'instrutor') {
    const ehDono = await instrutorEhDonoDaTurma(solicitante.id, row.TURMA_ID);
    if (!ehDono) throw new ErroPermissao('Voce nao leciona para esta turma');
  }

  return mapear(row);
}

export async function criarAula(
  solicitante: Solicitante,
  input: CriarAulaInput
): Promise<AulaPublica> {
  if (solicitante.papel !== 'administrador') {
    throw new ErroPermissao('Apenas administradores criam aulas');
  }

  const turmaId = (input.turmaId ?? '').trim();
  if (!turmaId) throw new ErroValidacao('Turma e obrigatoria');

  const turma = await buscarTurmaPorId(turmaId);
  if (!turma) throw new ErroNaoEncontrado('Turma nao encontrada');
  if (turma.ATIVO !== 1) throw new ErroValidacao('Turma inativa');

  const data = (input.data ?? '').trim();
  validarData(data);

  try {
    const id = await criarAulaRepo({ turmaId, data });
    const row = await buscarAulaPorId(id);
    return mapear(row!);
  } catch (erro) {
    const msg = (erro as Error).message ?? '';
    if (msg.includes('ORA-00001')) {
      throw new ErroConflito('Ja existe aula para esta turma nesta data');
    }
    throw erro;
  }
}

export async function atualizarStatusAulaService(
  solicitante: Solicitante,
  id: string,
  status: StatusAula
): Promise<AulaPublica> {
  if (solicitante.papel === 'aluno') {
    throw new ErroPermissao('Alunos nao alteram status de aulas');
  }

  if (!STATUS_VALIDOS.includes(status)) {
    throw new ErroValidacao('Status invalido');
  }

  const row = await buscarAulaPorId(id);
  if (!row) throw new ErroNaoEncontrado('Aula nao encontrada');

  if (solicitante.papel === 'instrutor') {
    const ehDono = await instrutorEhDonoDaTurma(solicitante.id, row.TURMA_ID);
    if (!ehDono) throw new ErroPermissao('Voce nao leciona para esta turma');
  }

  await atualizarStatusAula(id, status);
  const atualizado = await buscarAulaPorId(id);
  return mapear(atualizado!);
}

export async function obterOcupacaoAula(
  _solicitante: Solicitante,
  aulaId: string
): Promise<OcupacaoPublica> {
  const aula = await buscarAulaPorId(aulaId);
  if (!aula) throw new ErroNaoEncontrado('Aula nao encontrada');

  const ocup = await buscarOcupacaoAula(aulaId);
  return {
    aulaId,
    capacidade: ocup?.CAPACIDADE ?? 0,
    ocupadas: ocup?.OCUPADAS ?? 0,
    vagasLivres: ocup?.VAGAS_LIVRES ?? 0,
  };
}