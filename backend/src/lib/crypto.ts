import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { env } from '../config/env.js';

const VERSAO_ATUAL = 1;
const TAMANHO_IV = 12;
const TAMANHO_TAG = 16;
const ALGORITMO = 'aes-256-gcm';

function obterChave(): Buffer {
  return Buffer.from(env.HEALTH_DATA_KEY, 'base64');
}

export function criptografarDadoSensivel(textoPlano: string): Buffer {
  const iv = randomBytes(TAMANHO_IV);
  const cipher = createCipheriv(ALGORITMO, obterChave(), iv, {
    authTagLength: TAMANHO_TAG,
  });

  const cifra = Buffer.concat([
    cipher.update(textoPlano, 'utf8'),
    cipher.final(),
  ]);

  const tag = cipher.getAuthTag();

  return Buffer.concat([
    Buffer.from([VERSAO_ATUAL]),
    iv,
    tag,
    cifra,
  ]);
}

export function descriptografarDadoSensivel(dadoCifrado: Buffer): string {
  if (dadoCifrado.length < 1 + TAMANHO_IV + TAMANHO_TAG) {
    throw new Error('Dado cifrado invalido: tamanho menor que o cabecalho esperado.');
  }

  const versao = dadoCifrado[0];
  if (versao !== VERSAO_ATUAL) {
    throw new Error(`Versao de criptografia nao suportada: ${versao}`);
  }

  const iv = dadoCifrado.subarray(1, 1 + TAMANHO_IV);
  const tag = dadoCifrado.subarray(1 + TAMANHO_IV, 1 + TAMANHO_IV + TAMANHO_TAG);
  const cifra = dadoCifrado.subarray(1 + TAMANHO_IV + TAMANHO_TAG);

  const decipher = createDecipheriv(ALGORITMO, obterChave(), iv, {
    authTagLength: TAMANHO_TAG,
  });
  decipher.setAuthTag(tag);

  const textoPlano = Buffer.concat([decipher.update(cifra), decipher.final()]);
  return textoPlano.toString('utf8');
}