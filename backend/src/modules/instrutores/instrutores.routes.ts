import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ErroValidacao } from '../../lib/errors.js';
import * as instrutoresService from './instrutores.service.js';
import type { Solicitante } from './instrutores.service.js';

const criarSchema = z.object({
  nome: z.string().min(1),
  email: z.string().email(),
  senha: z.string().min(8),
  telefone: z.string().optional().nullable(),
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

export async function instrutoresRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/',
    { preHandler: [app.autenticar] },
    async (request) => {
      const lista = await instrutoresService.listarInstrutores(solicitante(request));
      return { instrutores: lista };
    }
  );

  app.get(
    '/:id',
    { preHandler: [app.autenticar] },
    async (request) => {
      const { id } = request.params as { id: string };
      const instrutor = await instrutoresService.buscarInstrutor(id);
      return { instrutor };
    }
  );

  app.post(
    '/',
    { preHandler: [app.autenticar, app.exigirPapel('administrador')] },
    async (request, reply) => {
      const input = validarCorpo(criarSchema, request.body);
      const instrutor = await instrutoresService.criarInstrutor(
        solicitante(request),
        input
      );
      return reply.status(201).send({ instrutor });
    }
  );
}