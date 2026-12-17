import 'dotenv/config';
import { buildApp } from './app.js';
import { env } from './config/env.js';
import { inicializarPool, fecharPool } from './db/pool.js';

async function main() {
  await inicializarPool();

  const app = await buildApp();

  await app.listen({ port: env.PORT, host: '0.0.0.0' });

  const encerrar = async (sinal: string) => {
    app.log.info(`Recebido ${sinal}. Encerrando servidor...`);
    try {
      await app.close();
      await fecharPool();
      process.exit(0);
    } catch (err) {
      app.log.error(err);
      process.exit(1);
    }
  };

  process.on('SIGINT', () => void encerrar('SIGINT'));
  process.on('SIGTERM', () => void encerrar('SIGTERM'));
}

main().catch((err) => {
  console.error('Falha ao iniciar o servidor:', err);
  process.exit(1);
});