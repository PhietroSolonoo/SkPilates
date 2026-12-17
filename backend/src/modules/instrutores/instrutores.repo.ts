import { randomUUID } from 'node:crypto';
import oracledb from 'oracledb';
import { executar, executarNaConexao } from '../../db/query.js';
import { gerarHashSenha } from '../../lib/password.js';

export interface InstrutorRow {
  ID: string;
  USUARIO_ID: string;
  EMAIL: string;
  NOME: string;
  TELEFONE: string | null;
  CRIADO_EM: Date;
  ATUALIZADO_EM: Date;
}

export async function listarInstrutores(): Promise<InstrutorRow[]> {
  const resultado = await executar<InstrutorRow>(
    `SELECT i.id, i.usuario_id, u.email, i.nome, i.telefone,
            i.criado_em, i.atualizado_em
       FROM instrutores i
       JOIN usuarios u ON u.id = i.usuario_id
      ORDER BY i.nome`
  );
  return resultado.linhas;
}

export async function buscarInstrutorPorId(
  id: string
): Promise<InstrutorRow | null> {
  const resultado = await executar<InstrutorRow>(
    `SELECT i.id, i.usuario_id, u.email, i.nome, i.telefone,
            i.criado_em, i.atualizado_em
       FROM instrutores i
       JOIN usuarios u ON u.id = i.usuario_id
      WHERE i.id = :id`,
    { id }
  );
  return resultado.linhas[0] ?? null;
}

export async function buscarInstrutorPorUsuarioId(
  usuarioId: string
): Promise<InstrutorRow | null> {
  const resultado = await executar<InstrutorRow>(
    `SELECT i.id, i.usuario_id, u.email, i.nome, i.telefone,
            i.criado_em, i.atualizado_em
       FROM instrutores i
       JOIN usuarios u ON u.id = i.usuario_id
      WHERE i.usuario_id = :usuario_id`,
    { usuario_id: usuarioId }
  );
  return resultado.linhas[0] ?? null;
}

export async function criarInstrutor(
  dados: {
    email: string;
    senhaPlana: string;
    nome: string;
    telefone?: string | null;
  },
  conn?: oracledb.Connection
): Promise<string> {
  const usuarioId = randomUUID();
  const instrutorId = randomUUID();
  const senhaHash = await gerarHashSenha(dados.senhaPlana);

  const sqlUsuario = `
    INSERT INTO usuarios (id, email, senha_hash, papel, ativo, mfa_ativo)
    VALUES (:id, :email, :senha_hash, 'instrutor', 1, 0)
  `;
  const bindsUsuario = { id: usuarioId, email: dados.email, senha_hash: senhaHash };

  const sqlInstrutor = `
    INSERT INTO instrutores (id, usuario_id, nome, telefone)
    VALUES (:id, :usuario_id, :nome, :telefone)
  `;
  const bindsInstrutor = {
    id: instrutorId,
    usuario_id: usuarioId,
    nome: dados.nome,
    telefone: dados.telefone ?? null,
  };

  if (conn) {
    await executarNaConexao(conn, sqlUsuario, bindsUsuario);
    await executarNaConexao(conn, sqlInstrutor, bindsInstrutor);
    return instrutorId;
  }

  await transacaoInstrutor(sqlUsuario, sqlInstrutor, bindsUsuario, bindsInstrutor);
  return instrutorId;
}

async function transacaoInstrutor(
  sqlUsuario: string,
  sqlInstrutor: string,
  bindsUsuario: Record<string, unknown>,
  bindsInstrutor: Record<string, unknown>
): Promise<void> {
  const { transacao } = await import('../../db/query.js');
  await transacao(async (conn) => {
    await executarNaConexao(conn, sqlUsuario, bindsUsuario);
    await executarNaConexao(conn, sqlInstrutor, bindsInstrutor);
  });
}