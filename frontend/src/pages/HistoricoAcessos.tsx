import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

type StatusSessao = 'ativa' | 'encerrada' | 'revogada';

type Sessao = {
  id: string;
  dispositivo: string;
  ipMascarado: string;
  inicio: string;
  ultimaAtividade: string;
  status: StatusSessao;
  atual?: boolean;
};

// Dados fictícios — serão substituídos pela API (GET /sessoes) no item 3/4.
const SESSOES_MOCK: Sessao[] = [
  {
    id: '1',
    dispositivo: 'Chrome — Windows',
    ipMascarado: '189.42.***.***',
    inicio: '17/12/2026 14:32',
    ultimaAtividade: 'há 2 minutos',
    status: 'ativa',
    atual: true,
  },
  {
    id: '2',
    dispositivo: 'Safari — iPhone',
    ipMascarado: '189.42.***.***',
    inicio: '16/12/2026 08:15',
    ultimaAtividade: 'há 1 dia',
    status: 'ativa',
  },
  {
    id: '3',
    dispositivo: 'Chrome — Windows',
    ipMascarado: '177.9.***.***',
    inicio: '15/12/2026 21:04',
    ultimaAtividade: 'há 2 dias',
    status: 'encerrada',
  },
  {
    id: '4',
    dispositivo: 'Firefox — Linux',
    ipMascarado: '201.17.***.***',
    inicio: '12/12/2026 10:47',
    ultimaAtividade: 'há 5 dias',
    status: 'revogada',
  },
];

function rotuloStatus(status: StatusSessao): string {
  switch (status) {
    case 'ativa':
      return 'Ativa';
    case 'encerrada':
      return 'Encerrada';
    case 'revogada':
      return 'Revogada';
  }
}

export default function HistoricoAcessos() {
  const [sessoes, setSessoes] = useState<Sessao[]>(SESSOES_MOCK);
  const [mensagem, setMensagem] = useState<string | null>(null);

  const ativas = useMemo(
    () => sessoes.filter((s) => s.status === 'ativa'),
    [sessoes]
  );

  function encerrarSessao(id: string) {
    setSessoes((atual) =>
      atual.map((s) =>
        s.id === id ? { ...s, status: 'revogada' as StatusSessao } : s
      )
    );
    setMensagem('Sessão encerrada (simulação — a ação real será na API).');
  }

  return (
    <main className="privacidade-container">
      <article className="privacidade-card historico-card">
        <header className="privacidade-header">
          <span className="auth-logo">SK</span>
          <h1>Histórico de acessos</h1>
          <p className="privacidade-versao">
            Sessões e dispositivos que acessaram sua conta
          </p>
        </header>

        <p className="historico-aviso">
          <strong>Aviso:</strong> os dados abaixo são fictícios para fins de
          demonstração. A integração real será conectada à API no item 3/4.
        </p>

        {mensagem && <p className="auth-mensagem">{mensagem}</p>}

        <section>
          <h2>Sessões ativas ({ativas.length})</h2>

          {ativas.length === 0 ? (
            <p className="historico-vazio">Nenhuma sessão ativa no momento.</p>
          ) : (
            <ul className="historico-lista">
              {ativas.map((s) => (
                <li key={s.id} className="historico-item">
                  <div className="historico-info">
                    <span className="historico-dispositivo">
                      {s.dispositivo}
                      {s.atual && (
                        <span className="historico-tag">esta sessão</span>
                      )}
                    </span>
                    <span className="historico-meta">
                      IP {s.ipMascarado} · iniciada em {s.inicio} ·{' '}
                      {s.ultimaAtividade}
                    </span>
                  </div>
                  {!s.atual && (
                    <button
                      type="button"
                      className="botao-secundario"
                      onClick={() => encerrarSessao(s.id)}
                    >
                      Encerrar
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2>Sessões anteriores</h2>
          <ul className="historico-lista">
            {sessoes
              .filter((s) => s.status !== 'ativa')
              .map((s) => (
                <li key={s.id} className="historico-item historico-item-apagado">
                  <div className="historico-info">
                    <span className="historico-dispositivo">
                      {s.dispositivo}
                      <span className={`historico-status historico-status-${s.status}`}>
                        {rotuloStatus(s.status)}
                      </span>
                    </span>
                    <span className="historico-meta">
                      IP {s.ipMascarado} · {s.inicio} · {s.ultimaAtividade}
                    </span>
                  </div>
                </li>
              ))}
          </ul>
        </section>

        <footer className="privacidade-footer">
          <p className="privacidade-nota">
            Se você não reconhece alguma sessão, encerre-a e altere sua senha
            imediatamente. Registros de acesso são mantidos para auditoria e
            segurança, conforme a Política de Privacidade.
          </p>
          <Link to="/login" className="botao-oliva botao-bloco">
            Voltar para o login
          </Link>
        </footer>
      </article>
    </main>
  );
}