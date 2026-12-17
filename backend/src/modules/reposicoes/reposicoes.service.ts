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
  buscarAlunoPorUsuarioId,
  instrutorTemAluno,
} from '../alunos/alunos.repo.js';
import {
  buscarReposicaoPorIdParaAtualizar,
  cancelarReposicaoNaTransacao,
  expirarReposicoesVencidas,
  listarDisponiveisDoAluno,
  listarReposicoesDoAluno,
  listarTodasReposicoes,
  type MotivoReposicao,
  type ReposicaoRow,
  type StatusReposicao,
} from './reposicoes.repo.js';

export interface Solicitante {
  id: string;
  papel: PapelUsuario;
}

export interface ReposicaoPublica {
  id: string;
  alunoId: string;
  aulaOrigemId: string;
  motivo: MotivoReposicao;
  status: StatusReposicao;
  aulaReposicaoId: string | null;
  validaAte: Date;
}

export interface ListarReposicoesFiltros {
  alunoId?: string;
  apenasDisponiveis?: boolean;
}

function mapear(row: ReposicaoRow): ReposicaoPublica {
  return {
    id: row.ID,
    alunoId: row.ALUNO_ID,
    aulaOrigemId: row.AULA_ORIGEM_ID,
    motivo: row.MOTIVO,
    status: row.STATUS,
    aulaReposicaoId: row.AULA_REPOSICAO_ID,
    validaAte: row.VALIDA_ATE,
  };
}

export async function listarReposicoes(
  solicitante: Solicitante,
  filtros: ListarReposicoesFiltros = {}
): Promise<ReposicaoPublica[]> {
  if (solicitante.papel === 'aluno') {
    const aluno = await buscarAlunoPorUsuarioId(solicitante.id);
    if (!aluno) return [];
    const rows = filtros.apenasDisponiveis
      ? await listarDisponiveisDoAluno(aluno.ID)
      : await listarReposicoesDoAluno(aluno.ID);
    return rows.map(mapear);
  }

  if (solicitante.papel === 'instrutor') {
    if (!filtros.alunoId) {
      throw new ErroValidacao('Informe alunoId para listar reposicoes');
    }
    const pertence = await instrutorTemAluno(solicitante.id, filtros.alunoId);
    if (!pertence) {
      throw new ErroPermissao('Voce nao leciona para este aluno');
    }
    const rows = filtros.apenasDisponiveis
      ? await listarDisponiveisDoAluno(filtros.alunoId)
      : await listarReposicoesDoAluno(filtros.alunoId);
    return rows.map(mapear);
  }

  if (solicitante.papel === 'administrador') {
    if (filtros.alunoId) {
      const rows = filtros.apenasDisponiveis
        ? await listarDisponiveisDoAluno(filtros.alunoId)
        : await listarReposicoesDoAluno(filtros.alunoId);
      return rows.map(mapear);
    }
    const rows = await listarTodasReposicoes();
    return rows.map(mapear);
  }

  throw new ErroPermissao('Acesso negado');
}

export async function cancelarReposicao(
  solicitante: Solicitante,
  reposicaoId: string
): Promise<ReposicaoPublica> {
  if (!reposicaoId) throw new ErroValidacao('Reposicao e obrigatoria');

  let resultado: ReposicaoRow | null = null;

  await transacao(async (conn) => {
    const reposicao = await buscarReposicaoPorIdParaAtualizar(conn, reposicaoId);
    if (!reposicao) {
      throw new ErroNaoEncontrado('Reposicao nao encontrada');
    }

    if (solicitante.papel === 'aluno') {
      const aluno = await buscarAlunoPorUsuarioId(solicitante.id);
      if (!aluno || aluno.ID !== reposicao.ALUNO_ID) {
        throw new ErroPermissao('Reposicao pertence a outro aluno');
      }
    } else if (solicitante.papel === 'instrutor') {
      const pertence = await instrutorTemAluno(solicitante.id, reposicao.ALUNO_ID);
      if (!pertence) {
        throw new ErroPermissao('Voce nao leciona para este aluno');
      }
    }

    if (reposicao.STATUS !== 'disponivel' && reposicao.STATUS !== 'agendada') {
      throw new ErroConflito('Somente reposicoes disponiveis ou agendadas podem ser canceladas');
    }

    await cancelarReposicaoNaTransacao(conn, reposicao.ID);
    resultado = { ...reposicao, STATUS: 'cancelada' };

    await registrarAuditoria(
      {
        usuarioId: solicitante.id,
        acao: 'cancelar_reposicao',
        entidade: 'reposicoes',
        entidadeId: reposicao.ID,
      },
      conn
    );
  });

  if (!resultado) {
    throw new ErroNaoEncontrado('Nao foi possivel cancelar a reposicao');
  }
  return mapear(resultado);
}

export async function expirarVencidas(
  solicitante: Solicitante
): Promise<{ expiradas: number }> {
  if (solicitante.papel !== 'administrador') {
    throw new ErroPermissao('Apenas administradores executam a expiracao');
  }

  const expiradas = await expirarReposicoesVencidas();

  await registrarAuditoria({
    usuarioId: solicitante.id,
    acao: 'expirar_reposicoes',
    entidade: 'reposicoes',
    entidadeId: null,
    dadosNovos: { expiradas },
  });

  return { expiradas };
}