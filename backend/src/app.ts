import Fastify from 'fastify';
import { obterPool } from './db/pool.js';
import { registrarHandlerErros } from './lib/errors.js';

export function buildApp() {
  const app = Fastify({ logger: true });

  registrarHandlerErros(app);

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

 

  return app;
}