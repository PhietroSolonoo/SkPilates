import fp from 'fastify-plugin';
import { env } from '../config/env.js';
import { ErroAutenticacao, ErroPermissao } from '../lib/errors.js';
import { obterUsuarioPorToken } from '../modules/auth/auth.service.js';
import type { PapelUsuario } from '../modules/auth/auth.repo.js';

export default fp(async (app) => {
  app.decorateRequest('usuario', null);
  app.decorateRequest('sessaoId', null);

  app.decorate('autenticar', async (request, _reply) => {
    const token = request.cookies[env.SESSION_COOKIE_NAME];
    if (!token) {
      throw new ErroAutenticacao('Sessao ausente');
    }

    const resultado = await obterUsuarioPorToken(token);
    if (!resultado) {
      throw new ErroAutenticacao('Sessao invalida ou expirada');
    }

    request.usuario = {
      id: resultado.usuario.ID,
      email: resultado.usuario.EMAIL,
      papel: resultado.usuario.PAPEL,
    };
    request.sessaoId = resultado.sessaoId;
  });

  app.decorate('exigirPapel', (...papeis: PapelUsuario[]) => {
    return async (request, _reply) => {
      if (!request.usuario) {
        throw new ErroAutenticacao('Nao autenticado');
      }
      if (!papeis.includes(request.usuario.papel)) {
        throw new ErroPermissao('Acesso negado para o papel atual');
      }
    };
  });
});