import 'fastify';
import type { FastifyRequest, FastifyReply } from 'fastify';
import type { PapelUsuario } from '../modules/auth/auth.repo.js';

declare module 'fastify' {
  interface FastifyRequest {
    usuario: {
      id: string;
      email: string;
      papel: PapelUsuario;
    } | null;
    sessaoId: string | null;
  }

  interface FastifyInstance {
    autenticar: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    exigirPapel: (
      ...papeis: PapelUsuario[]
    ) => (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}