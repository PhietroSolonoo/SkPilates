import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import { obterPool } from './db/pool.js';
import { loggerConfig } from './config/logger.js';
import { registrarHandlerErros } from './lib/errors.js';
import securityPlugin from './plugins/security.js';
import csrfPlugin from './plugins/csrf.js';
import authPlugin from './plugins/auth.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { sessionsRoutes } from './modules/auth/sessions.routes.js';
import { alunosRoutes } from './modules/alunos/alunos.routes.js';
import { instrutoresRoutes } from './modules/instrutores/instrutores.routes.js';
import { turmasRoutes } from './modules/turmas/turmas.routes.js';
import { aulasRoutes } from './modules/aulas/aulas.routes.js';
import { matriculasRoutes } from './modules/matriculas/matriculas.routes.js';
import { presencasRoutes } from './modules/presencas/presencas.routes.js';
import { reposicoesRoutes } from './modules/reposicoes/reposicoes.routes.js';
import { pagamentosRoutes } from './modules/pagamentos/pagamentos.routes.js';

export async function buildApp() {
  const app = Fastify({ logger: loggerConfig });

  registrarHandlerErros(app);

  await app.register(securityPlugin);
  await app.register(cookie);
  await app.register(csrfPlugin);
  await app.register(authPlugin);

  app.get('/health', async () => {
    return { status: 'ok', timestamp: new Date().toISOString() };
  });

  app.get('/health/db', async (_request, reply) => {
    try {
      const pool = obterPool();
      const connection = await pool.getConnection();
      try {
        const result = await connection.execute('SELECT 1 AS OK FROM DUAL');
        return {
          status: 'ok',
          banco: 'oracle',
          resultado: result.rows?.[0] ?? null,
          timestamp: new Date().toISOString(),
        };
      } finally {
        await connection.close();
      }
    } catch (err) {
      app.log.error(err);
      return reply.status(503).send({
        status: 'erro',
        mensagem: 'Falha ao conectar no Oracle',
      });
    }
  });

  await app.register(authRoutes, { prefix: '/auth' });
  await app.register(sessionsRoutes, { prefix: '/sessoes' });
  await app.register(alunosRoutes, { prefix: '/alunos' });
  await app.register(instrutoresRoutes, { prefix: '/instrutores' });
  await app.register(turmasRoutes, { prefix: '/turmas' });
  await app.register(aulasRoutes, { prefix: '/aulas' });
  await app.register(matriculasRoutes, { prefix: '/matriculas' });
  await app.register(presencasRoutes, { prefix: '/presencas' });
  await app.register(reposicoesRoutes, { prefix: '/reposicoes' });
  await app.register(pagamentosRoutes, { prefix: '/pagamentos' });

  return app;
}