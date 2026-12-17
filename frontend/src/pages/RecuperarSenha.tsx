import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, obterMensagemErro } from '../lib/api';

type Etapa = 'solicitar' | 'redefinir';

export default function RecuperarSenha() {
  const [etapa, setEtapa] = useState<Etapa>('solicitar');
  const [email, setEmail] = useState('');
  const [codigo, setCodigo] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  async function handleSolicitar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setMensagem(null);
    setCarregando(true);

    try {
      await api.post('/auth/recuperar', { email });
      setMensagem(
        'Se o e-mail existir, enviaremos as instrucoes de recuperacao. Confira sua caixa de entrada.'
      );
      setEtapa('redefinir');
    } catch (err) {
      setErro(obterMensagemErro(err));
    } finally {
      setCarregando(false);
    }
  }

  async function handleRedefinir(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setMensagem(null);

    if (novaSenha.length < 8) {
      setErro('A nova senha deve ter pelo menos 8 caracteres.');
      return;
    }

    if (novaSenha !== confirmarSenha) {
      setErro('As senhas nao coincidem.');
      return;
    }

    setCarregando(true);
    try {
      await api.post('/auth/redefinir', {
        token: codigo.trim(),
        novaSenha,
      });
      setMensagem('Senha redefinida com sucesso. Voce ja pode fazer login.');
      setEtapa('solicitar');
      setEmail('');
      setCodigo('');
      setNovaSenha('');
      setConfirmarSenha('');
    } catch (err) {
      setErro(obterMensagemErro(err));
    } finally {
      setCarregando(false);
    }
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
              Informe seu e-mail para receber as instrucoes.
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

              {erro && <p className="auth-erro">{erro}</p>}

              <button
                type="submit"
                className="botao-oliva botao-bloco"
                disabled={carregando}
              >
                {carregando ? 'Enviando...' : 'Enviar instrucoes'}
              </button>
            </form>
          </>
        ) : (
          <>
            <p className="auth-subtitulo">
              Digite o codigo recebido e escolha uma nova senha.
            </p>

            <form className="auth-form" onSubmit={handleRedefinir}>
              <label className="campo">
                <span>Codigo de recuperacao</span>
                <input
                  type="text"
                  autoComplete="one-time-code"
                  required
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value)}
                  placeholder="Cole o codigo recebido"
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
                  placeholder="Minimo de 8 caracteres"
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

              <button
                type="submit"
                className="botao-oliva botao-bloco"
                disabled={carregando}
              >
                {carregando ? 'Redefinindo...' : 'Redefinir senha'}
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