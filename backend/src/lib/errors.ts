import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

export class ErroAplicacao extends Error {
  public readonly statusCode: number;
  public readonly codigo: string;
  public readonly detalhes?: unknown;

  constructor(
    statusCode: number,
    codigo: string,
    mensagem: string,
    detalhes?: unknown
  ) {
    super(mensagem);
    this.name = 'ErroAplicacao';
    this.statusCode = statusCode;
    this.codigo = codigo;
    this.detalhes = detalhes;
  }
}

export class ErroAutenticacao extends ErroAplicacao {
  constructor(mensagem = 'Nao autenticado') {
    super(401, 'nao_autenticado', mensagem);
  }
}

export class ErroPermissao extends ErroAplicacao {
  constructor(mensagem = 'Acesso negado') {
    super(403, 'acesso_negado', mensagem);
  }
}

export class ErroNaoEncontrado extends ErroAplicacao {
  constructor(mensagem = 'Recurso nao encontrado') {
    super(404, 'nao_encontrado', mensagem);
  }
}

export class ErroConflito extends ErroAplicacao {
  constructor(mensagem = 'Conflito com o estado atual do recurso', detalhes?: unknown) {
    super(409, 'conflito', mensagem, detalhes);
  }
}

export class ErroValidacao extends ErroAplicacao {
  constructor(mensagem = 'Dados invalidos', detalhes?: unknown) {
    super(400, 'validacao', mensagem, detalhes);
  }
}

export function registrarHandlerErros(app: FastifyInstance): void {
  app.setErrorHandler((erro: FastifyError | ErroAplicacao, request: FastifyRequest, reply: FastifyReply) => {
    if (erro instanceof ErroAplicacao) {
      return reply.status(erro.statusCode).send({
        erro: erro.codigo,
        mensagem: erro.message,
        detalhes: erro.detalhes,
      });
    }

    // Erros de validacao de schema do proprio Fastify
    if ((erro as FastifyError).validation) {
      return reply.status(400).send({
        erro: 'validacao',
        mensagem: 'Dados invalidos',
        detalhes: (erro as FastifyError).validation,
      });
    }

    // Erros do Oracle que podem ser mapeados para conflito (ex.: violacao de unica)
    const mensagemOracle = (erro as FastifyError).message ?? '';
    if (mensagemOracle.includes('ORA-00001')) {
      return reply.status(409).send({
        erro: 'conflito',
        mensagem: 'Registro duplicado',
      });
    }

    const statusCode = (erro as FastifyError).statusCode ?? 500;
    const emProducao = process.env.NODE_ENV === 'production';

    if (statusCode >= 500) {
      request.log.error({ err: erro }, 'Erro nao tratado');
      return reply.status(statusCode).send({
        erro: 'erro_interno',
        mensagem: emProducao ? 'Erro interno do servidor' : (erro as FastifyError).message,
      });
    }

    return reply.status(statusCode).send({
      erro: 'erro',
      mensagem: (erro as FastifyError).message,
    });
  });
}