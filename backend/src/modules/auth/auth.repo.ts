import { randomUUID } from 'node:crypto';
import oracledb from 'oracledb';
import { executar, executarNaConexao } from '../../db/query.js';

export type PapelUsuario = 'administrador' | 'instrutor' | 'aluno';

export interface UsuarioRow {
  ID: string;
  EMAIL: string;
  SENHA_HASH: string;
  PAPEL: PapelUsuario;
  ATIVO: number;
  MFA_ATIVO: number;
  MFA_SEGREDO_CRIPTOGRAFADO: Buffer | null;
  EMAIL_VERIFICADO_EM: Date | null;
  ULTIMO_LOGIN_EM: Date | null;
}

export interface SessaoRow {
  ID: string;
  USUARIO_ID: string;
  TOKEN_HASH: string;
  EXPIRA_EM: Date;
  IP: string | null;
  USER_AGENT: string | null;
  REVOGADO_EM: Date | null;
  CRIADO_EM: Date;
}

export interface RecuperacaoRow {
  ID: string;
  USUARIO_ID: string;
  TOKEN_HASH: string;
  EXPIRA_EM: Date;
  USADO_EM: Date | null;
}

export async function buscarUsuarioPorEmail(
  email: string
): Promise<UsuarioRow | null> {
  const resultado = await executar<UsuarioRow>(
    `SELECT id, email, senha_hash, papel, ativo,
            mfa_ativo, mfa_segredo_criptografado,
            email_verificado_em, ultimo_login_em
       FROM usuarios
      WHERE LOWER(email) = LOWER(:email)`,
    { email }
  );
  return resultado.linhas[0] ?? null;
}

export async function buscarUsuarioPorId(
  id: string
): Promise<UsuarioRow | null> {
  const resultado = await executar<UsuarioRow>(
    `SELECT id, email, senha_hash, papel, ativo,
            mfa_ativo, mfa_segredo_criptografado,
            email_verificado_em, ultimo_login_em
       FROM usuarios
      WHERE id = :id`,
    { id }
  );
  return resultado.linhas[0] ?? null;
}

export async function atualizarUltimoLogin(
  usuarioId: string,
  conn?: oracledb.Connection
): Promise<void> {
  const sql = `UPDATE usuarios SET ultimo_login_em = SYSTIMESTAMP WHERE id = :id`;

  if (conn) {
    await executarNaConexao(conn, sql, { id: usuarioId });
    return;
  }
  await executar(sql, { id: usuarioId });
}

export async function inserirSessao(
  dados: {
    usuarioId: string;
    tokenHash: string;
    expiraEm: Date;
    ip?: string | null;
    userAgent?: string | null;
  },
  conn?: oracledb.Connection
): Promise<string> {
  const id = randomUUID();
  const sql = `
    INSERT INTO sessoes (id, usuario_id, token_hash, expira_em, ip, user_agent)
    VALUES (:id, :usuario_id, :token_hash, :expira_em, :ip, :user_agent)
  `;
  const binds = {
    id,
    usuario_id: dados.usuarioId,
    token_hash: dados.tokenHash,
    expira_em: dados.expiraEm,
    ip: dados.ip ?? null,
    user_agent: dados.userAgent ?? null,
  };

  if (conn) {
    await executarNaConexao(conn, sql, binds);
    return id;
  }

  await executar(sql, binds);
  return id;
}

export async function buscarSessaoAtivaPorHash(
  tokenHash: string
): Promise<SessaoRow | null> {
  const resultado = await executar<SessaoRow>(
    `SELECT id, usuario_id, token_hash, expira_em, ip, user_agent,
            revogado_em, criado_em
       FROM sessoes
      WHERE token_hash = :token_hash
        AND revogado_em IS NULL
        AND expira_em > SYSTIMESTAMP`,
    { token_hash: tokenHash }
  );
  return resultado.linhas[0] ?? null;
}

export async function revogarSessaoPorId(
  sessaoId: string
): Promise<number> {
  const resultado = await executar(
    `UPDATE sessoes
        SET revogado_em = SYSTIMESTAMP
      WHERE id = :id
        AND revogado_em IS NULL`,
    { id: sessaoId }
  );
  return resultado.linhasAfetadas;
}

export async function revogarSessoesDoUsuario(
  usuarioId: string,
  conn?: oracledb.Connection
): Promise<number> {
  const sql = `
    UPDATE sessoes
       SET revogado_em = SYSTIMESTAMP
     WHERE usuario_id = :usuario_id
       AND revogado_em IS NULL
  `;
  if (conn) {
    const r = await executarNaConexao(conn, sql, { usuario_id: usuarioId });
    return r.linhasAfetadas;
  }
  const r = await executar(sql, { usuario_id: usuarioId });
  return r.linhasAfetadas;
}

export async function listarSessoesDoUsuario(
  usuarioId: string
): Promise<SessaoRow[]> {
  const resultado = await executar<SessaoRow>(
    `SELECT id, usuario_id, token_hash, expira_em, ip, user_agent,
            revogado_em, criado_em
       FROM sessoes
      WHERE usuario_id = :usuario_id
      ORDER BY criado_em DESC`,
    { usuario_id: usuarioId }
  );
  return resultado.linhas;
}

export async function inserirRecuperacaoSenha(
  dados: {
    usuarioId: string;
    tokenHash: string;
    expiraEm: Date;
  }
): Promise<void> {
  await executar(
    `INSERT INTO recuperacao_senha (usuario_id, token_hash, expira_em)
     VALUES (:usuario_id, :token_hash, :expira_em)`,
    {
      usuario_id: dados.usuarioId,
      token_hash: dados.tokenHash,
      expira_em: dados.expiraEm,
    }
  );
}

export async function buscarRecuperacaoPorHash(
  tokenHash: string
): Promise<RecuperacaoRow | null> {
  const resultado = await executar<RecuperacaoRow>(
    `SELECT id, usuario_id, token_hash, expira_em, usado_em
       FROM recuperacao_senha
      WHERE token_hash = :token_hash
        AND usado_em IS NULL
        AND expira_em > SYSTIMESTAMP`,
    { token_hash: tokenHash }
  );
  return resultado.linhas[0] ?? null;
}

export async function marcarRecuperacaoUsada(
  id: string,
  conn?: oracledb.Connection
): Promise<void> {
  const sql = `UPDATE recuperacao_senha SET usado_em = SYSTIMESTAMP WHERE id = :id`;
  if (conn) {
    await executarNaConexao(conn, sql, { id });
    return;
  }
  await executar(sql, { id });
}

export async function atualizarSenhaHash(
  usuarioId: string,
  novoHash: string,
  conn?: oracledb.Connection
): Promise<void> {
  const sql = `UPDATE usuarios SET senha_hash = :senha_hash WHERE id = :id`;
  const binds = { senha_hash: novoHash, id: usuarioId };

  if (conn) {
    await executarNaConexao(conn, sql, binds);
    return;
  }
  await executar(sql, binds);
}

export async function registrarTentativaLogin(dados: {
  emailHash: string;
  ip?: string | null;
  sucesso: boolean;
}): Promise<void> {
  await executar(
    `INSERT INTO tentativas_login (email_hash, ip, sucesso)
     VALUES (:email_hash, :ip, :sucesso)`,
    {
      email_hash: dados.emailHash,
      ip: dados.ip ?? null,
      sucesso: dados.sucesso ? 1 : 0,
    }
  );
}

export async function contarTentativasFalhasRecentes(
  emailHash: string,
  minutos: number
): Promise<number> {
  const resultado = await executar<{ TOTAL: number }>(
    `SELECT COUNT(*) AS total
       FROM tentativas_login
      WHERE email_hash = :email_hash
        AND sucesso = 0
        AND criado_em > SYSTIMESTAMP - NUMTODSINTERVAL(:minutos, 'MINUTE')`,
    { email_hash: emailHash, minutos }
  );
  return resultado.linhas[0]?.TOTAL ?? 0;
}

export async function buscarSessaoPorId(
  sessaoId: string
): Promise<SessaoRow | null> {
  const resultado = await executar<SessaoRow>(
    `SELECT id, usuario_id, token_hash, expira_em, ip, user_agent,
            revogado_em, criado_em
       FROM sessoes
      WHERE id = :id`,
    { id: sessaoId }
  );
  return resultado.linhas[0] ?? null;
}

export async function listarTodasSessoes(): Promise<SessaoRow[]> {
  const resultado = await executar<SessaoRow>(
    `SELECT id, usuario_id, token_hash, expira_em, ip, user_agent,
            revogado_em, criado_em
       FROM sessoes
      ORDER BY criado_em DESC`
  );
  return resultado.linhas;
}