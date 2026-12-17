import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';

export default function Login() {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [mensagem, setMensagem] = useState<string | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setMensagem(
      'A autenticação será conectada à API no item 3. Por enquanto é apenas a tela.'
    );
  }

  return (
    <main className="auth-container">
      <div className="auth-card">
        <div className="auth-marca">
          <span className="auth-logo">SK</span>
          <h1>SK Pilates</h1>
        </div>

        <p className="auth-subtitulo">Entre para acessar sua agenda e aulas.</p>

        <form className="auth-form" onSubmit={handleSubmit}>
          <label className="campo">
            <span>E-mail</span>
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="voce@exemplo.com"
            />
          </label>

          <label className="campo">
            <span>Senha</span>
            <input
              type="password"
              autoComplete="current-password"
              required
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              placeholder="••••••••"
            />
          </label>

          {mensagem && <p className="auth-mensagem">{mensagem}</p>}

          <button type="submit" className="botao-oliva botao-bloco">
            Entrar
          </button>
        </form>

        <div className="auth-links">
          <Link to="/cadastro-aluno">Criar cadastro</Link>
          <Link to="/recuperar-senha">Esqueci minha senha</Link>
          <Link to="/privacidade">Política de privacidade</Link>
        </div>
      </div>
    </main>
  );
}