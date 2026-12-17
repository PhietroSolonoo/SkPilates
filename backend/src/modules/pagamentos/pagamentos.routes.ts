import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ErroValidacao } from '../../lib/errors.js';
import * as pagamentosService from './pagamentos.service.js';
import type { Solicitante } from './pagamentos.service.js';

const filtrosSchema = z.object({
  alunoId: z.string().min(1).optional(),
});

const criarSchema = z.object({
  alunoId: z.string().min(1),
  competencia: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  valorCentavos: z.number().int().min(0),
  vencimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const statusSchema = z.object({
  status: z.enum(['pendente', 'pago', 'atrasado', 'cancelado']),
});

function validar<T>(schema: z.ZodType<T>, valor: unknown): T {
  const parsed = schema.safeParse(valor ?? {});
  if (!parsed.success) {
    throw new ErroValidacao(
      'Dados invalidos',
      parsed.error.flatten().fieldErrors
    );
  }
  return parsed.data;
}

function solicitante(request: {
  usuario: { id: string; papel: Solicitante['papel'] } | null;
}): Solicitante {
  return { id: request.usuario!.id, papel: request.usuario!.papel };
}

export async function pagamentosRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/',
    { preHandler: [app.autenticar] },
    async (request) => {
      const filtros = validar(filtrosSchema, request.query);
      const pagamentos = await pagamentosService.listarPagamentos(
        solicitante(request),
        filtros
      );
      return { pagamentos };
    }
  );

  app.get(
    '/:id',
    { preHandler: [app.autenticar] },
    async (request) => {
      const { id } = request.params as { id: string };
      const pagamento = await pagamentosService.buscarPagamento(
        solicitante(request),
        id
      );
      return { pagamento };
    }
  );

  app.post(
    '/',
    { preHandler: [app.autenticar, app.exigirPapel('administrador')] },
    async (request, reply) => {
      const input = validar(criarSchema, request.body);
      const pagamento = await pagamentosService.criarPagamento(
        solicitante(request),
        input
      );
      return reply.status(201).send({ pagamento });
    }
  );

  app.patch(
    '/:id/status',
    { preHandler: [app.autenticar, app.exigirPapel('administrador')] },
    async (request) => {
      const { id } = request.params as { id: string };
      const { status } = validar(statusSchema, request.body);
      const pagamento = await pagamentosService.atualizarStatusPagamentoService(
        solicitante(request),
        id,
        status
      );
      return { pagamento };
    }
  );

  app.post(
    '/atrasados',
    { preHandler: [app.autenticar, app.exigirPapel('administrador')] },
    async (request) => {
      const resultado = await pagamentosService.marcarAtrasados(
        solicitante(request)
      );
      return resultado;
    }
  );

  app.get(
    '/pendencias/:alunoId',
    { preHandler: [app.autenticar] },
    async (request) => {
      const { alunoId } = request.params as { alunoId: string };
      const resultado = await pagamentosService.obterPendenciasDoAluno(
        solicitante(request),
        alunoId
      );
      return resultado;
    }
  );
}