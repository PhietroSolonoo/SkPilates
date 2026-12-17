import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth, type PapelUsuario } from '../contexts/AuthContext';
import { obterMensagemErro } from '../lib/api';

function rotaInicialPorPapel(papel: PapelUsuario): string {
  if (papel === 'aluno') return '/area-aluno';
  return '/historico-acessos';
}

export default function Login() {
  const navigate = useNavigate();
  const { login, validarMfa } = useAuth();

  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  const [requerMfa, setRequerMfa] = useState(false);
  const [desafioMfa, setDesafioMfa] = useState<string | null>(null);
  const [codigoMfa, setCodigoMfa] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setCarregando(true);

    try {
      const resultado = await login(email, senha);
      if (resultado.requerMfa && resultado.desafioMfa) {
        setRequerMfa(true);
        setDesafioMfa(resultado.desafioMfa);
        return;
      }
      const papel = resultado.usuario?.papel ?? 'aluno';
      navigate(rotaInicialPorPapel(papel), { replace: true });
    } catch (err) {
      setErro(obterMensagemErro(err));
    } finally {
      setCarregando(false);
    }
  }

  async function handleMfa(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setCarregando(true);

    try {
      if (!desafioMfa) {
        setErro('Desafio MFA ausente. Tente fazer login novamente.');
        return;
      }
      const usuario = await validarMfa(desafioMfa, codigoMfa);
      navigate(rotaInicialPorPapel(usuario.papel), { replace: true });
    } catch (err) {
      setErro(obterMensagemErro(err));
    } finally {
      setCarregando(false);
    }
  }

  if (requerMfa) {
    return (
      <main className="auth-container">
        <div className="auth-card">
          <div className="auth-marca">
            <span className="auth-logo">SK</span>
            <h1>Verificação em duas etapas</h1>
          </div>

          <p className="auth-subtitulo">
            Digite o código de 6 dígitos do aplicativo autenticador.
          </p>

          <form className="auth-form" onSubmit={handleMfa}>
            <label className="campo">
              <span>Código</span>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                minLength={6}
                maxLength={6}
                value={codigoMfa}
                onChange={(e) => setCodigoMfa(e.target.value)}
                placeholder="000000"
              />
            </label>

            {erro && <p className="auth-erro">{erro}</p>}

            <button
              type="submit"
              className="botao-oliva botao-bloco"
              disabled={carregando}
            >
              {carregando ? 'Validando...' : 'Validar'}
            </button>
          </form>

          <div className="auth-links auth-links-centro">
            <Link to="/login">Voltar ao login</Link>
          </div>
        </div>
      </main>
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

          {erro && <p className="auth-erro">{erro}</p>}

          <button
            type="submit"
            className="botao-oliva botao-bloco"
            disabled={carregando}
          >
            {carregando ? 'Entrando...' : 'Entrar'}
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