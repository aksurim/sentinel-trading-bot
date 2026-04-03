# 🤖 Sentinel Trading Bot

**Bem-vindo ao bot de trading automatizado para Polymarket!**

Bot inteligente que executa operações na estratégia **BTC 5min** da Polymarket, detectando ineficiências de preço em relação à Binance e executando com margem de segurança rigorosa.

---

## 📊 Estado do Projeto

| Fase | Status | Descrição |
|------|--------|-----------|
| **Fase 1** | ✅ 100% | Fundação: Monorepo, Shared, Docker, NestJS, Prisma |
| **Fase 2** | ✅ 100% | Autenticação: JWT Backend + NextAuth.js Frontend |
| **Fase 3** | ✅ 100% | Contas Polymarket: CRUD, Encriptação, ClobService |
| **Fase 4** | ✅ 100% | WebSocket: Polymarket + Binance + Socket.io + Heartbeat |
| **Fase 5** | ✅ 100% | Estratégia BTC 5min: Analyzer, SignalBus, Executor, DRY_RUN |
| **Fase 5.15.2** | ✅ 100% | Rollover estável com validação multi-virada |
| **Fase 5.15.4** | ⏳ 0% | **TODO:** Visibilidade DRY_RUN na Dashboard |
| **Fase 6** | ✅ 60% | Dashboard: Base OK + Contas OK + Dados LIVE ✅ |
| **Fase 5.2.15** | ⏳ 0% | **BLOQUEADO POR:** 5.15.4 (necessário validar antes ordem real) |
| **Fase 7** | ⏳ 0% | Testes, Validação e Deploy |

**Última atualização:** 2026-03-31 23:46 UTC (Dashboard conectada, contas em tempo real)

### Atualizações Operacionais Recentes (2026-04-03)

- Simulador com calibração por configuração:
  - ambiente: variáveis `SIMULATOR_*`;
  - conta: `extraConfig.simulator` em `AccountStrategy`.
- Proteções ativas por confirmação de ticks:
  - settlement precoce por persistência,
  - stop-loss com confirmação e filtro de reversão Binance.
- Métricas de trade corrigidas:
  - `Trades Hoje` usa contador cumulativo (não trava em limite visual de tabela),
  - cockpit exibe `registros exibidos` vs `total`.
- Governança de telas:
  - `exit-config` legado redirecionado para `strategies`,
  - históricos/settings com sinalização de visão em transição até integração backend completa.

### 🔒 Gate pré-operação real (obrigatório)

Antes de liberar `5.2.15` (ordem real), o operador deve validar:
- Rollover estável aprovado em viradas reais (sem restart manual).
- Estado `DRY_RUN` visível de forma persistente na Dashboard (modo simulação vs capital real).
- Evidência operacional registrada (log/print) confirmando o modo atual.

Enquanto esse gate não estiver concluído no `NOVO_CHECK_LIST.md`, **não iniciar operação com capital real**.

### 🧭 Protocolo da FASE R (momento mais crítico)

- Executar a FASE R inteira em branch dedicada fora da `main`.
- Trabalhar com método WS-first para leitura de mercado (`/ws/market`) e evitar polling agressivo.
- Não fazer tentativa e erro em produção: primeiro DRY_RUN auditável, depois Go/No-Go formal.
- Para BTC 5min em real: entrada `FOK`, `feeRateBps` dinâmico e validação de tick size antes de assinar.
- Em erro de limite/infra (`429/425/503`): aplicar backoff controlado, sem spam de requisição.
- Só habilitar `DRY_RUN=false` após checklist R.0-R.6 aprovado pelo operador.

---

## 🚀 Quick Start

### 1️⃣ Pré-requisitos
- Node.js 20 LTS
- Docker (Postgres 16, Redis 7)
- pnpm (gerenciador de pacotes)
- Git

### 2️⃣ Instalação
```bash
# Clonar repositório
git clone https://github.com/aksurim/sentinel-trading-bot.git
cd sentinel-trading-bot

# Instalar dependências
pnpm install

# Criar arquivo .env (copiar de .env.example)
cp .env.example .env
# Editar .env com suas credenciais Polymarket + URLs
```

### 3️⃣ Iniciar Infraestrutura
```bash
# Terminal 1: Postgres + Redis
docker-compose up -d postgres redis

# Verificar se estão rodando
docker-compose ps
```

### ✅ Pré-voo rápido (30s) — rodar SEMPRE antes de começar
> Objetivo: evitar erro de `ECONNREFUSED` no Redis/Postgres e garantir portas livres.

```powershell
Set-Location "D:\Aksurim_Software\projeto_novo_vortex\sentinel_trading_bot"

# 1) Subir dependências de infra
docker compose up -d postgres redis

# 2) Confirmar saúde dos containers
docker compose ps

# 3) Validar portas locais (Postgres/Redis)
Get-NetTCPConnection -State Listen -LocalPort 5432,6379 |
  Select-Object LocalAddress,LocalPort,State,OwningProcess |
  Format-Table -AutoSize

# 4) Diagnóstico sem alterar nada (safe scripts)
pnpm backend:dev:safe -- -CheckOnly
pnpm frontend:dev:safe -- -CheckOnly
```

> Se qualquer item acima falhar, corrigir antes de subir backend/frontend em modo dev.

### 4️⃣ Executar Backend
```bash
# Terminal 2: Backend (porta 4000)
pnpm --filter backend dev

# Esperado:
# [Nest] 28016 LOG [NestApplication] Nest application successfully started +294ms
# Application is running on: http://localhost:4000
```

### 5️⃣ Executar Frontend
```bash
# Terminal 3: Frontend (porta 3000)
pnpm --filter frontend dev

# Esperado:
# ▲ Next.js 16.2.1
# - Local: http://localhost:3000
# - Ready in 4.4s
```

### 6️⃣ Acessar Dashboard
```
Login: http://localhost:3000
Username: admin (do .env)
Password: 231010 (do .env)
Dashboard: http://localhost:3000/dashboard (após login)
```

### 7️⃣ Criar Primeira Conta (IMPORTANTE!)
```
1. Vá para: http://localhost:3000/dashboard/accounts
2. Clique em "Adicionar conta"
3. Preencha com dados do `.env`:
   - Nome: Conta Principal
   - Wallet: `0x...`
   - Private Key: `<oculto>`
   - API Key: `<oculto>`
   - Secret: `<oculto>`
   - Passphrase: `<oculto>`
4. Clique "Salvar"
5. Volte para /dashboard → dados em TEMPO REAL!
```

---

## 🏗️ Arquitetura

### Estrutura de Diretórios
```
sentinel-trading-bot/
├── apps/
│   ├── backend/                  # NestJS + Prisma
│   │   ├── src/
│   │   │   ├── auth/             # JWT + Autenticação
│   │   │   ├── accounts/         # CRUD de contas Polymarket
│   │   │   ├── polymarket/       # PolyStreamService + ClobService
│   │   │   ├── strategies/       # BTC5minStrategy + Analyzer
│   │   │   ├── executor/         # ExecutorService + RiskService
│   │   │   ├── dashboard/        # Socket.io Gateway
│   │   │   ├── redis/            # RedisService @Global
│   │   │   ├── config/           # ConfigService + Validation
│   │   │   └── database/         # PrismaService
│   │   ├── prisma/               # Schema + Migrations
│   │   ├── scripts/              # Verificadores (verify-*.ts)
│   │   └── package.json
│   │
│   └── frontend/                 # Next.js 16 + Auth.js v5
│       ├── src/
│       │   ├── app/
│       │   │   ├── login/        # Página de autenticação
│       │   │   └── dashboard/    # Roteador da dashboard
│       │   ├── components/
│       │   │   ├── layout/       # DashboardLayout (com erro em Fase 6)
│       │   │   ├── accounts/     # Cards + Modal de contas
│       │   │   └── dashboard/    # Componentes da dashboard
│       │   ├── hooks/            # useSocket, custom hooks
│       │   ├── stores/           # Zustand stores (botStore, signalStore)
│       │   ├── styles/           # Tema global + variáveis CSS
│       │   └── lib/              # Utilitários + Socket.io singleton
│       ├── public/               # Assets estáticos
│       └── package.json
│
├── packages/
│   └── shared/                   # Tipos TS compartilhados
│       └── src/types/            # signal.types, order.types, account.types, etc.
│
├── docs/
│   └── polymarket/               # Documentação oficial Polymarket
│       ├── 01_mercados_btc5min.md
│       ├── 02_autenticacao.md
│       ├── 03_ordens.md
│       ├── 04_websocket.md
│       ├── 05_fees_ticksize.md
│       ├── 06_posicoes_resolucao.md
│       ├── 07_contratos_enderecos.md
│       ├── 08_erros_rate_limits.md
│       └── 09_binance_streams.md
│
├── scripts/                      # Scripts operacionais
│   ├── verify-*.ps1              # Verificadores (PowerShell)
│   ├── verify-*.ts               # Verificadores (TypeScript)
│   └── reset-l2-credentials.js   # Reset de credenciais
│
├── REGRAS_PROJETO.md             # Regras obrigatórias do agente
├── BLUEPRINT.md                  # Arquitetura técnica completa
├── NOVO_CHECK_LIST.md            # Roteiro oficial fase por fase
├── ANTIGO_CHECK_LIST.md          # Histórico legado (consulta)
├── AGENT_CONTEXT.md              # Contexto de sessão
├── CHANGE_LOG.md                 # Histórico de mudanças
├── docker-compose.yml            # Orquestração de serviços
└── pnpm-workspace.yaml           # Configuração do monorepo
```

---

## 🛠️ Stack Técnico

### Backend
- **Framework:** NestJS 10
- **Database:** PostgreSQL 16 (Prisma ORM)
- **Cache:** Redis 7 (ioredis)
- **API Polymarket:** @polymarket/clob-client
- **Blockchain:** ethers.js 5.8.0
- **Auth:** JWT (Passport.js)
- **Real-time:** Socket.io 4
- **Config:** @nestjs/config com Joi validation
- **Logging:** Logger nativo NestJS

### Frontend
- **Framework:** Next.js 16 (App Router)
- **Auth:** Auth.js v5 (NextAuth.js)
- **HTTP:** axios
- **Real-time:** socket.io-client
- **Estado:** Zustand (stores)
- **Queries:** @tanstack/react-query
- **UI:** Shadcn/ui + Tailwind CSS
- **Gráficos:** recharts + lightweight-charts
- **Estilos:** CSS variables + tema futurista

### DevOps
- **Monorepo:** pnpm workspaces
- **Build:** TypeScript strict mode
- **Docker:** Compose para local + serviços
- **Versionamento:** Git + GitHub
- **Deploy:** Preparado para Railway/Fly.io

---

## 📖 Documentação Essencial

### Ordem de Leitura (Obrigatória)
1. **[REGRAS_PROJETO.md](REGRAS_PROJETO.md)** — Regras de segurança e desenvolvimento
2. **[BLUEPRINT.md](BLUEPRINT.md)** — Arquitetura técnica completa
3. **[NOVO_CHECK_LIST.md](NOVO_CHECK_LIST.md)** — Roteiro oficial por fase
4. **[ANTIGO_CHECK_LIST.md](ANTIGO_CHECK_LIST.md)** — Histórico (somente consulta)
5. **[AGENT_CONTEXT.md](AGENT_CONTEXT.md)** — Contexto rápido de sessão
6. **[docs/polymarket/INDEX.md](docs/polymarket/INDEX.md)** — Mapa da API Polymarket
7. **[docs/polymarket/SUMARIO_RAPIDO.md](docs/polymarket/SUMARIO_RAPIDO.md)** — Atalho de tópicos críticos

### Documentação Polymarket (Fonte de Verdade)
Guias principais (leia nesta ordem):
- [01 — Mercados BTC 5min](docs/polymarket/01_mercados_btc5min.md) — Como buscar mercados
- [02 — Autenticação L1/L2](docs/polymarket/02_autenticacao.md) — JWT + EIP-712
- [03 — Ordens](docs/polymarket/03_ordens.md) — Criar/cancelar ordens
- [04 — WebSocket](docs/polymarket/04_websocket.md) — Conexão WS ao vivo
- [05 — Fees e Tick Size](docs/polymarket/05_fees_ticksize.md) — Cálculos críticos
- [06 — Posições e Resolução](docs/polymarket/06_posicoes_resolucao.md) — Fluxo PnL
- [07 — Contratos](docs/polymarket/07_contratos_enderecos.md) — Endereços Polygon
- [08 — Erros e Rate Limits](docs/polymarket/08_erros_rate_limits.md) — Troubleshooting
- [09 — Streams Binance](docs/polymarket/09_binance_streams.md) — Dados BTC tempo real

### Documentação Operacional
- [.env.example](.env.example) — Variáveis necessárias (sem segredos)
- [CHANGE_LOG.md](CHANGE_LOG.md) — Histórico de mudanças e aprendizados

### Governança de Documentação
- Não criar novo arquivo `.md` por iniciativa própria.
- Criar novo `.md` somente sob solicitação explícita do operador.
- Atualizar documentação oficial existente quando o tema já possuir documento canônico.
- Links Markdown deste `README.md` revisados para manter apenas referências existentes no workspace.

---

## 🎯 Estado Funcional por Componente

### ✅ Backend (100% Funcional)
```
[✅] PostgreSQL + Prisma
[✅] JWT Authentication
[✅] Polymarket WebSocket (PolyStream)
[✅] Binance WebSocket (@trade, @kline_1m, @bookTicker)
[✅] ClobService (autenticação L1/L2 + operações)
[✅] HeartbeatService (5s loop por conta)
[✅] Redis (ioredis com TTL)
[✅] BTC 5min Analyzer (4 sinais + decisão)
[✅] SignalBus (publicação/subscrição)
[✅] RiskService (validação)
[✅] ExecutorService (execução com DRY_RUN)
[✅] LatencyMonitorService (medição de lag)
[✅] OracleTrackerService (Bitstamp + Coinbase)
[✅] Socket.io Gateway (9+ eventos)
[✅] Dashboard Gateway (eventos em tempo real)
```

### ⏳ Frontend (60% Funcional)
```
[✅] Login page (autenticação NextAuth)
[✅] Dashboard layout (estrutura + renderização OK)
[✅] Accounts page (CRUD de contas)
[✅] AccountCard (cards de contas funcionais)
[✅] AddAccountModal (criar conta OK)
[✅] Socket.io client hooks (conectado ✅)
[✅] Zustand stores (botStore, signalStore, latencyStore, etc)
[✅] Dashboard renderização (sem erros JavaScript)
[✅] Socket.io connection (CONECTADO ao backend ✅)
[✅] Real-time data sync (sinais, preços, logs chegando)
[✅] Gráficos BTC (candles renderizando)
[✅] Painel de latência (dados em tempo real)
[❌] Monitor de posições (estrutura OK, falta dados)
[❌] Modo DRY_RUN visível na UI (próxima feature)
```

### ⚠️ Conhecidos Issues
| Issue | Severidade | Status | Rastreador |
|-------|-----------|--------|-----------|
| Dashboard desconectada | ~~CRÍTICO~~ | ✅ RESOLVIDO | Socket.io conectado desde 2026-03-31 |
| Banco de dados vazio | ~~CRÍTICO~~ | ✅ RESOLVIDO | Contas criadas via dashboard |
| Redux/Zustand sem dados | ~~CRÍTICO~~ | ✅ RESOLVIDO | Dados em tempo real chegando |
| DRY_RUN não visível | ALTO | 🔴 ABERTO | Fase 5.15.4 (próximo) |
| Monitor de posições vazio | MÉDIO | 🟡 PLANEJADO | Após 5.15.4 |

---

## 🔐 Segurança

### Confidencialidade
- ✅ Private keys encriptadas em AES-256-GCM no banco
- ✅ API Keys/Secrets encriptados no banco
- ✅ Nenhuma credencial exposta nos logs
- ✅ Frontend recebe apenas endereço truncado
- ✅ `.env` nunca commitado (`.gitignore` configurado)

### Validação
- ✅ TypeScript strict (proibido `any`)
- ✅ Joi schema para variáveis de ambiente
- ✅ class-validator em todos os DTOs
- ✅ JWT auth em rotas sensíveis
- ✅ RiskService gatekeep para ordens

### Execução
- ✅ DRY_RUN mode padrão (seguro)
- ✅ Fee rate consultado dinamicamente
- ✅ Heartbeat 5s (requisito Polymarket)
- ✅ Rate limiting defensivo

---

## 📈 Estratégia de Trading (BTC 5min)

### Sinais Implementados (Btc5minAnalyzer)
1. **Sinal 1 — Lag Arbitrage** (peso 0.40)
   - Detecta delta entre Binance e Polymarket
   - Aprimorado com LatencyMonitor + OracleTracker
   - Entrada apenas quando lag viável (> 800ms)

2. **Sinal 2 — Momentum Técnico** (peso 0.30)
   - RSI(7), EMA(3), EMA(8)
   - Volume relativo + tendência dos últimos candles
   - Score direcional normalizado

3. **Sinal 3 — Imbalance de Orderbook** (peso 0.20)
   - Pressão bid/ask nos top 5 níveis
   - Entrada quando há desbalanceamento favorável

4. **Sinal 4 — Tempo Restante** (peso 0.10)
   - Multiplicador por proximity ao fechamento
   - Máxima confiança em janela ótima (180-270s)

### Saída (ExitManagerService — Fase 5.6)
- **Stop-Gain:** Quando token atinge $0.85 OU ganho >= $0.30/share
- **Stop-Loss:** Quando BTC reverteu 0.20% OU perda >= $0.15/share
- **Natural:** Resolução do mercado em 5 minutos

### Aprimoramentos Fase 5.3-5.6
- LatencyMonitorService: medição real de lag em ms
- OracleTrackerService: Binance(50%) + Bitstamp(25%) + Coinbase(25%)
- ExitManagerService: saídas antecipadas inteligentes

---

## 🚀 Como Começar a Contribuir

### 1️⃣ Clonar e Setup
```bash
git clone https://github.com/aksurim/sentinel-trading-bot.git
cd sentinel-trading-bot
pnpm install
cp .env.example .env
# Editar .env com credenciais
```

### 2️⃣ Ler Documentação (OBRIGATÓRIO)
```bash
# Ordem:
1. REGRAS_PROJETO.md
2. BLUEPRINT.md
3. NOVO_CHECK_LIST.md
4. ANTIGO_CHECK_LIST.md (somente consulta)
```

### 3️⃣ Iniciar Infraestrutura
```bash
docker-compose up -d postgres redis
```

### 4️⃣ Rodar Backend + Frontend
```bash
# Terminal 1: Backend
pnpm --filter backend dev

# Terminal 2: Frontend
pnpm --filter frontend dev
```

### 5️⃣ Próximo Item do Checklist Oficial
- Abrir [NOVO_CHECK_LIST.md](NOVO_CHECK_LIST.md)
- Localizar primeiro `[ ]` não marcado
- Implementar item por item, validando antes de avançar

---

## 📞 Support & Debugging

### Logs do Backend
```bash
# Já em execução, filtrar por serviço
grep "PolymarketWsService" logs.txt
grep "HeartbeatService" logs.txt
grep "BinanceWsService" logs.txt
```

### Verificadores de Diagnóstico
```bash
# Verificar conectividade Redis
redis-cli ping

# Verificar Postgres
psql -U sentinel -d sentinel_db -c "SELECT COUNT(*) FROM Account;"

# Verificar Prisma Studio
npx prisma studio

# Scripts de verificação (Fase 5+)
pnpm --filter backend exec ts-node scripts/verify-latency-monitor.ts
pnpm --filter backend exec ts-node scripts/verify-oracle-tracker.ts

# Verificacao automatica de ciclos de modulos NestJS
pnpm check:module-cycles

# Iniciar backend de forma segura (libera porta 4000 antes)
pnpm backend:dev:safe

# Iniciar frontend de forma segura (libera porta 3000 antes)
pnpm frontend:dev:safe

# Subir backend + frontend no fluxo unico (logs em tmp/devall-*.log)
pnpm dev:all:safe

# Diagnostico sem alterar nada
pnpm backend:dev:safe -- -CheckOnly
pnpm frontend:dev:safe -- -CheckOnly
pnpm dev:all:safe -- -CheckOnly
```

### Erro Comum: DashboardLayout
```
TypeError: useState only works in Client Components
```
**Solução:** Adicionar `"use client"` no topo de `DashboardLayout.tsx`
**Detalhes:** Consulte o histórico no [CHANGE_LOG.md](CHANGE_LOG.md)

### Erro Comum: PolymarketModule imports index [3] undefined
```
Nest cannot create the PolymarketModule instance.
The module at index [3] of the PolymarketModule "imports" array is undefined.
Scope [AppModule -> AccountsModule]
```
**Causa:** Dependencia circular de modulo entre `AccountsModule` e `PolymarketModule`.

**Solução segura (minima):**
- Em `apps/backend/src/accounts/accounts.module.ts`, usar `forwardRef(() => PolymarketModule)`.
- Em `apps/backend/src/polymarket/polymarket.module.ts`, usar `forwardRef(() => AccountsModule)`.

**Orientação preventiva:**
- Nao remover imports de modulo de forma agressiva para "fazer subir"; mapear primeiro a cadeia de DI.
- Se o ciclo for de modulo, corrigir com `forwardRef` bilateral.
- Se o ciclo for de provider/construtor, usar `@Inject(forwardRef(() => ...))` somente no ponto necessario.
- Sempre validar com build e bootstrap apos ajuste.

### Checklist: DI NestJS antes de mexer em modulos
- [ ] Mapear `imports/providers/exports` dos modulos envolvidos antes de qualquer alteracao.
- [ ] Confirmar se o erro e de ciclo de **modulo** ou de **provider/construtor**.
- [ ] Aplicar correcao minima: `forwardRef` em modulo ciclico e `@Inject(forwardRef(...))` apenas se necessario.
- [ ] Evitar remover dependencias para "subir rapido" sem rastrear impacto em DI.
- [ ] Validar em sequencia: `pnpm --filter backend build` e depois `pnpm --filter backend start:dev`.

### Erro Comum: Redis "Connection is closed"
**Verificar:** Docker Redis está rodando?
```bash
docker-compose ps
docker logs sentinel_trading_bot-redis-1
```

### Erro Comum: Polymarket 401 API Key
**Verificar:** Credenciais no banco são válidas?
```bash
SELECT id, encryptedApiKey FROM "Account" WHERE isActive = true;
# Se NULL, executar reset-l2-credentials.js
node apps/backend/scripts/reset-l2-credentials.js
```

---

## 🎓 Aprendizados Documentados

Leia [CHANGE_LOG.md](CHANGE_LOG.md) para:
- Erros comuns e soluções
- Decisões arquiteturais
- Padrões emergentes
- Boas práticas confirmadas em produção

**Exemplo:**
```
[2026-03-24] — Correção: signatureType=2 em proxy wallets
[2026-03-23] — Descoberta: lag arbitrage com oracle tracker
[2026-03-22] — Melhoria: backward compatibility AES-256-GCM
```

---

## 📊 Métricas de Projeto

| Métrica | Valor | Status |
|---------|-------|--------|
| Fases Completas | 5/7 | ✅ 71% |
| Linhas de Código (Backend) | ~8,000 | 📈 |
| Linhas de Código (Frontend) | ~2,500 | 📈 |
| Componentes de UI | 15+ | ✅ |
| Serviços NestJS | 12+ | ✅ |
| Testes Unitários | 0 | 📋 (Fase 7) |
| Documentação | 50+ páginas | ✅ |
| GitHub Commits | 80+ | 📊 |

---

## 🔗 Links Úteis

| Recurso | Link |
|---------|------|
| **Repositório** | https://github.com/aksurim/sentinel-trading-bot |
| **Polymarket** | https://polymarket.com |
| **Polymarket API Docs** | https://docs.polymarket.com |
| **Binance API** | https://binance-docs.github.io/apidocs |
| **NestJS Docs** | https://docs.nestjs.com |
| **Next.js Docs** | https://nextjs.org/docs |
| **Ethereum (ethers.js)** | https://docs.ethers.org |

---

## 📝 Licença & Disclaimer

- **Código:** MIT License
- **Uso:** Desenvolver e testar em ambiente seguro
- **Capital Real:** Sempre usar DRY_RUN=true em produção antes de ir ao vivo
- **Risco:** Trading é arriscado; comece com valores mínimos

---

**Última atualização:** 2026-03-24 14:45 UTC
**Mantido por:** Aksurim Software
**Status de Build:** [![Build Status](https://img.shields.io/badge/build-passing-brightgreen)](https://github.com/aksurim/sentinel-trading-bot)
**Versão Node:** 20 LTS
**Package Manager:** pnpm

