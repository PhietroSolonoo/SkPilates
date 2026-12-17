import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';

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
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [telefone, setTelefone] = useState('');
  const [dataNascimento, setDataNascimento] = useState('');
  const [responsavelNome, setResponsavelNome] = useState('');
  const [responsavelTelefone, setResponsavelTelefone] = useState('');
  const [dadosSaude, setDadosSaude] = useState('');
  const [aceiteLgpd, setAceiteLgpd] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);

  const idade = useMemo(() => calcularIdade(dataNascimento), [dataNascimento]);
  const menorDeIdade = idade !== null && idade < 18;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setMensagem(null);

    if (!aceiteLgpd) {
      setErro('É necessário aceitar a Política de Privacidade para continuar.');
      return;
    }

    if (menorDeIdade && (!responsavelNome.trim() || !responsavelTelefone.trim())) {
      setErro('Para alunos menores de 18 anos, informe nome e telefone do responsável.');
      return;
    }

    // Aqui entra a chamada à API no item 3 (POST /alunos).
    setMensagem(
      'Cadastro validado no cliente. O envio à API será conectado no item 3.'
    );
  }

  return (
    <main className="auth-container">
      <div className="auth-card auth-card-largo">
        <div className="auth-marca">
          <span className="auth-logo">SK</span>
          <h1>Cadastro de aluno</h1>
        </div>

        <p className="auth-subtitulo">
          Preencha os dados. Campos com * são obrigatórios.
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
              <legend>Dados do responsável legal (aluno menor de 18 anos)</legend>
              <div className="campo-grid">
                <label className="campo">
                  <span>Nome do responsável *</span>
                  <input
                    type="text"
                    required
                    value={responsavelNome}
                    onChange={(e) => setResponsavelNome(e.target.value)}
                    placeholder="Nome do responsável"
                  />
                </label>
                <label className="campo">
                  <span>Telefone do responsável *</span>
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
            <span>Dados de saúde e observações (opcional)</span>
            <textarea
              rows={3}
              value={dadosSaude}
              onChange={(e) => setDadosSaude(e.target.value)}
              placeholder="Lesões, restrições médicas, condições que o instrutor precise saber..."
            />
            <small className="campo-ajuda">
              Dado sensível (LGPD). Coletamos apenas o necessário para sua segurança nas aulas,
              criptografado no servidor. Você pode corrigir ou excluir depois.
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
              <Link to="/privacidade">Política de Privacidade</Link> e autorizo o
              tratamento dos meus dados para as finalidades descritas. *
            </span>
          </label>

          {erro && <p className="auth-erro">{erro}</p>}
          {mensagem && <p className="auth-mensagem">{mensagem}</p>}

          <button type="submit" className="botao-oliva botao-bloco">
            Criar cadastro
          </button>
        </form>

        <div className="auth-links auth-links-centro">
          <Link to="/login">Já tenho conta — voltar ao login</Link>
        </div>
      </div>
    </main>
  );
}