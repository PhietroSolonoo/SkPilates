import {
  ErroConflito,
  ErroNaoEncontrado,
  ErroPermissao,
  ErroValidacao,
} from '../../lib/errors.js';
import { buscarUsuarioPorEmail, type PapelUsuario } from '../auth/auth.repo.js';
import {
  buscarInstrutorPorId,
  criarInstrutor as criarInstrutorRepo,
  listarInstrutores as listarInstrutoresRepo,
  type InstrutorRow,
} from './instrutores.repo.js';

export interface Solicitante {
  id: string;
  papel: PapelUsuario;
}

export interface InstrutorPublico {
  id: string;
  nome: string;
  email: string;
  telefone: string | null;
}

export interface CriarInstrutorInput {
  nome: string;
  email: string;
  senha: string;
  telefone?: string | null;
}

function mapear(row: InstrutorRow): InstrutorPublico {
  return {
    id: row.ID,
    nome: row.NOME,
    email: row.EMAIL,
    telefone: row.TELEFONE,
  };
}

export async function listarInstrutores(
  _solicitante: Solicitante
): Promise<InstrutorPublico[]> {
  const rows = await listarInstrutoresRepo();
  return rows.map(mapear);
}

export async function buscarInstrutor(id: string): Promise<InstrutorPublico> {
  const row = await buscarInstrutorPorId(id);
  if (!row) throw new ErroNaoEncontrado('Instrutor nao encontrado');
  return mapear(row);
}

export async function criarInstrutor(
  solicitante: Solicitante,
  input: CriarInstrutorInput
): Promise<InstrutorPublico> {
  if (solicitante.papel !== 'administrador') {
    throw new ErroPermissao('Apenas administradores cadastram instrutores');
  }

  const nome = (input.nome ?? '').trim();
  if (!nome) throw new ErroValidacao('Nome e obrigatorio');

  const email = (input.email ?? '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    throw new ErroValidacao('E-mail invalido');
  }

  if (!input.senha || input.senha.length < 8) {
    throw new ErroValidacao('Senha deve ter pelo menos 8 caracteres');
  }

  const jaExiste = await buscarUsuarioPorEmail(email);
  if (jaExiste) throw new ErroConflito('Ja existe uma conta com este e-mail');

  const instrutorId = await criarInstrutorRepo({
    email,
    senhaPlana: input.senha,
    nome,
    telefone: input.telefone?.trim() || null,
  });

  const row = await buscarInstrutorPorId(instrutorId);
  return mapear(row!);
}