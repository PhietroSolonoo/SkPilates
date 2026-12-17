import { Link } from 'react-router-dom';

export default function PoliticaPrivacidade() {
  return (
    <main className="privacidade-container">
      <article className="privacidade-card">
        <header className="privacidade-header">
          <span className="auth-logo">SK</span>
          <h1>Política de Privacidade</h1>
          <p className="privacidade-versao">
            Versão 1.0 — vigente desde janeiro de 2026
          </p>
        </header>

        <section>
          <h2>1. Quem somos e o que fazemos</h2>
          <p>
            A <strong>SK Pilates</strong> utiliza este sistema para organizar turmas,
            agenda, presença e reposição de aulas. Para isso, precisamos tratar alguns
            dados pessoais de alunos e responsáveis legais, sempre buscando coletar o
            mínimo necessário.
          </p>
        </section>

        <section>
          <h2>2. Dados que coletamos</h2>
          <ul>
            <li>
              <strong>Identificação e contato:</strong> nome completo, e-mail, telefone e
              data de nascimento.
            </li>
            <li>
              <strong>Dados do responsável legal:</strong> nome e telefone, quando o aluno
              for menor de 18 anos.
            </li>
            <li>
              <strong>Dados de saúde e observações:</strong> lesões, restrições médicas e
              informações necessárias para a segurança do aluno durante as aulas. Esses
              dados são considerados <em>sensíveis</em> pela LGPD (Lei nº 13.709/2018).
            </li>
            <li>
              <strong>Registros de uso:</strong> data e hora de acesso, endereço IP e
              informações do dispositivo, usados para segurança e auditoria.
            </li>
          </ul>
        </section>

        <section>
          <h2>3. Finalidade e base legal</h2>
          <p>Tratamos os dados para as seguintes finalidades:</p>
          <ul>
            <li>
              <strong>Gestão de aulas e agenda:</strong> matrícula, presença, reposição e
              comunicação sobre horários. Base legal: execução de contrato.
            </li>
            <li>
              <strong>Segurança nas práticas de Pilates:</strong> uso de dados de saúde para
              adaptar exercícios e evitar riscos. Base legal: consentimento específico e
              tutela da saúde.
            </li>
            <li>
              <strong>Cobrança e controle financeiro:</strong> registro de pagamentos por
              competência. Base legal: execução de contrato.
            </li>
            <li>
              <strong>Segurança e prevenção a fraude:</strong> registros de acesso e
              tentativas de login. Base legal: legítimo interesse.
            </li>
          </ul>
        </section>

        <section>
          <h2>4. Dados de saúde e cuidado extra</h2>
          <p>
            Dados de saúde são tratados com proteção reforçada: são criptografados no
            servidor e o acesso é restrito a administradores e instrutores diretamente
            envolvidos nas aulas do aluno. Todo acesso a esses dados é registrado em
            trilha de auditoria.
          </p>
        </section>

        <section>
          <h2>5. Alunos menores de idade</h2>
          <p>
            Para alunos menores de 18 anos, o tratamento é feito com o consentimento
            específico de pelo menos um dos pais ou do responsável legal, conforme o
            artigo 14 da LGPD. Os dados do responsável são armazenados junto ao cadastro do
            aluno para viabilizar esse consentimento e a comunicação necessária.
          </p>
        </section>

        <section>
          <h2>6. Compartilhamento</h2>
          <p>
            Não vendemos nem cedemos dados pessoais. O compartilhamento ocorre apenas com
            prestadores de infraestrutura (hospedagem e banco de dados) estritamente
            necessários ao funcionamento do sistema, sob obrigações contratuais de
            confidencialidade e segurança.
          </p>
        </section>

        <section>
          <h2>7. Prazo de guarda</h2>
          <p>
            Os dados são mantidos pelo tempo necessário às finalidades acima, ao
            cumprimento de obrigações legais e ao exercício regular de direitos. Após
            esse prazo, os dados são eliminados ou anonimizados de forma irreversível.
          </p>
        </section>

        <section>
          <h2>8. Direitos do titular</h2>
          <p>Nos termos da LGPD, você pode solicitar:</p>
          <ul>
            <li>confirmação da existência de tratamento e acesso aos dados;</li>
            <li>correção de dados incompletos, inexatos ou desatualizados;</li>
            <li>anonimização, bloqueio ou eliminação de dados desnecessários ou excessivos;</li>
            <li>portabilidade, quando aplicável;</li>
            <li>informação sobre compartilhamentos;</li>
            <li>revogação do consentimento, quando o tratamento se basear nele.</li>
          </ul>
          <p>
            Solicitações podem ser feitas presencialmente na recepção da SK Pilates ou
            pelos canais de contato oficiais do estúdio.
          </p>
        </section>

        <section>
          <h2>9. Segurança da informação</h2>
          <p>
            Adotamos medidas técnicas e administrativas para proteger os dados, incluindo:
            senhas armazenadas com algoritmo Argon2id; segundo fator de autenticação para
            administradores; sessões com cookies HttpOnly, Secure e SameSite; comunicação
            por HTTPS; banco de dados sem exposição pública e criptografado; criptografia
            adicional para dados de saúde; controle de permissões no servidor; registro de
            auditoria e backups testados.
          </p>
        </section>

        <section>
          <h2>10. Alterações desta política</h2>
          <p>
            Esta política pode ser atualizada para refletir mudanças no sistema ou na
            legislação. A versão vigente e a data de vigência são sempre exibidas no topo
            desta página. Alterações relevantes serão comunicadas aos alunos e um novo
            consentimento será solicitado quando necessário.
          </p>
        </section>

        <footer className="privacidade-footer">
          <p className="privacidade-nota">
            Este documento integra o sistema de gestão da SK Pilates. Em ambiente de
            portfólio, todos os dados exibidos são fictícios.
          </p>
          <Link to="/login" className="botao-oliva botao-bloco">
            Voltar para o login
          </Link>
        </footer>
      </article>
    </main>
  );
}