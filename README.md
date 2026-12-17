# SK Pilates

Sistema de gestão para estúdio de Pilates — alunos, turmas, agenda, presença, reposição de aulas e controle financeiro.

![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Node](https://img.shields.io/badge/Node.js-20%2B-5FA04E?logo=nodedotjs&logoColor=white)
![Fastify](https://img.shields.io/badge/Fastify-5-000000?logo=fastify&logoColor=white)
![Oracle](https://img.shields.io/badge/Oracle-Database-F80000?logo=oracle&logoColor=white)
![License](https://img.shields.io/badge/license-proprietary-lightgrey)

---

## Sumário

- [Sobre](#sobre)
- [Funcionalidades](#funcionalidades)
- [Arquitetura](#arquitetura)
- [Stack](#stack)
- [Segurança](#segurança)
- [Conformidade com a LGPD](#conformidade-com-a-lgpd)
- [Executando localmente](#executando-localmente)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [API](#api)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Convenções de desenvolvimento](#convenções-de-desenvolvimento)
- [Roadmap](#roadmap)
- [Testes](#testes)
- [Deploy](#deploy)
- [Reportar vulnerabilidades](#reportar-vulnerabilidades)
- [Licença](#licença)

---

## Sobre

Aplicação web para controlar a operação de um estúdio de Pilates sem planilhas nem controle manual. O sistema cobre o ciclo operacional completo do estúdio:

- cadastro de alunos, instrutores e turmas;
- geração de agenda e controle de vagas (máximo de 4 alunos por turma);
- confirmação de presença, aviso de falta e geração de crédito de reposição;
- agendamento de reposição com controle de vaga em transação;
- controle de pagamentos por competência, separado das pendências pedagógicas;
- área do aluno para confirmar presença, avisar falta e reservar reposição;
- painel administrativo com trilha de auditoria.

Projeto construído como portfólio, mas estruturado para uso real, com atenção especial a segurança de dados e conformidade com a LGPD no tratamento de dados sensíveis (saúde e menores de idade).

---

## Funcionalidades

### Administrador

- Autenticação com MFA (TOTP) obrigatório
- Cadastro e gestão de instrutores, turmas, alunos e matrículas
- Criação de aulas e alteração de status (agendada, realizada, cancelada)
- Controle de pagamentos por competência e marcação de atrasados
- Anonimização LGPD de cadastros
- Visualização de todas as sessões ativas (histórico de acessos)
- Leitura de dados de saúde, com registro em auditoria

### Instrutor

- Login com sessão padrão (MFA opcional)
- Acesso restrito às próprias turmas e alunos
- Registro de presença (`presente`, `falta_avisada`, `falta_nao_avisada`)
- Alteração de status das próprias aulas

### Aluno

- Cadastro público com consentimento LGPD e responsável legal (menores de 18 anos)
- Primeiro acesso via link de definição de senha
- Visualização das próprias aulas futuras
- Confirmação de presença
- Aviso de falta com geração automática de crédito de reposição (validade de 30 dias)
- Agendamento de reposição em qualquer aula com vaga
- Histórico de acessos e encerramento de sessões

---

## Arquitetura

```mermaid
flowchart LR
    subgraph Cliente
        Browser["Navegador<br/>(React 19 + Vite)"]
    end

    subgraph Servidor
        API["API Fastify<br/>(Node.js + TypeScript)"]
        Pool["Pool de conexões<br/>(oracledb thin)"]
    end

    subgraph Dados
        DB[("Oracle Database")]
        Audit[("auditoria")]
    end

    Browser -- "HTTPS<br/>cookie HttpOnly<br/>X-CSRF-Token" --> API
    API --> Pool
    Pool --> DB
    API -.grava.-> Audit

    classDef client fill:#F3E8DA,stroke:#3F471E,color:#2B2B2B
    classDef server fill:#3F471E,stroke:#2E3416,color:#F3E8DA
    classDef data fill:#FAF6EF,stroke:#3F471E,color:#2B2B2B
    class Browser client
    class API,Pool server
    class DB,Audit data
```

### Decisões de arquitetura

- **Separação em camadas na API** (`routes → service → repo`). As rotas só tratam HTTP e validação de payload; regras de negócio ficam no service; o repositório executa SQL com binds nomeados. Essa separação permite testar regra sem HTTP e trocar a camada de dados sem tocar nas regras.
- **`turmas` (molde) × `aulas` (ocorrência datada).** A turma descreve o padrão recorrente (dia da semana, horário, capacidade). A aula é a ocorrência datada. Vaga, presença, lista de espera e reposição sempre apontam para a aula, nunca para a turma — é isso que permite controlar capacidade por dia específico.
- **Crédito de reposição com origem, destino e validade.** O crédito nasce de uma falta avisada ou cancelamento do estúdio; é consumido quando o aluno agenda a reposição. `aula_origem_id` e `aula_reposicao_id` ficam na mesma linha, o que permite expirar sozinho pela data e impedir uso duplicado.
- **Pagamento e reposição em tabelas separadas.** Um aluno pode estar com pagamento em atraso e ainda ter crédito de reposição — são pendências distintas.
- **Dados de saúde em `BLOB`, cifrados na aplicação** (AES-256-GCM). O banco não consegue ler; a chave fica fora dele.
- **Vaga controlada por transação, não por constraint.** A regra "no máximo 4 alunos" depende de contagem e lock. A API usa `SELECT ... FOR UPDATE` na linha da aula dentro de `transacao(...)`; duas requisições simultâneas para a última vaga resultam em uma `200` e uma `409`.

---

## Stack

| Camada | Escolha | Motivo |
|---|---|---|
| Frontend | React 19 + TypeScript + Vite | Padrão atual, build rápido, tipagem ponta a ponta |
| Roteamento | React Router | Rotas declarativas, suporte a rotas protegidas por papel |
| Cliente HTTP | Axios | Interceptors para CSRF e tratamento central de 401 |
| Estilos | CSS puro com variáveis | Design pequeno e específico; sem peso de biblioteca |
| Tipografia | Marcellus (títulos) e Jost (texto) | Identidade visual do estúdio |
| Backend | Fastify + TypeScript | Performance, tipagem, plugins oficiais de segurança |
| Banco | Oracle Database | Driver `oracledb` em modo thin (sem Oracle Instant Client) |
| Validação | Zod | Schema de env e de payload, com mensagem de erro clara |
| Hash de senha | Argon2id | Baseline OWASP (m=19456, t=2, p=1) |
| MFA | TOTP via `otplib` | Padrão de mercado, sem dependência de SMS |
| Criptografia | AES-256-GCM (`node:crypto`) | Autenticação de mensagem embutida, IV por operação |
| Logs | Pino com redaction | Sem cookie, senha ou dado de saúde no log |

---

## Segurança

Segurança tratada como requisito, não como camada posterior.

### Autenticação e sessão

- Senhas com **Argon2id** (memória 19 MiB, 2 iterações, paralelismo 1).
- Sessão com **token aleatório de 32 bytes**; o banco guarda apenas o **hash SHA-256** do token.
- Cookie `sk_sessao` com `HttpOnly`, `Secure` (em produção) e `SameSite=Lax`.
- Expiração padrão de 8 horas; logout revoga a sessão no banco.
- **MFA (TOTP)** obrigatório para administrador; desafio assinado com HMAC e validade de 5 minutos.
- Limite de tentativas: 5 falhas em 15 minutos por hash de e-mail; bloqueio com HTTP 429.
- Recuperação de senha por token de uso único; redefinição revoga todas as sessões do usuário na mesma transação.
- Login e recuperação respondem de forma genérica, para evitar enumeração de usuários.

### Autorização

- Três papéis (`administrador`, `instrutor`, `aluno`) com mínimo de acesso necessário.
- Permissão checada na API em toda requisição, via hook `autenticar` + `exigirPapel`.
- **Regra de contexto no service**, não apenas na rota: um aluno não acessa dados de outro trocando o ID; um instrutor só enxerga alunos das turmas que leciona.

### Proteção de dados

- **Dados de saúde** cifrados com AES-256-GCM; chave em `HEALTH_DATA_KEY` (fora do banco).
- Leitura de dado de saúde sempre registrada em auditoria, sem incluir o conteúdo.
- **Anonimização** (não `DELETE` físico) preserva integridade de presenças e reposições.
- Consentimento gravado com a **versão do texto** aceito (`consentimentos_lgpd.texto_versao`).
- **Logs com redaction** (Pino): cookie, `Authorization`, `X-CSRF-Token`, senha e dado de saúde nunca aparecem no log.

### Superfície HTTP

- **Helmet** para cabeçalhos de segurança.
- **CORS** restrito a `FRONTEND_ORIGIN`.
- **Rate limit** global por IP.
- **CSRF double-submit**: cookie `sk_csrf` (não HttpOnly) + header `X-CSRF-Token` obrigatório em mutações quando há sessão.
- Validação de payload com **Zod** em toda rota.
- **Consultas parametrizadas** em todas as queries (binds nomeados, sem concatenação de string).

### Concorrência

Reserva de vaga em aula (confirmar presença ou agendar reposição) feita dentro de transação, com `SELECT capacidade FROM ... FOR UPDATE` na linha da aula. Duas requisições simultâneas para a última vaga resultam em uma `200` e uma `409` — nunca duas confirmações.

---

## Conformidade com a LGPD

O sistema trata dados pessoais e dados sensíveis de saúde. Decisões registradas:

| Requisito | Implementação |
|---|---|
| Coleta mínima | Apenas nome, e-mail, telefone, data de nascimento, responsável (quando menor) e dados de saúde (opcional) |
| Finalidade | Descrita na Política de Privacidade e registrada em `consentimentos_lgpd` |
| Base legal | Consentimento (dados pessoais e dados de saúde) e execução de contrato (matrícula e pagamento) |
| Menores de idade | Consentimento do responsável legal (art. 14 da LGPD), com campos obrigatórios de responsável |
| Direito à correção e exclusão | Anonimização via `POST /alunos/:id/anonimizar` |
| Prazo de guarda | Declarado na política e no texto de consentimento |
| Aviso explícito na coleta | Texto de auxílio abaixo do campo de saúde no formulário |
| Portfólio | Todos os dados de demonstração são fictícios |

> Antes de uso em ambiente real: substituir dados de teste, tornar o repositório privado e revisar a Política de Privacidade com um responsável legal.

---

## Executando localmente

### Pré-requisitos

- Node.js 20+
- Instância do Oracle Database acessível (local, Oracle Cloud Free ou FIAP)
- npm

### 1. Clonar o repositório

```bash
git clone https://github.com/<seu-usuario>/<seu-repo>.git
cd <seu-repo>
```

### 2. Banco de dados

Aplique o schema no seu Oracle (o arquivo `db/schema.sql` é a referência). O script cria tabelas, constraints, índices, triggers e views.

### 3. Backend

```bash
cd backend
npm install
cp .env.example .env       # preencha as variáveis
npm run dev
```

A API sobe em `http://localhost:3001`. Verifique:

```bash
curl http://localhost:3001/health
curl http://localhost:3001/health/db
```

### 4. Frontend

Em outro terminal:

```bash
cd frontend
npm install
cp .env.example .env       # preencha VITE_API_URL
npm run dev
```

Aplicação sobe em `http://localhost:5173`.

### 5. Checagem de tipos

```bash
cd backend  && npx tsc --noEmit
cd frontend && npx tsc --noEmit
```

---

## Variáveis de ambiente

### `backend/.env`

| Variável | Descrição | Exemplo |
|---|---|---|
| `PORT` | Porta HTTP da API | `3001` |
| `NODE_ENV` | `development`, `test` ou `production` | `development` |
| `FRONTEND_ORIGIN` | Origem permitida no CORS | `http://localhost:5173` |
| `ORACLE_USER` | Usuário do banco | `sk_pilates` |
| `ORACLE_PASSWORD` | Senha do banco | — |
| `ORACLE_CONNECT_STRING` | Host, porta e service name | `localhost:1521/XEPDB1` |
| `ORACLE_POOL_MIN` / `ORACLE_POOL_MAX` | Tamanho do pool | `2` / `10` |
| `SESSION_COOKIE_NAME` | Nome do cookie de sessão | `sk_sessao` |
| `SESSION_TTL_HORAS` | Validade da sessão (horas) | `8` |
| `COOKIE_SECURE` | Deve ser `true` em produção (HTTPS) | `false` |
| `COOKIE_SAMESITE` | `lax`, `strict` ou `none` | `lax` |
| `TOKEN_SECRET` | Chave HMAC (base64, 32 bytes) | — |
| `HEALTH_DATA_KEY` | Chave AES-256 (base64, 32 bytes) | — |

Gerar as chaves:

```bash
node -e "const c=require('crypto'); console.log(c.randomBytes(32).toString('base64'))"
```

### `frontend/.env`

| Variável | Descrição | Exemplo |
|---|---|---|
| `VITE_API_URL` | URL base da API | `http://localhost:3001` |

---

## API

Todas as rotas retornam JSON. Erros seguem o formato `{ "erro": "<codigo>", "mensagem": "<descricao>" }`. Mutações com sessão exigem o header `X-CSRF-Token`.

### Autenticação

| Método | Rota | Acesso | Descrição |
|---|---|---|---|
| `POST` | `/auth/login` | público | Autentica (senha ou desafio MFA) |
| `POST` | `/auth/mfa` | público | Valida TOTP do administrador |
| `POST` | `/auth/logout` | autenticado | Encerra a sessão |
| `POST` | `/auth/recuperar` | público | Solicita recuperação de senha |
| `POST` | `/auth/redefinir` | público | Redefine a senha com o token |
| `GET` | `/auth/me` | autenticado | Usuário logado |
| `GET` | `/auth/csrf` | público | Emite ou devolve o token CSRF |
| `GET` | `/sessoes` | autenticado | Sessões do usuário |
| `DELETE` | `/sessoes/:id` | autenticado | Encerra uma sessão específica |

### Alunos e instrutores

| Método | Rota | Acesso | Descrição |
|---|---|---|---|
| `POST` | `/alunos` | público | Cadastro público de aluno |
| `GET` | `/alunos` | admin, instrutor | Lista de alunos (contexto por papel) |
| `GET` | `/alunos/me` | aluno | Dados do próprio aluno |
| `GET` | `/alunos/:id` | por contexto | Detalhe |
| `GET` | `/alunos/:id/saude` | admin, instrutor | Leitura de dado sensível (auditada) |
| `PUT` | `/alunos/:id/saude` | por contexto | Atualiza dado de saúde |
| `POST` | `/alunos/:id/anonimizar` | admin | Anonimização LGPD |
| `GET` | `/alunos/:id/consentimentos` | por contexto | Consentimentos LGPD |
| `GET` | `/instrutores` | autenticado | Lista de instrutores |
| `GET` | `/instrutores/:id` | autenticado | Detalhe |
| `POST` | `/instrutores` | admin | Cria instrutor |

### Turmas, aulas e matrículas

| Método | Rota | Acesso | Descrição |
|---|---|---|---|
| `GET` | `/turmas` | autenticado | Lista turmas (contexto por papel) |
| `GET` | `/turmas/:id` | autenticado | Detalhe |
| `POST` | `/turmas` | admin | Cria turma |
| `PUT` | `/turmas/:id` | admin | Atualiza turma |
| `GET` | `/aulas` | admin, instrutor | Lista aulas com filtros (`dataInicio`, `dataFim`, `turmaId`) |
| `GET` | `/aulas/minhas` | aluno | Aulas futuras do próprio aluno |
| `GET` | `/aulas/:id` | por contexto | Detalhe |
| `GET` | `/aulas/:id/ocupacao` | autenticado | Capacidade, ocupadas e vagas livres |
| `POST` | `/aulas` | admin | Cria aula |
| `PATCH` | `/aulas/:id/status` | admin, instrutor | Altera status |
| `GET` | `/matriculas` | por contexto | Lista matrículas |
| `GET` | `/matriculas/:id` | por contexto | Detalhe |
| `POST` | `/matriculas` | admin | Cria matrícula |
| `PATCH` | `/matriculas/:id/encerrar` | admin | Encerra matrícula |

### Presenças, reposições e pagamentos

| Método | Rota | Acesso | Descrição |
|---|---|---|---|
| `GET` | `/presencas` | por contexto | Lista presenças (por aula ou aluno) |
| `POST` | `/presencas` | admin, instrutor | Registra presença |
| `POST` | `/presencas/confirmar` | aluno | Confirma a própria presença |
| `POST` | `/presencas/falta` | aluno | Avisa falta (gera crédito de reposição) |
| `POST` | `/presencas/reposicao` | aluno | Agenda reposição (usa crédito e vaga) |
| `GET` | `/reposicoes` | por contexto | Lista créditos |
| `PATCH` | `/reposicoes/:id/cancelar` | por contexto | Cancela crédito |
| `POST` | `/reposicoes/expirar` | admin | Expira créditos vencidos |
| `GET` | `/pagamentos` | por contexto | Lista pagamentos |
| `GET` | `/pagamentos/:id` | por contexto | Detalhe |
| `POST` | `/pagamentos` | admin | Cria pagamento |
| `PATCH` | `/pagamentos/:id/status` | admin | Atualiza status |
| `POST` | `/pagamentos/atrasados` | admin | Marca pagamentos vencidos |
| `GET` | `/pagamentos/pendencias/:alunoId` | por contexto | Pendências do aluno |

---

## Estrutura do projeto

```text
sk-pilates/
├── backend/
│   └── src/
│       ├── config/        env (Zod), logger (Pino com redaction)
│       ├── db/            pool Oracle, helpers de query e transação
│       ├── lib/           password, session, crypto, errors, auditoria
│       ├── plugins/       auth, security (helmet/cors/rate-limit), csrf
│       ├── modules/       auth, alunos, instrutores, turmas, aulas,
│       │                  matriculas, presencas, reposicoes, pagamentos
│       ├── types/         augmentação de tipos do Fastify
│       ├── app.ts         composição do Fastify
│       └── server.ts      bootstrap + encerramento gracioso
│
├── frontend/
│   └── src/
│       ├── components/    RotaProtegida
│       ├── contexts/      AuthContext
│       ├── lib/           cliente HTTP (axios + CSRF + handler 401)
│       ├── pages/         Login, RecuperarSenha, CadastroAluno,
│       │                  PoliticaPrivacidade, HistoricoAcessos, AreaAluno
│       ├── App.tsx        rotas
│       ├── main.tsx       entrada (AuthProvider + BrowserRouter)
│       ├── index.css      design tokens
│       └── App.css        estilos das telas
│
├── .gitignore
└── README.md
```

---

## Convenções de desenvolvimento

- **Commits**: [Conventional Commits](https://www.conventionalcommits.org/) — `feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:`.
- **Escopos**: `backend`, `frontend`, `auth`, `lgpd`, `deps`.
- **Idioma do código**: identificadores e variáveis em português; mensagens de erro e comentários em português.
- **Branch principal**: `main`. Alterações em branch própria, com merge por PR quando o repositório passar a ter colaboradores.
- **Dados de exemplo**: sempre fictícios. Nunca versionar dados reais de aluno.
- **Segredos**: `.env` nunca vai para o Git; o `.env.example` é o modelo versionado.

---

## Roadmap

- [x] Modelo de banco (Oracle) com três perfis e proteções
- [x] Telas de login, recuperação, cadastro, privacidade e histórico de acessos
- [x] Autenticação, permissões, vaga e reposição na API
- [x] Área do aluno integrada à API
- [ ] Painel do dia (visão diária de aulas, ocupação e presenças)
- [ ] Agenda da semana
- [ ] Lista de alunos e ficha administrativa
- [ ] Telas administrativas (instrutores, turmas, matrículas, pagamentos, espera)
- [ ] Lista de espera no backend
- [ ] Setup de MFA do administrador pela interface
- [ ] Cron diário de expiração de créditos e marcação de pagamentos atrasados
- [ ] Envio de e-mail real (primeiro acesso e recuperação)
- [ ] Suíte de testes automatizados
- [ ] Deploy com domínio e HTTPS
- [ ] Migração do banco de produção para PostgreSQL
- [ ] Repositório privado antes de credenciais reais

---

## Testes

As regras de negócio foram validadas por scripts de integração executados manualmente contra o Oracle, cobrindo:

- autenticação (login, MFA, sessão, recuperação, redefinição);
- permissões por papel e regra de contexto (aluno × aluno, instrutor × instrutor, admin);
- concorrência na última vaga (duas requisições simultâneas → 1×`200` e 1×`409`);
- geração e expiração de crédito de reposição;
- anonimização LGPD com revogação de sessões;
- CSRF (POST sem token, token errado, token correto);
- logger com redaction (cookie, senha e dado de saúde nunca aparecem no log).

A suíte automatizada com `vitest` está no roadmap e formaliza esses cenários.

---

## Deploy

Instruções de deploy serão adicionadas junto com a etapa de produção. Direção planejada:

- **Frontend**: Vercel ou Netlify (HTTPS automático).
- **Backend**: Render, Fly.io, Railway ou VPS.
- **Banco**: Oracle Cloud Autonomous Free Tier **ou** migração para PostgreSQL (recomendado pelo custo e simplicidade operacional).
- **Cookies**: `COOKIE_SECURE=true`, `COOKIE_SAMESITE=lax` (ou `none` com domínios separados).
- **CORS**: `FRONTEND_ORIGIN` restrito ao domínio final.
- **E-mail**: substituir o stub `MAIL_PROVIDER=console` por um provedor transacional.

---

## Reportar vulnerabilidades

Encontrou uma falha de segurança? Abra uma issue privada ou entre em contato diretamente pelo e-mail de contato do autor antes de divulgar publicamente. Vulnerabilidades confirmadas serão tratadas com prioridade.

---

## Licença

Projeto proprietário. Desenvolvido para uso da SK Pilates. Todos os direitos reservados.

Uso comercial por terceiros não é autorizado sem consulta prévia ao autor.

Os dados exibidos em demonstração são fictícios.

---

## Autor

**Pietro Solon Oliveira**

- GitHub: [@PhietroSolonoo](https://github.com/PhietroSolonoo)
