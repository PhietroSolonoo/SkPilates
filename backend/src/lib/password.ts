import * as argon2 from 'argon2';

export async function gerarHashSenha(senha: string): Promise<string> {
  return argon2.hash(senha, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

export async function verificarSenha(
  hashArmazenado: string,
  senha: string
): Promise<boolean> {
  try {
    return await argon2.verify(hashArmazenado, senha);
  } catch {
    return false;
  }
}