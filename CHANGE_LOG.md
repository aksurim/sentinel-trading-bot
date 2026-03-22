# CHANGE_LOG.md — Sentinel Trading Bot

> Memoria viva de erros, melhorias e refatoracoes.
> Regra do projeto: adicionar novos registros no topo, sem apagar historico.

## [2026-03-22] — Fase 2.4: repositorio GitHub configurado e push inicial concluido
**Tipo:** Melhoria
**Causa raiz:** A fase 2.4 exigia formalizar versionamento remoto para sincronizar progresso local com GitHub e padronizar fechamento por commit/push.
**Solucao aplicada:** Configurado `origin` para `https://github.com/aksurim/sentinel-trading-bot.git`; branch local renomeada para `main`; realizados commits em PT-BR e push inicial com upstream; checklist da fase 2.4 e bloco recorrente de fechamento foram marcados como concluidos.
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`, `.gitignore`
**Como evitar no futuro:** Ao iniciar monorepo novo, configurar remoto e branch principal cedo para evitar acúmulo de alterações locais sem rastreabilidade no GitHub.

## [2026-03-22] — Fase 2.3.3: expiração de sessão validada e restauração para 1h
**Tipo:** Melhoria
**Causa raiz:** Faltava validar formalmente o redirecionamento automático quando a sessão expira e alinhar a regra operacional de dashboard x bot 24/7.
**Solucao aplicada:** Definida janela temporária de 30s para teste; executado `scripts/validate-session-expiry.ps1` com evidências `backend_before=200`, `login_status=200`, `dashboard_before=200`, `backend_after=200`, `dashboard_after=307`, `dashboard_after_location=/login?callbackUrl=%2Fdashboard`; após validação, expiração restaurada para 1h no backend/frontend; item 2.3.3 marcado no checklist.
**Arquivos alterados:** `REGRAS_PROJETO.md`, `apps/backend/src/auth/auth.module.ts`, `apps/frontend/src/app/api/auth/[...nextauth]/route.ts`, `scripts/validate-session-expiry.ps1`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Em validações de autenticação temporal, usar janela curta apenas para teste controlado e sempre restaurar o TTL de produção antes de avançar.

## [2026-03-21] — Fase 2.2.7 + 2.3.1/2.3.2: proteção de /dashboard sem sessão
**Tipo:** Melhoria
**Causa raiz:** Faltava concluir a verificação de acesso sem sessão em `/dashboard` e sincronizar o checklist com o middleware já criado.
**Solucao aplicada:** Confirmado via `curl -I http://localhost:3000/dashboard` o redirecionamento `HTTP/1.1 307` com `location: /login`; marcados no checklist os itens 2.2.7, 2.3.1 e 2.3.2.
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Validar proteção de rota por evidência HTTP (status + location) antes de marcar verificações de autenticação.

## [2026-03-21] — Fase 2.2.6: verificação do redirecionamento após login
**Tipo:** Melhoria
**Causa raiz:** Era necessário confirmar formalmente o critério de aceite de redirecionamento após autenticação no frontend.
**Solucao aplicada:** Validado fluxo com `POST /api/auth/callback/credentials 200` e navegação para `/dashboard` (atualmente sem página implementada, retornando `404`, mas com redirecionamento efetivo).
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Após validar redirecionamento, criar placeholder da rota de destino cedo para reduzir ruído de 404 em testes funcionais.

## [2026-03-21] — Login: correção de contraste e env local do NextAuth
**Tipo:** Bug
**Causa raiz:** A tela de login tinha baixo contraste (classes com variáveis CSS em sintaxe inconsistente) e o frontend não carregava `BACKEND_URL`/`NEXTAUTH_*` do `.env` da raiz, causando 401 no Credentials.
**Solucao aplicada:** Ajustadas classes da `apps/frontend/src/app/login/page.tsx` para `var(...)` explícito; definido `secret`/`pages.signIn` em `apps/frontend/src/app/api/auth/[...nextauth]/route.ts`; criado `apps/frontend/.env` com `NEXTAUTH_URL`, `NEXTAUTH_SECRET` e `BACKEND_URL` para o ambiente local do frontend; normalizado `username`/`password` com `trim()` no login para evitar 401 por espaços acidentais.
**Arquivos alterados:** `apps/frontend/src/app/login/page.tsx`, `apps/frontend/src/app/api/auth/[...nextauth]/route.ts`, `apps/frontend/.env`, `CHANGE_LOG.md`
**Como evitar no futuro:** Em monorepo Next.js, manter env local por app (`apps/frontend/.env.local`) e validar contraste visual após mudanças de tema.

## [2026-03-21] — Frontend: rota raiz redirecionando para /login
**Tipo:** Melhoria
**Causa raiz:** Ao abrir `http://localhost:3000`, ainda aparecia a página padrão do Create Next App, sem formulário de login visível.
**Solucao aplicada:** `apps/frontend/src/app/page.tsx` foi simplificado para redirecionar automaticamente para `/login` usando `redirect('/login')`; build validado com `pnpm --filter frontend build`.
**Arquivos alterados:** `apps/frontend/src/app/page.tsx`, `CHANGE_LOG.md`
**Como evitar no futuro:** Substituir a home padrão do scaffold logo no início da fase de autenticação para manter o fluxo esperado de entrada no sistema.

## [2026-03-21] — Fase 2.2.5: redirecionamento para /dashboard após login
**Tipo:** Melhoria
**Causa raiz:** O item 2.2.5 exigia concluir o fluxo de sucesso do login com navegação para `/dashboard`.
**Solucao aplicada:** Atualizado `apps/frontend/src/app/login/page.tsx` para executar `router.push('/dashboard')` quando `signIn('credentials')` retorna sucesso; build validado com `pnpm --filter frontend build`.
**Arquivos alterados:** `apps/frontend/src/app/login/page.tsx`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Manter transições de autenticação explícitas no client para simplificar verificação funcional de login e UX.

## [2026-03-21] — Checklist: Fase 2.4 (GitHub) e bloco recorrente de fechamento
**Tipo:** Melhoria
**Causa raiz:** Foi solicitado incorporar no fluxo oficial do projeto a etapa de criar repositório GitHub e padronizar commit/push em fechamentos importantes.
**Solucao aplicada:** Adicionada a `Fase 2.4 — Repositorio GitHub + Versionamento` no `CHECK_LIST.md`, incluindo sugestões de nome/descricao, e criado bloco recorrente para salvar, commitar e push ao final de fases principais.
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Tratar versionamento como etapa obrigatoria de fechamento para manter historico de progresso sempre sincronizado no remoto.

## [2026-03-21] — Fase 2.2.4: tema futurista aplicado na tela de login
**Tipo:** Melhoria
**Causa raiz:** O item 2.2.4 exigia identidade visual futurista na pagina de login (fundo escuro, marca SENTINEL e glow).
**Solucao aplicada:** Atualizado `apps/frontend/src/app/login/page.tsx` com fundo escuro em gradiente, grid de scanner, card com glow, logo `SENTINEL` em destaque e campos alinhados aos tokens de tema; build validado com `pnpm --filter frontend build`.
**Arquivos alterados:** `apps/frontend/src/app/login/page.tsx`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Reutilizar tokens do tema global (`src/styles/globals.css`) para manter consistencia visual entre telas e evitar estilos isolados.

## [2026-03-21] — Fase 2.2.3: pagina /login com formulario criada
**Tipo:** Melhoria
**Causa raiz:** O item 2.2.3 exigia criar a tela de login do frontend com campos de usuario e senha.
**Solucao aplicada:** Criado `apps/frontend/src/app/login/page.tsx` como client component com formulario (`username`, `password`) usando `signIn('credentials')`; build validado com `pnpm --filter frontend build`.
**Arquivos alterados:** `apps/frontend/src/app/login/page.tsx`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Manter a tela de login funcional em etapas pequenas, deixando tema e redirecionamento para itens seguintes do checklist.

## [2026-03-21] — Fase 2.2.2: Credentials do NextAuth validando no backend
**Tipo:** Melhoria
**Causa raiz:** O item 2.2.2 exigia que o provider Credentials do frontend validasse login no endpoint real do backend.
**Solucao aplicada:** Atualizado `apps/frontend/src/app/api/auth/[...nextauth]/route.ts` para chamar `POST ${BACKEND_URL}/auth/login`, validar resposta com `access_token` JWT e autenticar apenas em sucesso.
**Arquivos alterados:** `apps/frontend/src/app/api/auth/[...nextauth]/route.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Manter contrato estrito de autenticação (status OK + JWT válido) no authorize para evitar sessão criada com resposta incompleta.

## [2026-03-21] — Fase 2.2.1: rota NextAuth criada com Credentials Provider
**Tipo:** Melhoria
**Causa raiz:** A fase 2.2 exigia criar a rota base do NextAuth no App Router antes da integração com o backend.
**Solucao aplicada:** Criado `apps/frontend/src/app/api/auth/[...nextauth]/route.ts` com `NextAuth` e `CredentialsProvider` em modo JWT; integração com `POST /auth/login` deixada para o item 2.2.2; build validado com `pnpm --filter frontend build`.
**Arquivos alterados:** `apps/frontend/src/app/api/auth/[...nextauth]/route.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Estruturar autenticação em duas etapas (rota base e depois authorize integrado) para reduzir risco de quebra entre frontend e backend.

## [2026-03-21] — Fase 2.1.9: verificação do login com senha errada retorna 401
**Tipo:** Melhoria
**Causa raiz:** Faltava concluir a última verificação da fase 2.1 no checklist para caminho negativo de login.
**Solucao aplicada:** Testado `POST /auth/login` com senha inválida e usuário válido do `.env`; confirmado `HTTP 401 Unauthorized` (`LOGIN_WRONG_PASSWORD_STATUS=401`).
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Sempre executar verificação positiva e negativa de autenticação antes de encerrar a fase de backend auth.

## [2026-03-21] — Fase 2.1.8: verificação do login com credenciais corretas
**Tipo:** Melhoria
**Causa raiz:** Era necessário validar formalmente o critério do checklist para login bem-sucedido retornando JWT.
**Solucao aplicada:** Testado `POST /auth/login` com credenciais válidas do `.env`; resposta `HTTP 201` com `access_token` presente em formato JWT (`3` segmentos).
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Registrar sempre evidência objetiva de verificação (status HTTP + formato do token) antes de marcar itens de validação.

## [2026-03-21] — Fase 2.1.7: criacao do JwtAuthGuard
**Tipo:** Melhoria
**Causa raiz:** A fase 2.1 exigia adicionar guard JWT para proteção de rotas autenticadas no backend.
**Solucao aplicada:** Criado `apps/backend/src/auth/jwt-auth.guard.ts` com `AuthGuard('jwt')`; compilacao validada com `pnpm --filter backend build`.
**Arquivos alterados:** `apps/backend/src/auth/jwt-auth.guard.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Manter guard simples e alinhado ao `JwtStrategy` para facilitar reaproveitamento em controllers protegidos.

## [2026-03-21] — Fase 2.1.6: login retorna 401 para credenciais invalidas
**Tipo:** Melhoria
**Causa raiz:** A fase 2.1 exigia comportamento explicito de erro de autenticacao para login com usuario/senha incorretos.
**Solucao aplicada:** Validado `POST /auth/login` com credenciais invalidas e confirmado `HTTP 401 Unauthorized` (`LOGIN_BAD_STATUS=401`).
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Manter teste de caminho negativo de autenticacao em toda alteracao de login para garantir regressao zero em seguranca.

## [2026-03-21] — Fase 2.1.5: login retorna JWT no formato access_token
**Tipo:** Melhoria
**Causa raiz:** O item 2.1.5 exigia concluir o fluxo de login com emissao de token JWT valido no backend.
**Solucao aplicada:** `AuthService` passou a emitir JWT com `JwtService`; `AuthModule` configurado com `JwtModule.registerAsync` via `ConfigService`; `AuthController` integrado ao service e retornando `{ access_token: "..." }` no login correto.
**Arquivos alterados:** `apps/backend/src/auth/auth.module.ts`, `apps/backend/src/auth/auth.service.ts`, `apps/backend/src/auth/auth.controller.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Manter configuracao de segredo/expiracao no modulo de auth e validar endpoint com credenciais reais de `.env` sem expor segredos.

## [2026-03-21] — Fase 2.1.4: AuthController com endpoint POST /auth/login
**Tipo:** Melhoria
**Causa raiz:** O item seguinte da fase 2.1 exigia expor o endpoint de login no backend.
**Solucao aplicada:** Criado `apps/backend/src/auth/auth.controller.ts` com rota `POST /auth/login`; `AuthController` registrado no `AuthModule` e `AuthModule` importado no `AppModule`; build validado com `pnpm --filter backend build`.
**Arquivos alterados:** `apps/backend/src/auth/auth.controller.ts`, `apps/backend/src/auth/auth.module.ts`, `apps/backend/src/app.module.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Sempre registrar controller no modulo e importar o modulo raiz para garantir rota ativa no runtime.

## [2026-03-21] — Fase 2.1.3: JwtStrategy com validacao de token
**Tipo:** Melhoria
**Causa raiz:** O proximo item da fase 2.1 exigia validar JWT via strategy antes de criar controller/guard de autenticacao.
**Solucao aplicada:** Criado `apps/backend/src/auth/jwt.strategy.ts` com `passport-jwt` (Bearer token + expiracao ativa + secret via `ConfigService`) e retorno de usuario autenticado; `JwtStrategy` registrada em `AuthModule`; build validado com `pnpm --filter backend build`.
**Arquivos alterados:** `apps/backend/src/auth/jwt.strategy.ts`, `apps/backend/src/auth/auth.module.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Manter strategy desacoplada e alimentada por configuracao central para facilitar evolucao do fluxo JWT nas proximas etapas.

## [2026-03-21] — Fase 2.1.2: AuthService com validateUser
**Tipo:** Melhoria
**Causa raiz:** A fase de autenticacao backend exigia implementar validacao de credenciais antes de JWT strategy e controller de login.
**Solucao aplicada:** Criado `apps/backend/src/auth/auth.service.ts` com metodo `validateUser(username, password)` lendo credenciais via `ConfigService`; aplicado `timingSafeEqual` para comparacao segura; `AuthService` registrado no `AuthModule`; build validado com `pnpm --filter backend build`.
**Arquivos alterados:** `apps/backend/src/auth/auth.service.ts`, `apps/backend/src/auth/auth.module.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Centralizar credenciais em configuracao e manter comparacao segura para reduzir risco de vazamento por timing.

## [2026-03-21] — Fase 2.1.1: criacao do AuthModule no backend
**Tipo:** Melhoria
**Causa raiz:** Inicio da fase de autenticacao exigia criar a estrutura base do modulo auth antes de service/controller/strategy.
**Solucao aplicada:** Criado `apps/backend/src/auth/auth.module.ts` com `AuthModule` minimo; compilacao validada com `pnpm --filter backend build`.
**Arquivos alterados:** `apps/backend/src/auth/auth.module.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Evoluir autenticacao em camadas (module -> service -> strategy -> controller) para reduzir regressao.

## [2026-03-21] — Fase 1.6.8: validacao do frontend dev na porta 3000
**Tipo:** Melhoria
**Causa raiz:** A verificacao inicial falhou porque havia processo `next dev` antigo ocupando a porta `3000`, fazendo novo start cair com conflito.
**Solucao aplicada:** Encerrados processos antigos na porta 3000; executado `pnpm --filter frontend dev`; validado `HTTP/1.1 200 OK` em `http://localhost:3000`; processo encerrado ao final para manter ambiente limpo.
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Antes de validar `dev`, checar e limpar listeners da porta alvo para evitar falso negativo por processo residual.

## [2026-03-21] — Fase 1.6.7: tema global movido para src/styles com paleta do blueprint
**Tipo:** Melhoria
**Causa raiz:** O item 1.6.7 exigia `src/styles/globals.css` com variáveis de tema da seção 8 do `BLUEPRINT.md`; o projeto ainda usava `src/app/globals.css` do scaffold.
**Solucao aplicada:** Criado `apps/frontend/src/styles/globals.css` com a paleta futurista (`--bg-primary`, `--accent-green`, `--accent-cyan`, etc.) e mapeamento para tokens Shadcn/Tailwind; atualizado `layout.tsx` para importar o novo caminho; build validado com `pnpm --filter frontend build`.
**Arquivos alterados:** `apps/frontend/src/styles/globals.css`, `apps/frontend/src/app/layout.tsx`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Ao adotar scaffold inicial, alinhar cedo os caminhos de estilos com o blueprint para evitar divergencia de estrutura.

## [2026-03-21] — Fase 1.6.6: Google Fonts aplicadas no layout
**Tipo:** Melhoria
**Causa raiz:** O item 1.6.6 exigia trocar as fontes padrão do scaffold para `IBM Plex Mono` e `JetBrains Mono`.
**Solucao aplicada:** Atualizado `src/app/layout.tsx` para carregar `IBM_Plex_Mono` e `JetBrains_Mono`; ajustadas variáveis em `src/app/globals.css` para usar as fontes novas; build validado com `pnpm --filter frontend build`.
**Arquivos alterados:** `apps/frontend/src/app/layout.tsx`, `apps/frontend/src/app/globals.css`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Padronizar fontes logo após o scaffold inicial para evitar retrabalho em componentes e estilos.

## [2026-03-21] — Fase 1.6.5: componentes Shadcn adicionados
**Tipo:** Melhoria
**Causa raiz:** O item 1.6.5 exigia adicionar os componentes base de UI do Shadcn para acelerar as telas da dashboard.
**Solucao aplicada:** Adicionados componentes `card`, `badge`, `dialog`, `form`, `input`, `label`, `switch`, `table`, `tabs`; para `toast`, o CLI atual usa `sonner`, entao foram adicionados `sonner.tsx` e um wrapper de compatibilidade em `toast.tsx`; build validado com `pnpm --filter frontend build`.
**Arquivos alterados:** `apps/frontend/src/components/ui/{badge,card,dialog,form,input,label,switch,table,tabs,sonner,toast}.tsx`, `apps/frontend/package.json`, `pnpm-lock.yaml`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Quando houver componente depreciado no CLI, aplicar equivalente oficial e manter wrapper de compatibilidade para preservar nomenclatura do checklist.

## [2026-03-21] — Fase 1.6.4: inicializacao do Shadcn/ui no frontend
**Tipo:** Melhoria
**Causa raiz:** O checklist da fase 1.6 exigia configurar a base do Shadcn/ui antes da adicao de componentes.
**Solucao aplicada:** Executado init do Shadcn em `apps/frontend`; gerados `components.json`, `src/lib/utils.ts` e `src/components/ui/button.tsx`, com atualizacao de `src/app/globals.css` e dependencias relacionadas; build validado com `pnpm --filter frontend build`.
**Arquivos alterados:** `apps/frontend/components.json`, `apps/frontend/src/lib/utils.ts`, `apps/frontend/src/components/ui/button.tsx`, `apps/frontend/src/app/globals.css`, `apps/frontend/package.json`, `pnpm-lock.yaml`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Executar o init antes de instalar componentes individuais para garantir aliases/utilitarios padronizados.

## [2026-03-21] — Fase 1.6.3: dependencias de graficos instaladas
**Tipo:** Melhoria
**Causa raiz:** O item 1.6.3 exigia preparar o frontend para visualizacao de series e indicadores no dashboard.
**Solucao aplicada:** Instalados `recharts` e `lightweight-charts` em `apps/frontend`; build validado com `pnpm --filter frontend build` sem erros.
**Arquivos alterados:** `apps/frontend/package.json`, `pnpm-lock.yaml`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Validar build logo apos adicionar bibliotecas de UI para detectar incompatibilidades cedo.

## [2026-03-21] — Tooling: aprovacao do script pendente do sharp
**Tipo:** Melhoria
**Causa raiz:** O `pnpm` estava bloqueando script de install do `sharp`, exibindo aviso recorrente apos instalacoes no frontend.
**Solucao aplicada:** Executado `pnpm approve-builds --all` (com `sharp` aprovado) e revalidado com `pnpm install` + `pnpm --filter frontend build` sem novo aviso pendente.
**Arquivos alterados:** `CHANGE_LOG.md`
**Como evitar no futuro:** Sempre que adicionar dependencias com scripts nativos, aprovar imediatamente os builds pendentes no root do monorepo.

## [2026-03-21] — Fase 1.6.2: dependencias base do frontend instaladas
**Tipo:** Melhoria
**Causa raiz:** A fase 1.6.2 exigia preparar o frontend para auth, chamadas HTTP, websocket client e estado global.
**Solucao aplicada:** Instalados `next-auth`, `axios`, `socket.io-client`, `zustand` e `@tanstack/react-query` em `apps/frontend`; build validado com `pnpm --filter frontend build`.
**Arquivos alterados:** `apps/frontend/package.json`, `pnpm-lock.yaml`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Apos adicionar dependencias, rodar build imediatamente e aprovar scripts pendentes (`sharp`) quando necessario via `pnpm approve-builds`.

## [2026-03-21] — Frontend: limpeza de lockfiles redundantes no monorepo
**Tipo:** Melhoria
**Causa raiz:** O scaffold do `apps/frontend` trouxe `pnpm-lock.yaml` e `pnpm-workspace.yaml` locais, gerando warning de root inference no `next build`.
**Solucao aplicada:** Removidos `apps/frontend/pnpm-lock.yaml` e `apps/frontend/pnpm-workspace.yaml`, mantendo apenas os arquivos de workspace/lock na raiz do monorepo.
**Arquivos alterados:** `apps/frontend/pnpm-lock.yaml` (removido), `apps/frontend/pnpm-workspace.yaml` (removido), `CHANGE_LOG.md`
**Como evitar no futuro:** Ao scaffoldar apps dentro de monorepo, remover lock/workspace locais imediatamente e usar somente os arquivos da raiz.

## [2026-03-21] — Fase 1.6.1: scaffold do frontend Next.js
**Tipo:** Melhoria
**Causa raiz:** A fase 1.6 exigia iniciar o app frontend com base Next.js (App Router + TypeScript + Tailwind) antes das dependencias de dashboard.
**Solucao aplicada:** Criado `apps/frontend` com `create-next-app` usando TypeScript, App Router e Tailwind; validado com `pnpm --filter frontend build` sem erros.
**Arquivos alterados:** `apps/frontend/*`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Manter o scaffold minimo por etapa e validar build logo apos criacao para reduzir regressao estrutural.

## [2026-03-21] — Fase 1.5.2 a 1.5.8: schema Prisma, migration e modulo de banco
**Tipo:** Melhoria
**Causa raiz:** A fase 1.5 ainda exigia materializar o schema de dados, aplicar migration inicial e expor `PrismaService` no backend.
**Solucao aplicada:** Criado `apps/backend/prisma/schema.prisma` com os 5 modelos do blueprint; executado `prisma migrate dev --name init`; criado `src/database/prisma.service.ts` e `src/database/database.module.ts`; `DatabaseModule` importado no `AppModule`; validado `prisma studio` ativo em `http://localhost:5555`.
**Arquivos alterados:** `apps/backend/prisma/schema.prisma`, `apps/backend/prisma/migrations/20260322005355_init/migration.sql`, `apps/backend/prisma/migrations/migration_lock.toml`, `apps/backend/src/database/prisma.service.ts`, `apps/backend/src/database/database.module.ts`, `apps/backend/src/app.module.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Sempre validar schema com `prisma validate` antes da migration e encerrar processos que ocupem a porta do Prisma Studio para evitar `EADDRINUSE`.

## [2026-03-21] — Fase 1.5.1: instalacao de Prisma no backend
**Tipo:** Melhoria
**Causa raiz:** A fase 1.5 exigia iniciar camada de banco com `prisma` e `@prisma/client` antes do schema e migrations.
**Solucao aplicada:** Dependencias `prisma@^5` e `@prisma/client@^5` instaladas em `apps/backend` via workspace filter.
**Arquivos alterados:** `apps/backend/package.json`, `pnpm-lock.yaml`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Antes de rodar migrate/generate, garantir permissao de build scripts do pnpm (`pnpm approve-builds`) quando solicitado.

## [2026-03-21] — Fase 1.2 revisada e verificacoes 1.3/1.4 confirmadas
**Tipo:** Melhoria
**Causa raiz:** O `CHECK_LIST.md` estava com itens pendentes que ja tinham sido implementados e validados no ambiente local.
**Solucao aplicada:** Revalidada a fase 1.2 (`packages/shared` + `pnpm --filter shared build`) e ajustados tipos `Record<string, any>` para `Record<string, unknown>`; confirmadas 1.3.3/1.3.4 (docker compose + conexao Postgres) e 1.4.8/1.4.9 (backend em 4000 e recusa quando falta `JWT_SECRET`).
**Arquivos alterados:** `packages/shared/src/types/signal.types.ts`, `packages/shared/src/types/account.types.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Atualizar checklist imediatamente apos cada verificacao tecnica para manter estado documental sincronizado.

## [2026-03-21] — Monorepo: validacao do `pnpm install` na raiz
**Tipo:** Melhoria
**Causa raiz:** O item 1.1.7 exigia confirmar `pnpm install` sem erros; inicialmente o comando falhou porque `pnpm` nao estava disponivel no PATH.
**Solucao aplicada:** Ativado `pnpm` via `corepack` e executado `pnpm install` com sucesso na raiz.
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Em ambientes novos, validar `corepack`/`pnpm` antes das etapas de monorepo com workspace.

## [2026-03-21] — Monorepo: criacao do .env.example completo
**Tipo:** Melhoria
**Causa raiz:** O item 1.1.6 exigia `.env.example` com todas as variaveis da secao 3 do `BLUEPRINT.md`.
**Solucao aplicada:** Criado `.env.example` completo com URLs, contratos e limites de risco; `BINANCE_WS_URL` padronizada para stream combinada com comentario dos 3 streams.
**Arquivos alterados:** `.env.example`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Sempre gerar `.env.example` a partir do blueprint vigente e revisar endpoints criticos antes de iniciar implementacoes de integracao.

## [2026-03-21] — Monorepo: ajuste do .gitignore na fundacao
**Tipo:** Melhoria
**Causa raiz:** O item 1.1.5 exigia garantir ignore de segredos e artefatos (`.env`, `node_modules`, `dist`, `.next`).
**Solucao aplicada:** Atualizado `.gitignore` com regras para monorepo, incluindo paths recursivos e excecao para `!.env.example`.
**Arquivos alterados:** `.gitignore`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Validar politica minima de ignore antes de iniciar criacao de apps e builds locais.

## [2026-03-21] — Monorepo: criacao do tsconfig.base.json
**Tipo:** Melhoria
**Causa raiz:** O item 1.1.4 exigia um `tsconfig.base.json` na raiz com `strict` e aliases de paths para o monorepo.
**Solucao aplicada:** Criado `tsconfig.base.json` com `strict: true`, `baseUrl` e `paths` para `apps/*` e `packages/shared`.
**Arquivos alterados:** `tsconfig.base.json`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Definir configuracao base de TypeScript na fase inicial para padronizar compilacao entre apps e pacotes.

## [2026-03-21] — Monorepo: criacao do pnpm-workspace.yaml
**Tipo:** Melhoria
**Causa raiz:** O item 1.1.3 exigia definir os workspaces `apps/*` e `packages/*` em arquivo dedicado do pnpm.
**Solucao aplicada:** Criado `pnpm-workspace.yaml` na raiz com os dois glob patterns esperados e item marcado no checklist.
**Arquivos alterados:** `pnpm-workspace.yaml`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Em setup de monorepo, criar primeiro os metadados de workspace antes de gerar apps/pacotes.

## [2026-03-21] — Monorepo: package.json raiz com workspaces
**Tipo:** Melhoria
**Causa raiz:** O item 1.1 exigia `private: true` e `workspaces` no `package.json` raiz para estrutura de monorepo.
**Solucao aplicada:** Adicionada a chave `workspaces` com `apps/*` e `packages/*`, mantendo `private: true`.
**Arquivos alterados:** `package.json`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Validar checklist de fundacao antes de iniciar criacao de apps/pacotes para evitar retrabalho estrutural.

## [2026-03-21] — Decisao de raiz do monorepo sem subpasta adicional
**Tipo:** Melhoria
**Causa raiz:** O checklist previa criar `sentinel/`, mas a raiz real do projeto ja e `D:\Aksurim_Software\projeto_novo_vortex\sentinel_trading_bot`.
**Solucao aplicada:** Definida a pasta atual como raiz oficial do monorepo e atualizado o item 1.1 inicial no `CHECK_LIST.md`.
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Confirmar caminho real da workspace antes de executar passos estruturais de criacao/movimentacao de pastas.

## [2026-03-21] — Padronizacao da URL Binance para stream combinada
**Tipo:** Melhoria
**Causa raiz:** Havia referencia legada ao endpoint `@ticker`, gerando inconsistencia com `INDEX.md` e `09_binance_streams.md`.
**Solucao aplicada:** Substituida a URL antiga pela stream combinada nos documentos de configuracao e checklist.
**Arquivos alterados:** `BLUEPRINT.md`, `AGENT_CONTEXT.md`, `CHECK_LIST.md`, `docs/polymarket/09_binance_streams.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Centralizar URL em `BINANCE_WS_URL` e validar toda documentacao ao alterar endpoints oficiais.

## [2026-03-21] — Criacao inicial de documentacao obrigatoria
**Tipo:** Melhoria
**Causa raiz:** O `REGRAS_PROJETO.md` exige `CHANGE_LOG.md` e `README.md`, mas os arquivos ainda nao existiam no repositorio.
**Solucao aplicada:** Criados os arquivos `CHANGE_LOG.md` e `README.md` na raiz com estrutura inicial alinhada ao projeto.
**Arquivos alterados:** `CHANGE_LOG.md`, `README.md`
**Como evitar no futuro:** Ao iniciar o projeto, validar imediatamente a existencia dos documentos obrigatorios listados em `REGRAS_PROJETO.md`.

