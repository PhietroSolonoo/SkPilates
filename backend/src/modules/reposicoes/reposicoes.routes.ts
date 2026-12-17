import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ErroValidacao } from '../../lib/errors.js';
import * as reposicoesService from './reposicoes.service.js';
import type { Solicitante } from './reposicoes.service.js';

const filtrosSchema = z.object({
  alunoId: z.string().min(1).optional(),
  apenasDisponiveis: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => v === true || v === 'true'),
});

function validarQuery<T>(schema: z.ZodType<T>, query: unknown): T {
  const parsed = schema.safeParse(query ?? {});
  if (!parsed.success) {
    throw new ErroValidacao('Parametros invalidos', parsed.error.flatten().fieldErrors);
  }
  return parsed.data;
}

function solicitante(request: {
  usuario: { id: string; papel: Solicitante['papel'] } | null;
}): Solicitante {
  return { id: request.usuario!.id, papel: request.usuario!.papel };
}

export async function reposicoesRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/',
    { preHandler: [app.autenticar] },
    async (request) => {
      const filtros = validarQuery(filtrosSchema, request.query);
      const reposicoes = await reposicoesService.listarReposicoes(
        solicitante(request),
        filtros
      );
      return { reposicoes };
    }
  );

  app.patch(
    '/:id/cancelar',
    { preHandler: [app.autenticar] },
    async (request) => {
      const { id } = request.params as { id: string };
      const reposicao = await reposicoesService.cancelarReposicao(
        solicitante(request),
        id
      );
      return { reposicao };
    }
  );

  app.post(
    '/expirar',
    { preHandler: [app.autenticar, app.exigirPapel('administrador')] },
    async (request) => {
      const resultado = await reposicoesService.expirarVencidas(
        solicitante(request)
      );
      return resultado;
    }
  );
}