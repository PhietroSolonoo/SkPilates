import { randomUUID } from 'node:crypto';
import { inicializarPool, fecharPool } from '../src/db/pool.js';
import { executar } from '../src/db/query.js';
import { gerarHashSenha } from '../src/lib/password.js';

const email = 'aluno.teste@exemplo.com';
const senha = 'SenhaTeste123!';

await inicializarPool();

try {
  const busca = await executar<{ ID: string }>(
    'SELECT id FROM usuarios WHERE email = :email',
    { email }
  );

  if (busca.linhas[0]) {
    await executar('DELETE FROM sessoes WHERE usuario_id = :id', {
      id: busca.linhas[0].ID,
    });
    await executar('DELETE FROM auditoria WHERE usuario_id = :id', {
      id: busca.linhas[0].ID,
    });
    await executar('DELETE FROM usuarios WHERE id = :id', {
      id: busca.linhas[0].ID,
    });
  }

  const usuarioId = randomUUID();
  const alunoId = randomUUID();
  const hash = await gerarHashSenha(senha);

  await executar(
    `INSERT INTO usuarios (id, email, senha_hash, papel, ativo, mfa_ativo)
     VALUES (:id, :email, :senha_hash, 'aluno', 1, 0)`,
    { id: usuarioId, email, senha_hash: hash }
  );

  await executar(
    `INSERT INTO alunos (id, usuario_id, nome, ativo)
     VALUES (:id, :usuario_id, :nome, 1)`,
    { id: alunoId, usuario_id: usuarioId, nome: 'Aluno de Teste' }
  );

  console.log('Usuario de teste criado com sucesso.');
  console.log('E-mail:', email);
  console.log('Senha :', senha);
  console.log('Aluno ID:', alunoId);
  console.log('Usuario ID:', usuarioId);
} finally {
  await fecharPool();
}