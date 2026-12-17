import { randomUUID } from 'node:crypto';
import oracledb from 'oracledb';
import { executar, executarNaConexao } from '../../db/query.js';

export interface AlunoRow {
  ID: string;
  USUARIO_ID: string;
  EMAIL: string;
  NOME: string;
  TELEFONE: string | null;
  DATA_NASCIMENTO: Date | null;
  RESPONSAVEL_NOME: string | null;
  RESPONSAVEL_TELEFONE: string | null;
  ATIVO: number;
  CRIADO_EM: Date;
  ATUALIZADO_EM: Date;
}

export interface AlunoSaudeRow {
  ID: string;
  DADOS_SAUDE_CRIPTOGRAFADOS: Buffer | null;
  OBSERVACOES_CRIPTOGRAFADAS: Buffer | null;
}

export interface ConsentimentoRow {
  ID: string;
  FINALIDADE: string;
  BASE_LEGAL: string;
  TEXTO_VERSAO: string;
  ACEITO_EM: Date;
  REVOGADO_EM: Date | null;
}

async function paraBuffer(
  valor: Buffer | oracledb.Lob | null
): Promise<Buffer | null> {
  if (!valor) return null;
  if (Buffer.isBuffer(valor)) return valor;
  if (typeof (valor as { getData?: unknown }).getData === 'function') {
    return (await (valor as oracledb.Lob).getData()) as Buffer;
  }
  return valor as unknown as Buffer;
}

export async function criarUsuarioAluno(
  email: string,
  senhaHash: string,
  conn?: oracledb.Connection
): Promise<string> {
  const id = randomUUID();
  const sql = `
    INSERT INTO usuarios (id, email, senha_hash, papel, ativo, mfa_ativo)
    VALUES (:id, :email, :senha_hash, 'aluno', 1, 0)
  `;
  const binds = { id, email, senha_hash: senhaHash };

  if (conn) {
    await executarNaConexao(conn, sql, binds);
    return id;
  }
  await executar(sql, binds);
  return id;
}

export async function criarAluno(
  dados: {
    usuarioId: string;
    nome: string;
    telefone?: string | null;
    dataNascimento?: Date | null;
    responsavelNome?: string | null;
    responsavelTelefone?: string | null;
    dadosSaudeCifrados?: Buffer | null;
    observacoesCifradas?: Buffer | null;
  },
  conn?: oracledb.Connection
): Promise<string> {
  const id = randomUUID();
  const sql = `
    INSERT INTO alunos (
      id, usuario_id, nome, telefone, data_nascimento,
      responsavel_nome, responsavel_telefone,
      dados_saude_criptografados, observacoes_criptografadas, ativo
    ) VALUES (
      :id, :usuario_id, :nome, :telefone, :data_nascimento,
      :responsavel_nome, :responsavel_telefone,
      :dados_saude, :observacoes, 1
    )
  `;
  const binds = {
    id,
    usuario_id: dados.usuarioId,
    nome: dados.nome,
    telefone: dados.telefone ?? null,
    data_nascimento: dados.dataNascimento ?? null,
    responsavel_nome: dados.responsavelNome ?? null,
    responsavel_telefone: dados.responsavelTelefone ?? null,
    dados_saude: dados.dadosSaudeCifrados ?? null,
    observacoes: dados.observacoesCifradas ?? null,
  };

  if (conn) {
    await executarNaConexao(conn, sql, binds);
    return id;
  }
  await executar(sql, binds);
  return id;
}

export async function buscarAlunoPorId(id: string): Promise<AlunoRow | null> {
  const resultado = await executar<AlunoRow>(
    `SELECT a.id, a.usuario_id, u.email, a.nome, a.telefone,
            a.data_nascimento, a.responsavel_nome, a.responsavel_telefone,
            a.ativo, a.criado_em, a.atualizado_em
       FROM alunos a
       JOIN usuarios u ON u.id = a.usuario_id
      WHERE a.id = :id`,
    { id }
  );
  return resultado.linhas[0] ?? null;
}

export async function buscarAlunoPorUsuarioId(
  usuarioId: string
): Promise<AlunoRow | null> {
  const resultado = await executar<AlunoRow>(
    `SELECT a.id, a.usuario_id, u.email, a.nome, a.telefone,
            a.data_nascimento, a.responsavel_nome, a.responsavel_telefone,
            a.ativo, a.criado_em, a.atualizado_em
       FROM alunos a
       JOIN usuarios u ON u.id = a.usuario_id
      WHERE a.usuario_id = :usuario_id`,
    { usuario_id: usuarioId }
  );
  return resultado.linhas[0] ?? null;
}

export async function listarTodosAlunos(): Promise<AlunoRow[]> {
  const resultado = await executar<AlunoRow>(
    `SELECT a.id, a.usuario_id, u.email, a.nome, a.telefone,
            a.data_nascimento, a.responsavel_nome, a.responsavel_telefone,
            a.ativo, a.criado_em, a.atualizado_em
       FROM alunos a
       JOIN usuarios u ON u.id = a.usuario_id
      ORDER BY a.nome`
  );
  return resultado.linhas;
}

export async function listarAlunosDoInstrutor(
  usuarioInstrutorId: string
): Promise<AlunoRow[]> {
  const resultado = await executar<AlunoRow>(
    `SELECT DISTINCT a.id, a.usuario_id, u.email, a.nome, a.telefone,
            a.data_nascimento, a.responsavel_nome, a.responsavel_telefone,
            a.ativo, a.criado_em, a.atualizado_em
       FROM alunos a
       JOIN usuarios u ON u.id = a.usuario_id
       JOIN matriculas m ON m.aluno_id = a.id AND m.ativo = 1
       JOIN turmas t ON t.id = m.turma_id AND t.ativo = 1
       JOIN instrutores i ON i.id = t.instrutor_id
      WHERE i.usuario_id = :usuario_id
      ORDER BY a.nome`,
    { usuario_id: usuarioInstrutorId }
  );
  return resultado.linhas;
}

export async function instrutorTemAluno(
  usuarioInstrutorId: string,
  alunoId: string
): Promise<boolean> {
  const resultado = await executar<{ TOTAL: number }>(
    `SELECT COUNT(*) AS total
       FROM matriculas m
       JOIN turmas t ON t.id = m.turma_id AND t.ativo = 1
       JOIN instrutores i ON i.id = t.instrutor_id
      WHERE m.aluno_id = :aluno_id
        AND m.ativo = 1
        AND i.usuario_id = :usuario_id`,
    { aluno_id: alunoId, usuario_id: usuarioInstrutorId }
  );
  return (resultado.linhas[0]?.TOTAL ?? 0) > 0;
}

export async function atualizarAlunoBasico(
  alunoId: string,
  dados: {
    nome: string;
    telefone: string | null;
    dataNascimento: Date | null;
    responsavelNome: string | null;
    responsavelTelefone: string | null;
  },
  conn?: oracledb.Connection
): Promise<void> {
  const sql = `
    UPDATE alunos
       SET nome = :nome,
           telefone = :telefone,
           data_nascimento = :data_nascimento,
           responsavel_nome = :responsavel_nome,
           responsavel_telefone = :responsavel_telefone
     WHERE id = :id
  `;
  const binds = {
    id: alunoId,
    nome: dados.nome,
    telefone: dados.telefone,
    data_nascimento: dados.dataNascimento,
    responsavel_nome: dados.responsavelNome,
    responsavel_telefone: dados.responsavelTelefone,
  };

  if (conn) {
    await executarNaConexao(conn, sql, binds);
    return;
  }
  await executar(sql, binds);
}

export async function buscarDadosSaude(
  alunoId: string
): Promise<AlunoSaudeRow | null> {
  const resultado = await executar<{
    ID: string;
    DADOS_SAUDE_CRIPTOGRAFADOS: Buffer | oracledb.Lob | null;
    OBSERVACOES_CRIPTOGRAFADAS: Buffer | oracledb.Lob | null;
  }>(
    `SELECT id, dados_saude_criptografados, observacoes_criptografadas
       FROM alunos
      WHERE id = :id`,
    { id: alunoId }
  );
  const row = resultado.linhas[0];
  if (!row) return null;

  return {
    ID: row.ID,
    DADOS_SAUDE_CRIPTOGRAFADOS: await paraBuffer(row.DADOS_SAUDE_CRIPTOGRAFADOS),
    OBSERVACOES_CRIPTOGRAFADAS: await paraBuffer(row.OBSERVACOES_CRIPTOGRAFADAS),
  };
}

export async function atualizarDadosSaude(
  alunoId: string,
  dadosCifrados: Buffer | null,
  observacoesCifradas: Buffer | null,
  conn?: oracledb.Connection
): Promise<void> {
  const sql = `
    UPDATE alunos
       SET dados_saude_criptografados = :dados_saude,
           observacoes_criptografadas = :observacoes
     WHERE id = :id
  `;
  const binds = {
    id: alunoId,
    dados_saude: dadosCifrados,
    observacoes: observacoesCifradas,
  };

  if (conn) {
    await executarNaConexao(conn, sql, binds);
    return;
  }
  await executar(sql, binds);
}

export async function anonimizarAluno(
  alunoId: string,
  conn?: oracledb.Connection
): Promise<void> {
  const sql = `
    UPDATE alunos
       SET nome = 'Aluno anonimizado',
           telefone = NULL,
           data_nascimento = NULL,
           responsavel_nome = NULL,
           responsavel_telefone = NULL,
           dados_saude_criptografados = NULL,
           observacoes_criptografadas = NULL,
           ativo = 0
     WHERE id = :id
  `;

  if (conn) {
    await executarNaConexao(conn, sql, { id: alunoId });
    return;
  }
  await executar(sql, { id: alunoId });
}

export async function inserirConsentimentoLgpd(
  dados: {
    alunoId: string;
    finalidade: string;
    baseLegal: string;
    textoVersao: string;
  },
  conn?: oracledb.Connection
): Promise<string> {
  const id = randomUUID();
  const sql = `
    INSERT INTO consentimentos_lgpd (
      id, aluno_id, finalidade, base_legal, texto_versao, aceito_em
    ) VALUES (
      :id, :aluno_id, :finalidade, :base_legal, :texto_versao, SYSTIMESTAMP
    )
  `;
  const binds = {
    id,
    aluno_id: dados.alunoId,
    finalidade: dados.finalidade,
    base_legal: dados.baseLegal,
    texto_versao: dados.textoVersao,
  };

  if (conn) {
    await executarNaConexao(conn, sql, binds);
    return id;
  }
  await executar(sql, binds);
  return id;
}

export async function listarConsentimentos(
  alunoId: string
): Promise<ConsentimentoRow[]> {
  const resultado = await executar<ConsentimentoRow>(
    `SELECT id, finalidade, base_legal, texto_versao, aceito_em, revogado_em
       FROM consentimentos_lgpd
      WHERE aluno_id = :aluno_id
      ORDER BY aceito_em DESC`,
    { aluno_id: alunoId }
  );
  return resultado.linhas;
}