import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ErroValidacao } from '../../lib/errors.js';
import * as aulasService from './aulas.service.js';
import type { Solicitante } from './aulas.service.js';

const criarSchema = z.object({
  turmaId: z.string().min(1),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const statusSchema = z.object({
  status: z.enum(['agendada', 'realizada', 'cancelada']),
});

const filtrosSchema = z.object({
  dataInicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dataFim: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  turmaId: z.string().min(1).optional(),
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

export async function aulasRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/',
    { preHandler: [app.autenticar] },
    async (request) => {
      const filtros = validarCorpo(filtrosSchema, request.query ?? {});
      const aulas = await aulasService.listarAulas(solicitante(request), filtros);
      return { aulas };
    }
  );

  app.get(
    '/minhas',
    { preHandler: [app.autenticar, app.exigirPapel('aluno')] },
    async (request) => {
      const aulas = await aulasService.listarMinhasAulas(solicitante(request));
      return { aulas };
    }
  );

  app.get(
    '/:id',
    { preHandler: [app.autenticar] },
    async (request) => {
      const { id } = request.params as { id: string };
      const aula = await aulasService.buscarAula(solicitante(request), id);
      return { aula };
    }
  );

  app.get(
    '/:id/ocupacao',
    { preHandler: [app.autenticar] },
    async (request) => {
      const { id } = request.params as { id: string };
      const ocupacao = await aulasService.obterOcupacaoAula(solicitante(request), id);
      return ocupacao;
    }
  );

  app.post(
    '/',
    { preHandler: [app.autenticar, app.exigirPapel('administrador')] },
    async (request, reply) => {
      const input = validarCorpo(criarSchema, request.body);
      const aula = await aulasService.criarAula(solicitante(request), input);
      return reply.status(201).send({ aula });
    }
  );

  app.patch(
    '/:id/status',
    { preHandler: [app.autenticar, app.exigirPapel('administrador', 'instrutor')] },
    async (request) => {
      const { id } = request.params as { id: string };
      const { status } = validarCorpo(statusSchema, request.body);
      const aula = await aulasService.atualizarStatusAulaService(
        solicitante(request),
        id,
        status
      );
      return { aula };
    }
  );
}