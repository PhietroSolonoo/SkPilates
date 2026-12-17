import { createHmac, timingSafeEqual } from 'node:crypto';
import { authenticator } from 'otplib';
import { env } from '../../config/env.js';
import { transacao } from '../../db/query.js';
import { registrarAuditoria } from '../../lib/auditoria.js';
import { descriptografarDadoSensivel } from '../../lib/crypto.js';
import {
  ErroAplicacao,
  ErroAutenticacao,
  ErroValidacao,
} from '../../lib/errors.js';
import { gerarHashSenha, verificarSenha } from '../../lib/password.js';
import {
  calcularExpiracaoSessao,
  gerarTokenSeguro,
  hashToken,
} from '../../lib/session.js';
import {
  atualizarSenhaHash,
  atualizarUltimoLogin,
  buscarRecuperacaoPorHash,
  buscarSessaoAtivaPorHash,
  buscarUsuarioPorEmail,
  buscarUsuarioPorId,
  contarTentativasFalhasRecentes,
  inserirRecuperacaoSenha,
  inserirSessao,
  marcarRecuperacaoUsada,
  registrarTentativaLogin,
  revogarSessaoPorId,
  revogarSessoesDoUsuario,
  type PapelUsuario,
  type UsuarioRow,
} from './auth.repo.js';

const LIMITE_TENTATIVAS_FALHAS = 5;
const JANELA_TENTATIVAS_MINUTOS = 15;
const TTL_DESAFIO_MFA_MS = 5 * 60 * 1000;
const TTL_RECUPERACAO_MINUTOS = 60;

export interface UsuarioPublico {
  id: string;
  email: string;
  papel: PapelUsuario;
}

export interface ResultadoLogin {
  requerMfa: boolean;
  desafioMfa?: string;
  token?: string;
  expiraEm?: Date;
  usuario?: UsuarioPublico;
}

function montarUsuarioPublico(usuario: UsuarioRow): UsuarioPublico {
  return {
    id: usuario.ID,
    email: usuario.EMAIL,
    papel: usuario.PAPEL,
  };
}

function chaveHmac(): Buffer {
  return Buffer.from(env.TOKEN_SECRET, 'base64');
}

function gerarDesafioMfa(usuarioId: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: usuarioId,
      tipo: 'mfa',
      exp: Date.now() + TTL_DESAFIO_MFA_MS,
    })
  ).toString('base64url');

  const assinatura = createHmac('sha256', chaveHmac())
    .update(payload)
    .digest('base64url');

  return `${payload}.${assinatura}`;
}

function validarDesafioMfa(desafio: string): string {
  const partes = desafio.split('.');
  if (partes.length !== 2) {
    throw new ErroAutenticacao('Desafio MFA invalido');
  }

  const [payload, assinaturaRecebida] = partes;
  const assinaturaEsperada = createHmac('sha256', chaveHmac())
    .update(payload)
    .digest('base64url');

  const a = Buffer.from(assinaturaRecebida);
  const b = Buffer.from(assinaturaEsperada);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new ErroAutenticacao('Desafio MFA invalido');
  }

  try {
    const dados = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: string;
      tipo?: string;
      exp?: number;
    };

    if (
      dados.tipo !== 'mfa' ||
      typeof dados.sub !== 'string' ||
      typeof dados.exp !== 'number' ||
      Date.now() > dados.exp
    ) {
      throw new ErroAutenticacao('Desafio MFA expirado ou invalido');
    }

    return dados.sub;
  } catch {
    throw new ErroAutenticacao('Desafio MFA invalido');
  }
}

async function criarSessaoParaUsuario(
  usuario: UsuarioRow,
  ip?: string | null,
  userAgent?: string | null
): Promise<{ token: string; expiraEm: Date }> {
  const token = gerarTokenSeguro();
  const tokenHash = hashToken(token);
  const expiraEm = calcularExpiracaoSessao(env.SESSION_TTL_HORAS);

  await transacao(async (conn) => {
    await inserirSessao(
      {
        usuarioId: usuario.ID,
        tokenHash,
        expiraEm,
        ip: ip ?? null,
        userAgent: userAgent ?? null,
      },
      conn
    );
    await atualizarUltimoLogin(usuario.ID, conn);
  });

  await registrarAuditoria({
    usuarioId: usuario.ID,
    acao: 'login',
    entidade: 'usuarios',
    entidadeId: usuario.ID,
    ip: ip ?? null,
    userAgent: userAgent ?? null,
  });

  return { token, expiraEm };
}

export async function login(
  email: string,
  senha: string,
  ip?: string | null,
  userAgent?: string | null
): Promise<ResultadoLogin> {
  const emailNormalizado = email.trim().toLowerCase();
  const emailHash = hashToken(emailNormalizado);

  const falhas = await contarTentativasFalhasRecentes(
    emailHash,
    JANELA_TENTATIVAS_MINUTOS
  );
  if (falhas >= LIMITE_TENTATIVAS_FALHAS) {
    throw new ErroAplicacao(
      429,
      'muitas_tentativas',
      'Muitas tentativas de login. Tente novamente em alguns minutos.'
    );
  }

  const usuario = await buscarUsuarioPorEmail(emailNormalizado);
  if (!usuario || usuario.ATIVO !== 1) {
    await registrarTentativaLogin({ emailHash, ip, sucesso: false });
    throw new ErroAutenticacao('E-mail ou senha invalidos');
  }

  const senhaConfere = await verificarSenha(usuario.SENHA_HASH, senha);
  if (!senhaConfere) {
    await registrarTentativaLogin({ emailHash, ip, sucesso: false });
    throw new ErroAutenticacao('E-mail ou senha invalidos');
  }

  if (usuario.PAPEL === 'administrador' && usuario.MFA_ATIVO === 1) {
    await registrarTentativaLogin({ emailHash, ip, sucesso: true });
    return {
      requerMfa: true,
      desafioMfa: gerarDesafioMfa(usuario.ID),
    };
  }

  await registrarTentativaLogin({ emailHash, ip, sucesso: true });
  const { token, expiraEm } = await criarSessaoParaUsuario(usuario, ip, userAgent);

  return {
    requerMfa: false,
    token,
    expiraEm,
    usuario: montarUsuarioPublico(usuario),
  };
}

export async function validarMfa(
  desafioMfa: string,
  codigo: string,
  ip?: string | null,
  userAgent?: string | null
): Promise<{ token: string; expiraEm: Date; usuario: UsuarioPublico }> {
  const usuarioId = validarDesafioMfa(desafioMfa);
  const usuario = await buscarUsuarioPorId(usuarioId);

  if (!usuario || usuario.ATIVO !== 1) {
    throw new ErroAutenticacao('Usuario indisponivel');
  }

  if (
    usuario.PAPEL !== 'administrador' ||
    usuario.MFA_ATIVO !== 1 ||
    !usuario.MFA_SEGREDO_CRIPTOGRAFADO
  ) {
    throw new ErroAutenticacao('MFA nao configurado para este usuario');
  }

  const segredo = descriptografarDadoSensivel(usuario.MFA_SEGREDO_CRIPTOGRAFADO);
  const codigoValido = authenticator.verify({ token: codigo.trim(), secret: segredo });

  if (!codigoValido) {
    await registrarAuditoria({
      usuarioId: usuario.ID,
      acao: 'mfa_invalido',
      entidade: 'usuarios',
      entidadeId: usuario.ID,
      ip: ip ?? null,
      userAgent: userAgent ?? null,
    });
    throw new ErroAutenticacao('Codigo MFA invalido');
  }

  const { token, expiraEm } = await criarSessaoParaUsuario(usuario, ip, userAgent);

  return {
    token,
    expiraEm,
    usuario: montarUsuarioPublico(usuario),
  };
}

export async function logout(
  sessaoId: string,
  usuarioId: string,
  ip?: string | null,
  userAgent?: string | null
): Promise<void> {
  await revogarSessaoPorId(sessaoId);
  await registrarAuditoria({
    usuarioId,
    acao: 'logout',
    entidade: 'sessoes',
    entidadeId: sessaoId,
    ip: ip ?? null,
    userAgent: userAgent ?? null,
  });
}

export async function obterUsuarioPorToken(
  token: string
): Promise<{ usuario: UsuarioRow; sessaoId: string } | null> {
  const tokenHash = hashToken(token);
  const sessao = await buscarSessaoAtivaPorHash(tokenHash);
  if (!sessao) return null;

  const usuario = await buscarUsuarioPorId(sessao.USUARIO_ID);
  if (!usuario || usuario.ATIVO !== 1) return null;

  return { usuario, sessaoId: sessao.ID };
}

export async function solicitarRecuperacaoSenha(
  email: string,
  ip?: string | null,
  userAgent?: string | null
): Promise<void> {
  const emailNormalizado = email.trim().toLowerCase();
  const usuario = await buscarUsuarioPorEmail(emailNormalizado);

  // Sempre retorna sem erro, mesmo se o e-mail nao existir (anti-enumeracao).
  if (!usuario || usuario.ATIVO !== 1) return;

  const token = gerarTokenSeguro();
  const tokenHash = hashToken(token);
  const expiraEm = new Date(Date.now() + TTL_RECUPERACAO_MINUTOS * 60 * 1000);

  await inserirRecuperacaoSenha({
    usuarioId: usuario.ID,
    tokenHash,
    expiraEm,
  });

  await registrarAuditoria({
    usuarioId: usuario.ID,
    acao: 'solicitar_recuperacao_senha',
    entidade: 'usuarios',
    entidadeId: usuario.ID,
    ip: ip ?? null,
    userAgent: userAgent ?? null,
  });

  // Stub de envio de e-mail para desenvolvimento.
  // Em producao, trocar por integracao real de envio.
  if (env.NODE_ENV !== 'production') {
    console.log(
      `[MAIL] Recuperacao de senha para ${usuario.EMAIL}: token=${token} (expira em ${TTL_RECUPERACAO_MINUTOS} min)`
    );
  }
}

export async function redefinirSenha(
  token: string,
  novaSenha: string,
  ip?: string | null,
  userAgent?: string | null
): Promise<void> {
  if (novaSenha.length < 8) {
    throw new ErroValidacao('A nova senha deve ter pelo menos 8 caracteres');
  }

  const tokenHash = hashToken(token);
  const recuperacao = await buscarRecuperacaoPorHash(tokenHash);
  if (!recuperacao) {
    throw new ErroValidacao('Token invalido ou expirado');
  }

  const novoHash = await gerarHashSenha(novaSenha);

  await transacao(async (conn) => {
    await atualizarSenhaHash(recuperacao.USUARIO_ID, novoHash, conn);
    await marcarRecuperacaoUsada(recuperacao.ID, conn);
    await revogarSessoesDoUsuario(recuperacao.USUARIO_ID, conn);
  });

  await registrarAuditoria({
    usuarioId: recuperacao.USUARIO_ID,
    acao: 'redefinir_senha',
    entidade: 'usuarios',
    entidadeId: recuperacao.USUARIO_ID,
    ip: ip ?? null,
    userAgent: userAgent ?? null,
  });
}