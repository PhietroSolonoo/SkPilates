import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ErroValidacao } from '../../lib/errors.js';
import * as presencasService from './presencas.service.js';
import type { Solicitante } from './presencas.service.js';

const filtrosSchema = z.object({
  aulaId: z.string().min(1).optional(),
  alunoId: z.string().min(1).optional(),
});

const registrarSchema = z.object({
  aulaId: z.string().min(1),
  alunoId: z.string().min(1),
  status: z.enum([
    'presente',
    'falta_avisada',
    'falta_nao_avisada',
  ]),
});

const aulaSchema = z.object({
  aulaId: z.string().min(1),
});

const reposicaoSchema = z.object({
  reposicaoId: z.string().min(1),
  aulaId: z.string().min(1),
});

function validarCorpo<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ErroValidacao('Dados invalidos', parsed.error.flatten().fieldErrors);
  }
  return parsed.data;
}

function solicitante(request: {
  usuario: { id: string; papel: Solicitante['papel'] } | null;
}): Solicitante {
  return { id: request.usuario!.id, papel: request.usuario!.papel };
}

export async function presencasRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/',
    { preHandler: [app.autenticar] },
    async (request) => {
      const filtros = validarCorpo(filtrosSchema, request.query ?? {});
      const presencas = await presencasService.listarPresencas(
        solicitante(request),
        filtros
      );
      return { presencas };
    }
  );

  app.post(
    '/',
    { preHandler: [app.autenticar, app.exigirPapel('administrador', 'instrutor')] },
    async (request, reply) => {
      const input = validarCorpo(registrarSchema, request.body);
      const presenca = await presencasService.registrarPresenca(
        solicitante(request),
        input
      );
      return reply.status(201).send({ presenca });
    }
  );

  app.post(
    '/confirmar',
    { preHandler: [app.autenticar, app.exigirPapel('aluno')] },
    async (request, reply) => {
      const input = validarCorpo(aulaSchema, request.body);
      const presenca = await presencasService.confirmarPresenca(
        solicitante(request),
        input
      );
      return reply.status(200).send({ presenca });
    }
  );

  app.post(
    '/falta',
    { preHandler: [app.autenticar, app.exigirPapel('aluno')] },
    async (request, reply) => {
      const input = validarCorpo(aulaSchema, request.body);
      const presenca = await presencasService.avisarFalta(
        solicitante(request),
        input
      );
      return reply.status(200).send({ presenca });
    }
  );

  app.post(
    '/reposicao',
    { preHandler: [app.autenticar, app.exigirPapel('aluno')] },
    async (request, reply) => {
      const input = validarCorpo(reposicaoSchema, request.body);
      const presenca = await presencasService.agendarReposicao(
        solicitante(request),
        input
      );
      return reply.status(200).send({ presenca });
    }
  );
}