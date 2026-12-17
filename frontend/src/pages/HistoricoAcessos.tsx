import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, obterMensagemErro } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';

interface SessaoApi {
  id: string;
  dispositivo: string | null;
  ip: string | null;
  criadaEm: string;
  expiraEm: string;
  revogadaEm: string | null;
  ativa: boolean;
  atual: boolean;
}

function formatarDataHora(valor: string): string {
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) return valor;
  return d.toLocaleString('pt-BR');
}

export default function HistoricoAcessos() {
  const navigate = useNavigate();
  const { logout } = useAuth();

  const [sessoes, setSessoes] = useState<SessaoApi[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [encerrandoId, setEncerrandoId] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const { data } = await api.get<{ sessoes: SessaoApi[] }>('/sessoes');
      setSessoes(data.sessoes);
    } catch (err) {
      setErro(obterMensagemErro(err));
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const ativas = useMemo(() => sessoes.filter((s) => s.ativa), [sessoes]);
  const anteriores = useMemo(() => sessoes.filter((s) => !s.ativa), [sessoes]);

  async function encerrar(id: string) {
    setMensagem(null);
    setErro(null);
    setEncerrandoId(id);
    try {
      await api.delete(`/sessoes/${id}`);
      setMensagem('Sessao encerrada.');
      await carregar();
    } catch (err) {
      setErro(obterMensagemErro(err));
    } finally {
      setEncerrandoId(null);
    }
  }

  async function sair() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <main className="privacidade-container">
      <article className="privacidade-card historico-card">
        <header className="privacidade-header">
          <span className="auth-logo">SK</span>
          <h1>Historico de acessos</h1>
          <p className="privacidade-versao">
            Sessoes e dispositivos que acessaram sua conta
          </p>
        </header>

        {carregando && <p className="historico-vazio">Carregando sessoes...</p>}
        {erro && <p className="auth-erro">{erro}</p>}
        {mensagem && <p className="auth-mensagem">{mensagem}</p>}

        {!carregando && (
          <>
            <section>
              <h2>Sessoes ativas ({ativas.length})</h2>

              {ativas.length === 0 ? (
                <p className="historico-vazio">Nenhuma sessao ativa no momento.</p>
              ) : (
                <ul className="historico-lista">
                  {ativas.map((s) => (
                    <li key={s.id} className="historico-item">
                      <div className="historico-info">
                        <span className="historico-dispositivo">
                          {s.dispositivo ?? 'Dispositivo desconhecido'}
                          {s.atual && (
                            <span className="historico-tag">esta sessao</span>
                          )}
                        </span>
                        <span className="historico-meta">
                          IP {s.ip ?? 'nao informado'} · iniciada em{' '}
                          {formatarDataHora(s.criadaEm)} · expira em{' '}
                          {formatarDataHora(s.expiraEm)}
                        </span>
                      </div>
                      {!s.atual && (
                        <button
                          type="button"
                          className="botao-secundario"
                          onClick={() => encerrar(s.id)}
                          disabled={encerrandoId === s.id}
                        >
                          {encerrandoId === s.id ? 'Encerrando...' : 'Encerrar'}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h2>Sessoes anteriores</h2>
              {anteriores.length === 0 ? (
                <p className="historico-vazio">Nenhuma sessao anterior.</p>
              ) : (
                <ul className="historico-lista">
                  {anteriores.map((s) => (
                    <li key={s.id} className="historico-item historico-item-apagado">
                      <div className="historico-info">
                        <span className="historico-dispositivo">
                          {s.dispositivo ?? 'Dispositivo desconhecido'}
                          <span className="historico-status historico-status-revogada">
                            {s.revogadaEm ? 'Revogada' : 'Expirada'}
                          </span>
                        </span>
                        <span className="historico-meta">
                          IP {s.ip ?? 'nao informado'} ·{' '}
                          {formatarDataHora(s.criadaEm)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}

        <footer className="privacidade-footer">
          <p className="privacidade-nota">
            Se voce nao reconhece alguma sessao, encerre-a e altere sua senha
            imediatamente. Registros de acesso sao mantidos para auditoria e
            seguranca, conforme a Politica de Privacidade.
          </p>
          <button
            type="button"
            className="botao-oliva botao-bloco"
            onClick={sair}
          >
            Sair da conta
          </button>
          <div className="auth-links auth-links-centro">
            <Link to="/login">Ir para o login</Link>
          </div>
        </footer>
      </article>
    </main>
  );
}