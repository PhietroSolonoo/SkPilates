import fp from 'fastify-plugin';
import helmet from '@fastify/helmet';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import { env } from '../config/env.js';

export default fp(async (app) => {
  // Helmet: cabecalhos HTTP de seguranca (X-Frame-Options, X-Content-Type-Options,
  // Referrer-Policy, HSTS etc.). CSP fica desativada porque a API so devolve JSON,
  // nao HTML - o CSP relevante e o do frontend.
  await app.register(helmet, {
    contentSecurityPolicy: false,
  });

  // CORS restrito ao frontend configurado em FRONTEND_ORIGIN.
  // credentials: true porque o cookie de sessao viaja em requisicoes cross-origin.
  await app.register(cors, {
    origin: env.FRONTEND_ORIGIN,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
  });

  // Rate limit global por IP. Em producao o limite e mais apertado.
  // O login tem uma camada propria de protecao via tabela tentativas_login
  // (5 falhas / 15 min por e-mail) e tambem sera coberto por este limite por IP.
  const ehProducao = env.NODE_ENV === 'production';
  await app.register(rateLimit, {
    global: true,
    max: ehProducao ? 300 : 3000,
    timeWindow: '1 minute',
  });
});