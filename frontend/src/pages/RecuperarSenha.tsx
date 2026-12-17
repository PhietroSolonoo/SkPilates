import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';

type Etapa = 'solicitar' | 'redefinir';

export default function RecuperarSenha() {
  const [etapa, setEtapa] = useState<Etapa>('solicitar');
  const [email, setEmail] = useState('');
  const [codigo, setCodigo] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  function handleSolicitar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    // Mensagem genérica de propósito: não revela se o e-mail está cadastrado.
    setMensagem(
      'Se o e-mail existir, enviaremos as instruções de recuperação. Confira sua caixa de entrada.'
    );
    setEtapa('redefinir');
  }

  function handleRedefinir(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setMensagem(null);

    if (novaSenha.length < 8) {
      setErro('A nova senha deve ter pelo menos 8 caracteres.');
      return;
    }

    if (novaSenha !== confirmarSenha) {
      setErro('As senhas não coincidem.');
      return;
    }

    setMensagem(
      'A redefinição será conectada à API no item 3. Por enquanto é apenas a tela.'
    );
  }

  return (
    <main className="auth-container">
      <div className="auth-card">
        <div className="auth-marca">
          <span className="auth-logo">SK</span>
          <h1>Recuperar senha</h1>
        </div>

        {etapa === 'solicitar' ? (
          <>
            <p className="auth-subtitulo">
              Informe seu e-mail para receber as instruções.
            </p>

            <form className="auth-form" onSubmit={handleSolicitar}>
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

              <button type="submit" className="botao-oliva botao-bloco">
                Enviar instruções
              </button>
            </form>
          </>
        ) : (
          <>
            <p className="auth-subtitulo">
              Digite o código recebido e escolha uma nova senha.
            </p>

            <form className="auth-form" onSubmit={handleRedefinir}>
              <label className="campo">
                <span>Código de recuperação</span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value)}
                  placeholder="000000"
                />
              </label>

              <label className="campo">
                <span>Nova senha</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={novaSenha}
                  onChange={(e) => setNovaSenha(e.target.value)}
                  placeholder="Mínimo de 8 caracteres"
                />
              </label>

              <label className="campo">
                <span>Confirmar nova senha</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={confirmarSenha}
                  onChange={(e) => setConfirmarSenha(e.target.value)}
                  placeholder="Repita a nova senha"
                />
              </label>

              {erro && <p className="auth-erro">{erro}</p>}

              <button type="submit" className="botao-oliva botao-bloco">
                Redefinir senha
              </button>
            </form>
          </>
        )}

        {mensagem && <p className="auth-mensagem">{mensagem}</p>}

        <div className="auth-links auth-links-centro">
          <Link to="/login">Voltar para o login</Link>
        </div>
      </div>
    </main>
  );
}