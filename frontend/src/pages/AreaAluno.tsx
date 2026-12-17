import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, obterMensagemErro } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';

interface AulaDoAluno {
  id: string;
  turmaId: string;
  turmaNome: string;
  instrutorNome: string;
  data: string;
  status: 'agendada' | 'realizada' | 'cancelada';
  presencaId: string | null;
  presencaStatus:
    | 'pendente'
    | 'confirmada'
    | 'presente'
    | 'falta_avisada'
    | 'falta_nao_avisada'
    | 'reposicao'
    | null;
}

interface Reposicao {
  id: string;
  aulaOrigemId: string;
  motivo: string;
  status: string;
  validaAte: string;
}

function formatarData(valor: string): string {
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) return valor;
  return d.toLocaleDateString('pt-BR');
}

function rotuloPresenca(status: AulaDoAluno['presencaStatus']): string {
  switch (status) {
    case 'confirmada':
      return 'Presença confirmada';
    case 'presente':
      return 'Presente';
    case 'falta_avisada':
      return 'Falta avisada';
    case 'falta_nao_avisada':
      return 'Falta não avisada';
    case 'reposicao':
      return 'Reposição';
    case 'pendente':
    case null:
      return 'Aguardando confirmação';
    default:
      return '—';
  }
}

export default function AreaAluno() {
  const navigate = useNavigate();
  const { logout } = useAuth();

  const [aulas, setAulas] = useState<AulaDoAluno[]>([]);
  const [reposicoes, setReposicoes] = useState<Reposicao[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [acaoId, setAcaoId] = useState<string | null>(null);

  const [reposicaoSelecionada, setReposicaoSelecionada] = useState<string | null>(null);
  const [aulaDestinoSelecionada, setAulaDestinoSelecionada] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const [aulasRes, repRes] = await Promise.all([
        api.get<{ aulas: AulaDoAluno[] }>('/aulas/minhas'),
        api.get<{ reposicoes: Reposicao[] }>('/reposicoes?apenasDisponiveis=true'),
      ]);
      setAulas(aulasRes.data.aulas);
      setReposicoes(repRes.data.reposicoes);
    } catch (err) {
      setErro(obterMensagemErro(err));
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function confirmarPresenca(aulaId: string) {
    setMensagem(null);
    setErro(null);
    setAcaoId(aulaId);
    try {
      await api.post('/presencas/confirmar', { aulaId });
      setMensagem('Presença confirmada.');
      await carregar();
    } catch (err) {
      setErro(obterMensagemErro(err));
    } finally {
      setAcaoId(null);
    }
  }

  async function avisarFalta(aulaId: string) {
    setMensagem(null);
    setErro(null);
    setAcaoId(aulaId);
    try {
      await api.post('/presencas/falta', { aulaId });
      setMensagem('Falta avisada. Você ganhou um crédito de reposição.');
      await carregar();
    } catch (err) {
      setErro(obterMensagemErro(err));
    } finally {
      setAcaoId(null);
    }
  }

  async function agendarReposicao() {
    if (!reposicaoSelecionada || !aulaDestinoSelecionada) {
      setErro('Escolha um crédito e uma aula de destino.');
      return;
    }
    setMensagem(null);
    setErro(null);
    setAcaoId('reposicao');
    try {
      await api.post('/presencas/reposicao', {
        reposicaoId: reposicaoSelecionada,
        aulaId: aulaDestinoSelecionada,
      });
      setMensagem('Reposição agendada.');
      setReposicaoSelecionada(null);
      setAulaDestinoSelecionada(null);
      await carregar();
    } catch (err) {
      setErro(obterMensagemErro(err));
    } finally {
      setAcaoId(null);
    }
  }

  async function sair() {
    await logout();
    navigate('/login', { replace: true });
  }

  const aulasDestino = useMemo(() => {
    const credito = reposicoes.find((r) => r.id === reposicaoSelecionada);
    return aulas.filter(
      (a) =>
        a.status === 'agendada' &&
        a.presencaStatus !== 'confirmada' &&
        a.presencaStatus !== 'reposicao' &&
        (!credito || a.id !== credito.aulaOrigemId)
    );
  }, [aulas, reposicoes, reposicaoSelecionada]);

  return (
    <main className="privacidade-container">
      <article className="privacidade-card historico-card">
        <header className="privacidade-header">
          <span className="auth-logo">SK</span>
          <h1>Minhas aulas</h1>
          <p className="privacidade-versao">
            Confirme presença, avise falta ou use um crédito de reposição
          </p>
        </header>

        {carregando && <p className="historico-vazio">Carregando…</p>}
        {erro && <p className="auth-erro">{erro}</p>}
        {mensagem && <p className="auth-mensagem">{mensagem}</p>}

        {!carregando && (
          <>
            <section>
              <h2>Próximas aulas</h2>
              {aulas.length === 0 ? (
                <p className="historico-vazio">Nenhuma aula futura encontrada.</p>
              ) : (
                <ul className="historico-lista">
                  {aulas.map((a) => (
                    <li key={a.id} className="historico-item">
                      <div className="historico-info">
                        <span className="historico-dispositivo">
                          {formatarData(a.data)} · {a.turmaNome}
                          {a.presencaStatus && (
                            <span className="historico-tag">
                              {rotuloPresenca(a.presencaStatus)}
                            </span>
                          )}
                        </span>
                        <span className="historico-meta">
                          Instrutor: {a.instrutorNome} · Status da aula: {a.status}
                        </span>
                      </div>
                      {a.status === 'agendada' &&
                        a.presencaStatus !== 'confirmada' &&
                        a.presencaStatus !== 'falta_avisada' &&
                        a.presencaStatus !== 'reposicao' && (
                          <div style={{ display: 'flex', gap: '8px' }}>
                            <button
                              type="button"
                              className="botao-secundario"
                              disabled={acaoId === a.id}
                              onClick={() => confirmarPresenca(a.id)}
                            >
                              {acaoId === a.id ? '...' : 'Confirmar'}
                            </button>
                            <button
                              type="button"
                              className="botao-secundario"
                              disabled={acaoId === a.id}
                              onClick={() => avisarFalta(a.id)}
                            >
                              Avisar falta
                            </button>
                          </div>
                        )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h2>Créditos de reposição disponíveis</h2>
              {reposicoes.length === 0 ? (
                <p className="historico-vazio">
                  Nenhum crédito disponível. Avisar falta numa aula gera um crédito.
                </p>
              ) : (
                <>
                  <ul className="historico-lista">
                    {reposicoes.map((r) => (
                      <li key={r.id} className="historico-item">
                        <div className="historico-info">
                          <span className="historico-dispositivo">
                            Crédito válido até {formatarData(r.validaAte)}
                          </span>
                          <span className="historico-meta">Motivo: {r.motivo}</span>
                        </div>
                        <button
                          type="button"
                          className="botao-secundario"
                          onClick={() =>
                            setReposicaoSelecionada(
                              reposicaoSelecionada === r.id ? null : r.id
                            )
                          }
                        >
                          {reposicaoSelecionada === r.id ? 'Cancelar escolha' : 'Usar crédito'}
                        </button>
                      </li>
                    ))}
                  </ul>

                  {reposicaoSelecionada && (
                    <div className="grupo-menor" style={{ marginTop: '12px' }}>
                      <legend>Escolha a aula de destino</legend>
                      {aulasDestino.length === 0 ? (
                        <p className="historico-vazio">
                          Nenhuma aula disponível para reposição.
                        </p>
                      ) : (
                        <>
                          <label className="campo">
                            <span>Aula de destino</span>
                            <select
                              value={aulaDestinoSelecionada ?? ''}
                              onChange={(e) =>
                                setAulaDestinoSelecionada(e.target.value || null)
                              }
                            >
                              <option value="">Selecione…</option>
                              {aulasDestino.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {formatarData(a.data)} · {a.turmaNome}
                                </option>
                              ))}
                            </select>
                          </label>
                          <button
                            type="button"
                            className="botao-oliva botao-bloco"
                            disabled={acaoId === 'reposicao' || !aulaDestinoSelecionada}
                            onClick={agendarReposicao}
                          >
                            {acaoId === 'reposicao'
                              ? 'Agendando...'
                              : 'Confirmar agendamento'}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </>
              )}
            </section>
          </>
        )}

        <footer className="privacidade-footer">
          <div className="auth-links auth-links-centro">
            <Link to="/historico-acessos">Histórico de acessos</Link>
          </div>
          <button type="button" className="botao-oliva botao-bloco" onClick={sair}>
            Sair da conta
          </button>
        </footer>
      </article>
    </main>
  );
}