import { registrarAuditoria } from '../../lib/auditoria.js';
import {
  ErroConflito,
  ErroNaoEncontrado,
  ErroPermissao,
  ErroValidacao,
} from '../../lib/errors.js';
import type { PapelUsuario } from '../auth/auth.repo.js';
import { buscarAlunoPorId, buscarAlunoPorUsuarioId } from '../alunos/alunos.repo.js';
import { instrutorTemAluno } from '../alunos/alunos.repo.js';
import {
  atualizarStatusPagamento,
  buscarPagamentoPorId,
  contarPendentesDoAluno,
  criarPagamento as criarPagamentoRepo,
  existePagamentoNaCompetencia,
  listarPagamentos as listarPagamentosRepo,
  listarPagamentosDoAluno,
  marcarAtrasadosVencidos,
  type PagamentoRow,
  type StatusPagamento,
} from './pagamentos.repo.js';

export interface Solicitante {
  id: string;
  papel: PapelUsuario;
}

export interface PagamentoPublico {
  id: string;
  alunoId: string;
  alunoNome: string;
  competencia: string;
  valorCentavos: number;
  vencimento: Date;
  status: StatusPagamento;
  pagoEm: Date | null;
}

export interface CriarPagamentoInput {
  alunoId: string;
  competencia: string;
  valorCentavos: number;
  vencimento: string;
}

export interface ListarPagamentosFiltros {
  alunoId?: string;
}

const REGEX_COMPETENCIA = /^\d{4}-(0[1-9]|1[0-2])$/;
const REGEX_DATA = /^\d{4}-\d{2}-\d{2}$/;
const STATUS_VALIDOS: StatusPagamento[] = [
  'pendente',
  'pago',
  'atrasado',
  'cancelado',
];

function mapear(row: PagamentoRow): PagamentoPublico {
  return {
    id: row.ID,
    alunoId: row.ALUNO_ID,
    alunoNome: row.ALUNO_NOME,
    competencia: row.COMPETENCIA,
    valorCentavos: row.VALOR_CENTAVOS,
    vencimento: row.VENCIMENTO,
    status: row.STATUS,
    pagoEm: row.PAGO_EM,
  };
}

function validarCompetencia(competencia: string): void {
  if (!REGEX_COMPETENCIA.test(competencia)) {
    throw new ErroValidacao('Competencia deve estar no formato YYYY-MM');
  }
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

export async function listarPagamentos(
  solicitante: Solicitante,
  filtros: ListarPagamentosFiltros = {}
): Promise<PagamentoPublico[]> {
  if (solicitante.papel === 'administrador') {
    if (filtros.alunoId) {
      const rows = await listarPagamentosDoAluno(filtros.alunoId);
      return rows.map(mapear);
    }
    const rows = await listarPagamentosRepo();
    return rows.map(mapear);
  }

  if (solicitante.papel === 'instrutor') {
    if (!filtros.alunoId) {
      throw new ErroValidacao('Informe alunoId para listar pagamentos');
    }
    const pertence = await instrutorTemAluno(solicitante.id, filtros.alunoId);
    if (!pertence) {
      throw new ErroPermissao('Voce nao leciona para este aluno');
    }
    const rows = await listarPagamentosDoAluno(filtros.alunoId);
    return rows.map(mapear);
  }

  const aluno = await buscarAlunoPorUsuarioId(solicitante.id);
  if (!aluno) return [];
  const rows = await listarPagamentosDoAluno(aluno.ID);
  return rows.map(mapear);
}

export async function buscarPagamento(
  solicitante: Solicitante,
  id: string
): Promise<PagamentoPublico> {
  const row = await buscarPagamentoPorId(id);
  if (!row) throw new ErroNaoEncontrado('Pagamento nao encontrado');

  if (solicitante.papel === 'administrador') {
    return mapear(row);
  }

  if (solicitante.papel === 'instrutor') {
    const pertence = await instrutorTemAluno(solicitante.id, row.ALUNO_ID);
    if (!pertence) {
      throw new ErroPermissao('Voce nao leciona para este aluno');
    }
    return mapear(row);
  }

  const aluno = await buscarAlunoPorUsuarioId(solicitante.id);
  if (!aluno || aluno.ID !== row.ALUNO_ID) {
    throw new ErroPermissao('Voce nao pode acessar pagamento de outro aluno');
  }
  return mapear(row);
}

export async function criarPagamento(
  solicitante: Solicitante,
  input: CriarPagamentoInput
): Promise<PagamentoPublico> {
  if (solicitante.papel !== 'administrador') {
    throw new ErroPermissao('Apenas administradores criam pagamentos');
  }

  const alunoId = (input.alunoId ?? '').trim();
  if (!alunoId) throw new ErroValidacao('Aluno e obrigatorio');

  const competencia = (input.competencia ?? '').trim();
  validarCompetencia(competencia);

  if (!Number.isInteger(input.valorCentavos) || input.valorCentavos < 0) {
    throw new ErroValidacao('Valor deve ser um inteiro em centavos nao negativo');
  }

  const vencimento = (input.vencimento ?? '').trim();
  validarData(vencimento);

  const aluno = await buscarAlunoPorId(alunoId);
  if (!aluno) throw new ErroNaoEncontrado('Aluno nao encontrado');

  const jaExiste = await existePagamentoNaCompetencia(alunoId, competencia);
  if (jaExiste) {
    throw new ErroConflito('Ja existe pagamento para este aluno nesta competencia');
  }

  const id = await criarPagamentoRepo({
    alunoId,
    competencia,
    valorCentavos: input.valorCentavos,
    vencimento,
  });

  const row = await buscarPagamentoPorId(id);
  await registrarAuditoria({
    usuarioId: solicitante.id,
    acao: 'criar_pagamento',
    entidade: 'pagamentos',
    entidadeId: id,
  });
  return mapear(row!);
}

export async function atualizarStatusPagamentoService(
  solicitante: Solicitante,
  id: string,
  status: StatusPagamento
): Promise<PagamentoPublico> {
  if (solicitante.papel !== 'administrador') {
    throw new ErroPermissao('Apenas administradores alteram status de pagamento');
  }

  if (!STATUS_VALIDOS.includes(status)) {
    throw new ErroValidacao('Status invalido');
  }

  const row = await buscarPagamentoPorId(id);
  if (!row) throw new ErroNaoEncontrado('Pagamento nao encontrado');

  await atualizarStatusPagamento(id, status);

  await registrarAuditoria({
    usuarioId: solicitante.id,
    acao: 'atualizar_status_pagamento',
    entidade: 'pagamentos',
    entidadeId: id,
    dadosAnteriores: { status: row.STATUS },
    dadosNovos: { status },
  });

  const atualizado = await buscarPagamentoPorId(id);
  return mapear(atualizado!);
}

export async function marcarAtrasados(
  solicitante: Solicitante
): Promise<{ atualizados: number }> {
  if (solicitante.papel !== 'administrador') {
    throw new ErroPermissao('Apenas administradores executam a atualizacao');
  }

  const atualizados = await marcarAtrasadosVencidos();

  await registrarAuditoria({
    usuarioId: solicitante.id,
    acao: 'marcar_pagamentos_atrasados',
    entidade: 'pagamentos',
    entidadeId: null,
    dadosNovos: { atualizados },
  });

  return { atualizados };
}

export async function obterPendenciasDoAluno(
  solicitante: Solicitante,
  alunoId: string
): Promise<{ pagamentosEmAberto: number }> {
  const row = await buscarAlunoPorId(alunoId);
  if (!row) throw new ErroNaoEncontrado('Aluno nao encontrado');

  if (solicitante.papel === 'instrutor') {
    const pertence = await instrutorTemAluno(solicitante.id, alunoId);
    if (!pertence) {
      throw new ErroPermissao('Voce nao leciona para este aluno');
    }
  } else if (solicitante.papel === 'aluno') {
    const aluno = await buscarAlunoPorUsuarioId(solicitante.id);
    if (!aluno || aluno.ID !== alunoId) {
      throw new ErroPermissao('Voce nao pode acessar pendencias de outro aluno');
    }
  }

  const pagamentosEmAberto = await contarPendentesDoAluno(alunoId);
  return { pagamentosEmAberto };
}