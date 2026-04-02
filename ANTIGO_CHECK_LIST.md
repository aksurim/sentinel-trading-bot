# CHECK_LIST — Sentinel Trading Bot
## Roteiro de Implementação Alinhado aos 5 Pilares

> **Versão 2.0 — Alinhamento Estratégico**
>
> Este documento foi reorganizado conforme **ROADMAP_EXECUTIVO.md** para refletir os 5 pilares da visão operacional.
>
> **Leitura obrigatória:**
> 1. `ROADMAP_EXECUTIVO.md` ← Visão dos 5 pilares (LEIA PRIMEIRO)
> 2. `BLUEPRINT.md` ← Especificação técnica completa
> 3. `OUTRAS_CORRECOES_PENDENTES.md` ← Consolidação histórica de correções
> 4. Este documento (`CHECK_LIST.md`) ← Sequência de implementação

---

## 🚀 CINCO PILARES — ORDEM EXECUTIVA

| Pilar | Objetivo | Status | Horas | Bloqueante? |
|-------|----------|--------|-------|-----------|
| **1 — Layout** | Cockpit operacional com visibilidade real | ⏳ 60% | 4–6h | 🔴 SIM |
| **2 — Simulação** | Cálculos de PnL corretos (bid/ask/mid) | ⏳ 50% | 3–5h | 🔴 SIM |
| **3 — Licensing** | Keys de 30 dias + MAC + painel | ⏳ 0% | 10–15h | 🟠 Não (futuro) |
| **4 — Polymarket Real** | Integração com capital real | ⏳ 50% | 5–8h | 🔴 SIM |
| **5 — Novos Mercados** | Ethereum 5min, Clima, etc. | ⏳ 0% | 8–12h | 🟠 Não (depois) |

**Regra:** Pilares 1 e 2 DEVEM estar 100% antes de capital real. Pilar 3 é comercial (não imediato).

---

## ⏰ SEMANA ATUAL — PRIORIDADES (2026-04-01 a 2026-04-05)

### SEG–TER: Pilar 2 + Pilar 1 Base (7–8h)
```
[ ] Revisar ExecutorService → usar signal.suggestedPrice (dinamicamente)
[ ] Corrigir cálculo de PnL: entrada/saída com cotação mid-price real
[ ] Testar 50+ trades simulados e validar resultado
[ ] Criar página /dashboard/trade (layout 3-colunas)
```

### QUA–JOU: Pilar 1 + Ordenbook (7–8h)
```
[ ] Integrar Orderbook ao vivo (bid/ask/midpoint)
[ ] Signal Feed com cores (BUY=verde, SELL=vermelho)
[ ] Indicadores de latência e decisão
[ ] Sounds de operação (BUY, SELL, WIN, LOSS)
```

### SEX–SAB: Validação (5–6h)
```
[ ] Teste E2E: 50+ trades simulados completos
[ ] Validação: layout responsivo, sem lags
[ ] Commit: versão stable (Pilares 1+2)
```

---

## FASE 1 — FUNDAÇÃO DO PROJETO

### 1.1 — Monorepo Setup
- [x] Definir pasta atual como raiz do monorepo (`D:\Aksurim_Software\projeto_novo_vortex\sentinel_trading_bot`) — sem criar subpasta `sentinel/`
- [x] Inicializar `package.json` raiz com `"private": true` e workspaces
- [x] Criar `pnpm-workspace.yaml` com `packages: ["apps/*", "packages/*"]`
- [x] Criar `tsconfig.base.json` raiz com strict mode e paths
- [x] Criar `.gitignore` (incluir `.env`, `node_modules`, `dist`, `.next`)
- [x] Criar `.env.example` com TODAS as variáveis do BLUEPRINT seção 3
- [x] **Verificar:** `pnpm install` na raiz roda sem erros

### 1.2 — Package Shared
- [x] Criar `packages/shared/package.json`
- [x] Criar `packages/shared/src/types/signal.types.ts` (copiar do BLUEPRINT seção 6)
- [x] Criar `packages/shared/src/types/order.types.ts`
- [x] Criar `packages/shared/src/types/account.types.ts`
- [x] Criar `packages/shared/src/types/market.types.ts`
- [x] Criar `packages/shared/src/index.ts` exportando todos os tipos
- [x] **Verificar:** `pnpm --filter shared build` roda sem erros de TypeScript

### 1.3 — Docker Compose
- [x] Criar `docker-compose.yml` com postgres:16-alpine e redis:7-alpine
- [x] Criar `docker-compose.dev.yml` para desenvolvimento local
- [x] **Verificar:** `docker compose up -d postgres redis` sobe os dois serviços
- [x] **Verificar:** consegue conectar no postgres com as credenciais do `.env`

### 1.4 — Backend NestJS Scaffolding
- [x] Criar `apps/backend/` com `nest new . --skip-git --package-manager pnpm`
- [x] Instalar dependências: `@nestjs/config`, `joi`, `@nestjs/jwt`, `@nestjs/passport`, `passport-jwt`
- [x] Instalar dependências: `@polymarket/clob-client`, `ethers@5`, `ws`, `socket.io`
- [x] Instalar dependências: `ioredis`, `class-validator`, `class-transformer`
- [x] Criar `src/config/configuration.ts` com loader de env vars
- [x] Criar `src/config/validation.schema.ts` com Joi schema (todas as vars obrigatórias)
- [x] Atualizar `AppModule` para usar `ConfigModule.forRoot` com o schema de validação
- [x] **Verificar:** `pnpm --filter backend start:dev` sobe na porta 4000 sem erros
- [x] **Verificar:** se uma variável obrigatória faltar no `.env`, o app recusa iniciar com mensagem clara

### 1.5 — Prisma Schema e Migrations
- [x] Instalar `prisma` e `@prisma/client`
- [x] Criar `prisma/schema.prisma` com os modelos do BLUEPRINT seção 5:
  - [x] Model `Account`
  - [x] Model `AccountStrategy`
  - [x] Model `Position`
  - [x] Model `Trade`
  - [x] Model `BotLog`
- [x] Rodar `npx prisma migrate dev --name init`
- [x] Criar `src/database/prisma.service.ts`
- [x] Criar `src/database/database.module.ts` exportando PrismaService
- [x] **Verificar:** `npx prisma studio` abre e mostra as tabelas criadas

### 1.6 — Frontend Next.js Scaffolding
- [x] Criar `apps/frontend/` com `create-next-app` (App Router, TypeScript, Tailwind)
- [x] Instalar `next-auth`, `axios`, `socket.io-client`, `zustand`, `@tanstack/react-query`
- [x] Instalar `recharts`, `lightweight-charts`
- [x] Configurar Shadcn/ui: `npx shadcn-ui@latest init`
- [x] Adicionar componentes Shadcn: button, card, badge, dialog, form, input, label, switch, table, tabs, toast
- [x] Instalar Google Fonts: IBM Plex Mono + JetBrains Mono em `layout.tsx`
- [x] Criar `src/styles/globals.css` com variáveis CSS do tema (BLUEPRINT seção 8)
- [x] **Verificar:** `pnpm --filter frontend dev` abre na porta 3000 sem erros

---

## FASE 2 — AUTENTICAÇÃO

### 2.1 — Backend Auth
- [x] Criar `src/auth/auth.module.ts`
- [x] Criar `src/auth/auth.service.ts` com método `validateUser(username, password)`
- [x] Criar `src/auth/jwt.strategy.ts` com validação do token
- [x] Criar `src/auth/auth.controller.ts` com endpoint `POST /auth/login`
- [x] Retornar JWT válido com `{ access_token: "..." }` no login correto
- [x] Retornar 401 em credenciais erradas
- [x] Criar `src/auth/jwt-auth.guard.ts` para proteger rotas
- [x] **Verificar:** `POST /auth/login` com credenciais corretas retorna JWT
- [x] **Verificar:** `POST /auth/login` com senha errada retorna 401

### 2.2 — Frontend NextAuth
- [x] Criar `src/app/api/auth/[...nextauth]/route.ts` com provider Credentials
- [x] Configurar para validar contra o backend `POST /auth/login`
- [x] Criar `src/app/login/page.tsx` com formulário (usuário + senha)
- [x] Aplicar tema futurista na página de login (fundo escuro, logo SENTINEL, glow)
- [x] Redirecionar para `/dashboard` após login bem-sucedido
- [x] **Verificar:** login com credenciais corretas redireciona para dashboard
- [x] **Verificar:** acesso direto à `/dashboard` sem sessão redireciona para `/login`

### 2.3 — Middleware de Proteção
- [x] Criar `middleware.ts` na raiz do frontend
- [x] Proteger todas as rotas `/dashboard/:path*`
- [x] **Verificar:** token expirado redireciona para login automaticamente

### 2.4 — Repositório GitHub + Versionamento
- [x] Definir nome do repositório GitHub (sugestões):
  - [x] `sentinel-trading-bot` (recomendado) ← SELECIONADO
  - [x] `sentinel-polymarket-bot` ← DESCARTADO
  - [x] `sentinel-btc5m-trader` ← DESCARTADO
- [x] Definir descrição curta (<= 135 caracteres):
  - [x] `Bot de trading para Polymarket focado em BTC 5min, com gestao de risco, multi-conta e dashboard em tempo real.`
- [x] Criar repositório no GitHub com nome + descrição escolhidos
- [x] Configurar remote `origin` local para o repositório criado
- [x] Salvar alterações relevantes da fase atual (`git add`)
- [x] Criar commit da fase com mensagem clara em PT-BR
- [x] Fazer push para branch principal no GitHub
- [x] **Verificar:** repositório remoto contém os commits esperados da fase

---

## BLOCO RECORRENTE — FECHAMENTO IMPORTANTE (REPETIR AO FINAL DE CADA FASE PRINCIPAL)

- [x] Salvar alterações finais da fase no workspace
- [x] Revisar arquivos alterados (`git status` + diff)
- [x] Criar commit em PT-BR com escopo da fase concluída
- [x] Fazer push para o GitHub
- [x] Confirmar no remoto que o push foi aplicado

## FASE 3 — CONTAS POLYMARKET

### 3.1 — AccountsModule Backend
- [x] Criar `src/accounts/accounts.module.ts`
- [x] Criar `src/accounts/accounts.service.ts` com métodos:
  - [x] `create(dto)` — encripta private key com AES-256, salva no banco
  - [x] `findAll()` — lista contas sem expor private keys
  - [x] `findOne(id)` — retorna conta sem private key
  - [x] `getDecryptedKey(id)` — método privado, apenas para uso interno
  - [x] `toggleActive(id)` — ativa/desativa conta
- [x] Criar `src/accounts/accounts.controller.ts` com CRUD (protegido por JwtAuthGuard)
- [x] Criar DTOs com validação class-validator
- [x] **Verificar:** criar conta via POST /accounts funciona (key encriptada no banco)
- [x] **Verificar:** GET /accounts NÃO retorna private keys

### 3.2 — ClobService
- [x] Criar `src/polymarket/clob.service.ts`
- [x] Método `initClient(accountId)` → inicializa `ClobClient` para a conta
- [x] Método `deriveCredentials(accountId)` → chama `createOrDeriveApiKey()`
- [x] Método `getBalanceAllowance(accountId, params)` → consulta saldo + allowance do funder
- [x] Método `getTradingReadiness(accountId, orderParams)` → retorna status (`PRONTA_PARA_OPERAR` | `SALDO_INSUFICIENTE` | `CREDENCIAL_INVALIDA`)
- [x] Em `getTradingReadiness`, conta inexistente deve retornar erro de domínio (input inválido), não `CREDENCIAL_INVALIDA`
- [x] Método `releaseAllowance(accountId, params)` → envia aprovação on-chain a partir do backend
- [x] Endpoint protegido `POST /accounts/:id/allowance/release` chamando `releaseAllowance`
- [x] Método `getOrderBook(tokenId)` → retorna bids + asks
- [x] Método `getMidpoint(tokenId)` → retorna preço médio
- [x] Método `getSpread(tokenId)` → retorna spread
- [x] Método `getTickSize(tokenId)` → retorna tick size
- [x] Método `getFeeRate(tokenId)` → retorna fee rate (SEMPRE buscar dinamicamente)
- [x] Método `placeOrder(accountId, orderParams)` → cria e envia ordem
- [x] Em `placeOrder`, `orderParams.requiredAmount` deve usar base units string (inteiro), nunca decimal humano
- [x] Em `placeOrder`, usar `nonce="0"` e gerar `salt` aleatório por ordem para unicidade
- [x] Em `placeOrder`, persistir `orderID` retornado pela Polymarket como ID canônico da ordem
- [x] No `placeOrder`, bloquear envio quando allowance/saldo estiver insuficiente (preflight obrigatório)
- [x] Método `cancelOrder(accountId, orderId)` → cancela ordem
- [x] Método `getOpenOrders(accountId)` → lista ordens abertas
- [x] **Verificar:** `getMidpoint` de um token BTC válido retorna número entre 0 e 1
- [x] **Verificar:** `getOrderBook` retorna array de bids e asks
- [x] **Verificar:** `getTradingReadiness` sinaliza `SALDO_INSUFICIENTE` quando o saldo USDC está abaixo do mínimo
- [x] **Verificar:** `releaseAllowance` em conta `signatureType=2` retorna sucesso sem transação on-chain (`txHashes=[]`)
- [x] **Verificar:** em falha on-chain, prontidão permanece bloqueada e motivo é retornado com clareza

### 3.3 — Derivação de Credenciais
- [x] No `ClobService.initClient`, verificar se a conta já tem `apiKey` no banco
- [x] Se não tem: chamar `deriveCredentials`, salvar `apiKey`, `secret`, `passphrase` encriptados
- [x] Se tem: usar as credenciais existentes
- [x] **Verificar:** segunda chamada ao `initClient` usa credenciais do banco (não deriva novamente)

### 3.4 — Frontend Accounts Page
- [x] Criar `src/app/dashboard/accounts/page.tsx`
- [x] Listar contas com card: nome, endereço truncado, saldo, estratégias ativas, toggle ON/OFF
- [x] Exibir no card o status de prontidão (`PRONTA_PARA_OPERAR`/`SALDO_INSUFICIENTE`/`CREDENCIAL_INVALIDA`) com semáforo verde/amarelo/vermelho
- [x] Exibir no card aviso informativo para conta `signatureType=2`: "allowance manual nao necessario"
- [x] Modal de confirmação de allowance com: `side` (BUY/SELL), `scope` (EXATO/MAX) e aviso de risco
- [x] Exibir substatus no card durante fluxo (`SUBMETENDO_ALLOWANCE`, `CONFIRMANDO_ALLOWANCE`, `ALLOWANCE_FALHOU`)
- [x] Modal "Adicionar Conta" com campos: nome, private key (input type=password), tipo de assinatura
- [x] Modal "Adicionar Conta" com TODOS os 8 campos: name, walletAddress, privateKey, apiKey, secret, passphrase, signatureType
- [x] Ao salvar, credenciais são enviadas ao backend UMA VEZ e não ficam armazenadas no estado do frontend
- [x] **Verificar:** conta aparece na lista após criar
- [x] **Verificar:** toggle de ativo/inativo funciona
- [x] **Verificar:** status muda para verde quando allowance e saldo da conta estiverem OK
- [x] **Verificar:** clique em `Liberar allowance` dispara chamada backend e atualiza status do card sem recarregar a página

---

## FASE 4 — WEBSOCKET E DADOS AO VIVO

### 4.1 — PolymarketWsService
- [x] Criar `src/polymarket/websocket.service.ts`
- [x] Conectar em `wss://ws-subscriptions-clob.polymarket.com/ws/market`
- [x] Enviar mensagem de subscrição após conexão (BLUEPRINT seção 10)
- [x] Enviar `PING` a cada 10 segundos, aguardar `PONG`
- [x] Handler para cada tipo de evento:
  - [x] `book` → atualiza cache local do orderbook
  - [x] `price_change` → atualiza preços incrementalmente
  - [x] `last_trade_price` → registra último trade
  - [x] `market_resolved` → emite evento para estratégias
  - [x] `best_bid_ask` → atualiza best bid/ask (requer `custom_feature_enabled: true`)
- [x] Reconexão automática com backoff exponencial (1s, 2s, 4s, 8s, max 30s)
- [x] **Verificar:** evento `price_change` é recebido dentro de 5 segundos após conectar

### 4.2 — BinanceWsService

- [x] Criar `src/polymarket/binance-ws.service.ts`
- [x] Conectar em `wss://stream.binance.com:9443/stream?streams=btcusdt@trade/btcusdt@kline_1m/btcusdt@bookTicker`
- [x] Parsear campo `c` (currentPrice) do evento como número
- [x] Armazenar último preço no Redis com TTL de 5 segundos: `btc:price:live`
- [x] Emitir evento interno `btc:price:update` para as estratégias consumirem
- [x] Reconexão automática igual ao PolymarketWsService
- [x] **Verificar:** preço BTC é armazenado no Redis e atualiza a cada segundo

### 4.3 — HeartbeatService (CRÍTICO)
- [x] Criar `src/executor/heartbeat.service.ts`
- [x] Para cada conta ativa: loop independente com `setInterval` de 5 segundos
- [x] Manter o `heartbeat_id` por conta em memória
- [x] Em caso de erro 400 com heartbeat_id errado: usar o ID correto da resposta
- [x] Logar heartbeat como `BotLog` com level `INFO`
- [x] Ao desativar uma conta: parar o loop correspondente
- [x] **Verificar:** ordens GTC abertas NÃO são canceladas após 15 segundos de bot rodando

### 4.4 — DashboardGateway (Socket.io)
- [x] Instalar `@nestjs/websockets` e `@nestjs/platform-socket.io`
- [x] Criar `src/dashboard/dashboard.gateway.ts` com `@WebSocketGateway()`
- [x] Validar token JWT no `handleConnection`
- [x] Emitir eventos para o cliente:
  - [x] `btc:price` — preço BTC ao vivo (a cada tick do Binance WS)
  - [x] `signal:new` — novo sinal gerado por uma estratégia
  - [x] `signal:executed` — sinal executado com resultado
  - [x] `position:update` — posição aberta com PnL atualizado
  - [x] `bot:log` — nova linha de log
  - [x] `heartbeat:status` — status do heartbeat por conta
- [x] Namespace por accountId para isolar dados de contas diferentes
- [x] **Verificar:** frontend recebe evento `btc:price` em tempo real

### 4.5 — Frontend Socket Hook
- [x] Criar `src/lib/socket.ts` com singleton Socket.io client
- [x] Criar `src/hooks/useSocket.ts` com auto-connect/disconnect por lifecycle
- [x] Criar `src/store/botStore.ts` com Zustand: `btcPrice`, `botStatus`, `recentLogs`
- [x] Criar `src/store/signalStore.ts` com Zustand: `recentSignals` (últimos 50)
- [x] **Verificar:** preço BTC aparece no frontend e atualiza visualmente

---

## FASE 5 — ESTRATÉGIA BTC 5MIN

### 5.1 — Btc5minAnalyzer
- [x] Criar `src/strategies/btc5min/btc5min.analyzer.ts`
- [x] Implementar Sinal 1 — Lag Arbitrage:
  - [x] Buscar preço referência do contrato Polymarket (campo `reference_price` ou midpoint na abertura)
  - [x] Buscar preço atual do Binance (do Redis `btc:price:live`)
  - [x] Calcular delta percentual
  - [x] Retornar direção e força do sinal (0.0 a 1.0)
- [x] Implementar Sinal 2 — Momentum Técnico:
  - [x] Buscar candles de 1min BTC via REST Binance: `https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=1m&limit=10`
  - [x] Calcular RSI(7) simples
  - [x] Calcular EMA(3) e EMA(8)
  - [x] Calcular volume relativo
  - [x] Combinar em score direcional
- [x] Implementar Sinal 3 — Orderbook Imbalance:
  - [x] Buscar book do token YES do mercado ativo
  - [x] Calcular imbalance bid/ask nos top 5 níveis
  - [x] Retornar direção com peso
- [x] Implementar Sinal 4 — Tempo Restante:
  - [x] Calcular segundos restantes do contrato
  - [x] Aplicar multiplicador conforme regra do BLUEPRINT
- [x] Método `analyze(marketId)` → combina 4 sinais com pesos e retorna:
  ```typescript
  { direction: 'UP' | 'DOWN' | 'SKIP', confidence: number, signals: {...} }
  ```
- [x] **Verificar:** `analyze()` retorna objeto válido com confiança entre 0 e 1
- [x] **Verificar:** quando BTC subiu 0.3% nos últimos 2 candles, sinal retorna `UP`

### 5.2 — Btc5minStrategy
- [x] Criar `src/strategies/btc5min/btc5min.strategy.ts`
- [x] Estender `BaseStrategy`
- [x] Método `findActiveBtc5minMarkets()`:
   - [x] GET `https://gamma-api.polymarket.com/events?active=true&closed=false`
   - [x] Filtrar eventos com tag crypto e slug contendo "bitcoin" e "5" ou "5-min"
   - [x] Retornar lista de `{ marketId, yesTokenId, noTokenId, endsAt }`
- [x] Loop principal (executar a cada 15 segundos):
   - [x] Buscar mercados ativos BTC 5min
   - [x] Para cada mercado: chamar `analyzer.analyze(marketId)`
   - [x] Se `confidence >= MIN_CONFIDENCE (0.65)`:
     - [x] Verificar se já tem posição aberta neste mercado (evitar duplicata)
     - [x] Criar `TradingSignal` e publicar no `SignalBus`
   - [x] Registrar em `BotLog` o resultado da análise (mesmo os SKIPs)
- [x] **Verificar:** em DRY_RUN mode, sinais aparecem no log mas NÃO criam ordens
   ✅ CONFIRMADO: ExecutorService logga "[DRY_RUN] would execute..." sem chamar ClobService
   Verificação manual: DRY_RUN=true, sinais no LogTerminal, sem Trade/Position criados no banco
- [ ] **Verificar:** sem DRY_RUN, um sinal com confiança 0.8 gera uma ordem real
   ✅ PRONTO PARA VALIDAÇÃO: Todas as dependências implementadas (5.12 + 5.13)
   - ✅ 5.12 ExecutorService completo
   - ✅ 5.13 DRY_RUN Mode completo
   - ✅ 5.6 ExitManagerService + RiskService integrado
   - ✅ 5.11 RiskService com 7 validações

   📋 Roteiro: ROTEIRO_VALIDACAO_5.2.15.md na raiz do projeto

   ⚠️ BLOQUEANTE POR 5.15.4 — Consulte OUTRAS_CORRECOES_PENDENTES.md para sequência

  ⏸️ DECISÃO OPERACIONAL (2026-03-24):
     Aguardar FASE 6 (Dashboard) estar pronta ANTES de executar validação real.
     Motivo: Monitorar visualmente na dashboard durante execução da ordem.
     Sequência original: Fase 6 → depois validar 5.2.15
     Risco: até $1 USDC (valor mínimo de operação)

  🔒 GATE ATUALIZADO (2026-03-25 — NORTE_ARQUITETURAL):
     Antes de 5.2.15, executar obrigatoriamente as etapas 5.14 (correções críticas)
     e 5.15 (visibilidade de orderbook). Sem isso, validação real fica bloqueada.

### 5.3 — LatencyMonitorService (NOVO — aprimora Sinal 1)
- [x] Criar `src/strategies/btc5min/latency-monitor.service.ts`
- [x] Loop a cada 2s: medir lag entre Binance e midpoint Polymarket
- [x] Publicar no Redis: `lag:current`, `lag:stats`, `lag:viable`, `lag:history`
- [x] Método público `getLagData()` retornando isViable, currentLagMs, executionBudgetMs
- [x] **Verificar:** `lag:current` no Redis atualiza a cada 2 segundos
- [x] **Verificar:** `lag:viable` muda para false quando lag < 800ms

### 5.4 — OracleTrackerService (NOVO — múltiplas fontes de preço)
- [x] Criar `src/strategies/btc5min/oracle-tracker.service.ts`
- [x] Conectar Bitstamp WS: `wss://ws.bitstamp.net`
- [x] Conectar Coinbase WS: `wss://advanced-trade-ws.coinbase.com`
- [x] Calcular preço estimado Chainlink: Binance(50%) + Bitstamp(25%) + Coinbase(25%)
- [x] Publicar no Redis: `oracle:estimated_price`, `oracle:update_probability`
- [x] Reconexão automática com backoff para ambos os WS
- [x] **Verificar:** `oracle:estimated_price` no Redis atualiza em tempo real
- [x] **Verificar:** falha de Bitstamp/Coinbase não para o serviço

### 5.5 — Refatorar Sinal 1 do Analyzer (usar LatencyMonitor + OracleTracker)
- [x] Atualizar `btc5min.analyzer.ts` — método `calcularSinal1()`
- [x] Se `lag:viable = false` → sinal 1 retorna strength=0 (sem entrada)
- [x] Aplicar `lagMultiplier`: quanto mais margem de tempo, mais confiança
- [x] Aplicar `oracleBonus`: +20% se oracle provavelmente vai atualizar
- [x] **Verificar:** quando lag:viable=false, analyzer retorna SKIP independente do delta
  - ✅ CONFIRMADO: Teste real executado com sucesso (2026-03-24)
  - Resultado: analyzer retorna direction=SKIP, signal1_strength=0, com motivo "Latência insuficiente..."

### 5.6 — ExitManagerService (NOVO — saída antecipada inteligente)
- [x] Criar `src/strategies/btc5min/exit-manager.service.ts`
- [x] Loop a cada 500ms por posição aberta
- [x] STOP-GAIN: token >= $0.85 OU ganho >= $0.30/share → vender com FAK
- [x] STOP-LOSS: BTC reverteu 0.20% na Binance → vender com FAK
- [x] STOP-LOSS: perda >= $0.15/share → vender com FAK
- [x] NÃO sair se < 60 segundos restantes (deixar resolver)
- [x] Toda saída passa pelo RiskService antes de executar
- [x] Registrar exitType, exitPrice, exitedAt no banco
- [x] Emitir `position:early_exit` via DashboardGateway
- [x] **Verificar:** com DRY_RUN=true, log mostra "would exit" sem executar ordem

### 5.7 — Filtro de preço do token (Late Entry Filter)
- [x] Em `btc5min.strategy.ts`, adicionar `aplicarFiltroPrecoToken()`
- [x] Token YES > $0.80 E direção UP → boost +15% na confiança
- [x] Token YES < $0.20 E direção DOWN → boost +15% na confiança
- [x] Token entre $0.40 e $0.60 → penalidade -10% na confiança
- [x] **Verificar:** log mostra filtro aplicado antes de cada entrada

### 5.8 — Migration do banco (novos campos em Position)
- [x] Adicionar campos no `prisma/schema.prisma` model Position:
  `entryLagMs`, `exitType`, `exitPrice`, `exitedAt`,
  `btcPriceAtEntry`, `btcPriceAtExit`, `oracleEstimated`
- [x] Rodar: `npx prisma migrate dev --name add_latency_exit_fields`
- [x] **Verificar:** `npx prisma studio` mostra novos campos na tabela Position

### 5.9 — Dashboard: Painel de Latência
- [x] Criar `src/components/dashboard/LatencyPanel.tsx`
- [x] Mostrar: lag atual em ms, badge Viável/Aguardando, margem de execução
- [x] Mostrar: preços Binance | Bitstamp | Coinbase | Oracle estimado
- [x] Sparkline dos últimos 20 lags
- [x] Evento Socket.io `latency:update` (emitir a cada 2s no DashboardGateway)
- [x] Evento Socket.io `position:early_exit` (emitir quando saída antecipada)
- [x] **Verificar:** painel atualiza em tempo real sem refresh

### 5.10 — SignalBus (era 5.3)
- [x] Criar `src/strategies/signal-bus.service.ts`
- [x] Injetar `ioredis` client (via RedisService)
- [x] Método `publish(signal: TradingSignal)`: publica no canal Redis `signals:{accountId}`
- [x] Método `subscribe(accountId, handler)`: escuta o canal e chama handler
- [x] Método `publishToAll(signal)`: para estratégias que rodam em todas as contas
- [x] **Verificar:** sinal publicado é recebido pelo handler dentro de 100ms (implementado, aguarda teste integrado)

### 5.11 — RiskService (era 5.4)
- [x] Criar `src/executor/risk.service.ts`
- [x] Método `validate(signal: TradingSignal): Promise<{ approved: boolean, reason?: string }>`
- [x] Validação 1: `signal.expiresAt > Date.now()`
- [x] Validação 2: daily loss da conta < `MAX_DAILY_LOSS_USDC`
- [x] Validação 3: posições abertas da conta < `MAX_OPEN_POSITIONS`
- [x] Validação 4: `signal.suggestedSize <= MAX_POSITION_USDC`
- [x] Validação 5: mercado ainda ativo (não resolvido) — será feito no ExecutorService
- [x] Validação 6: sem posição duplicada (mesmo accountId + marketId + side nas últimas 2 min)
- [x] Registrar rejeições em `BotLog` com motivo
- [x] **Verificar:** sinal com daily loss excedido é rejeitado com mensagem clara (implementado, aguarda teste integrado)

### 5.12 — ExecutorService (era 5.5)
- [x] Criar `src/executor/executor.service.ts`
- [x] Subscrever no SignalBus para todas as contas ativas
- [x] Para cada sinal recebido:
  - [x] Chamar `riskService.validate(signal)`
  - [x] Se rejeitado: registrar log e emitir `signal:rejected` no Socket.io
  - [x] Se aprovado:
    - [x] Buscar `feeRateBps` dinamicamente via ClobService
    - [x] Criar ordem usando SDK: `client.placeOrder(...)`
    - [x] Se ordem criada: registrar `Trade` no banco
    - [x] Criar `Position` no banco com status OPEN
    - [x] Emitir `signal:executed` no Socket.io
    - [x] Se erro: registrar erro, não é falha do bot
- [x] **Verificar:** ordem FOK executada aparece como Trade no banco (implementado, aguarda teste integrado)
- [x] **Verificar:** erro de liquidez insuficiente é tratado sem crash (implementado)

### 5.13 — Dry Run Mode (era 5.6)
- [x] Adicionar variável de ambiente `DRY_RUN=true` no `.env`
- [x] Adicionar `DRY_RUN` na validation schema (`validation.schema.ts`)
- [x] Adicionar `executor.dryRun` em `configuration.ts`
- [x] No ExecutorService: se `DRY_RUN=true`, logar "DRY RUN: would execute order" mas não chamar API
- [x] No DashboardGateway: emitir sinal como `signal:new` para o frontend mostrar diferente
- [x] **Verificar:** com `DRY_RUN=true`, sinais aparecem em log sem criar ordens reais (implementado)

### 5.X — TWO-TICK CONFIRMATION STRATEGY (NOVO — 2026-03-31)

**Objetivo:** Elevar taxa de acurácia de 50% para 70%+, reduzindo falsos stop-loss em -30-40%

#### Fase 5.X.1 — Implementação Backend ✅
- [x] Criar `PositionManagerService` com 3 camadas de validação
  - [x] Camada 1: Take Profit imediato (1º tick)
  - [x] Camada 2: Confirmação dupla de stop-loss (2 ticks)
  - [x] Camada 3: Timeout após 8 ticks (~40 seg)
- [x] Implementar `openPosition()` para criar posição com snapshots
- [x] Implementar `processTick()` para avaliar cada novo tick
- [x] Persistência em Redis com TTL e logging completo
- [x] Suportar DRY_RUN com auditoria total

#### Fase 5.X.2 — Integração Sistema ✅
- [x] Registrar PositionManagerService no StrategiesModule (provider + export)
- [x] Injetar no Btc5minStrategy constructor
- [x] Conexão Socket.io (listener already present: `position:early_exit`)
- [x] Emisão de eventos Redis para dashboard em tempo real

#### Fase 5.X.3 — Componente Frontend ✅
- [x] Criar `TradeSignalCard.tsx` com visualização real-time
  - [x] Mostra tipo: COMPRA UP/DOWN, VENDA UP/DOWN, TIMEOUT
  - [x] Exibe: confiança, tick count, PnL, timestamp
  - [x] Animação com auto-desaparição após 3s
  - [x] Histórico dos últimos 50 sinais
- [x] Integrar no dashboard page.tsx
- [x] Renderizar na coluna 2 (acima de ActivePositions)

#### Fase 5.X.4 — Build + Validação ✅
- [x] Backend compila sem erros (`pnpm build`)
- [x] Frontend compila sem erros
- [x] Todas as dependências injetadas corretamente
- [x] Logs de transição de estado funcionam

#### Fase 5.X.5 — Documentação ✅
- [x] `INSTRUCOES_IMPLEMENTACAO_STRATEGY.md` com 7 fases
- [x] `EXPLICACAO_TICKS_E_GARANTIAS.md` com garantias contra perdas
- [x] README.md atualizado com nova fase
- [x] CHECK_LIST.md atualizado

#### Fase 5.X.6 — Próximos Passos (Operação Real)
- [ ] Testar em DRY_RUN com 50+ trades simulados
- [ ] Validar taxa de acurácia: 50% (atual) vs 70%+ (esperado)
- [ ] Documentar resultados em CHANGE_LOG.md
- [ ] Autorizar transição para capital real após validação

### 5.14 — GATE PRÉ-5.2.15: Correções Críticas de Execução e Auditoria (ETAPA A)
- [x] Corrigir no `ExecutorService` o uso de preço hardcoded `0.5` para usar `signal.suggestedPrice`
- [x] Corrigir persistência de `Trade.entryPrice` para refletir preço efetivo da decisão (sem hardcode)
- [x] Corrigir cálculo de `Position.entryLagMs` usando `signal.createdAt` (latência real)
- [x] Corrigir criação de `Trade + Position` com transação atômica (`$transaction`) sem `positionId` vazio
- [x] Em `DRY_RUN`, registrar `BotLog` auditável com campos obrigatórios:
  - [x] `priceSource='polymarket:midpoint'`
  - [x] `midpointAtDecision`
  - [x] `feeRateBps` dinâmico
  - [x] `orderbookSnapshot` no momento da decisão
- [x] **Verificar:** DRY_RUN com logs TRADE auditáveis prova fonte Polymarket (não Binance/hardcoded)
- [x] **Verificar:** query de auditoria confirma ausência de decisões com preço fixo 0.50

### 5.15 — GATE PRÉ-5.2.15: Visibilidade de Orderbook no Frontend (ETAPA B)
- [x] No `DashboardGateway`, emitir evento `market:orderbook` com best bid/ask, spread, midpoint e source
- [x] Criar componente frontend mínimo de mercado (`MarketCard`/equivalente) para exibir orderbook Polymarket ativo
- [x] Integrar `useSocket` para consumir `market:orderbook` com timestamp de fonte
- [x] Mostrar claramente fonte dos preços no card (`polymarket:ws`) para evitar ambiguidade operacional
- [x] **Verificar:** operador visualiza book real do contrato (YES/NO) em tempo real

### 5.15.1 — Rollover de Mercado + Escopo por Estratégia Ativa (CRÍTICO)

Problema observado em produção local:
- ao encerrar o contrato BTC 5min e iniciar o próximo, card de orderbook pode ficar estático (ex.: bid 0 / ask 1 / mid 0.5) até reiniciar backend.

Objetivo arquitetural:
- orderbook deve seguir automaticamente o **mercado ativo atual** sem restart;
- cada card de orderbook deve existir apenas para estratégia/mercado com `isEnabled=true` na tela de estratégias.

- [x] Backend: criar `MarketRegistryService` (ou equivalente) com mapa de mercados ativos por `strategyId + marketKey`
- [x] Backend: atualizar registry em loop (ex.: 10-15s) e detectar rollover (`oldMarketId -> newMarketId`)
- [x] Backend: descoberta prioriza `/markets` com `order=end_date&ascending=true` e filtros `acceptingOrders/enableOrderBook`
- [x] Backend: ao detectar rollover, atualizar subscrição do `PolymarketWsService` com novos `tokenIds` (YES/NO)
- [x] Backend: no rollover, forçar reconexão WS com nova subscrição (`restartWithSubscription`) para garantir `initial_dump`
- [x] Backend: `restartWithSubscription` deve conectar mesmo quando `isRunning` não estava ativo (evitar `wsConnected=false` pós-rollover)
- [x] Backend: remover snapshots stale de tokens antigos ao trocar mercado
- [x] Backend: `market:orderbook` deve incluir `marketId`, `marketKey`, `strategyId`, `isActive` e `source`
- [x] Backend: emitir apenas books de mercados atualmente ativos e habilitados em configuração
- [x] Frontend: renderizar cards de orderbook dinamicamente por `marketKey` habilitado
- [x] Frontend: ocultar card quando estratégia/mercado estiver desativado
- [x] Frontend: badge `STALE` quando `updatedAt` ultrapassar TTL (ex.: > 5s)
- [x] Frontend: ao trocar conta/mercado, limpar snapshots anteriores para evitar “ghost book”
- [x] Frontend: ao receber novo `marketId` no mesmo `strategyId+marketKey`, remover entries do mercado anterior
- [x] Frontend: mostrar janela do contrato no card (`startAt` / `endAt`) e cronômetro regressivo sincronizado com a Polymarket
- [x] Frontend: exibir horário no padrão da operação da Polymarket (`America/New_York`, UTC-4/UTC-5 com DST)
- [x] Frontend: adicionar métrica de "quebra de braço" (imbalance bid/ask top-5 por lado)
- [x] Backend: incluir no evento `market:orderbook` campos de tempo do mercado (`marketStartAt`, `marketEndAt`, `secondsRemaining`)
- [x] Backend: incluir no evento `market:orderbook` métricas de pressão (`bidDepthTop5`, `askDepthTop5`, `imbalancePct`)
- [x] Backend: não emitir `market:orderbook` com fallback artificial (`bid=0/ask=1`) sem snapshot real
- [x] Frontend: quando countdown zerar, enviar `market:rollover:request` para forçar refresh no backend (com debounce)
- [x] Frontend: mostrar estado `ROLLING OVER` durante transição de contrato
- [x] **Verificar:** ao virar candle de 5min, orderbook troca automaticamente para novo mercado sem reiniciar backend
- [ ] **Verificar:** com 2 mercados habilitados no futuro (ex.: BTC 5m + BTC 15m), cada card mostra book correto e independente
- [x] **Verificar:** cronômetro no card acompanha o mesmo ciclo exibido na Polymarket (janela ex.: 9:05–9:10 PM ET)

### 5.15.2 — Execução Controlada da Correção de Rollover (Mentor Claude)

> Fonte mandatória: `CORRECAO_ROLLOVER_BUG.md`
> Regra de execução: **mostrar logs reais antes de avançar para o próximo patch**.

- [x] Ler `CORRECAO_ROLLOVER_BUG.md` completo antes de alterar código
- [x] BLOCO 2: adicionar instrumentação em:
  - [x] `apps/backend/src/polymarket/websocket.service.ts`
  - [x] `apps/backend/src/polymarket/poly-stream.service.ts`
  - [x] `apps/backend/src/dashboard/dashboard.gateway.ts`
  - [x] `apps/frontend/src/hooks/useSocket.ts` (logs de recepção)
- [x] Subir backend e aguardar 1 virada real BTC 5min (sem patch)
- [x] Coletar evidência e confirmar diagnóstico com logs
- [x] Aplicar PATCH 1 (waitForSnapshot):
  - [x] `apps/backend/src/polymarket/websocket.service.ts`
  - [x] `apps/backend/src/polymarket/poly-stream.service.ts`
- [x] Verificar arquivo real `apps/frontend/src/store/marketOrderbookStore.ts`
- [x] Aplicar PATCH 2 no store **se necessário** (funções de transição/prune compatíveis com `useSocket.ts`) — não necessário (store já compatível)
- [x] Aplicar PATCH 3 (hardening no `dashboard.gateway.ts`) **somente se PATCH 1 não eliminar STALE** — não necessário (gate limpo após PATCH 1)
- [x] Executar protocolo de validação do BLOCO 4 em **3 viradas consecutivas**
- [x] **Verificar:** 3 viradas limpas sem restart manual e sem STALE persistente
- [ ] Commit **somente após 3 viradas limpas**

### 5.15.3 — Gate de Desbloqueio para 5.2.15
- [x] Confirmar que 5.15.2 foi concluída integralmente com evidência em logs
- [x] Confirmar que não há fallback operacional para restart manual do backend
- [x] Confirmar que o card de orderbook mantém dados vivos após rollover
- [ ] Só então liberar validação `5.2.15` (ordem real)

### 5.15.4 — Gate Pré-Operação: DRY_RUN Visível e Auditável na Dashboard

Objetivo operacional:
- antes de qualquer ordem real, o operador precisa ver claramente na Dashboard quando o bot está em `DRY_RUN=true` e quando está em `DRY_RUN=false`.

- [ ] Backend: expor estado atual de `DRY_RUN` em evento de socket para Dashboard (ou payload equivalente já existente)
- [ ] Frontend: exibir badge global persistente quando `DRY_RUN=true` (ex.: "MODO SIMULAÇÃO")
- [ ] Frontend: exibir badge global persistente quando `DRY_RUN=false` (ex.: "CAPITAL REAL")
- [ ] Frontend: em `SignalFeed`, distinguir visualmente sinais executados em simulação vs execução real
- [ ] Frontend: em `LogTerminal`, evidenciar entradas `DRY_RUN` com marcação operacional clara
- [ ] **Verificar:** alternar DRY_RUN em `/dashboard/settings` reflete no layout principal sem refresh manual
- [ ] **Verificar:** operador identifica o modo atual (simulação/real) em menos de 2 segundos
- [ ] **Verificar:** registrar evidência (print/log) do modo DRY_RUN antes de liberar `5.2.15`

---

## FASE 6 — DASHBOARD COMPLETA (VERSÃO MELHORADA)

### 6.1 — Layout Base e Navegação ✅ COMPLETA

- [x] Criar `src/components/layout/DashboardLayout.tsx`
  - [x] Sidebar colapsável com ícones + labels PT-BR
  - [x] TopBar fixa com: logo SENTINEL (glow verde), status de conexão, seletor de conta, relógio UTC, botão logout
  - [x] StatusBar com 4 métricas ao vivo: PnL Hoje | Trades Hoje | Win Rate | Posições Abertas
  - [x] Responsivo: sidebar some em telas < 1024px (menu hamburguer)
- [x] Aplicar tema dark futurista com variáveis CSS do BLUEPRINT (já definidas em globals.css)
- [x] Toaster global no layout (já implementado — confirmar que funciona em todas as páginas)
- [x] **Verificar:** layout sem overflow em resolução 1366x768 e 1920x1080

### 6.1.1 — Alinhamento de Fuso Operacional (Polymarket)

- [x] TopBar: exibir horário operacional em `America/New_York` (ET), com indicação de DST
- [x] Opcional: exibir UTC secundário em fonte menor (referência técnica)
- [ ] **Verificar:** horário do TopBar confere com o relógio/janela dos contratos na Polymarket

### 6.2 — Página Overview (/dashboard) — Cockpit Operacional ✅ COMPLETA

Esta é a página mais importante. O operador precisa tomar decisões em <10 segundos.

- [x] Grid principal 3 colunas:
  - [x] Coluna 1 (40%): BtcPriceChart + LatencyPanel
  - [x] Coluna 2 (35%): ActivePositions + SignalFeed
  - [x] Coluna 3 (25%): LogTerminal

#### BtcPriceChart ✅
- [x] Criar `src/components/charts/BtcPriceChart.tsx`
- [x] Usar tabela de candles OHLCV 1min
- [x] Exibe últimos 10 candles (dados de `btc:candles:1m`)
- [x] Cores: verde (up) / vermelho (down)
- [x] Badge: preço atual + variação % em tempo real
- [x] **Verificar:** gráfico renderiza e atualiza sem lag

#### BtcPriceChart — Evolução para Candles Operacionais
- [ ] Evoluir visual para candles OHLC reais (sem aparência de tabela numérica)
- [ ] Mostrar período ativo do contrato como overlay (faixa temporal do mercado corrente)
- [ ] **Verificar:** candles e janela do contrato ajudam leitura de entrada/saída em fim de tempo

#### LatencyPanel ✅ (refatorado)
- [x] Criar `src/components/dashboard/LatencyPanel.tsx`
- [x] Linha 1: lag atual em ms + badge VIÁVEL (verde) ou AGUARDANDO (amber)
- [x] Linha 2: margem de execução disponível em ms
- [x] Linha 3: preços lado a lado — Binance | Bitstamp | Coinbase | Oracle estimado
- [x] Linha 4: probabilidade do oracle atualizar nos próximos 10s (barra de progresso)
- [x] Sparkline dos últimos 20 lags (mini gráfico de linha)
- [x] Atualiza via Socket.io evento `latency:update` (a cada 2s)
- [x] **Verificar:** painel atualiza sem piscar

#### ActivePositions ✅
- [x] Criar `src/components/dashboard/ActivePositions.tsx`
- [x] Card por posição aberta com:
  - [x] Nome do mercado (truncado) + slug
  - [x] Badge YES ou NO (cores diferentes: ciano=YES, amber=NO)
  - [x] Preço de entrada | Preço atual | PnL em $ e %
  - [x] Tamanho da posição em USDC
  - [x] Barra de progresso: tempo restante até resolução (com countdown em segundos)
  - [x] Indicador de ExitManager: se estiver monitorando, mostrar ícone de olho
- [x] PnL atualiza via Socket.io evento `position:update` (a cada 500ms)
- [x] Evento `position:early_exit` → animar saída do card com resultado
- [x] Estado vazio: "Nenhuma posição aberta" com ícone
- [x] **Verificar:** countdown funciona sem drift

#### SignalFeed ✅ (integrado)
- [x] Criar `src/components/dashboard/SignalFeed.tsx`
- [x] Lista dos últimos 20 sinais em scroll vertical
- [x] Por sinal:
  - [x] Ícone ▲ (UP/verde) ou ▼ (DOWN/vermelho)
  - [x] Estratégia (ex: "BTC 5min")
  - [x] Status: EXECUTADO (verde) | DRY_RUN (amber) | NOVO (âmbar)
  - [x] Timestamp relativo (ex: "há 12s")
- [x] Novos sinais entram no topo com animação
- [x] Atualiza via Socket.io eventos `signal:new`, `signal:executed`
- [x] **Verificar:** 20 sinais não causam lag

#### LogTerminal ✅ (integrado)
- [x] Criar `src/components/terminal/LogTerminal.tsx`
- [x] Terminal fundo preto, fonte JetBrains Mono, texto pequeno (12px)
- [x] Scroll automático para o final
- [x] Syntax highlight por nível:
  - [x] INFO = ciano (#00D4FF)
  - [x] WARN = amber (#FFB800)
  - [x] ERROR = vermelho (#FF3B5C)
  - [x] TRADE = verde brilhante (#00FF88)
- [x] Filtros: botões ALL | TRADE | ERROR | WARN
- [x] Botão "Pausar scroll"
- [x] Botão "Limpar"
- [x] Máximo de 200 linhas (buffer circular)
- [x] Atualiza via Socket.io evento `bot:log`
- [x] **Verificar:** 200 logs não causam lentidão

#### Integração Grid 3 Colunas ✅
- [x] Atualizar `/dashboard/page.tsx` com componentes reais
- [x] Grid responsivo: col-span-12 lg:col-span-X
- [x] Coluna 1: 40% (5 cols em lg)
- [x] Coluna 2: 35% (4 cols em lg)
- [x] Coluna 3: 25% (3 cols em lg)
- [x] **Verificar:** layout sem overflow em 1366x768 e 1920x1080

### 6.3 — Qualidade de Dados em Tempo Real (CRÍTICO) ✅ COMPLETA

- [x] Criar hook `src/hooks/useDataFreshness.ts`
  - [x] Recebe TTL esperado por fonte
  - [x] Retorna: `status: 'LIVE' | 'STALE' | 'DEGRADED'` + `ageMs`
- [x] Em cada widget realtime, mostrar badge de frescor:
  - [x] LIVE = ponto verde pulsante
  - [x] STALE = ponto amber estático + "Dado antigo Xs"
  - [x] DEGRADED = ponto vermelho + "Fonte indisponível"
- [x] TTLs por fonte:
  - [x] btc:price:live → STALE se > 5s sem atualização
  - [x] lag:current → STALE se > 10s
  - [x] oracle:estimated_price → STALE se > 30s
  - [x] position:update → STALE se > 3s
- [x] Se fonte crítica cair (Binance WS): banner no topo da dashboard "⚠ Binance desconectada — bot pausado"
- [x] **Verificar:** ao parar BinanceWsService, banner aparece em < 10s

### 6.4 — Páginas Secundárias ✅ COMPLETA

#### /dashboard/positions — Histórico de Posições ✅
- [x] Tabela com colunas: mercado, lado, entrada, saída, PnL, tipo de saída, data
- [x] Filtros: período (hoje/7d/30d), lado (YES/NO), estratégia
- [x] Ordenação por coluna
- [x] Linha de totais: total investido, total PnL, win rate
- [x] Badge especial para saídas antecipadas
- [x] **Verificar:** tabela sem trava com muitos dados

#### /dashboard/signals — Histórico de Sinais ✅
- [x] Tabela com: timestamp, estratégia, direção, confiança, status, motivo de rejeição
- [x] Filtros por status e período
- [x] Gráfico de pizza: distribuição EXECUTADO/REJEITADO/DRY_RUN/SKIP
- [x] Métrica: taxa de conversão de sinais em trades
- [x] Expandir linha para ver detalhes (lagMultiplier, oracleBonus, sinais 1-4 individuais)

#### /dashboard/strategies — Controle de Estratégias ✅
- [x] Toggle por estratégia por conta (BTC 5min, YES/NO Arb, Market Maker)
- [x] Parâmetros editáveis por estratégia:
  - [x] MIN_CONFIDENCE (slider 0.5 a 0.9)
  - [x] MAX_POSITION_USDC (input numérico)
  - [x] EXIT_STOP_GAIN_PRICE (input)
  - [x] EXIT_STOP_LOSS_DELTA (input)
- [x] Salvar via PATCH /accounts/:id/strategies
- [x] **Verificar:** mudar parâmetro em runtime (simulado em localhost)

### 6.4.1 — Persistência Real de Estratégias no Banco (CRÍTICO)

- [x] Criar/validar modelo de banco para configuração por `accountId + strategyId (+ marketKey quando aplicável)`
- [x] Garantir chave única para evitar duplicidade de configuração por conta/estratégia/mercado
- [x] Criar migration Prisma para os campos persistidos de estratégia (toggles + parâmetros)
- [x] No backend, ajustar `PATCH /accounts/:id/strategies` para fazer upsert (não apenas estado em memória)
- [x] No backend, ajustar `GET` de estratégias para ler primeiro do banco e aplicar defaults só quando não houver registro
- [x] No frontend, ao abrir `/dashboard/strategies`, hidratar formulário com valores vindos do backend persistido
- [x] No frontend, após salvar, invalidar cache (React Query/Zustand) e revalidar dados antes de renderizar novamente
- [x] **Verificar:** alterar valor, navegar para outra tela e voltar mantém o valor salvo (sem reset para padrão)
- [x] **Verificar:** reiniciar backend mantém configurações de estratégia já salvas
- [x] **Verificar:** cada estratégia mantém configuração independente (mudança em BTC 5min não altera YES/NO Arb)

#### /dashboard/settings — Configurações Globais ✅
- [x] Limites de risco globais: MAX_DAILY_LOSS_USDC, MAX_OPEN_POSITIONS
- [x] Toggle DRY_RUN (com aviso visual claro quando desativado: "OPERANDO COM CAPITAL REAL")
- [x] Status do sistema: versão, uptime, última inicialização
- [x] Botão "Reiniciar conexões WS" (sem reiniciar o servidor)
- [x] **Verificar:** toggle DRY_RUN mostra alerta de confirmação crítica

### 6.5 — Performance de Frontend

- [x] Stores Zustand com seletores granulares (evitar rerender global a cada tick)
- [x] Frequência de atualização por canal:
  - [x] Posições / exit: máximo 500ms
  - [x] Latência / oracle: 2s
  - [x] Métricas agregadas: 5s
  - [x] Logs: imediato mas com buffer de 100ms para lotes
- [x] Buffer circular para séries temporais (lag, preço, logs) com limite fixo
- [x] Pausar animações quando aba em background (Page Visibility API)
- [ ] **Verificar:** dashboard fluida após 30min contínuos
- [ ] **Verificar:** memória do frontend não cresce após 30min (sem leak)

### 6.6 — Segurança de Interface

- [x] Garantir que nenhum payload contém: privateKey, apiKey, secret, passphrase
- [x] Frontend exibe apenas endereço truncado (0x1234...5678) — nunca completo
- [x] Revisar todos os endpoints REST que o frontend chama — confirmar que retornam apenas dados públicos
- [x] DRY_RUN=false → mostrar badge vermelho permanente "CAPITAL REAL" em toda a dashboard
- [ ] **Verificar:** DevTools Network não mostra dados sensíveis em nenhuma resposta

### 6.7 — Página Trade: Cockpit Operacional com Sinais em Tempo Real ⏳ 0%

Página dedicada ao operador acompanhar e reagir a sinais de compra/venda em tempo real, com foco em decisão operacional.

#### 6.7.1 — Layout Base e Componentes Estruturais ⏳ PRÓXIMO

**Layout 3-colunas confirmado:**
- [ ] Criar `/dashboard/trade/page.tsx` (Server Component com layout base)
- [ ] Coluna 1 (30%): Signal Card (copiado de Dashboard)
- [ ] Coluna 2 (25%): Orderbooks + Latência Panel
- [ ] Coluna 3 (45%): Cockpit Operacional
- [ ] Grid responsivo: mobile stack vertical, tablet 2-col, desktop 3-col
- [ ] TopBar: relógio, status conexão, seletor de conta
- [ ] **Verificar:** layout sem overflow em 1366x768 e 1920x1080 (fluido)

#### 6.7.2 — Signal Card (Cópia da Dashboard) ⏳ 0%
- [ ] Copiar `src/components/dashboard/SignalFeed.tsx` → adaptá-lo para Trade
- [ ] Exibir últimos 20 sinais com filtros: UP/DOWN, BUY/SELL, STATUS
- [ ] Timestamps relativos (há Xs)
- [ ] Cores: BUY=verde, SELL=vermelho
- [ ] Atualiza via Socket.io `signal:new` e `signal:executed`

#### 6.7.3 — Orderbooks Card (Melhoria Futura Planejada) ⏳ 0%
- [ ] Criar `src/components/trade/OrderbooksCard.tsx`
- [ ] Mostrar: Bid, Ask, Midpoint (BTC/USDT 1m)
- [ ] Fonte: `market:orderbook` Socket.io events
- [ ] Design: tabela simples (BID | MID | ASK)
- [ ] Nota: "Melhorias futuras planejadas" como caption
- [ ] Integrar `LatencyPanel` como contexto suporte

#### 6.7.4 — Cockpit Operacional (Núcleo Decisório) ⏳ 0%
- [ ] Criar `src/components/trade/OperationalCockpit.tsx`
- [ ] Indicador visual de decisão: UP (verde) / DOWN (vermelho)
- [ ] Indicador tipo operação: BUY (compra) / SELL (venda)
- [ ] Confiança percentual inline
- [ ] Status de execução: EXECUTADO | DRY_RUN | REJEITADO
- [ ] Histórico de últimas 10 operações com resultado
- [ ] Win Rate: XX%
- [ ] Trades Hoje: N
- [ ] PnL Hoje: $XXX
- [ ] **Verificar:** cockpit atualiza sem lag (< 500ms)

#### 6.7.5 — Web Audio Synthesis (Sinais Sonoros) ⏳ 0%

**Sounds confirmados (Web Audio synthesis, não mp3):**
- [ ] Criar `src/lib/sound-generator.ts` com 4 sons:
  - [ ] **BUY:** frequência 523 Hz (C5), duração 300ms, fade-in/out
  - [ ] **SELL:** frequência 349 Hz (F4), duração 300ms, fade-in/out
  - [ ] **WIN (moedas):** 3 notas: 784 Hz + 988 Hz + 1047 Hz (arpejo), duração 600ms
  - [ ] **LOSS (buzzer):** 200 Hz + 100 Hz (dissonância), duração 400ms, vibrato
- [ ] Hook `useTradeAudio.ts` com:
  - [ ] `playBuySignal()`
  - [ ] `playSellSignal()`
  - [ ] `playWinAlert()`
  - [ ] `playLossAlert()`
  - [ ] `setVolume(percent)` — min 0%, default 30%, max 100%
  - [ ] `mute()` / `unmute()` global toggle
- [ ] Integrar em `OperationalCockpit`: emitir ao receber `signal:executed` ou `position:early_exit`
- [ ] BUY signal ao receber signal com `direction='UP'`
- [ ] SELL signal ao receber signal com `direction='DOWN'`
- [ ] WIN alert ao receber `position:early_exit` com `pnl > 0`
- [ ] LOSS alert ao receber `position:early_exit` com `pnl < 0`
- [ ] **Verificar:** sons não bloqueiam UI (async)

#### 6.7.6 — Integração de Audio em Settings ⏳ 0%
- [ ] Adicionar em `/dashboard/settings`:
  - [ ] Slider de volume Trade Audio (0%-100%, default 30%)
  - [ ] Toggle "Mute Trade Sounds"
  - [ ] Botões de teste: "Testar Buy", "Testar Sell", "Testar Win", "Testar Loss"
- [ ] Persistir preferência em localStorage
- [ ] **Verificar:** mudança de volume reflete imediatamente

#### 6.7.7 — Performance e Fluídez ⏳ 0%
- [ ] Testar página aberta por 30min contínuos
- [ ] **Verificar:** memória não cresce (sem leak)
- [ ] **Verificar:** CPU não sobe > 20% (idle)
- [ ] **Verificar:** sinais chegam em < 2s
- [ ] **Verificar:** sons não causam glitch visual
- [ ] **Verificar:** grid não pisca ao atualizar dados

#### 6.7.8 — Documentação e Finalização ⏳ 0%
- [ ] Atualizar README.md: mencionar `/dashboard/trade` como novo cockpit
- [ ] Atualizar BLUEPRINT.md seção Frontend: adicionar 6.7
- [ ] Atualizar CHANGE_LOG.md com learning de Web Audio
- [ ] **Validação final:** operador consegue tomar decisão em < 5s ao ver signal

---

## ORDEM DE IMPLEMENTAÇÃO ATUALIZADA

```
Fase 6.7 (NOVA):
  6.7.1 → Layout base 3-colunas (UI estrutura)
  6.7.2 → Signal Card (copy-paste + adaptar)
  6.7.3 → Orderbooks Card (simples, futura melhoria)
  6.7.4 → Cockpit Operacional (núcleo decisório)
  6.7.5 → Web Audio Synthesis (4 sons)
  6.7.6 → Audio Settings Integration
  6.7.7 → Performance & Fluidity Check
  6.7.8 → Documentation
```

```
6.1 → Layout base + navegação (fundação)
6.3 → Hook de frescor de dados (sem isso os widgets ficam cegos)
6.2 → Overview: LogTerminal primeiro (mais simples, usa dados já prontos)
      → depois SignalFeed
      → depois ActivePositions
      → depois BtcPriceChart
      → por último LatencyPanel (vem da 5.9)
6.4 → Páginas secundárias (positions → signals → strategies → settings)
6.5 → Performance (só depois de ter tudo funcionando)
6.6 → Revisão de segurança (sempre ao final, antes de produção)
```

---

## CRITÉRIO DE QUALIDADE PARA A FASE 6

O operador deve conseguir responder estas perguntas em menos de 10 segundos olhando a dashboard:

1. O bot está funcionando agora? (heartbeat + conexões)
2. Tenho alguma posição aberta? (ActivePositions)
3. O lag está viável para operar? (LatencyPanel)
4. Qual foi o último sinal e foi executado? (SignalFeed)
5. Houve algum erro recente? (LogTerminal filtrado por ERROR)
6. Quanto ganhei/perdi hoje? (StatusBar)

Se qualquer uma dessas perguntas demorar mais de 10 segundos para ser respondida visualmente, a fase 6 não está completa.

---

## FASE 6.7 — EVOLUÇÃO MULTI-MERCADO (PLANEJADA)

> Objetivo: manter o foco operacional inicial em `BTC 5min` e evoluir de forma controlada para novos mercados/intervalos.
> Escopo alvo: até **3 mercados simultâneos** por conta (ex.: BTC 5min, BTC 15min, BTC 30min), sempre com validação de risco por mercado.

### 6.7.1 — Modelo de Configuração por Mercado
- [ ] Definir `marketKey` canônico por estratégia/intervalo (ex.: `btc-updown-5m`, `btc-updown-15m`)
- [ ] Estruturar configuração por `accountId + marketKey` (toggle + parâmetros)
- [ ] Garantir fallback para defaults globais quando não houver config específica
- [ ] **Verificar:** mudar config de um mercado não altera outro mercado

### 6.7.2 — Backend de Estratégias por Mercado
- [ ] Criar endpoint para listar mercados configuráveis por conta
- [ ] Criar endpoint para atualizar configuração de um mercado específico por conta
- [ ] Persistir status ativo/inativo por mercado em banco
- [ ] Garantir validação de limites de risco por mercado (sem bypass)
- [ ] **Verificar:** conta com mercado inativo não gera sinal para esse mercado

### 6.7.3 — UI de Estratégias em Cards (2 colunas)
- [ ] Página `/dashboard/strategies` deve exibir cards por mercado (grid 2 colunas)
- [ ] Cada card mostra: nome do mercado, status (ATIVO/INATIVO), parâmetros de saída e botão salvar
- [ ] Cada card deve ter toggle independente de ativação
- [ ] Exibir claramente a conta selecionada no topo da página
- [ ] **Verificar:** operador consegue editar e salvar `BTC 5min` sem impactar `BTC 15min`

### 6.7.4 — Execução Simultânea Controlada
- [ ] Permitir execução simultânea de até 3 mercados por conta
- [ ] Isolar fila/execução por `marketKey` para evitar bloqueio cruzado
- [ ] Aplicar `MAX_OPEN_POSITIONS` e `MAX_DAILY_LOSS_USDC` no agregado da conta
- [ ] **Verificar:** falha em um mercado não para os outros mercados ativos

### 6.7.5 — Ordem de Ativação em Produção
- [ ] Primeiro liberar apenas `BTC 5min` (estável)
- [ ] Depois liberar `BTC 15min` com feature flag por conta
- [ ] Só liberar terceiro mercado após validação observacional mínima (24h)
- [ ] **Verificar:** dashboard mostra claramente quais mercados estão ativos por conta

---

## FASE 7 — ESTRATÉGIAS ADICIONAIS

### 7.1 — YES/NO Arbitrage
- [ ] Criar `src/strategies/yes-no-arb/arb.strategy.ts`
- [ ] Escanear mercados com `feesEnabled: false` (sem fee = mais arb disponível)
- [ ] Para cada mercado: buscar best_ask do YES e best_ask do NO
- [ ] Se `ask_yes + ask_no < 0.97` (margem > 3%): gerar sinal
- [ ] Sinal inclui: marketId, yesTokenId, noTokenId, tamanho calculado
- [ ] ExecutorService: ao receber sinal de arb, enviar DOIS pedidos simultâneos (Promise.all)
- [ ] Monitorar se ambos foram preenchidos; se só um, cancelar imediatamente

### 7.2 — Market Maker
- [ ] Criar `src/strategies/market-maker/mm.strategy.ts`
- [ ] Para mercados com spread > 0.04 (4 centavos): colocar orders GTC em ambos lados
- [ ] Gerenciar livro de ordens próprio: cancelar e recolocar quando mercado se move
- [ ] Aproveitar Maker Rebates Program em mercados crypto

### 7.3 — News Sentiment
- [ ] Criar `src/strategies/news-sentiment/news.strategy.ts`
- [ ] Integrar com NewsAPI ou RSS feeds de notícias de crypto
- [ ] Analisar sentimento via API Claude ou OpenAI (configurável)
- [ ] Gerar sinais para mercados cujo slug seja relacionado ao evento da notícia

---

## FASE 8 — HARDENING

### 8.1 — Tratamento de Erros
- [ ] Backend: `AllExceptionsFilter` global no NestJS
- [ ] Backend: retry com backoff exponencial para chamadas de API Polymarket (3 tentativas)
- [ ] Backend: erro 425 (matching engine restart) → esperar 2 segundos e tentar novamente
- [ ] Backend: erro 503 (trading disabled) → pausar executor e alertar dashboard
- [ ] Frontend: `ErrorBoundary` em cada seção da dashboard
- [ ] Frontend: toast de erro para falhas de rede

### 8.2 — Reconexão WebSocket
- [ ] PolymarketWsService: backoff exponencial (1, 2, 4, 8, 16, 30s max)
- [ ] BinanceWsService: mesma lógica
- [ ] DashboardGateway: indicar status de reconexão no evento `bot:connection_status`
- [ ] Frontend: mostrar banner "Reconnecting..." quando WS cair

### 8.3 — Rate Limiting
- [ ] Backend: `@nestjs/throttler` nas rotas REST (100 req/min por IP)
- [ ] ClobService: respeitar limites da Polymarket (BLUEPRINT seção 9)
- [ ] Implementar queue interna para ordens em sequência rápida

### 8.4 — Testes Essenciais
- [ ] Teste: `RiskService.validate()` com todos os cenários de rejeição
- [ ] Teste: `Btc5minAnalyzer.analyze()` com dados mockados
- [ ] Teste: `SignalBus.publish()` e `subscribe()` end-to-end com Redis real
- [ ] Teste: `AccountsService.create()` verifica que key encriptada ≠ key original
- [ ] Teste E2E: fluxo completo login → criar conta → listar mercados

### 8.5 — README e Documentação
- [ ] README.md com: descrição, requisitos, instalação, configuração, como rodar
- [ ] Seção "Primeira Execução": passo a passo para novo usuário
- [ ] Seção "Adicionando Estratégias": como criar uma nova estratégia

---

## CHECKLIST FINAL ANTES DE LIGAR COM CAPITAL REAL

- [ ] DRY_RUN=false está configurado intencionalmente
- [ ] MAX_POSITION_USDC está em valor aceitável (começar com $1–$2)
- [ ] MAX_DAILY_LOSS_USDC está configurado
- [ ] Heartbeat está funcionando (verificar log)
- [ ] WebSocket Polymarket está conectado (verificar dashboard)
- [ ] WebSocket Binance está conectado (verificar preço BTC ao vivo)
- [ ] Pelo menos 1 conta com credenciais derivadas com sucesso
- [ ] Aprovações USDC.e no contrato Exchange feitas (via Polymarket.com na primeira vez)
- [ ] Saldo USDC.e na wallet é suficiente para as operações
- [ ] Logs do backend visíveis no LogTerminal da dashboard
- [ ] Todos os testes da Fase 8.4 passando

---

## NOTAS PARA O AGENTE IA

### O que NUNCA fazer
- Nunca usar `process.env` diretamente — sempre `configService.get()`
- Nunca logar private keys, API secrets ou passphrases
- Nunca enviar private key para o frontend
- Nunca usar `any` em TypeScript
- Nunca committar o arquivo `.env`
- Nunca pular a validação do RiskService antes de executar uma ordem
- Nunca colocar lógica de trading no frontend (apenas visualização)

### Ordem de Prioridade em Conflitos
1. Segurança (proteção de chaves) > tudo
2. Integridade dos dados (não perder trades no banco) > velocidade
3. Robustez (reconexão, retry) > features novas
4. BLUEPRINT.md > qualquer suposição do agente

### Dúvidas Comuns

**Q: Qual SDK usar para interagir com a Polymarket?**
A: `@polymarket/clob-client` + `ethers@5.8.0`. Versão exata do ethers importa.

**Q: Como saber o tokenId YES e NO de um mercado BTC 5min?**
A: Buscar via Gamma API `GET /events?active=true&closed=false`, filtrar por slug relacionado a bitcoin/5min. Cada mercado tem `tokens: [{token_id, outcome: "Yes"}, {token_id, outcome: "No"}]`.

**Q: O nonce das ordens precisa ser sequencial?**
A: Não. O `nonce` no objeto de ordem pode ser `"0"`. O `salt` (número aleatório) garante unicidade. O nonce sequencial é apenas para criar API keys via L1.

**Q: Quando usar FOK vs GTC?**
A: FOK para todas as ordens de trading ativo (BTC 5min, arb). GTC apenas para market making (ordens que ficam esperando no book).

**Q: Como calcular makerAmount e takerAmount?**
A: Em USDC com 6 decimais. $50 USDC = `"50000000"`. O SDK calcula automaticamente se você usar `createAndPostMarketOrder`.

---

*CHECK_LIST versão 1.0 — Sentinel Trading Bot*
*Gerado em: 2026-03-21*

---

## FASE 9 — DEPLOY NO RAILWAY

### 9.1 — Preparação do Repositório
- [ ] Criar repositório no GitHub chamado `sentinel`
- [ ] Fazer push de todo o código para a branch `main`
- [ ] Confirmar que `.env` está no `.gitignore` (nunca commitar)
- [ ] Confirmar que `.env.example` está no repositório (sem valores reais)

### 9.2 — Adaptações de Código para Railway
- [ ] `apps/backend/src/main.ts`: usar `process.env.PORT || 4000` para a porta
- [ ] `apps/backend/nixpacks.toml`: criar com build e start commands
- [ ] `apps/frontend/nixpacks.toml`: criar com build e start commands
- [ ] `apps/frontend/next.config.ts`: garantir que `output: 'standalone'` está configurado
- [ ] **Verificar:** `pnpm build` em ambos os apps roda sem erros antes de subir

### 9.3 — Criação do Projeto no Railway
- [ ] Criar conta em railway.app (login com GitHub)
- [ ] Criar novo projeto: "New Project" → "Deploy from GitHub repo"
- [ ] Selecionar repositório `sentinel`
- [ ] Railway detecta monorepo automaticamente — configurar root directory para `apps/backend`

### 9.4 — Serviços de Infraestrutura
- [ ] Adicionar PostgreSQL: "New Service" → "Database" → "PostgreSQL"
- [ ] Adicionar Redis: "New Service" → "Database" → "Redis"
- [ ] Anotar as variáveis automáticas geradas: `DATABASE_URL` e `REDIS_URL`

### 9.5 — Variáveis de Ambiente (Backend)
- [ ] No serviço backend → aba "Variables" → adicionar TODAS as variáveis do `.env.example`
- [ ] `DATABASE_URL` = referência automática: `${{Postgres.DATABASE_URL}}`
- [ ] `REDIS_URL` = referência automática: `${{Redis.REDIS_URL}}`
- [ ] `POLY_PRIVATE_KEY_1` = sua chave real
- [ ] `POLY_WALLET_ADDRESS_1` = seu endereço real
- [ ] Todas as outras variáveis obrigatórias
- [ ] **Verificar:** backend sobe sem erros de validação de env vars

### 9.6 — Serviço Frontend
- [ ] Adicionar novo serviço apontando para `apps/frontend`
- [ ] Variáveis: `NEXT_PUBLIC_BACKEND_URL` = URL pública do backend Railway
- [ ] `NEXTAUTH_URL` = URL pública do frontend Railway
- [ ] `NEXTAUTH_SECRET` = valor gerado

### 9.7 — Migração do Banco
- [ ] No Railway, serviço backend → aba "Settings" → "Deploy Command"
- [ ] Adicionar: `npx prisma migrate deploy && node dist/main.js`
- [ ] Verificar nos logs que as tabelas foram criadas

### 9.8 — Domínio Personalizado (SuperDomínios)
- [ ] Railway → serviço frontend → Settings → Domains → Add Custom Domain
- [ ] Inserir: `sentinel.seudominio.com.br` (ou domínio de sua escolha)
- [ ] Railway gera um CNAME — anotar
- [ ] SuperDomínios → painel DNS → adicionar registro CNAME com o valor fornecido
- [ ] Aguardar propagação DNS (5–30 minutos)
- [ ] **Verificar:** acessar `sentinel.seudominio.com.br` carrega a dashboard

### 9.9 — Verificação Final em Produção
- [ ] Dashboard carrega no domínio configurado
- [ ] Login funciona
- [ ] Preço BTC aparece ao vivo na dashboard
- [ ] Logs do backend aparecem no LogTerminal
- [ ] Pelo menos uma conta Polymarket cadastrada e ativa
- [ ] Heartbeat aparece nos logs a cada 5 segundos
- [ ] `DRY_RUN=true` configurado para primeiro teste em produção
