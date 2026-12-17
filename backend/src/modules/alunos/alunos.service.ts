import { env } from '../../config/env.js';
import { transacao } from '../../db/query.js';
import { registrarAuditoria } from '../../lib/auditoria.js';
import {
  criptografarDadoSensivel,
  descriptografarDadoSensivel,
} from '../../lib/crypto.js';
import {
  ErroConflito,
  ErroNaoEncontrado,
  ErroPermissao,
  ErroValidacao,
} from '../../lib/errors.js';
import { gerarHashSenha } from '../../lib/password.js';
import { gerarTokenSeguro, hashToken } from '../../lib/session.js';
import {
  buscarUsuarioPorEmail,
  inserirRecuperacaoSenha,
  revogarSessoesDoUsuario,
  type PapelUsuario,
} from '../auth/auth.repo.js';
import {
  anonimizarAluno as anonimizarAlunoRepo,
  atualizarAlunoBasico as atualizarAlunoBasicoRepo,
  atualizarDadosSaude,
  buscarAlunoPorId,
  buscarAlunoPorUsuarioId,
  buscarDadosSaude,
  criarAluno,
  criarUsuarioAluno,
  inserirConsentimentoLgpd,
  instrutorTemAluno,
  listarAlunosDoInstrutor,
  listarConsentimentos,
  listarTodosAlunos,
  type AlunoRow,
  type ConsentimentoRow,
} from './alunos.repo.js';

const TTL_PRIMEIRO_ACESSO_MINUTOS = 60;
const TEXTO_LGPD_VERSAO_PADRAO = '1.0';

export interface Solicitante {
  id: string;
  papel: PapelUsuario;
}

export interface CadastroAlunoInput {
  nome: string;
  email: string;
  telefone?: string | null;
  dataNascimento?: string | null;
  responsavelNome?: string | null;
  responsavelTelefone?: string | null;
  dadosSaude?: string | null;
  observacoes?: string | null;
  aceiteLgpd: boolean;
  textoVersaoLgpd?: string;
}

export interface AlunoPublico {
  id: string;
  nome: string;
  email: string;
  telefone: string | null;
  dataNascimento: Date | null;
  responsavelNome: string | null;
  responsavelTelefone: string | null;
  ativo: boolean;
}

export interface AtualizarAlunoBasicoInput {
  nome?: string;
  telefone?: string | null;
  dataNascimento?: string | null;
  responsavelNome?: string | null;
  responsavelTelefone?: string | null;
}

export interface DadosSaudeInput {
  dadosSaude?: string | null;
  observacoes?: string | null;
}

function mapearAluno(row: AlunoRow): AlunoPublico {
  return {
    id: row.ID,
    nome: row.NOME,
    email: row.EMAIL,
    telefone: row.TELEFONE,
    dataNascimento: row.DATA_NASCIMENTO,
    responsavelNome: row.RESPONSAVEL_NOME,
    responsavelTelefone: row.RESPONSAVEL_TELEFONE,
    ativo: row.ATIVO === 1,
  };
}

function parseDataNascimento(valor?: string | null): Date | null {
  if (!valor) return null;
  const data = new Date(`${valor}T00:00:00`);
  if (Number.isNaN(data.getTime())) {
    throw new ErroValidacao('Data de nascimento invalida');
  }
  return data;
}

function calcularIdade(dataNascimento: Date): number {
  const hoje = new Date();
  let idade = hoje.getFullYear() - dataNascimento.getFullYear();
  const mes = hoje.getMonth() - dataNascimento.getMonth();
  if (mes < 0 || (mes === 0 && hoje.getDate() < dataNascimento.getDate())) {
    idade--;
  }
  return idade;
}

function exigirResponsavelSeMenor(
  dataNascimento: Date | null,
  responsavelNome: string | null,
  responsavelTelefone: string | null
): void {
  if (!dataNascimento) return;
  if (calcularIdade(dataNascimento) < 18) {
    if (!responsavelNome || !responsavelTelefone) {
      throw new ErroValidacao(
        'Para alunos menores de 18 anos, informe nome e telefone do responsavel'
      );
    }
  }
}

async function garantirLeitura(solicitante: Solicitante, aluno: AlunoRow): Promise<void> {
  if (solicitante.papel === 'administrador') return;

  if (solicitante.papel === 'aluno') {
    if (aluno.USUARIO_ID !== solicitante.id) {
      throw new ErroPermissao('Voce nao pode acessar dados de outro aluno');
    }
    return;
  }

  if (solicitante.papel === 'instrutor') {
    const pertence = await instrutorTemAluno(solicitante.id, aluno.ID);
    if (!pertence) {
      throw new ErroPermissao('Voce nao leciona para este aluno');
    }
    return;
  }

  throw new ErroPermissao('Acesso negado');
}

export async function cadastrarAluno(
  input: CadastroAlunoInput
): Promise<{ alunoId: string; usuarioId: string }> {
  if (!input.aceiteLgpd) {
    throw new ErroValidacao('E necessario aceitar a Politica de Privacidade');
  }

  const nome = (input.nome ?? '').trim();
  if (!nome) throw new ErroValidacao('Nome e obrigatorio');

  const email = (input.email ?? '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    throw new ErroValidacao('E-mail invalido');
  }

  const jaExiste = await buscarUsuarioPorEmail(email);
  if (jaExiste) {
    throw new ErroConflito('Ja existe uma conta com este e-mail');
  }

  const dataNascimento = parseDataNascimento(input.dataNascimento);
  const responsavelNome = input.responsavelNome?.trim() || null;
  const responsavelTelefone = input.responsavelTelefone?.trim() || null;
  exigirResponsavelSeMenor(dataNascimento, responsavelNome, responsavelTelefone);

  const dadosSaudeTexto = input.dadosSaude?.trim() || '';
  const observacoesTexto = input.observacoes?.trim() || '';
  const dadosSaudeCifrados = dadosSaudeTexto
    ? criptografarDadoSensivel(dadosSaudeTexto)
    : null;
  const observacoesCifradas = observacoesTexto
    ? criptografarDadoSensivel(observacoesTexto)
    : null;

  const textoVersao = input.textoVersaoLgpd?.trim() || TEXTO_LGPD_VERSAO_PADRAO;
  const senhaAleatoria = gerarTokenSeguro(48);
  const senhaHash = await gerarHashSenha(senhaAleatoria);

  const resultado = await transacao(async (conn) => {
    const usuarioId = await criarUsuarioAluno(email, senhaHash, conn);
    const alunoId = await criarAluno(
      {
        usuarioId,
        nome,
        telefone: input.telefone?.trim() || null,
        dataNascimento,
        responsavelNome,
        responsavelTelefone,
        dadosSaudeCifrados,
        observacoesCifradas,
      },
      conn
    );

    await inserirConsentimentoLgpd(
      {
        alunoId,
        finalidade: 'tratamento_dados_pessoais',
        baseLegal: 'consentimento',
        textoVersao,
      },
      conn
    );

    if (dadosSaudeCifrados) {
      await inserirConsentimentoLgpd(
        {
          alunoId,
          finalidade: 'tratamento_dado_saude',
          baseLegal: 'consentimento',
          textoVersao,
        },
        conn
      );
    }

    await registrarAuditoria(
      {
        usuarioId,
        acao: 'cadastro_aluno',
        entidade: 'alunos',
        entidadeId: alunoId,
      },
      conn
    );

    return { alunoId, usuarioId };
  });

  const token = gerarTokenSeguro();
  const expiraEm = new Date(Date.now() + TTL_PRIMEIRO_ACESSO_MINUTOS * 60 * 1000);
  await inserirRecuperacaoSenha({
    usuarioId: resultado.usuarioId,
    tokenHash: hashToken(token),
    expiraEm,
  });

  if (env.NODE_ENV !== 'production') {
    console.log(
      `[MAIL] Primeiro acesso para ${email}: token=${token} (expira em ${TTL_PRIMEIRO_ACESSO_MINUTOS} min)`
    );
  }

  return resultado;
}

export async function listarAlunos(solicitante: Solicitante): Promise<AlunoPublico[]> {
  if (solicitante.papel === 'administrador') {
    const todos = await listarTodosAlunos();
    return todos.map(mapearAluno);
  }

  if (solicitante.papel === 'instrutor') {
    const doInstrutor = await listarAlunosDoInstrutor(solicitante.id);
    return doInstrutor.map(mapearAluno);
  }

  throw new ErroPermissao('Alunos nao podem listar a base de alunos');
}

export async function buscarAluno(
  solicitante: Solicitante,
  alunoId: string
): Promise<AlunoPublico> {
  const row = await buscarAlunoPorId(alunoId);
  if (!row) throw new ErroNaoEncontrado('Aluno nao encontrado');

  await garantirLeitura(solicitante, row);
  return mapearAluno(row);
}

export async function obterMeuAluno(usuarioId: string): Promise<AlunoPublico> {
  const row = await buscarAlunoPorUsuarioId(usuarioId);
  if (!row) throw new ErroNaoEncontrado('Cadastro de aluno nao encontrado');
  return mapearAluno(row);
}

export async function atualizarAlunoBasico(
  solicitante: Solicitante,
  alunoId: string,
  dados: AtualizarAlunoBasicoInput
): Promise<AlunoPublico> {
  const row = await buscarAlunoPorId(alunoId);
  if (!row) throw new ErroNaoEncontrado('Aluno nao encontrado');

  if (solicitante.papel === 'instrutor') {
    throw new ErroPermissao('Instrutores nao alteram cadastro de alunos');
  }
  if (solicitante.papel === 'aluno' && row.USUARIO_ID !== solicitante.id) {
    throw new ErroPermissao('Voce so pode alterar o proprio cadastro');
  }

  const nome = (dados.nome ?? row.NOME).trim();
  if (!nome) throw new ErroValidacao('Nome e obrigatorio');

  const telefone =
    dados.telefone !== undefined
      ? dados.telefone?.trim() || null
      : row.TELEFONE;

  const dataNascimento =
    dados.dataNascimento !== undefined
      ? parseDataNascimento(dados.dataNascimento)
      : row.DATA_NASCIMENTO;

  const responsavelNome =
    dados.responsavelNome !== undefined
      ? dados.responsavelNome?.trim() || null
      : row.RESPONSAVEL_NOME;

  const responsavelTelefone =
    dados.responsavelTelefone !== undefined
      ? dados.responsavelTelefone?.trim() || null
      : row.RESPONSAVEL_TELEFONE;

  exigirResponsavelSeMenor(dataNascimento, responsavelNome, responsavelTelefone);

  await atualizarAlunoBasicoRepo(alunoId, {
    nome,
    telefone,
    dataNascimento,
    responsavelNome,
    responsavelTelefone,
  });

  await registrarAuditoria({
    usuarioId: solicitante.id,
    acao: 'atualizar_aluno_basico',
    entidade: 'alunos',
    entidadeId: alunoId,
  });

  const atualizado = await buscarAlunoPorId(alunoId);
  return mapearAluno(atualizado!);
}

export async function lerDadosSaude(
  solicitante: Solicitante,
  alunoId: string
): Promise<{ dadosSaude: string | null; observacoes: string | null }> {
  const row = await buscarAlunoPorId(alunoId);
  if (!row) throw new ErroNaoEncontrado('Aluno nao encontrado');

  await garantirLeitura(solicitante, row);

  const saude = await buscarDadosSaude(alunoId);
  const dadosSaude = saude?.DADOS_SAUDE_CRIPTOGRAFADOS
    ? descriptografarDadoSensivel(saude.DADOS_SAUDE_CRIPTOGRAFADOS)
    : null;
  const observacoes = saude?.OBSERVACOES_CRIPTOGRAFADAS
    ? descriptografarDadoSensivel(saude.OBSERVACOES_CRIPTOGRAFADAS)
    : null;

  await registrarAuditoria({
    usuarioId: solicitante.id,
    acao: 'ler_dado_saude',
    entidade: 'alunos',
    entidadeId: alunoId,
  });

  return { dadosSaude, observacoes };
}

export async function atualizarDadosSaudeAluno(
  solicitante: Solicitante,
  alunoId: string,
  input: DadosSaudeInput
): Promise<{ dadosSaude: string | null; observacoes: string | null }> {
  const row = await buscarAlunoPorId(alunoId);
  if (!row) throw new ErroNaoEncontrado('Aluno nao encontrado');

  if (solicitante.papel === 'instrutor') {
    throw new ErroPermissao('Instrutores nao editam dados de saude');
  }
  if (solicitante.papel === 'aluno' && row.USUARIO_ID !== solicitante.id) {
    throw new ErroPermissao('Voce so pode alterar os proprios dados de saude');
  }

  const dadosSaudeTexto = input.dadosSaude?.trim() || '';
  const observacoesTexto = input.observacoes?.trim() || '';

  const dadosSaudeCifrados = dadosSaudeTexto
    ? criptografarDadoSensivel(dadosSaudeTexto)
    : null;
  const observacoesCifradas = observacoesTexto
    ? criptografarDadoSensivel(observacoesTexto)
    : null;

  await atualizarDadosSaude(alunoId, dadosSaudeCifrados, observacoesCifradas);

  await registrarAuditoria({
    usuarioId: solicitante.id,
    acao: 'atualizar_dado_saude',
    entidade: 'alunos',
    entidadeId: alunoId,
  });

  return {
    dadosSaude: dadosSaudeTexto || null,
    observacoes: observacoesTexto || null,
  };
}

export async function listarConsentimentosAluno(
  solicitante: Solicitante,
  alunoId: string
): Promise<ConsentimentoRow[]> {
  const row = await buscarAlunoPorId(alunoId);
  if (!row) throw new ErroNaoEncontrado('Aluno nao encontrado');

  if (solicitante.papel === 'administrador') {
    return listarConsentimentos(alunoId);
  }
  if (solicitante.papel === 'aluno' && row.USUARIO_ID === solicitante.id) {
    return listarConsentimentos(alunoId);
  }
  throw new ErroPermissao('Acesso negado aos consentimentos deste aluno');
}

export async function anonimizarAluno(
  solicitante: Solicitante,
  alunoId: string
): Promise<void> {
  if (solicitante.papel !== 'administrador') {
    throw new ErroPermissao('Apenas administradores podem anonimizar cadastros');
  }

  const row = await buscarAlunoPorId(alunoId);
  if (!row) throw new ErroNaoEncontrado('Aluno nao encontrado');

  await transacao(async (conn) => {
    await anonimizarAlunoRepo(alunoId, conn);
    await revogarSessoesDoUsuario(row.USUARIO_ID, conn);
    await registrarAuditoria(
      {
        usuarioId: solicitante.id,
        acao: 'anonimizar_aluno',
        entidade: 'alunos',
        entidadeId: alunoId,
      },
      conn
    );
  });
}