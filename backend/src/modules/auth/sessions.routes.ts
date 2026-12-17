import type { FastifyInstance } from 'fastify';
import { ErroNaoEncontrado, ErroPermissao } from '../../lib/errors.js';
import {
  buscarSessaoPorId,
  listarSessoesDoUsuario,
  listarTodasSessoes,
  revogarSessaoPorId,
  type SessaoRow,
} from './auth.repo.js';

interface SessaoPublica {
  id: string;
  dispositivo: string | null;
  ip: string | null;
  criadaEm: Date;
  expiraEm: Date;
  revogadaEm: Date | null;
  ativa: boolean;
  atual: boolean;
}

function mapearSessao(sessao: SessaoRow, sessaoAtualId: string): SessaoPublica {
  const agora = Date.now();
  const expirada = new Date(sessao.EXPIRA_EM).getTime() <= agora;
  const revogada = sessao.REVOGADO_EM !== null;
  const ativa = !revogada && !expirada;

  return {
    id: sessao.ID,
    dispositivo: sessao.USER_AGENT,
    ip: sessao.IP,
    criadaEm: sessao.CRIADO_EM,
    expiraEm: sessao.EXPIRA_EM,
    revogadaEm: sessao.REVOGADO_EM,
    ativa,
    atual: sessao.ID === sessaoAtualId,
  };
}

export async function sessionsRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/',
    { preHandler: [app.autenticar] },
    async (request) => {
      const usuario = request.usuario!;
      const sessaoAtualId = request.sessaoId!;

      const sessoes =
        usuario.papel === 'administrador'
          ? await listarTodasSessoes()
          : await listarSessoesDoUsuario(usuario.id);

      return {
        sessoes: sessoes.map((s) => mapearSessao(s, sessaoAtualId)),
      };
    }
  );

  app.delete(
    '/:id',
    { preHandler: [app.autenticar] },
    async (request, reply) => {
      const usuario = request.usuario!;
      const { id } = request.params as { id: string };

      const sessao = await buscarSessaoPorId(id);
      if (!sessao) {
        throw new ErroNaoEncontrado('Sessao nao encontrada');
      }

      if (usuario.papel !== 'administrador' && sessao.USUARIO_ID !== usuario.id) {
        throw new ErroPermissao('Voce nao pode encerrar sessoes de outro usuario');
      }

      if (sessao.REVOGADO_EM !== null) {
        return reply.status(204).send();
      }

      await revogarSessaoPorId(id);
      return reply.status(204).send();
    }
  );
}