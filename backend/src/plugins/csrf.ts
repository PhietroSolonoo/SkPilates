import fp from 'fastify-plugin';
import { timingSafeEqual } from 'node:crypto';
import type { FastifyReply } from 'fastify';
import { env } from '../config/env.js';
import { ErroAplicacao } from '../lib/errors.js';
import { gerarTokenSeguro } from '../lib/session.js';

export const CSRF_COOKIE_NAME = 'sk_csrf';
export const CSRF_HEADER_NAME = 'x-csrf-token';

const METODOS_MUTANTES = ['POST', 'PUT', 'PATCH', 'DELETE'];

function compararTokensSeguro(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Emite (ou renova) o cookie CSRF no reply. Deve ser chamado após login bem-sucedido
 * para o frontend já sair com o token disponível para as próximas mutações.
 */
export function emitirCookieCsrf(reply: FastifyReply): string {
  const token = gerarTokenSeguro();
  reply.setCookie(CSRF_COOKIE_NAME, token, {
    httpOnly: false,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAMESITE,
    path: '/',
  });
  return token;
}

export default fp(async (app) => {
  app.addHook('onRequest', async (request) => {
    if (!METODOS_MUTANTES.includes(request.method)) return;

    // Sem cookie de sessao, nao ha sessao a proteger (login, cadastro publico etc.).
    const temSessao = Boolean(request.cookies[env.SESSION_COOKIE_NAME]);
    if (!temSessao) return;

    const csrfCookie = request.cookies[CSRF_COOKIE_NAME];
    const headerBruto = request.headers[CSRF_HEADER_NAME];
    const csrfHeader = Array.isArray(headerBruto) ? headerBruto[0] : headerBruto;

    if (
      !csrfCookie ||
      !csrfHeader ||
      !compararTokensSeguro(csrfCookie, csrfHeader)
    ) {
      throw new ErroAplicacao(
        403,
        'csrf_invalido',
        'Token CSRF ausente ou invalido'
      );
    }
  });
});