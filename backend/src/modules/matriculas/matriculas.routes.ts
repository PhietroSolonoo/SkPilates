import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ErroValidacao } from '../../lib/errors.js';
import * as matriculasService from './matriculas.service.js';
import type { Solicitante } from './matriculas.service.js';

const criarSchema = z.object({
  alunoId: z.string().min(1),
  turmaId: z.string().min(1),
  dataInicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const encerrarSchema = z.object({
  dataFim: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const filtrosSchema = z.object({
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

export async function matriculasRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/',
    { preHandler: [app.autenticar] },
    async (request) => {
      const filtros = validarCorpo(filtrosSchema, request.query ?? {});
      const matriculas = await matriculasService.listarMatriculas(
        solicitante(request),
        filtros
      );
      return { matriculas };
    }
  );

  app.get(
    '/:id',
    { preHandler: [app.autenticar] },
    async (request) => {
      const { id } = request.params as { id: string };
      const matricula = await matriculasService.buscarMatricula(
        solicitante(request),
        id
      );
      return { matricula };
    }
  );

  app.post(
    '/',
    { preHandler: [app.autenticar, app.exigirPapel('administrador')] },
    async (request, reply) => {
      const input = validarCorpo(criarSchema, request.body);
      const matricula = await matriculasService.criarMatricula(
        solicitante(request),
        input
      );
      return reply.status(201).send({ matricula });
    }
  );

  app.patch(
    '/:id/encerrar',
    { preHandler: [app.autenticar, app.exigirPapel('administrador')] },
    async (request) => {
      const { id } = request.params as { id: string };
      const { dataFim } = validarCorpo(encerrarSchema, request.body);
      const matricula = await matriculasService.encerrarMatricula(
        solicitante(request),
        id,
        dataFim
      );
      return { matricula };
    }
  );
}