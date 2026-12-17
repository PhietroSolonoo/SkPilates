import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { ErroValidacao } from '../../lib/errors.js';
import { emitirCookieCsrf, CSRF_COOKIE_NAME } from '../../plugins/csrf.js';
import * as authService from './auth.service.js';

const loginSchema = z.object({
  email: z.string().email(),
  senha: z.string().min(1),
});

const mfaSchema = z.object({
  desafioMfa: z.string().min(1),
  codigo: z.string().min(6).max(6),
});

const recuperarSchema = z.object({
  email: z.string().email(),
});

const redefinirSchema = z.object({
  token: z.string().min(1),
  novaSenha: z.string().min(8),
});

function validarCorpo<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ErroValidacao('Dados invalidos', parsed.error.flatten().fieldErrors);
  }
  return parsed.data;
}

function definirCookieSessao(
  reply: FastifyReply,
  token: string,
  expiraEm: Date
): void {
  const maxAgeSegundos = Math.max(
    0,
    Math.floor((expiraEm.getTime() - Date.now()) / 1000)
  );

  reply.setCookie(env.SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAMESITE,
    path: '/',
    maxAge: maxAgeSegundos,
  });
}

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/login', async (request, reply) => {
    const { email, senha } = validarCorpo(loginSchema, request.body);
    const ip = request.ip;
    const userAgent = request.headers['user-agent'] ?? null;

    const resultado = await authService.login(email, senha, ip, userAgent);

    if (resultado.requerMfa) {
      return reply.status(200).send({
        requerMfa: true,
        desafioMfa: resultado.desafioMfa,
      });
    }

    definirCookieSessao(reply, resultado.token!, resultado.expiraEm!);
    emitirCookieCsrf(reply);
    return reply.status(200).send({
      requerMfa: false,
      usuario: resultado.usuario,
    });
  });

  app.post('/mfa', async (request, reply) => {
    const { desafioMfa, codigo } = validarCorpo(mfaSchema, request.body);
    const ip = request.ip;
    const userAgent = request.headers['user-agent'] ?? null;

    const resultado = await authService.validarMfa(
      desafioMfa,
      codigo,
      ip,
      userAgent
    );

    definirCookieSessao(reply, resultado.token, resultado.expiraEm);
    emitirCookieCsrf(reply);
    return reply.status(200).send({ usuario: resultado.usuario });
  });

  app.post(
    '/logout',
    { preHandler: [app.autenticar] },
    async (request, reply) => {
      const sessaoId = request.sessaoId!;
      const usuarioId = request.usuario!.id;
      const ip = request.ip;
      const userAgent = request.headers['user-agent'] ?? null;

      await authService.logout(sessaoId, usuarioId, ip, userAgent);

      reply.clearCookie(env.SESSION_COOKIE_NAME, { path: '/' });
      reply.clearCookie(CSRF_COOKIE_NAME, { path: '/' });
      return reply.status(204).send();
    }
  );

  app.post('/recuperar', async (request, reply) => {
    const { email } = validarCorpo(recuperarSchema, request.body);
    const ip = request.ip;
    const userAgent = request.headers['user-agent'] ?? null;

    await authService.solicitarRecuperacaoSenha(email, ip, userAgent);

    return reply.status(200).send({
      mensagem: 'Se o e-mail existir, enviaremos as instrucoes de recuperacao.',
    });
  });

  app.post('/redefinir', async (request, reply) => {
    const { token, novaSenha } = validarCorpo(redefinirSchema, request.body);
    const ip = request.ip;
    const userAgent = request.headers['user-agent'] ?? null;

    await authService.redefinirSenha(token, novaSenha, ip, userAgent);

    return reply.status(200).send({ mensagem: 'Senha redefinida com sucesso.' });
  });

  app.get(
    '/me',
    { preHandler: [app.autenticar] },
    async (request) => {
      return { usuario: request.usuario };
    }
  );

  app.get('/csrf', async (request, reply) => {
    const existente = request.cookies[CSRF_COOKIE_NAME];
    const token = existente ?? emitirCookieCsrf(reply);
    return reply.status(200).send({ csrfToken: token });
  });
}