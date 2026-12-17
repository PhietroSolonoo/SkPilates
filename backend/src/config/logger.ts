import type { FastifyServerOptions } from 'fastify';
import { env } from './env.js';

const ehProducao = env.NODE_ENV === 'production';

const PATHS_REDACT = [
  'req.headers.cookie',
  'req.headers.authorization',
  'req.headers["x-csrf-token"]',
  'body.senha',
  'body.novaSenha',
  'body.confirmarSenha',
  'body.dadosSaude',
  'body.observacoes',
  'dadosSaude',
  'observacoes',
];

const loggerConfig: FastifyServerOptions['logger'] = {
  level: process.env.LOG_LEVEL ?? (ehProducao ? 'info' : 'debug'),
  redact: {
    paths: PATHS_REDACT,
    censor: '[Redacted]',
  },
  serializers: {
    req(request) {
      return {
        method: request.method,
        url: request.url,
        ip: request.ip,
        hostname: request.hostname,
      };
    },
    res(reply) {
      return {
        statusCode: reply.statusCode,
      };
    },
  },
};

export { loggerConfig };