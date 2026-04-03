# BLUEPRINT — Sentinel Trading Bot
## Documento de Arquitetura Completo para Agente IA

> **Para o Agente IA:** Este documento é a fonte única de verdade do projeto.
> Leia-o integralmente antes de criar qualquer arquivo.
> Nunca assuma — se uma informação está aqui, use exatamente como descrito.
> Se uma informação não está aqui, pergunte antes de inventar.

---

## 1. VISÃO GERAL DO SISTEMA

### Nome do Projeto
**Sentinel** — Sistema de Trading Automatizado para Polymarket

### Descrição
Sentinel é uma plataforma full-stack de trading automatizado para Polymarket. O sistema é composto por:
- Um **backend TypeScript (Node.js)** que executa as estratégias de trading via CLOB API
- Um **frontend React (Next.js)** com dashboard futurista para monitoramento e controle em tempo real
- Uma arquitetura **multi-conta** que permite gerenciar múltiplas wallets Polymarket com estratégias independentes
- Um sistema de **APIs de análise modulares**, onde cada estratégia roda como um serviço independente que envia sinais para o executor central

### Gate operacional pré-capital real

- A validação de ordem real (`5.2.15`) só pode ocorrer após:
  1. estabilidade de rollover comprovada em viradas reais;
  2. visibilidade explícita de `DRY_RUN` na Dashboard (simulação vs capital real);
  3. evidência operacional registrada no checklist/log.
- Sem esses critérios, manter operação em `DRY_RUN=true`.

### Stack Tecnológico
```
Runtime:        Node.js 20+ (LTS)
Backend:        TypeScript 5+ (NestJS framework)
Frontend:       Next.js 14+ (App Router) + React 18
UI Library:     Shadcn/ui + Tailwind CSS
State:          Zustand (global) + React Query (server state)
WebSocket:      ws (backend) + Socket.io (frontend↔backend)
Database:       PostgreSQL (via Prisma ORM)
Cache:          Redis (posições em tempo real, sinais)
Auth:           NextAuth.js (acesso à dashboard)
Blockchain:     ethers.js v5.8.0
Polymarket SDK: @polymarket/clob-client (latest)
Charts:         Recharts + TradingView Lightweight Charts
Deploy:         Railway (cloud PaaS — sem Docker, sem terminal)
```

---

## 1.1 DOCUMENTAÇÃO OFICIAL POLYMARKET — LOCALIZAÇÃO E USO

> Esta seção é leitura obrigatória para o agente IA antes de qualquer
> implementação que envolva a API Polymarket.

### Localização no sistema

```
D:\Aksurim_Software\projeto_novo_vortex\sentinel_trading_bot\docs\polymarket\
```

### O que contém

Esta pasta é o **Santo Graal** do projeto. Contém a documentação oficial
completa da Polymarket 2026, incluindo todos os schemas OpenAPI, guias
conceituais, exemplos de resposta e especificações de contratos.

### Arquivos de referência rápida (criados para o Sentinel)

| Arquivo | Conteúdo | Prioridade |
|---|---|---|
| `INDEX.md` | Mapa de navegação de toda a pasta | Ler primeiro sempre |
| `01_mercados_btc5min.md` | Como buscar mercados BTC 5min, campos exatos, tokenIds | **CRÍTICA** |
| `02_autenticacao.md` | L1/L2, headers, EIP-712, tipos de assinatura | Alta |
| `03_ordens.md` | Criar/cancelar ordens, campos obrigatórios, respostas | Alta |
| `04_websocket.md` | Conexão WS, subscrição, eventos, PING/PONG | Alta |
| `05_fees_ticksize.md` | Cálculo de fee por mercado, tick size, arredondamento | Média |
| `06_posicoes_resolucao.md` | Posições abertas, resolução, redeem de tokens | Média |
| `07_contratos_enderecos.md` | Todos os endereços Polygon mainnet | Referência |
| `08_erros_rate_limits.md` | Códigos de erro, rate limits, heartbeat | Referência |

### Documentação original Polymarket 2026

```
docs\polymarket├── API Reference\          ← schemas OpenAPI completos de todos os endpoints
│   ├── Events\             ← como listar/buscar eventos e mercados
│   ├── Markets\            ← campos completos do objeto Market
│   ├── Orders\             ← POST order, cancel, heartbeat
│   ├── Orderbook & Pricing\← book, midpoint, spread, price history
│   ├── Overview\           ← autenticação, rate limits, SDKs
│   ├── Profile\            ← posições do usuário
│   └── WebSocket\          ← especificação completa do WebSocket
└── Documentation    ├── Core Concepts\      ← conceitos fundamentais (LEITURA RECOMENDADA)
    ├── Trading\            ← guias de trading, ordens, fees
    ├── Market Data\        ← como buscar mercados (estratégias)
    └── Resources        ├── Contract Addresses.md ← endereços on-chain
        └── Error Codes.md        ← todos os erros possíveis
```

### Regra de uso

**Antes de escrever qualquer código que interaja com a API Polymarket:**
1. Abrir `docs\polymarket\INDEX.md`
2. Identificar o arquivo correto para a funcionalidade
3. Ler o arquivo completamente antes de escrever código
4. Se houver dúvida adicional, consultar o original em `API Reference\` ou `Documentation\`

---

## 2. ESTRUTURA DE DIRETÓRIOS COMPLETA

```
sentinel/
├── apps/
│   ├── backend/                          # NestJS API + Trading Engine
│   │   ├── src/
│   │   │   ├── main.ts                   # Entry point
│   │   │   ├── app.module.ts             # Root module
│   │   │   ├── config/
│   │   │   │   ├── configuration.ts      # Env config com validação
│   │   │   │   └── validation.schema.ts  # Joi schema de env vars
│   │   │   ├── auth/
│   │   │   │   ├── auth.module.ts
│   │   │   │   ├── auth.service.ts       # JWT para dashboard
│   │   │   │   └── jwt.strategy.ts
│   │   │   ├── accounts/
│   │   │   │   ├── accounts.module.ts
│   │   │   │   ├── accounts.service.ts   # Gerencia múltiplas wallets
│   │   │   │   ├── accounts.controller.ts
│   │   │   │   └── dto/
│   │   │   │       └── create-account.dto.ts
│   │   │   ├── polymarket/
│   │   │   │   ├── polymarket.module.ts
│   │   │   │   ├── clob.service.ts       # Wrapper do @polymarket/clob-client
│   │   │   │   ├── websocket.service.ts  # Conexão WS com Polymarket
│   │   │   │   ├── market.service.ts     # Busca e filtra mercados
│   │   │   │   └── types/
│   │   │   │       ├── order.types.ts
│   │   │   │       └── market.types.ts
│   │   │   ├── strategies/
│   │   │   │   ├── strategies.module.ts
│   │   │   │   ├── base.strategy.ts      # Classe abstrata base
│   │   │   │   ├── signal-bus.service.ts # Barramento de sinais
│   │   │   │   ├── btc-5min/
│   │   │   │   │   ├── btc5min.module.ts
│   │   │   │   │   ├── btc5min.strategy.ts    # Lógica principal
│   │   │   │   │   ├── btc5min.analyzer.ts    # Análise técnica
│   │   │   │   │   └── btc5min.types.ts
│   │   │   │   ├── yes-no-arb/
│   │   │   │   │   ├── arb.module.ts
│   │   │   │   │   ├── arb.strategy.ts
│   │   │   │   │   └── arb.types.ts
│   │   │   │   ├── market-maker/
│   │   │   │   │   ├── mm.module.ts
│   │   │   │   │   ├── mm.strategy.ts
│   │   │   │   │   └── mm.types.ts
│   │   │   │   └── news-sentiment/
│   │   │   │       ├── news.module.ts
│   │   │   │       ├── news.strategy.ts
│   │   │   │       └── news.types.ts
│   │   │   ├── executor/
│   │   │   │   ├── executor.module.ts
│   │   │   │   ├── executor.service.ts   # Executa ordens recebidas do bus
│   │   │   │   ├── heartbeat.service.ts  # Loop de heartbeat obrigatório
│   │   │   │   └── risk.service.ts       # Validação de risco pré-execução
│   │   │   ├── positions/
│   │   │   │   ├── positions.module.ts
│   │   │   │   ├── positions.service.ts  # Monitora posições abertas
│   │   │   │   └── positions.controller.ts
│   │   │   ├── dashboard/
│   │   │   │   ├── dashboard.module.ts
│   │   │   │   ├── dashboard.gateway.ts  # Socket.io gateway
│   │   │   │   └── dashboard.service.ts  # Agrega dados para o frontend
│   │   │   └── database/
│   │   │       ├── database.module.ts
│   │   │       └── prisma.service.ts
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   └── migrations/
│   │   ├── test/
│   │   ├── Dockerfile
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   └── frontend/                         # Next.js Dashboard
│       ├── src/
│       │   ├── app/
│       │   │   ├── layout.tsx            # Root layout com providers
│       │   │   ├── page.tsx              # Redireciona para /dashboard
│       │   │   ├── login/
│       │   │   │   └── page.tsx          # Tela de login
│       │   │   ├── dashboard/
│       │   │   │   ├── layout.tsx        # Layout com sidebar
│       │   │   │   ├── page.tsx          # Overview principal
│       │   │   │   ├── accounts/
│       │   │   │   │   ├── page.tsx      # Gestão de contas/wallets
│       │   │   │   │   └── [id]/
│       │   │   │   │       └── page.tsx  # Detalhes de uma conta
│       │   │   │   ├── strategies/
│       │   │   │   │   └── page.tsx      # Configuração de estratégias
│       │   │   │   ├── positions/
│       │   │   │   │   └── page.tsx      # Posições abertas e histórico
│       │   │   │   ├── signals/
│       │   │   │   │   └── page.tsx      # Feed de sinais em tempo real
│       │   │   │   └── settings/
│       │   │   │       └── page.tsx      # Configurações globais
│       │   │   └── api/
│       │   │       └── auth/
│       │   │           └── [...nextauth]/
│       │   │               └── route.ts
│       │   ├── components/
│       │   │   ├── ui/                   # Shadcn components
│       │   │   ├── layout/
│       │   │   │   ├── Sidebar.tsx
│       │   │   │   ├── TopBar.tsx
│       │   │   │   └── StatusBar.tsx     # Barra de conexão/status
│       │   │   ├── dashboard/
│       │   │   │   ├── PnlCard.tsx
│       │   │   │   ├── ActivePositions.tsx
│       │   │   │   ├── SignalFeed.tsx
│       │   │   │   ├── BotStatus.tsx
│       │   │   │   └── AccountSelector.tsx  # Troca entre contas
│       │   │   ├── charts/
│       │   │   │   ├── PnlChart.tsx
│       │   │   │   ├── BtcPriceChart.tsx
│       │   │   │   └── WinRateGauge.tsx
│       │   │   └── terminal/
│       │   │       └── LogTerminal.tsx   # Terminal de logs ao vivo
│       │   ├── hooks/
│       │   │   ├── useSocket.ts          # Conexão Socket.io
│       │   │   ├── useAccount.ts
│       │   │   └── usePositions.ts
│       │   ├── lib/
│       │   │   ├── api.ts                # Axios client para backend
│       │   │   ├── socket.ts             # Socket.io client singleton
│       │   │   └── utils.ts
│       │   ├── store/
│       │   │   ├── accountStore.ts       # Zustand: conta selecionada
│       │   │   ├── botStore.ts           # Zustand: status do bot
│       │   │   └── signalStore.ts        # Zustand: sinais recentes
│       │   └── styles/
│       │       └── globals.css
│       ├── public/
│       ├── Dockerfile
│       ├── next.config.ts
│       ├── tailwind.config.ts
│       └── package.json
│
├── packages/
│   └── shared/                           # Tipos compartilhados
│       ├── src/
│       │   ├── types/
│       │   │   ├── account.types.ts
│       │   │   ├── signal.types.ts
│       │   │   ├── order.types.ts
│       │   │   └── market.types.ts
│       │   └── index.ts
│       └── package.json
│
├── docker-compose.yml
├── docker-compose.dev.yml
├── .env.example
├── .env                                  # NUNCA committar
├── package.json                          # Workspace root (pnpm)
├── pnpm-workspace.yaml
└── README.md
```

---

## 3. VARIÁVEIS DE AMBIENTE

### Arquivo `.env.example` (modelo completo)

```env
# =============================================
# SENTINEL — ENVIRONMENT VARIABLES
# =============================================

# --- DASHBOARD AUTH ---
NEXTAUTH_SECRET=gere_com_openssl_rand_base64_32
NEXTAUTH_URL=http://localhost:3000
DASHBOARD_USERNAME=admin
DASHBOARD_PASSWORD=sua_senha_segura

# --- DATABASE ---
DATABASE_URL=postgresql://sentinel:password@localhost:5432/sentinel_db

# --- REDIS ---
REDIS_URL=redis://localhost:6379

# --- BACKEND ---
BACKEND_PORT=4000
BACKEND_URL=http://localhost:4000
JWT_SECRET=gere_com_openssl_rand_base64_32

# --- POLYMARKET CONTA 1 (principal) ---
POLY_PRIVATE_KEY_1=0x...          # Chave privada EOA (nunca expor)
POLY_WALLET_ADDRESS_1=0x...       # Endereço funder (proxy ou EOA)
POLY_SIGNER_ADDRESS_1=0x...       # Endereço signatário
POLY_SIGNATURE_TYPE_1=0           # 0=EOA, 1=PROXY, 2=GNOSIS_SAFE

# --- POLYMARKET CONTA 2 (opcional) ---
POLY_PRIVATE_KEY_2=0x...
POLY_WALLET_ADDRESS_2=0x...
POLY_SIGNER_ADDRESS_2=0x...
POLY_SIGNATURE_TYPE_2=0

# --- POLYMARKET API URLS (FIXAS - não alterar) ---
CLOB_HOST=https://clob.polymarket.com
GAMMA_API=https://gamma-api.polymarket.com
DATA_API=https://data-api.polymarket.com
RELAYER_URL=https://relayer-v2.polymarket.com
WS_URL=wss://ws-subscriptions-clob.polymarket.com/ws/market
POLYGON_CHAIN_ID=137

# --- CONTRATOS POLYGON MAINNET (FIXOS - não alterar) ---
USDC_CONTRACT=0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174
CTF_CONTRACT=0x4D97DCd97eC945f40cF65F87097ACe5EA0476045
CTF_EXCHANGE=0x4bFb41d5B3570DeFd03C39a9A4D8dE6Bd8B8982E
NEG_RISK_EXCHANGE=0xC5d563A36AE78145C45a50134d48A1215220f80a

# --- RPC POLYGON ---
RPC_URL=https://polygon-rpc.com

# --- BINANCE (para análise de preço BTC) ---
BINANCE_WS_URL=wss://stream.binance.com:9443/stream?streams=btcusdt@trade/btcusdt@kline_1m/btcusdt@bookTicker

# --- LATENCY MONITOR ---
LATENCY_EXECUTION_MS=200
LATENCY_MIN_VIABLE_MS=800
LATENCY_THRESHOLD_PCT=0.10

# --- EXIT MANAGER ---
EXIT_STOP_GAIN_PRICE=0.85
EXIT_STOP_GAIN_DELTA=0.30
EXIT_STOP_LOSS_DELTA=0.15
EXIT_BTC_REVERSAL_PCT=0.20
EXIT_MIN_SECONDS_REMAINING=60

# --- ORACLE TRACKER ---
BITSTAMP_WS_URL=wss://ws.bitstamp.net
COINBASE_WS_URL=wss://advanced-trade-ws.coinbase.com
ORACLE_UPDATE_INTERVAL_MAX_S=30
ORACLE_UPDATE_DEVIATION_PCT=0.5

# --- ESTRATÉGIAS - LIMITES DE RISCO ---
MAX_POSITION_USDC=50              # Máximo por operação (USDC)
MAX_DAILY_LOSS_USDC=200           # Stop diário total
MAX_OPEN_POSITIONS=10             # Máximo de posições simultâneas
BTC5MIN_MIN_CONFIDENCE=0.65       # Confiança mínima para entrar (65%)
ARB_MIN_PROFIT_PCT=0.03           # Lucro mínimo no arb YES+NO (3%)
```

---

## 4. ESTRATÉGIA PRINCIPAL — BTC 5MIN UP/DOWN

### Como Funciona o Mercado

Na Polymarket existem mercados que perguntam: **"Will Bitcoin be higher/lower in X minutes?"**
- Novo mercado abre a cada 5 minutos
- O preço de referência é o BTC spot no momento de abertura
- Resolve em $1 para o lado correto, $0 para o lado errado
- Token YES = BTC vai subir / Token NO = BTC vai cair

### Lógica de Análise (btc5min.analyzer.ts)

O analisador combina 4 sinais independentes. Cada sinal tem um peso. A confiança final é a média ponderada. Se `confiança >= MIN_CONFIDENCE (0.65)`, o executor entra no trade.

#### Sinal 1 — Lag Arbitrage (peso: 0.40)
Detecta quando o preço do BTC no Binance já se moveu significativamente mas a Polymarket ainda não ajustou o preço do contrato.

```
Algoritmo:
1. Preço BTC no Binance agora: P_binance
2. Preço de referência do contrato Polymarket: P_ref
3. Diferença: delta = (P_binance - P_ref) / P_ref * 100
4. Se delta > +0.15% → sinal ACIMA com força proporcional
5. Se delta < -0.15% → sinal ABAIXO com força proporcional
6. Janela de oportunidade: 2–8 segundos após abertura do mercado
```

### 4.1 — LatencyMonitorService (aprimoramento do Sinal 1)

O Sinal 1 é aprimorado com medição real de lag em vez de assumir lag fixo.

Três módulos novos compõem este aprimoramento:

**LatencyMonitorService** (latency-monitor.service.ts)
  - Mede continuamente o lag real entre Binance e Polymarket em ms
  - Publica no Redis: lag:current, lag:stats, lag:viable
  - O Sinal 1 usa lag:viable para decidir se entra ou zera o peso
  - Lag viável = lag atual > (tempo execução bot + 500ms margem)

**OracleTrackerService** (oracle-tracker.service.ts)
  - Monitora Bitstamp WS e Coinbase WS além da Binance
  - Estima o preço que o Chainlink vai reportar (média ponderada)
  - Publica: oracle:estimated_price, oracle:update_probability
  - Pesos: Binance 50%, Bitstamp 25%, Coinbase 25%

**ExitManagerService** (exit-manager.service.ts)
   - Monitora posições abertas a cada 500ms
   - Saída antecipada STOP-GAIN: token >= $0.85 ou ganho >= $0.30/share
   - Saída antecipada STOP-LOSS: BTC reverteu 0.20% ou perda >= $0.15/share
   - Não sai se < 60 segundos restantes (deixa resolver)
   - Executa via ClobService com ordem FAK

**PositionManagerService** (position-manager.service.ts) — NOVO [2026-03-31]
   - Estratégia inteligente de saída com confirmação dupla (Two-Tick)
   - Objetivo: elevar acurácia de 50% → 70%+, reduzindo falsos stop-loss em -30-40%
   - 3 Camadas de Validação:
     1. Take Profit Imediato: Se |delta| >= 0.08 e favorece → venda em 1º tick
     2. Confirmação Dupla: Stop-loss só dispara se 2 ticks confirmam perda
     3. Timeout Protetor: Após 8 ticks (~40seg), libera posição
   - Métodos: `openPosition()`, `processTick()`, `closePosition()`
   - Persistência Redis + logging completo + DRY_RUN auditável
   - 7 Garantias contra perdas não previstas
   - Referência: `EXPLICACAO_TICKS_E_GARANTIAS.md`

Novas URLs de WebSocket:
  Bitstamp: wss://ws.bitstamp.net
  Coinbase: wss://advanced-trade-ws.coinbase.com

Chaves Redis adicionadas:
  lag:current, lag:stats, lag:viable, lag:history
  oracle:estimated_price, oracle:bitstamp:price
  oracle:coinbase:price, oracle:update_probability

### 4.2 — Evolução Multi-Mercado (Roadmap Controlado)

O Sentinel nasce com foco em **BTC 5min** como estratégia principal. A expansão para novos mercados/intervalos deve ser incremental, sem comprometer estabilidade operacional.

Diretrizes obrigatórias para expansão:

1. **Ativação por etapas (serial):**
   - Etapa 1: apenas `btc-updown-5m`
   - Etapa 2: habilitar `btc-updown-15m` por feature flag
   - Etapa 3: habilitar terceiro mercado somente após validação observacional

2. **Escopo máximo inicial:**
   - até **3 mercados simultâneos por conta**

3. **Configuração isolada por mercado:**
   - toda configuração deve ser por `accountId + marketKey`
   - parâmetros de saída/entrada de um mercado não podem sobrescrever outro

4. **Execução e risco:**
   - validação de risco é obrigatória por sinal e por mercado
   - limites globais continuam aplicados no agregado da conta (`MAX_OPEN_POSITIONS`, `MAX_DAILY_LOSS_USDC`)

5. **Dashboard operacional:**
   - a tela `/dashboard/strategies` deve evoluir para cards por mercado (2 colunas)
   - cada card precisa de toggle ativo/inativo independente e persistência própria
   - cada card de orderbook só aparece quando o `marketKey`/estratégia estiver ativo (`isEnabled=true`)
   - cada card deve exibir book do mercado específico (sem compartilhar snapshot entre mercados)

6. **Critério de progressão:**
   - não avançar para o próximo mercado sem estabilidade comprovada do anterior
   - registrar decisão e evidências no `CHANGE_LOG.md`

7. **Rollover de mercado (obrigatório):**
   - ao encerrar um mercado (ex.: BTC 5min) e iniciar o próximo, o backend deve atualizar subscrições WS automaticamente
   - snapshots de tokens antigos devem ser descartados para evitar card congelado/stale
   - é proibido depender de restart do backend para trocar de mercado ativo
   - card de orderbook deve exibir janela oficial do contrato (`startAt`/`endAt`) e cronômetro regressivo
   - padrão de horário operacional do frontend: `America/New_York` (ET, com DST)

#### Sinal 2 — Momentum Técnico (peso: 0.30)
Analisa o movimento recente do BTC usando dados de candles de 1 minuto do Binance.

```
Indicadores calculados:
- RSI(7): acima de 65 = bullish, abaixo de 35 = bearish
- EMA(3) vs EMA(8): cruzamento indica direção
- Volume relativo: volume atual vs média 5 candles (spike > 1.5x = confirmação)
- Tamanho do último candle: > 0.2% = movimento forte
```

#### Sinal 3 — Orderbook Imbalance (peso: 0.20)
Analisa a pressão compradora vs vendedora no orderbook da Polymarket.

```
Algoritmo:
1. Busca book do token YES (bids + asks)
2. Calcula pressão: sum(bids top 5) vs sum(asks top 5)
3. Imbalance > 60% bids → mercado precificando acima
4. Imbalance > 60% asks → mercado precificando abaixo
5. Serve como confirmação ou contradição dos outros sinais
```

#### Sinal 4 — Tempo Restante (peso: 0.10)
Ajusta a confiança com base no tempo restante do contrato.

```
Regra:
- < 60 segundos: não entrar (risco alto, pouco tempo de ajuste)
- 60–180 segundos: confiança reduzida em 20%
- 180–270 segundos: janela ideal de entrada
- > 270 segundos (início do contrato): confiança máxima
```

### Execução da Operação

Quando `confiança >= 0.65`:
1. Calcula o tamanho da posição: `min(MAX_POSITION_USDC, liquidity_available)`
2. Envia sinal para o Signal Bus com direção, tamanho e market_id
3. Executor verifica limites de risco (daily loss, open positions)
4. Executor coloca ordem FOK (Fill or Kill) para garantir execução imediata
5. Aguarda resolução via WebSocket (`market_resolved` event)
6. Registra resultado no banco de dados

### Contrato Matemático da Simulação (V1)

Escopo V1 (obrigatório nesta fase):
- Entrada e saída por `MID`.
- Sem fee e sem slippage.

Definições:
- `entryMid`: preço MID na entrada.
- `exitMid`: preço MID na saída.
- `stake`: valor investido em USDC.
- `shares`: quantidade simulada comprada.

Fórmulas canônicas (stake em USDC):
```
shares = stake / entryMid
exitValue = shares * exitMid
pnl = exitValue - stake
retorno = stake + pnl
```

Forma simplificada para auditoria (quando stake está em "shares"):
```
pnl = stake * (exitMid - entryMid)
retorno = stake + pnl
```

#### Exemplos Numéricos (auditoria manual)

Exemplo UP (lucro):
```
stake = 3.00
entryMid = 0.74
exitMid = 0.86

shares = 3.00 / 0.74 = 4.054054
exitValue = 4.054054 * 0.86 = 3.486486
pnl = 3.486486 - 3.00 = +0.486486
retorno = 3.00 + 0.486486 = 3.486486
```

Exemplo DOWN (perda):
```
stake = 3.00
entryMid = 0.62
exitMid = 0.48

shares = 3.00 / 0.62 = 4.838709
exitValue = 4.838709 * 0.48 = 2.322581
pnl = 2.322581 - 3.00 = -0.677419
retorno = 3.00 - 0.677419 = 2.322581
```

#### Parametrização Operacional da Simulação (V1)

Para evitar regressão por hardcode, os ajustes do simulador devem ser controlados por:

1. **Ambiente (`SIMULATOR_*`)**
   - Ex.: `SIMULATOR_BINANCE_TRIGGER_DELTA_USD`, `SIMULATOR_STOP_LOSS_CONFIRM_TICKS`, `SIMULATOR_STOP_LOSS_POLY_DELTA`, `SIMULATOR_SETTLEMENT_CONFIRM_TICKS`.
2. **Conta (`AccountStrategy.extraConfig.simulator`)**
   - Override fino por `accountId + strategyId (+ marketKey)` sem alterar código.

Regras obrigatórias de proteção:
- Liquidação precoce só bloqueia mercado após confirmação por ticks consecutivos.
- Stop-loss com confirmação também deve respeitar persistência por ticks e filtro de reversão Binance.
- Drawdown máximo da sessão deve ser calculado por patrimônio (`equity = caixa + posição marcada`), não apenas por caixa.
- Se drawdown exceder limite com posição aberta, o bot não deve pausar no meio da operação; a pausa automática só ocorre sem posição aberta.

Contrato de métricas para cockpit/StatusBar:
- `totalTrades` = contador cumulativo real da conta (não depender de limite visual).
- `displayedTrades` = quantidade de linhas retornadas para tabela/paginação.
- O frontend deve exibir os dois quando houver limitação de listagem.

### Contrato Matemático da Simulação (V2 — evolução controlada)

Status atual do V2 no Sentinel:
- Implementado no simulador com ativação por configuração (feature flag).
- Mantido desabilitado por padrão para preservar comparabilidade e auditoria do V1.

Escopo V2:
- Base de cálculo continua por `MID` (entrada/saída).
- Permite aplicar `fee` e `slippage` de forma parametrizada.
- Não substitui o V1 como contrato canônico de validação histórica.

Parâmetros canônicos do V2:
- `simulationEnableFees` / `simulationFeeRatePct`
- `simulationEnableSlippage` / `simulationSlippagePct`
- Fonte de configuração: ambiente (`SIMULATOR_*`) + override por conta (`AccountStrategy.extraConfig.simulator`).

Fórmulas operacionais do V2 (stake em USDC):
```
entryPriceExec = entryMid * (1 + slippagePct)   // BUY, se slippage habilitado
exitPriceExec  = exitMid  * (1 - slippagePct)   // SELL, se slippage habilitado

shares = stake / entryPriceExec
grossPnl = stake * (exitPriceExec - entryPriceExec)
exitValue = stake + grossPnl

entryFee = stake * feeRatePct
exitFee  = exitValue * feeRatePct
fees = entryFee + exitFee

netPnl = grossPnl - fees
retornoLiquido = exitValue - fees
```

Regra de governança:
- Para validações oficiais de fase (B.2/B.3), o V1 segue como baseline de auditoria manual.
- O V2 é habilitado apenas quando o operador solicitar cenário com custos realistas.

### Por que Funciona

O mercado de BTC 5min tem fee máxima de 1.56% (na probabilidade 50/50). Como o bot entra apenas quando a confiança é ≥ 65%, o expected value por trade é:
```
EV = (0.65 × $1.00) - (0.35 × $0.00) - custo_entrada
EV = $0.65 - $0.35 (custo) = $0.30 de margem
```
Mesmo considerando fees e slippage, o EV positivo é sustentável.

---

## 5. ARQUITETURA MULTI-CONTA

### Conceito

Cada "conta" no Sentinel representa uma wallet Polymarket independente. Uma conta tem:
- Suas próprias credenciais (private key, wallet address)
- Suas próprias estratégias habilitadas
- Seu próprio executor (instância independente do CLOB client)
- Seu próprio PnL e histórico
- Visibilidade na dashboard via seletor de conta

### Modelo de Dados (Prisma)

```prisma
model Account {
  id              String      @id @default(cuid())
  name            String      // "Conta Principal", "Conta 2"
  walletAddress   String      @unique
  signerAddress   String
  signatureType   Int         @default(0)
  encryptedKey    String      // AES-256 encrypted private key
  isActive        Boolean     @default(true)
  createdAt       DateTime    @default(now())

  positions       Position[]
  trades          Trade[]
  strategies      AccountStrategy[]
}

model AccountStrategy {
  id                      String    @id @default(cuid())
  accountId               String
  strategyId              String    // "btc5min" | "yesno_arb" | "market_maker" | "news"
  marketKey               String?   // nullable agora; obrigatório no rollout multi-mercado
  isEnabled               Boolean   @default(false)
  minConfidence           Float?
  maxPositionUsdc         Float?
  maxDailyLossUsdc        Float?
  maxOpenPositions        Int?
  arbMinProfitPct         Float?
  exitStopGainPrice       Float?
  exitStopGainDelta       Float?
  exitStopLossDelta       Float?
  exitBtcReversalPct      Float?
  exitMinSecondsRemaining Int?
  config                  Json      @default("{}")
  extraConfig             Json?
  account                 Account   @relation(fields: [accountId], references: [id])
}

model Position {
  id          String    @id @default(cuid())
  accountId   String
  marketId    String
  tokenId     String
  side        String    // "YES" | "NO"
  entryPrice  Decimal
  entryLagMs  Int?
  size        Decimal
  status      String    // "OPEN" | "RESOLVED" | "CANCELLED"
  exitType    String?   // "RESOLVED" | "EARLY_STOP_GAIN" | "EARLY_STOP_LOSS"
  exitPrice   Decimal?
  exitedAt    DateTime?
  btcPriceAtEntry Decimal?
  btcPriceAtExit Decimal?
  oracleEstimated Decimal?
  pnl         Decimal?
  openedAt    DateTime  @default(now())
  closedAt    DateTime?
  account     Account   @relation(fields: [accountId], references: [id])
}

model Trade {
  id              String    @id @default(cuid())
  accountId       String
  positionId      String
  orderId         String    // orderID retornado pela Polymarket
  strategyId      String
  signal          Json      // snapshot do sinal que gerou o trade
  entryPrice      Decimal
  size            Decimal
  fee             Decimal
  status          String    // "FILLED" | "CANCELLED" | "FAILED"
  executedAt      DateTime  @default(now())
  account         Account   @relation(fields: [accountId], references: [id])
}

model BotLog {
  id          String    @id @default(cuid())
  accountId   String?
  level       String    // "INFO" | "WARN" | "ERROR" | "TRADE"
  message     String
  metadata    Json?
  createdAt   DateTime  @default(now())
}
```

---

## 6. SIGNAL BUS — BARRAMENTO DE SINAIS

### Contrato de Interface

Toda estratégia produz sinais neste formato:

```typescript
// packages/shared/src/types/signal.types.ts

export type SignalDirection = 'UP' | 'DOWN' | 'BUY_YES' | 'BUY_NO' | 'SKIP';

export interface TradingSignal {
  id: string;                    // UUID único do sinal
  strategyId: string;            // "btc5min" | "yesno_arb" | "market_maker"
  accountId: string;             // conta que deve executar
  marketId: string;              // condition ID do mercado
  tokenId: string;               // token ID para comprar
  direction: SignalDirection;
  confidence: number;            // 0.0 a 1.0
  suggestedSize: number;         // USDC a investir
  suggestedPrice: number;        // preço máximo a pagar
  orderType: 'FOK' | 'GTC' | 'FAK';
  metadata: Record<string, any>; // dados do sinal para logging
  expiresAt: number;             // unix timestamp — rejeitar se expirado
  createdAt: number;             // unix timestamp
}

export interface SignalResult {
  signalId: string;
  status: 'EXECUTED' | 'REJECTED' | 'EXPIRED' | 'RISK_BLOCKED';
  orderId?: string;
  reason?: string;
}
```

### Fluxo do Signal Bus

```
Estratégia → produz TradingSignal → publica no Redis channel "signals:{accountId}"
                                                    ↓
Signal Bus Service → consome do Redis → valida expiração → passa para Risk Service
                                                    ↓
Risk Service → verifica limites → aprovado → passa para Executor Service
                                                    ↓
Executor Service → cria ordem → assina EIP-712 → POST /order → registra no DB
                                                    ↓
Dashboard Gateway → emite evento Socket.io "signal:executed" → frontend atualiza
```

### Gate Obrigatório Pré-Validação Real (5.2.15)

Antes de qualquer validação com `DRY_RUN=false`, os itens abaixo são mandatórios:

1. **Preço de execução sem hardcode**
   - `ExecutorService` deve usar `signal.suggestedPrice` (fonte: Polymarket midpoint).
   - `Trade.entryPrice` deve refletir o preço efetivo usado na ordem.

2. **Auditoria DRY_RUN completa**
   - Cada decisão DRY_RUN deve registrar em `BotLog` (nível `TRADE`):
     - `priceSource: 'polymarket:midpoint'`
     - `midpointAtDecision`
     - `feeRateBps` dinâmico
     - `orderbookSnapshot` da decisão
   - Sem esses campos, DRY_RUN é considerado não auditável.

3. **Integridade de persistência de execução**
   - Criação de `Trade + Position` deve ser atômica (`$transaction`).
   - `Position.entryLagMs` deve usar latência real (`Date.now() - signal.createdAt`).

4. **Visibilidade operacional do book**
   - Backend deve emitir `market:orderbook` com `bestBid`, `bestAsk`, `spread`, `midpoint`, `source`.
   - Frontend deve exibir o book real do contrato Polymarket no cockpit operacional.

5. **Rollover automático sem restart**
   - Em virada de mercado (5min/15min), o sistema deve migrar para novos `tokenIds` automaticamente.
   - Evento de orderbook deve carregar `strategyId`, `marketKey`, `marketId`, `isActive` e `updatedAt`.
   - Frontend deve sinalizar `STALE` quando TTL do book expirar e ocultar books de mercados inativos.
   - Evento de orderbook deve incluir `marketStartAt`, `marketEndAt`, `secondsRemaining`.
   - Evento de orderbook deve incluir pressão top-5: `bidDepthTop5`, `askDepthTop5`, `imbalancePct`.

Regra de progressão:
- Só avançar para 5.2.15 (ordem real) após conclusão e evidência dos pontos 1–4.

### Playbook de Produção — FASE R (Operação Real)

Diretrizes mandatórias para a fase de operação com capital real:

1. **Sem tentativa e erro em produção**
   - Toda mudança deve ser validada em DRY_RUN com evidência antes de qualquer envio real.
   - Em dúvida de comportamento de API, consultar guias locais e referências oficiais antes de codar.

2. **WS-first para leitura de mercado**
   - Priorizar `wss://ws-subscriptions-clob.polymarket.com/ws/market` para book/preço/estado de mercado.
   - Evitar polling agressivo de `/book` e `/midpoint` quando o canal WS estiver saudável.

3. **Contrato de execução real (BTC 5min)**
   - Entrada com `FOK`.
   - `feeRateBps` sempre dinâmico (sem hardcode).
   - Tick size validado antes da assinatura/envio.

4. **Tratamento de limite e erro**
   - Operar com limites conservadores internos (abaixo do limite real da exchange).
   - Em `429`: backoff exponencial com jitter.
   - Em `425`: retry controlado.
   - Em `503`: pausar execução e sinalizar status degradado.

5. **Governança de rollout**
   - FASE R deve ser executada em branch dedicada fora da `main`.
   - `DRY_RUN=false` só com aprovação explícita do operador e checklist de risco aprovado.
   - Primeira validação real deve usar micro-lote e janela de observação assistida.

---

## 7. AUTENTICAÇÃO DA DASHBOARD

### Fluxo

A dashboard usa NextAuth.js com provider `Credentials`. O login é feito com usuário/senha definidos nas variáveis de ambiente. Após login, o NextAuth cria uma sessão JWT que é verificada em todas as rotas protegidas.

### Proteção de Rotas

Todas as rotas `/dashboard/*` são protegidas via middleware do Next.js. Sem sessão válida, redireciona para `/login`.

```typescript
// middleware.ts (raiz do frontend)
export { default } from "next-auth/middleware"
export const config = { matcher: ["/dashboard/:path*"] }
```

### Comunicação Frontend ↔ Backend

O frontend se comunica com o backend de duas formas:
1. **REST (via Axios)**: para operações de leitura/escrita (buscar contas, histórico, configurações)
2. **Socket.io**: para dados em tempo real (logs, sinais, preços, status do bot)

O backend valida o JWT do NextAuth em todas as rotas REST usando um guard NestJS. O Socket.io valida o token no handshake de conexão.

---

## 8. DASHBOARD — ESPECIFICAÇÃO VISUAL

### Tema e Estética

**Estilo:** Terminal futurista — fundo escuro profundo, detalhes em verde neon/ciano, tipografia monospace para dados técnicos, animações de scan e pulse para dados ao vivo.

**Paleta:**
```css
--bg-primary: #050A0F;       /* fundo principal */
--bg-secondary: #0A1520;     /* cards/painéis */
--bg-tertiary: #0F2030;      /* elementos elevados */
--accent-green: #00FF88;     /* positivo/ativo/lucro */
--accent-cyan: #00D4FF;      /* informação/ativo */
--accent-amber: #FFB800;     /* alerta/atenção */
--accent-red: #FF3B5C;       /* negativo/perda/erro */
--text-primary: #E0F0FF;     /* texto principal */
--text-secondary: #6B8FAF;   /* texto secundário */
--border: #1A3050;           /* bordas */
```

**Fontes:**
- Display/Headers: `IBM Plex Mono` (Google Fonts)
- Body: `Inter` (apenas para textos corridos)
- Dados técnicos: `JetBrains Mono`

### Páginas e Componentes

#### Página: `/dashboard` (Overview)
- **TopBar**: Logo "SENTINEL" (monospace, glow verde), status de conexão Polymarket (dot pulsante), seletor de conta ativo, relógio ET (`America/New_York`) e UTC secundário opcional
- **StatusBar**: 4 métricas ao vivo: PnL Hoje | Trades Hoje | Win Rate | Posições Abertas
- **Grid principal** (3 colunas):
  - Col 1 (40%): BtcPriceChart — candles OHLC ao vivo + overlay da janela do contrato ativo
  - Col 2 (35%): ActivePositions — lista de posições abertas com PnL em tempo real
  - Col 3 (25%): SignalFeed — feed vertical de sinais recentes (últimos 20)
- **LogTerminal** (fundo): terminal de logs ao vivo na parte inferior (altura 200px), scrollável, com syntax highlight por nível (INFO=ciano, WARN=amber, ERROR=vermelho, TRADE=verde)
- **MarketOrderbookCard**: card por mercado ativo/habilitado com best bid/ask, midpoint, spread, cronômetro (`secondsRemaining`) e métrica de "quebra de braço" (`imbalancePct`)

#### Página: `/dashboard/accounts`
- Lista de todas as contas configuradas
- Card por conta: nome, endereço (truncado), saldo USDC, PnL total, estratégias ativas, botão ON/OFF
- Card por conta também exibe **Status de Prontidão para Trading** (semáforo):
  - Verde: `PRONTA_PARA_OPERAR` (saldo + allowance OK para o fluxo atual)
  - Amarelo: `ALLOWANCE_PENDENTE` ou `SALDO_BAIXO`
  - Vermelho: `CREDENCIAL_INVALIDA`/`ERRO_CONECTIVIDADE`
- Quando status for `ALLOWANCE_PENDENTE`, exibir ação explícita no card: botão **"Liberar allowance"**
- Clique em "Liberar allowance" abre modal de confirmação com tipo de aprovação:
  - BUY: aprovar USDC.e para Exchange
  - SELL: aprovar token condicional para Exchange (ou `setApprovalForAll` quando aplicável)
  - Escopo: `EXATO` (valor da ordem) ou `MAX` (one-time operacional)
- Após submissão on-chain: mostrar substatus no card (`SUBMETENDO`, `CONFIRMANDO`, `FALHA`, `CONCLUIDO`) até atualizar a prontidão final
- Botão "Adicionar Conta" → modal com formulário seguro

#### Página: `/dashboard/strategies`
- Por conta selecionada: lista de estratégias disponíveis
- Card por estratégia: nome, descrição, status (ativo/inativo), métricas (trades, win rate, PnL)
- Nesta fase, foco em ativação/inativação por conta/mercado; tuning fino centralizado em `/dashboard/settings`

#### Página: `/dashboard/positions`
- Tabela de posições abertas e histórico
- Filtros: conta, estratégia, status, período
- Cada linha: mercado, lado, entrada, tamanho, PnL atual, status

#### Página: `/dashboard/signals`
- Feed completo de todos os sinais gerados
- Por sinal: estratégia, direção, confiança (barra), preço sugerido, status (executado/rejeitado)
- Filtros por estratégia e resultado
- Campos textuais devem sanitizar valores vazios/`undefined`; fallback explícito (`Sem resumo` / `N/D`) é obrigatório

#### Página: `/dashboard/settings`
- Centraliza o tuning operacional (simulação + modo real) em um painel único
- `Máximo de posições abertas` deve existir no bloco principal de moldagem da estratégia
- Não manter card duplicado de limites em somente leitura quando o valor já é configurável no mesmo fluxo

#### Página: `/dashboard/trade`
- Layout em 3 colunas: sinais | contexto de mercado | cockpit operacional
- Cockpit deve separar explicitamente:
  - `SIMULADOR (DRY RUN)` para saldo, equity, PnL, win rate e registros BUY/SELL
  - `CONTA REAL (PREFLIGHT)` para prontidão BUY/SELL (saldo/allowance)
- Exibir no cabeçalho badge inequívoca de modo (`MODO SIMULADO` vs `CAPITAL REAL`)

### Qualidade de Informação (tempo real)

Todo componente de dados ao vivo deve expor estado de frescor explícito:
- `LIVE`: dado dentro do TTL esperado
- `STALE`: dado atrasado (fonte sem atualização recente)
- `DEGRADED`: fonte indisponível e fallback ativo

Contrato mínimo por widget realtime:
```typescript
interface RealtimeDataHealth {
  state: 'LIVE' | 'STALE' | 'DEGRADED';
  updatedAt: number;   // Date.now() em ms
  ageMs: number;       // agora - updatedAt
  source: string;      // ex: "binance", "polymarket", "oracle"
}
```

Regras operacionais de UI:
1. Sem dado `LIVE`, nunca apresentar número como "tempo real".
2. Se Binance cair, exibir banner degradado global na dashboard.
3. Queda de Bitstamp/Coinbase não derruba dashboard; usar fallback e marcar `DEGRADED`.

### Observabilidade de Estratégia (Fase 5.3+)

Além de preço e PnL, a dashboard deve exibir os indicadores que explicam decisão:
- `lag:current`, `lag:viable`, `executionBudgetMs`
- `oracle:estimated_price`, `oracle:update_probability`
- eventos de saída antecipada `position:early_exit`

Eventos Socket.io adicionais para visão operacional:
```typescript
'latency:update' => {
  currentLagMs: number;
  avgLagMs: number;
  isViable: boolean;
  executionBudgetMs: number;
  binancePrice: number;
  bitstampPrice: number;
  coinbasePrice: number;
  oracleEstimated: number;
  oracleUpdateProbability: number;
  updatedAt: number;
}

'position:early_exit' => {
  positionId: string;
  exitReason: 'STOP_GAIN' | 'STOP_LOSS' | 'BTC_REVERSAL';
  entryPrice: number;
  exitPrice: number;
  pnl: number;
  updatedAt: number;
}
```

### Performance e Baixa Latência da Interface

Objetivo: atualização visual rápida sem interferir na execução do bot.

Diretrizes:
1. Frontend nunca executa lógica de trading; apenas visualiza e envia comandos seguros.
2. Frequência por tipo de dado:
   - Crítico (posição/early exit): até 500ms
   - Latência/oracle: 2s
   - Métricas agregadas: 5s
3. Stores com seletores granulares para evitar rerender global por tick.
4. Séries em memória com buffer circular (limite fixo por widget).
5. Em aba em background, reduzir updates não críticos para preservar recursos.

Critérios de aceite da UX operacional:
- Operador identifica em segundos por que um sinal foi executado/rejeitado.
- Dashboard permanece responsiva após 30 minutos de carga contínua.
- Nenhum dado sensível (private key/secret/passphrase) aparece no cliente.

---

## 9. SERVIÇOS CRÍTICOS

### HeartbeatService (OBRIGATÓRIO)

Este serviço é crítico. Se parar, todas as ordens abertas na Polymarket são canceladas automaticamente após 10 segundos.

```typescript
// executor/heartbeat.service.ts
// - Roda em background para cada conta ativa
// - Envia POST https://clob.polymarket.com/heartbeat a cada 5 segundos
// - Guarda o heartbeat_id retornado e usa no próximo envio
// - Em caso de erro, tenta reconectar imediatamente
// - Loga STATUS no SignalBus para visualização na dashboard
```

### WebsocketService (Polymarket)

```typescript
// polymarket/websocket.service.ts
// URL: wss://ws-subscriptions-clob.polymarket.com/ws/market
// - Conecta e subscreve nos markets ativos de BTC 5min
// - Subscription message: { type: "market", assets_ids: [...], custom_feature_enabled: true }
// - Envia PING a cada 10 segundos, aguarda PONG
// - Processa eventos: book, price_change, last_trade_price, market_resolved
// - Em market_resolved: notifica estratégia BTC5min do resultado
// - Reconexão automática com backoff exponencial em caso de queda
```

### RiskService

```typescript
// executor/risk.service.ts
// Validações antes de cada execução:
// 1. daily_loss atual < MAX_DAILY_LOSS_USDC
// 2. open_positions count < MAX_OPEN_POSITIONS
// 3. position_size <= MAX_POSITION_USDC
// 4. signal.expiresAt > Date.now() (não expirou)
// 5. mercado ainda ativo (não resolvido)
// Retorna: { approved: boolean, reason?: string }
```

---

## 10. INTEGRAÇÕES EXTERNAS

### Binance WebSocket (Dados BTC)

```
URL COMBINADA (3 streams numa conexão — implementar assim):
wss://stream.binance.com:9443/stream?streams=btcusdt@trade/btcusdt@kline_1m/btcusdt@bookTicker

Stream @trade      → preço a cada trade executado (<10ms) — lag arb
Stream @kline_1m   → candles 1min em tempo real — RSI(7), EMA(3), EMA(8)
Stream @bookTicker → melhor bid/ask em tempo real — pressão direcional

REST (apenas na inicialização para popular candles históricos):
https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=1m&limit=10

Dados armazenados no Redis:
  btc:price:live  → do @trade  (TTL 5s)
  btc:bid:live    → do @bookTicker (TTL 5s)
  btc:candles:1m  → buffer 10 candles (TTL 120s)
  btc:rsi:7       → calculado quando candle fecha (TTL 90s)
  btc:ema:3/8     → calculado quando candle fecha (TTL 90s)

Documentação completa: docs/polymarket/09_binance_streams.md
```

### Polymarket CLOB API (operações autenticadas)

```
Base URL: https://clob.polymarket.com
Autenticação: 5 headers obrigatórios em TODA requisição trading
  - POLY_ADDRESS
  - POLY_SIGNATURE (HMAC-SHA256 do request usando secret)
  - POLY_TIMESTAMP (unix agora)
  - POLY_API_KEY
  - POLY_PASSPHRASE

Endpoints usados pelo bot:
  POST   /order          → colocar ordem
  DELETE /order          → cancelar ordem
  GET    /orders         → listar ordens abertas
  POST   /heartbeat      → manter sessão viva
  GET    /book           → orderbook de um token
  GET    /midpoint       → preço médio
  GET    /spread         → spread atual
  GET    /tick-size      → tick size do mercado
  GET    /fee-rate       → fee do mercado (buscar sempre dinamicamente)
```

### Pré-requisito de Trading ("Abrir a Porteira" = Allowance)

Antes de enviar ordens, o **funder address** da conta precisa ter aprovação on-chain para o Exchange gastar os ativos corretos.

- BUY: allowance de **USDC.e** >= valor de compra.
- SELL: allowance de **conditional token** >= quantidade de venda.

Regras operacionais do Sentinel:
1. Não enviar ordem se `balance/allowance` estiver insuficiente.
2. Rodar preflight por conta antes do primeiro trade e periodicamente durante operação.
3. Expor status por conta na dashboard (`PRONTA_PARA_OPERAR`, `ALLOWANCE_PENDENTE`, etc.).
4. Tratar `INVALID_ORDER_NOT_ENOUGH_BALANCE` como sinal de rechecagem imediata de allowance.

Contrato backend para ação de liberação via dashboard:
- Endpoint protegido: `POST /accounts/:id/allowance/release`
- Body mínimo: `{ side: "BUY" | "SELL", tokenId?: string, scope: "EXATO" | "MAX", amount?: string }`
- Resposta: `{ txHash: string, status: "SUBMETIDO" | "CONFIRMADO" | "FALHA" }`
- Regra: private key nunca sai do backend; assinatura e envio da transação de aprovação acontecem apenas no backend.

Estados canônicos de prontidão por conta:
- `PRONTA_PARA_OPERAR`
- `ALLOWANCE_PENDENTE`
- `SALDO_BAIXO`
- `CREDENCIAL_INVALIDA`
- `ERRO_CONECTIVIDADE`

Subestados transitórios de UX (somente dashboard):
- `SUBMETENDO_ALLOWANCE`
- `CONFIRMANDO_ALLOWANCE`
- `ALLOWANCE_FALHOU`

Referências oficiais (docs/polymarket):
- `Documentation/Trading/Orders/Orders Overview.md` (seção Allowances)
- `Documentation/Trading/Quickstart.md` (insufficient allowance)
- `Documentation/Trading/Client Reference/Client Reference L2 Methods.md` (`getBalanceAllowance`)

### Contrato Interno de placeOrder (Sentinel)

Para evitar ambiguidade entre frontend/estratégias e payload da Polymarket:

1. `orderParams.requiredAmount` no backend deve estar em **base units string** (inteiro), nunca decimal humano.
   - Exemplo USDC.e: `$50.00` -> `"50000000"`.
2. Unicidade da ordem segue padrão Polymarket:
   - `nonce` de ordem pode ser `"0"`.
   - `salt` deve ser **aleatório por ordem** (fonte criptográfica), evitando duplicatas.
3. `orderID` retornado pela Polymarket é a referência canônica para persistência/cancelamento.
4. Em `INVALID_ORDER_DUPLICATED`, gerar novo `salt`, revalidar risco e reenviar uma única vez (sem loop infinito).

### Gamma API (descoberta de mercados)

```
Base URL: https://gamma-api.polymarket.com
Sem autenticação necessária

Endpoints usados:
  GET /events?active=true&closed=false&order=volume_24hr  → listar mercados ativos
  GET /markets?slug={slug}                                → buscar mercado específico

Para BTC 5min: filtrar eventos com tag "crypto" e duração <= 5min
```

---

## 11. REGRAS DE SEGURANÇA

### Proteção de Chaves Privadas

1. Private keys NUNCA saem do backend
2. Armazenadas encriptadas no banco (AES-256-GCM) com chave derivada de `JWT_SECRET`
3. Decriptadas apenas em memória no momento da assinatura
4. Nunca logadas, nunca enviadas para o frontend
5. O frontend só vê endereço truncado (ex: `0x1234...5678`)

### Validações

1. Toda entrada do frontend é validada com class-validator (DTOs NestJS)
2. Rate limiting na API do backend: 100 req/min por sessão
3. O executor rejeita sinais expirados (expiresAt < Date.now())
4. O executor rejeita ordens duplicadas (mesmo marketId + accountId + side nos últimos 30s)

---

## 12. DOCKER COMPOSE

```yaml
# docker-compose.yml (produção simplificada)
version: '3.8'
services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: sentinel_db
      POSTGRES_USER: sentinel
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"

  backend:
    build: ./apps/backend
    env_file: .env
    ports:
      - "4000:4000"
    depends_on:
      - postgres
      - redis
    command: sh -c "npx prisma migrate deploy && node dist/main.js"

  frontend:
    build: ./apps/frontend
    env_file: .env
    ports:
      - "3000:3000"
    depends_on:
      - backend
    environment:
      - NEXT_PUBLIC_BACKEND_URL=http://backend:4000

volumes:
  postgres_data:
```

---

## 13. ORDEM DE IMPLEMENTAÇÃO (para o Agente IA)

Seguir esta ordem exata. Não pular etapas. Não implementar etapa N sem a N-1 estar completa e testada.

```
FASE 1 — Fundação
  1.1  Monorepo setup (pnpm workspaces + tsconfig base)
  1.2  Package shared (tipos TypeScript compartilhados)
  1.3  Docker Compose com postgres + redis
  1.4  Backend: NestJS scaffolding + módulo config
  1.5  Backend: Prisma schema + migrations
  1.6  Frontend: Next.js scaffolding + layout base

FASE 2 — Autenticação
  2.1  Backend: AuthModule + JWT strategy
  2.2  Frontend: NextAuth + página de login
  2.3  Frontend: middleware de proteção de rotas
  2.4  Teste: login funcional end-to-end

FASE 3 — Contas Polymarket
  3.1  Backend: AccountsModule + encriptação de keys
  3.2  Backend: ClobService (wrapper @polymarket/clob-client)
  3.3  Backend: derivação de credenciais L1→L2
  3.4  Frontend: página /accounts + CRUD de contas
  3.5  Teste: criar conta, derivar credenciais, listar ordens abertas

FASE 4 — WebSocket e Dados ao Vivo
  4.1  Backend: PolymarketWsService (conexão + PING/PONG)
  4.2  Backend: BinanceWsService (preço BTC)
  4.3  Backend: HeartbeatService (crítico)
  4.4  Backend: DashboardGateway (Socket.io para frontend)
  4.5  Frontend: hook useSocket + store de dados ao vivo
  4.6  Teste: preços BTC chegando no frontend em tempo real

FASE 5 — Estratégia BTC 5min (ESTRATÉGIA PRINCIPAL)
  5.1  Backend: Btc5minAnalyzer (4 sinais + confiança)
  5.2  Backend: Btc5minStrategy (loop de detecção de mercados)
  5.3  Backend: SignalBus (Redis pub/sub)
  5.4  Backend: RiskService (validações)
  5.5  Backend: ExecutorService (criação + envio de ordens)
  5.6  Teste: rodar em DRY RUN (sem executar ordens reais) e verificar logs

FASE 6 — Dashboard Completo
  6.1  Frontend: TopBar + StatusBar + tema futurista
  6.2  Frontend: BtcPriceChart (TradingView Lightweight Charts)
  6.3  Frontend: ActivePositions + PnL em tempo real
  6.4  Frontend: SignalFeed
  6.5  Frontend: LogTerminal
  6.6  Frontend: páginas Strategies, Positions, Signals

FASE 7 — Estratégias Adicionais
  7.1  Backend: YES+NO Arb strategy
  7.2  Backend: Market Maker strategy
  7.3  Backend: News Sentiment strategy
  7.4  Frontend: configuração das estratégias adicionais

FASE 8 — Hardening
  8.1  Tratamento de erros globais (backend + frontend)
  8.2  Reconexão automática WebSocket
  8.3  Rate limiting
  8.4  Testes de integração principais
  8.5  Documentação README final
```

---

## 14. CONVENÇÕES DE CÓDIGO

```
Nomenclatura:
  - Arquivos:     kebab-case (ex: btc5min.strategy.ts)
  - Classes:      PascalCase (ex: Btc5minStrategy)
  - Variáveis:    camelCase (ex: signalConfidence)
  - Constantes:   UPPER_SNAKE (ex: CLOB_HOST)
  - Tipos/Interfaces: PascalCase com prefixo descritivo (ex: TradingSignal)

TypeScript:
  - Strict mode ativado sempre
  - Sem "any" — usar unknown + type guard se necessário
  - Interfaces para objetos de dados, Types para unions/primitivos
  - Async/await (nunca .then/.catch aninhados)

NestJS:
  - Um módulo por domínio
  - Serviços injetáveis (não instanciar manualmente)
  - DTOs com class-validator para toda entrada externa
  - Usar ConfigService para acessar env vars (nunca process.env direto)

Commits:
  - feat: nova funcionalidade
  - fix: correção de bug
  - chore: setup/config/deps
  - docs: documentação
```

---

*BLUEPRINT versão 1.0 — Sentinel Trading Bot*
*Gerado em: 2026-03-21*

---

## 15. DEPLOY — RAILWAY

### Por que Railway

Railway é uma plataforma cloud onde você sobe o projeto pelo painel visual, sem precisar de terminal Linux ou Docker. Cada serviço (backend, frontend, banco, cache) é um "serviço" independente no painel. Deploy automático a cada commit no GitHub.

### Estrutura de Serviços no Railway

```
Projeto: sentinel
├── backend          → apps/backend    (NestJS, porta 4000)
├── frontend         → apps/frontend   (Next.js, porta 3000)
├── postgres         → PostgreSQL 16   (add-on Railway)
└── redis            → Redis 7         (add-on Railway)
```

### Adaptações necessárias para Railway (sem Docker)

Em vez do `docker-compose.yml`, o Railway usa variáveis de ambiente injetadas automaticamente. As seguintes adaptações são necessárias no código:

**1. Conexão com banco e Redis via variáveis automáticas do Railway:**
```env
DATABASE_URL=${{Postgres.DATABASE_URL}}   # Railway injeta automaticamente
REDIS_URL=${{Redis.REDIS_URL}}            # Railway injeta automaticamente
```

**2. Porta dinâmica (Railway define a porta):**
```typescript
// apps/backend/src/main.ts
const port = process.env.PORT || 4000;
await app.listen(port);
```

**3. `nixpacks.toml` na raiz de cada app (diz ao Railway como buildar):**
```toml
# apps/backend/nixpacks.toml
[phases.build]
cmds = ["pnpm build"]

[start]
cmd = "node dist/main.js"
```

**4. URL do backend no frontend via variável:**
```env
NEXT_PUBLIC_BACKEND_URL=${{backend.RAILWAY_PUBLIC_DOMAIN}}
```

### Variáveis de Ambiente no Railway

Todas as variáveis do `.env.example` são inseridas manualmente no painel Railway → serviço → aba "Variables". As variáveis de banco e Redis são referenciadas automaticamente com a sintaxe `${{NomeServico.VARIAVEL}}`.

### Deploy Contínuo

Conectar o repositório GitHub ao Railway. Cada `git push` na branch `main` dispara um novo deploy automaticamente. O Railway mantém a versão anterior rodando até o novo build terminar (zero downtime).

### Domínio Personalizado (SuperDomínios)

Para usar seu domínio da SuperDomínios (ex: `sentinel.seudominio.com.br`):
1. No Railway: Settings → Domains → Add Custom Domain
2. Railway fornece um registro CNAME
3. Na SuperDomínios: DNS → adicionar registro CNAME apontando para o endereço do Railway
4. Railway provisiona SSL automaticamente

### Estimativa de Custo

| Serviço | Custo estimado |
|---|---|
| Backend (NestJS) | ~$3–5/mês |
| Frontend (Next.js) | ~$2–4/mês |
| PostgreSQL | ~$2–3/mês |
| Redis | ~$1–2/mês |
| **Total** | **~$8–14/mês** |

Railway oferece $5 de crédito gratuito por mês.

