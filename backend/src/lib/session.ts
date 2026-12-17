import { createHash, randomBytes } from 'node:crypto';

const SESSAO_TTL_PADRAO_HORAS = 8;

export function gerarTokenSeguro(bytes: number = 32): string {
  return randomBytes(bytes).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function calcularExpiracaoSessao(
  horas: number = SESSAO_TTL_PADRAO_HORAS
): Date {
  const expira = new Date();
  expira.setHours(expira.getHours() + horas);
  return expira;
}