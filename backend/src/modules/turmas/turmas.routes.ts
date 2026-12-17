import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ErroValidacao } from '../../lib/errors.js';
import * as turmasService from './turmas.service.js';
import type { Solicitante } from './turmas.service.js';

const criarSchema = z.object({
  nome: z.string().min(1),
  instrutorId: z.string().min(1),
  diaSemana: z.number().int().min(0).max(6),
  horarioInicio: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  horarioFim: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  capacidade: z.number().int().min(1).max(4),
});

const atualizarSchema = z.object({
  nome: z.string().min(1).optional(),
  instrutorId: z.string().min(1).optional(),
  diaSemana: z.number().int().min(0).max(6).optional(),
  horarioInicio: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  horarioFim: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  capacidade: z.number().int().min(1).max(4).optional(),
  ativo: z.boolean().optional(),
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

export async function turmasRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/',
    { preHandler: [app.autenticar] },
    async (request) => {
      const turmas = await turmasService.listarTurmas(solicitante(request));
      return { turmas };
    }
  );

  app.get(
    '/:id',
    { preHandler: [app.autenticar] },
    async (request) => {
      const { id } = request.params as { id: string };
      const turma = await turmasService.buscarTurma(id);
      return { turma };
    }
  );

  app.post(
    '/',
    { preHandler: [app.autenticar, app.exigirPapel('administrador')] },
    async (request, reply) => {
      const input = validarCorpo(criarSchema, request.body);
      const turma = await turmasService.criarTurma(solicitante(request), input);
      return reply.status(201).send({ turma });
    }
  );

  app.put(
    '/:id',
    { preHandler: [app.autenticar, app.exigirPapel('administrador')] },
    async (request) => {
      const { id } = request.params as { id: string };
      const input = validarCorpo(atualizarSchema, request.body ?? {});
      const turma = await turmasService.atualizarTurma(solicitante(request), id, input);
      return { turma };
    }
  );
}