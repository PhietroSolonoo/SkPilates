import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ErroValidacao } from '../../lib/errors.js';
import * as alunosService from './alunos.service.js';
import type { Solicitante } from './alunos.service.js';

const cadastroSchema = z.object({
  nome: z.string().min(1),
  email: z.string().email(),
  telefone: z.string().optional().nullable(),
  dataNascimento: z.string().optional().nullable(),
  responsavelNome: z.string().optional().nullable(),
  responsavelTelefone: z.string().optional().nullable(),
  dadosSaude: z.string().optional().nullable(),
  observacoes: z.string().optional().nullable(),
  aceiteLgpd: z.boolean(),
  textoVersaoLgpd: z.string().optional(),
});

const atualizarBasicoSchema = z.object({
  nome: z.string().optional(),
  telefone: z.string().optional().nullable(),
  dataNascimento: z.string().optional().nullable(),
  responsavelNome: z.string().optional().nullable(),
  responsavelTelefone: z.string().optional().nullable(),
});

const saudeSchema = z.object({
  dadosSaude: z.string().optional().nullable(),
  observacoes: z.string().optional().nullable(),
});

function validarCorpo<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ErroValidacao('Dados invalidos', parsed.error.flatten().fieldErrors);
  }
  return parsed.data;
}

function solicitanteDaRequisicao(request: {
  usuario: { id: string; papel: Solicitante['papel'] } | null;
}): Solicitante {
  return { id: request.usuario!.id, papel: request.usuario!.papel };
}

export async function alunosRoutes(app: FastifyInstance): Promise<void> {
  app.post('/', async (request, reply) => {
    const input = validarCorpo(cadastroSchema, request.body);
    const resultado = await alunosService.cadastrarAluno(input);
    return reply.status(201).send({
      alunoId: resultado.alunoId,
      mensagem:
        'Cadastro criado. Voce recebera as instrucoes de primeiro acesso por e-mail.',
    });
  });

  app.get(
    '/',
    { preHandler: [app.autenticar, app.exigirPapel('administrador', 'instrutor')] },
    async (request) => {
      const solicitante = solicitanteDaRequisicao(request);
      const alunos = await alunosService.listarAlunos(solicitante);
      return { alunos };
    }
  );

  app.get(
    '/me',
    { preHandler: [app.autenticar, app.exigirPapel('aluno')] },
    async (request) => {
      const aluno = await alunosService.obterMeuAluno(request.usuario!.id);
      return { aluno };
    }
  );

  app.get(
    '/:id',
    { preHandler: [app.autenticar] },
    async (request) => {
      const solicitante = solicitanteDaRequisicao(request);
      const { id } = request.params as { id: string };
      const aluno = await alunosService.buscarAluno(solicitante, id);
      return { aluno };
    }
  );

  app.put(
    '/:id',
    { preHandler: [app.autenticar] },
    async (request) => {
      const solicitante = solicitanteDaRequisicao(request);
      const { id } = request.params as { id: string };
      const input = validarCorpo(atualizarBasicoSchema, request.body ?? {});
      const aluno = await alunosService.atualizarAlunoBasico(solicitante, id, input);
      return { aluno };
    }
  );

  app.get(
    '/:id/saude',
    { preHandler: [app.autenticar] },
    async (request) => {
      const solicitante = solicitanteDaRequisicao(request);
      const { id } = request.params as { id: string };
      const dados = await alunosService.lerDadosSaude(solicitante, id);
      return dados;
    }
  );

  app.put(
    '/:id/saude',
    { preHandler: [app.autenticar] },
    async (request) => {
      const solicitante = solicitanteDaRequisicao(request);
      const { id } = request.params as { id: string };
      const input = validarCorpo(saudeSchema, request.body ?? {});
      const dados = await alunosService.atualizarDadosSaudeAluno(
        solicitante,
        id,
        input
      );
      return dados;
    }
  );

  app.get(
    '/:id/consentimentos',
    { preHandler: [app.autenticar] },
    async (request) => {
      const solicitante = solicitanteDaRequisicao(request);
      const { id } = request.params as { id: string };
      const consentimentos = await alunosService.listarConsentimentosAluno(
        solicitante,
        id
      );
      return { consentimentos };
    }
  );

  app.post(
    '/:id/anonimizar',
    { preHandler: [app.autenticar, app.exigirPapel('administrador')] },
    async (request, reply) => {
      const solicitante = solicitanteDaRequisicao(request);
      const { id } = request.params as { id: string };
      await alunosService.anonimizarAluno(solicitante, id);
      return reply.status(204).send();
    }
  );
}