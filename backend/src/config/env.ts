import 'dotenv/config';
import { z } from 'zod';

function chaveBase64De32Bytes(nomeCampo: string) {
  return z.string().refine(
    (valor) => Buffer.from(valor, 'base64').length === 32,
    { message: `${nomeCampo} deve ser uma chave base64 de exatamente 32 bytes` }
  );
}

const envSchema = z
  .object({
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    FRONTEND_ORIGIN: z.string().url().default('http://localhost:5173'),

    ORACLE_USER: z.string().min(1),
    ORACLE_PASSWORD: z.string().min(1),
    ORACLE_CONNECT_STRING: z.string().min(1),
    ORACLE_POOL_MIN: z.coerce.number().int().min(0).default(2),
    ORACLE_POOL_MAX: z.coerce.number().int().min(1).default(10),

    SESSION_COOKIE_NAME: z.string().min(1).default('sk_sessao'),
    SESSION_TTL_HORAS: z.coerce.number().int().min(1).max(168).default(8),
    COOKIE_SECURE: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
    TOKEN_SECRET: chaveBase64De32Bytes('TOKEN_SECRET'),
    HEALTH_DATA_KEY: chaveBase64De32Bytes('HEALTH_DATA_KEY'),
  })
  .refine(
    (dados) => !(dados.COOKIE_SAMESITE === 'none' && !dados.COOKIE_SECURE),
    {
      message: 'COOKIE_SAMESITE=none exige COOKIE_SECURE=true',
      path: ['COOKIE_SAMESITE'],
    }
  )
  .refine(
    (dados) => !(dados.NODE_ENV === 'production' && !dados.COOKIE_SECURE),
    {
      message: 'Em producao, COOKIE_SECURE deve ser true',
      path: ['COOKIE_SECURE'],
    }
  );

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Variaveis de ambiente invalidas ou ausentes:');
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;