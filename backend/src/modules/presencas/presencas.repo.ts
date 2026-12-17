import { randomUUID } from 'node:crypto';
import oracledb from 'oracledb';
import { executar, executarNaConexao } from '../../db/query.js';

export type StatusPresenca =
  | 'pendente'
  | 'confirmada'
  | 'presente'
  | 'falta_avisada'
  | 'falta_nao_avisada'
  | 'reposicao';

export interface PresencaRow {
  ID: string;
  AULA_ID: string;
  AULA_DATA: Date;
  ALUNO_ID: string;
  ALUNO_NOME: string;
  STATUS: StatusPresenca;
  CONFIRMADO_EM: Date | null;
  REGISTRADO_POR: string | null;
  CRIADO_EM: Date;
  ATUALIZADO_EM: Date;
}

export async function listarPresencasPorAula(aulaId: string): Promise<PresencaRow[]> {
  const resultado = await executar<PresencaRow>(
    `SELECT p.id, p.aula_id, a.data AS aula_data, p.aluno_id, al.nome AS aluno_nome,
            p.status, p.confirmado_em, p.registrado_por, p.criado_em, p.atualizado_em
       FROM presencas p
       JOIN aulas a ON a.id = p.aula_id
       JOIN alunos al ON al.id = p.aluno_id
      WHERE p.aula_id = :aula_id
      ORDER BY al.nome`,
    { aula_id: aulaId }
  );
  return resultado.linhas;
}

export async function listarPresencasPorAluno(alunoId: string): Promise<PresencaRow[]> {
  const resultado = await executar<PresencaRow>(
    `SELECT p.id, p.aula_id, a.data AS aula_data, p.aluno_id, al.nome AS aluno_nome,
            p.status, p.confirmado_em, p.registrado_por, p.criado_em, p.atualizado_em
       FROM presencas p
       JOIN aulas a ON a.id = p.aula_id
       JOIN alunos al ON al.id = p.aluno_id
      WHERE p.aluno_id = :aluno_id
      ORDER BY a.data DESC`,
    { aluno_id: alunoId }
  );
  return resultado.linhas;
}

export async function buscarPresencaPorId(id: string): Promise<PresencaRow | null> {
  const resultado = await executar<PresencaRow>(
    `SELECT p.id, p.aula_id, a.data AS aula_data, p.aluno_id, al.nome AS aluno_nome,
            p.status, p.confirmado_em, p.registrado_por, p.criado_em, p.atualizado_em
       FROM presencas p
       JOIN aulas a ON a.id = p.aula_id
       JOIN alunos al ON al.id = p.aluno_id
      WHERE p.id = :id`,
    { id }
  );
  return resultado.linhas[0] ?? null;
}

export async function buscarPresencaPorAulaEAluno(
  aulaId: string,
  alunoId: string
): Promise<PresencaRow | null> {
  const resultado = await executar<PresencaRow>(
    `SELECT p.id, p.aula_id, a.data AS aula_data, p.aluno_id, al.nome AS aluno_nome,
            p.status, p.confirmado_em, p.registrado_por, p.criado_em, p.atualizado_em
       FROM presencas p
       JOIN aulas a ON a.id = p.aula_id
       JOIN alunos al ON al.id = p.aluno_id
      WHERE p.aula_id = :aula_id AND p.aluno_id = :aluno_id`,
    { aula_id: aulaId, aluno_id: alunoId }
  );
  return resultado.linhas[0] ?? null;
}

/**
 * Reserva vaga em uma aula de forma atomica:
 *  - trava a linha da aula com FOR UPDATE (serializa reservas na mesma aula);
 *  - verifica capacidade considerando presencas ativas;
 *  - cria ou atualiza a presenca.
 *
 * Tudo dentro da transacao ja aberta pelo chamador.
 */
export async function reservarVagaNaAula(
  conn: oracledb.Connection,
  dados: {
    aulaId: string;
    alunoId: string;
    status: StatusPresenca;
    registradoPor?: string | null;
    reposicaoId?: string | null;
  }
): Promise<{ presencaId: string; jaExistia: boolean }> {
  const trava = await executarNaConexao<{ CAPACIDADE: number }>(
    conn,
    `SELECT t.capacidade
       FROM aulas a
       JOIN turmas t ON t.id = a.turma_id
      WHERE a.id = :aula_id
        FOR UPDATE`,
    { aula_id: dados.aulaId }
  );
  const rowTrava = trava.linhas[0];
  if (!rowTrava) {
    throw new Error('Aula nao encontrada ao reservar vaga');
  }

  const contagem = await executarNaConexao<{ TOTAL: number }>(
    conn,
    `SELECT COUNT(*) AS total
       FROM presencas
      WHERE aula_id = :aula_id
        AND status IN ('confirmada', 'presente', 'reposicao')`,
    { aula_id: dados.aulaId }
  );
  const ocupadas = contagem.linhas[0]?.TOTAL ?? 0;

  const existente = await executarNaConexao<{ ID: string; STATUS: StatusPresenca }>(
    conn,
    `SELECT id, status FROM presencas WHERE aula_id = :aula_id AND aluno_id = :aluno_id`,
    { aula_id: dados.aulaId, aluno_id: dados.alunoId }
  );
  const atual = existente.linhas[0];

  const statusAtivos: StatusPresenca[] = ['confirmada', 'presente', 'reposicao'];
  const jaConta = atual && statusAtivos.includes(atual.STATUS);
  const novoStatusConta = statusAtivos.includes(dados.status);

  if (novoStatusConta && !jaConta && ocupadas >= rowTrava.CAPACIDADE) {
    const erro = new Error('CAPACIDADE_EXCEDIDA');
    (erro as { codigo?: string }).codigo = 'CAPACIDADE_EXCEDIDA';
    throw erro;
  }

  if (atual) {
    await executarNaConexao(
      conn,
      `UPDATE presencas
          SET status = :status,
              confirmado_em = CASE WHEN :status IN ('confirmada','presente','reposicao') THEN SYSTIMESTAMP ELSE confirmado_em END,
              registrado_por = COALESCE(:registrado_por, registrado_por)
        WHERE id = :id`,
      {
        id: atual.ID,
        status: dados.status,
        registrado_por: dados.registradoPor ?? null,
      }
    );
    return { presencaId: atual.ID, jaExistia: true };
  }

  const id = randomUUID();
  await executarNaConexao(
    conn,
    `INSERT INTO presencas (id, aula_id, aluno_id, status, confirmado_em, registrado_por)
     VALUES (
       :id, :aula_id, :aluno_id, :status,
       CASE WHEN :status IN ('confirmada','presente','reposicao') THEN SYSTIMESTAMP ELSE NULL END,
       :registrado_por
     )`,
    {
      id,
      aula_id: dados.aulaId,
      aluno_id: dados.alunoId,
      status: dados.status,
      registrado_por: dados.registradoPor ?? null,
    }
  );

  return { presencaId: id, jaExistia: false };
}