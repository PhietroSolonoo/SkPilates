import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, obterMensagemErro } from '../lib/api';

function calcularIdade(dataNascimento: string): number | null {
  if (!dataNascimento) return null;
  const nasc = new Date(dataNascimento + 'T00:00:00');
  if (Number.isNaN(nasc.getTime())) return null;
  const hoje = new Date();
  let idade = hoje.getFullYear() - nasc.getFullYear();
  const m = hoje.getMonth() - nasc.getMonth();
  if (m < 0 || (m === 0 && hoje.getDate() < nasc.getDate())) idade--;
  return idade;
}

export default function CadastroAluno() {
  const navigate = useNavigate();

  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [telefone, setTelefone] = useState('');
  const [dataNascimento, setDataNascimento] = useState('');
  const [responsavelNome, setResponsavelNome] = useState('');
  const [responsavelTelefone, setResponsavelTelefone] = useState('');
  const [dadosSaude, setDadosSaude] = useState('');
  const [aceiteLgpd, setAceiteLgpd] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  const idade = useMemo(() => calcularIdade(dataNascimento), [dataNascimento]);
  const menorDeIdade = idade !== null && idade < 18;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErro(null);

    if (!aceiteLgpd) {
      setErro('E necessario aceitar a Politica de Privacidade para continuar.');
      return;
    }

    if (menorDeIdade && (!responsavelNome.trim() || !responsavelTelefone.trim())) {
      setErro('Para alunos menores de 18 anos, informe nome e telefone do responsavel.');
      return;
    }

    setCarregando(true);
    try {
      await api.post('/alunos', {
        nome: nome.trim(),
        email: email.trim(),
        telefone: telefone.trim() || null,
        dataNascimento: dataNascimento || null,
        responsavelNome: responsavelNome.trim() || null,
        responsavelTelefone: responsavelTelefone.trim() || null,
        dadosSaude: dadosSaude.trim() || null,
        aceiteLgpd,
      });

      navigate('/login', {
        state: {
          mensagem:
            'Cadastro criado. Voce recebera as instrucoes de primeiro acesso por e-mail.',
        },
        replace: true,
      });
    } catch (err) {
      setErro(obterMensagemErro(err));
    } finally {
      setCarregando(false);
    }
  }

  return (
    <main className="auth-container">
      <div className="auth-card auth-card-largo">
        <div className="auth-marca">
          <span className="auth-logo">SK</span>
          <h1>Cadastro de aluno</h1>
        </div>

        <p className="auth-subtitulo">
          Preencha os dados. Campos com * sao obrigatorios.
        </p>

        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="campo-grid">
            <label className="campo">
              <span>Nome completo *</span>
              <input
                type="text"
                required
                autoComplete="name"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Maria da Silva"
              />
            </label>

            <label className="campo">
              <span>E-mail *</span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="maria@exemplo.com"
              />
            </label>

            <label className="campo">
              <span>Telefone</span>
              <input
                type="tel"
                autoComplete="tel"
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
                placeholder="(00) 00000-0000"
              />
            </label>

            <label className="campo">
              <span>Data de nascimento *</span>
              <input
                type="date"
                required
                value={dataNascimento}
                onChange={(e) => setDataNascimento(e.target.value)}
              />
            </label>
          </div>

          {menorDeIdade && (
            <fieldset className="grupo-menor">
              <legend>Dados do responsavel legal (aluno menor de 18 anos)</legend>
              <div className="campo-grid">
                <label className="campo">
                  <span>Nome do responsavel *</span>
                  <input
                    type="text"
                    required
                    value={responsavelNome}
                    onChange={(e) => setResponsavelNome(e.target.value)}
                    placeholder="Nome do responsavel"
                  />
                </label>
                <label className="campo">
                  <span>Telefone do responsavel *</span>
                  <input
                    type="tel"
                    required
                    value={responsavelTelefone}
                    onChange={(e) => setResponsavelTelefone(e.target.value)}
                    placeholder="(00) 00000-0000"
                  />
                </label>
              </div>
            </fieldset>
          )}

          <label className="campo">
            <span>Dados de saude e observacoes (opcional)</span>
            <textarea
              rows={3}
              value={dadosSaude}
              onChange={(e) => setDadosSaude(e.target.value)}
              placeholder="Lesoes, restricoes medicas, condicoes que o instrutor precise saber..."
            />
            <small className="campo-ajuda">
              Dado sensivel (LGPD). Coletamos apenas o necessario para sua seguranca
              nas aulas, criptografado no servidor. Voce pode corrigir ou excluir depois.
            </small>
          </label>

          <label className="campo-checkbox">
            <input
              type="checkbox"
              checked={aceiteLgpd}
              onChange={(e) => setAceiteLgpd(e.target.checked)}
            />
            <span>
              Li e aceito a{' '}
              <Link to="/privacidade">Politica de Privacidade</Link> e autorizo o
              tratamento dos meus dados para as finalidades descritas. *
            </span>
          </label>

          {erro && <p className="auth-erro">{erro}</p>}

          <button
            type="submit"
            className="botao-oliva botao-bloco"
            disabled={carregando}
          >
            {carregando ? 'Enviando...' : 'Criar cadastro'}
          </button>
        </form>

        <div className="auth-links auth-links-centro">
          <Link to="/login">Ja tenho conta — voltar ao login</Link>
        </div>
      </div>
    </main>
  );
}