# NORTE ARQUITETURAL DEFINITIVO — Sentinel Trading Bot
## Análise Completa + Plano de Ação

**Preparado por:** Claude (Mentor Principal)
**Data:** 2026-03-25
**Baseado em:** Análise real de todos os arquivos do projeto

---

## BLOCO 1 — DIAGNÓSTICO DE LACUNAS ATUAIS

### Lacuna 1 — CRÍTICA: ExecutorService usa preço hardcoded $0.50

```typescript
// executor.service.ts linha ~85
const orderResult = await this.clobService.placeOrder(signal.accountId, {
  price: 0.5, // ← HARDCODED — ERRO GRAVE
  amount: suggestedSize,
  ...
});
```

**Impacto:** O bot entra em todas as ordens pagando $0.50 pelo token —
independente do midpoint real da Polymarket. Se o YES estiver a $0.72,
o bot vai receber a ordem mas pagou mais do que deveria. Se estiver a $0.82,
o FOK provavelmente será rejeitado por falta de liquidez ao preço $0.50.

**Correto:** usar `signal.suggestedPrice` que o `Btc5minStrategy.buildSignal()`
já calcula corretamente via `clobService.getMidpoint(tokenId)`.

---

### Lacuna 2 — CRÍTICA: DRY_RUN não registra decisão auditável

```typescript
// executor.service.ts — DRY_RUN mode
if (this.dryRunMode) {
  this.logger.log(`[DRY_RUN] ${signal.accountId} | ...`);
  this.dashboardGateway.emitSignalNew({ signal: {...signal, dryRun: true} });
  return; // ← retorna sem salvar nada no banco
}
```

**Problema:** Em DRY_RUN, não há como saber:
- Qual preço seria usado na ordem real?
- O midpoint era da Polymarket ou da Binance?
- O sinal tinha qual snapshot de book?
- A fee seria quanto?

Não é possível auditar se o DRY_RUN está simulando com fontes corretas.

---

### Lacuna 3 — ALTA: Orderbook não chega ao frontend

O `websocket.service.ts` tem `getBestBidAskSnapshot(tokenId)` e o book
em cache via eventos WS. Mas o `DashboardGateway` nunca emite os dados
do orderbook. O frontend não tem nenhum componente de orderbook.

**Impacto:** O operador não tem visibilidade do book ativo. Não sabe
se há liquidez para entrar, qual o spread, qual o preço real do mercado.

---

### Lacuna 4 — ALTA: Trade registrado com entryPrice hardcoded $0.50

```typescript
// executor.service.ts — modo real
const trade = await this.prismaService.trade.create({
  data: {
    entryPrice: new Decimal('0.5'), // ← HARDCODED
    ...
  }
});
```

O histórico de trades no banco tem preços incorretos. O PnL calculado
será errado. A auditoria financeira fica comprometida.

---

### Lacuna 5 — MÉDIA: Position.entryLagMs calculado de forma errada

```typescript
entryLagMs: Math.floor(Date.now() - signal.expiresAt + 300000),
```

O `expiresAt` do sinal é o timestamp de expiração (futuro), não de criação.
Subtrair `expiresAt` do `Date.now()` e somar 300000 não tem sentido semântico.

**Correto:** usar `signal.createdAt` (já existe no payload) como base.
`entryLagMs = Date.now() - signal.createdAt` → latência real do sinal.

---

### Lacuna 6 — MÉDIA: Falsa confiança no DRY_RUN

O maior risco de DRY_RUN incorreto: o `suggestedPrice` no sinal é gerado
com `clobService.getMidpoint()` — mas o preço aplicado na simulação é $0.50.

Isso significa que o operador vê um log dizendo "sinal UP com confiança 0.82"
mas não sabe que a ordem simulada teria sido feita a $0.50 quando o midpoint
real era $0.67. O bot real poderia falhar nessa ordem.

---

## BLOCO 2 — ARQUITETURA ALVO RECOMENDADA

### Fluxo de dados ponta-a-ponta correto

```
FONTES PRIMÁRIAS (Polymarket)
  PolymarketWsService → book events (tipo: book, best_bid_ask, price_change)
  ClobService.getMidpoint(tokenId) → midpoint para cada análise
  ClobService.getFeeRate(tokenId) → fee dinâmica antes de cada ordem

FONTES CONTEXTUAIS (Binance/Oracle)
  BinanceWsService → btc:price:live (contexto de mercado, não decisão)
  LatencyMonitorService → lag Binance vs midpoint Polymarket
  OracleTrackerService → preço estimado Chainlink

DECISÃO
  Btc5minAnalyzer.analyze(marketId)
    Sinal 1 (Lag Arb): usa btc:price:live + midpoint Polymarket
    Sinal 2 (Momentum): usa candles BTC da Binance
    Sinal 3 (Orderbook): usa book do token YES via websocket.service
    Sinal 4 (Tempo): calcula localmente

  Btc5minStrategy.buildSignal()
    suggestedPrice = clobService.getMidpoint(tokenId) ← FONTE: POLYMARKET
    suggestedSize = estratégia de risco por conta

EXECUÇÃO
  ExecutorService.executeSignal(signal)
    price = signal.suggestedPrice ← CORRIGIR (hoje é 0.50 hardcoded)
    feeRateBps = clobService.getFeeRate(tokenId) ← JÁ EXISTE, usar
    orderType = FOK ← correto

AUDITORIA
  Trade.signal = JSON completo do sinal (já salvo)
  Trade.entryPrice = preço real de execução (hoje hardcoded 0.50)
  Position.entryLagMs = latência real (hoje calculado errado)
  BotLog nível TRADE = snapshot completo da decisão
```

### Responsabilidade de cada serviço

| Serviço | Fonte primária | Função |
|---|---|---|
| PolymarketWsService | Polymarket WS | Book/preço do contrato em tempo real |
| ClobService | Polymarket CLOB API | Midpoint, fee, execução de ordens |
| BinanceWsService | Binance WS | Contexto de preço BTC (não decisão) |
| LatencyMonitorService | Redis | Mede lag entre fontes |
| OracleTrackerService | Bitstamp+Coinbase | Estima preço Chainlink |
| Btc5minAnalyzer | Redis + ClobService | Combina sinais e gera direção |
| Btc5minStrategy | Analyzer + ClobService | Cria sinal com preço Polymarket |
| ExecutorService | Signal + ClobService | Executa ordem com preço do sinal |
| DashboardGateway | Redis + Banco + WS | Distribui dados ao frontend |

### Contratos de evento por mercado

```typescript
// Evento mínimo de orderbook por mercado (novo evento Socket.io a criar)
interface MarketOrderBookEvent {
  eventType: 'market:orderbook';
  tokenId: string;
  marketSlug: string;
  side: 'YES' | 'NO';
  bids: Array<{ price: string; size: string }>;  // top 5
  asks: Array<{ price: string; size: string }>;  // top 5
  midpoint: number;
  spread: string;
  bestBid: string;
  bestAsk: string;
  timestamp: number;
  source: 'polymarket:ws';  // SEMPRE identificar a fonte
}

// Evento de decisão auditável (novo evento a criar)
interface SignalDecisionEvent {
  eventType: 'signal:decision';
  signalId: string;
  decisionTraceId: string;  // UUID único por decisão
  strategyId: string;
  accountId: string;
  marketId: string;
  tokenId: string;
  direction: 'UP' | 'DOWN' | 'SKIP';
  confidence: number;
  priceSource: 'polymarket:midpoint';  // sempre documentar
  priceAtDecision: number;
  feeRateBps: number;
  expectedPnlBps: number;
  signals: {
    lagArb: { strength: number; lagMs: number; btcDeltaPct: number };
    momentum: { strength: number; rsi: number; ema3: number; ema8: number };
    orderbook: { strength: number; imbalancePct: number };
    time: { strength: number; secondsRemaining: number };
  };
  orderbookSnapshot: {
    topBid: string;
    topAsk: string;
    spread: string;
    depth5Bids: number;
    depth5Asks: number;
  };
  isDryRun: boolean;
  timestamp: number;
}
```

---

## BLOCO 3 — MODELO DE DASHBOARD MULTI-MERCADO

### Hierarquia de informações

```
NÍVEL 0 — GLOBAL (StatusBar permanente no topo)
  PnL Total Hoje | Trades Hoje | Win Rate | Posições Abertas | DRY_RUN badge

NÍVEL 1 — CONTA (seletor de conta no TopBar)
  Saldo USDC | Contas Ativas | Heartbeat status

NÍVEL 2 — MERCADO ATIVO (cards por mercado)
  Para cada mercado BTC 5min ativo:
  ┌─────────────────────────────────────┐
  │ BTC 5min — btc-updown-5m-XXXXX     │
  │ Ref: $84.523 | Restam: 3m 42s      │
  │                                     │
  │ YES: $0.67 ←bid | ask→ $0.69       │
  │ NO:  $0.31 ←bid | ask→ $0.33       │
  │                                     │
  │ Spread YES: 2¢ | NO: 2¢            │
  │ Fee atual: ~1.2%                    │
  │                                     │
  │ Lag: 2.3s ●VIÁVEL                  │
  │ Oracle: $84.521 (prob update: 62%) │
  │                                     │
  │ Último sinal: UP 82% @ 3m 15s ago │
  │ Posição: YES $10 entrada $0.65     │
  └─────────────────────────────────────┘

NÍVEL 3 — DRILL-DOWN (ao clicar no card)
  Gráfico midpoint YES completo (últimos 30min)
  Book visual (depth chart)
  Histórico de sinais neste mercado
  PnL desta posição
```

### Componentes mínimos obrigatórios para multi-mercado

```
MarketCard.tsx        — card por mercado com preços em tempo real
OrderBookMini.tsx     — book compacto top 5 bids/asks
MarketChart.tsx       — gráfico midpoint por mercado
SignalTrace.tsx       — auditoria visual de decisão por sinal
GlobalPnL.tsx         — agregado de todas as contas/mercados
```

### Para hoje (mono-mercado BTC 5min)

O `LatencyPanel` atual já está bom para contexto.
O que falta é um `MarketCard` que mostre:
1. Midpoint YES/NO em tempo real (via `PolymarketWsService.getBestBidAskSnapshot`)
2. Spread atual
3. Tempo restante do contrato
4. Último sinal emitido e resultado

---

## BLOCO 4 — PROTOCOLO DE VALIDAÇÃO DRY_RUN

### O que o DRY_RUN deve provar

```
Para cada sinal DRY_RUN, o operador deve conseguir responder:
1. Qual era o midpoint REAL da Polymarket no momento da decisão?
2. Qual fee seria cobrada a esse preço?
3. A ordem FOK teria liquidez suficiente?
4. O PnL esperado cobria a fee?
5. O sinal usou fonte Polymarket (não Binance) para o preço de decisão?
```

### Campos obrigatórios no BotLog de DRY_RUN

Alterar o `ExecutorService` para salvar em `BotLog` com estes campos:

```typescript
// Em executor.service.ts — bloco DRY_RUN
if (this.dryRunMode) {
  const midpointAtDecision = signal.suggestedPrice;  // já é Polymarket
  const feeRate = await this.clobService.getFeeRate(signal.tokenId);
  const feeEstimatedPct = (feeRate / 10000) * 100;
  const expectedNetPnlPct = ((1 - midpointAtDecision) / midpointAtDecision * 100) - feeEstimatedPct;

  // Snapshot do book no momento da decisão
  const bookSnapshot = this.polymarketWsService?.getBestBidAskSnapshot(signal.tokenId);

  await this.prismaService.botLog.create({
    data: {
      accountId: signal.accountId,
      level: 'TRADE',
      message: `[DRY_RUN] Sinal ${signal.id} — ${signal.direction} @ $${midpointAtDecision.toFixed(4)}`,
      metadata: {
        signalId: signal.id,
        decisionTraceId: signal.id,  // usar como trace
        strategyId: signal.strategyId,
        marketId: signal.marketId,
        tokenId: signal.tokenId,
        direction: signal.direction,
        confidence: signal.confidence,
        
        // FONTE DE PREÇO — OBRIGATÓRIO
        priceSource: 'polymarket:midpoint',
        midpointAtDecision,
        
        // FEE — OBRIGATÓRIO
        feeRateBps: feeRate,
        feeEstimatedPct: feeEstimatedPct.toFixed(3),
        expectedNetPnlPct: expectedNetPnlPct.toFixed(3),
        
        // BOOK SNAPSHOT — OBRIGATÓRIO
        orderbookSnapshot: bookSnapshot ? {
          bestBid: bookSnapshot.bestBid,
          bestAsk: bookSnapshot.bestAsk,
          spread: bookSnapshot.spread,
        } : 'unavailable',
        
        // SINAIS INDIVIDUAIS
        signals: (signal as any).metadata?.analysis?.signals,
        
        isDryRun: true,
        timestamp: Date.now(),
      },
    },
  });

  // Emitir para dashboard com dados completos
  this.dashboardGateway.emitSignalNew({
    accountId: signal.accountId,
    signal: {
      ...signal,
      dryRun: true,
      midpointAtDecision,
      feeRateBps: feeRate,
    },
    timestamp: Date.now(),
  });

  return;
}
```

### Critérios de aprovação do DRY_RUN

```
✅ APROVADO quando:
  - BotLog nível TRADE contém campo priceSource = 'polymarket:midpoint'
  - midpointAtDecision está entre 0.05 e 0.95
  - feeRateBps > 0 (fee foi buscada dinamicamente)
  - orderbookSnapshot não é 'unavailable'
  - expectedNetPnlPct > 0 (sem fee seria lucro)

❌ REPROVADO quando:
  - priceSource ausente ou = 'binance' ou = 'hardcoded'
  - midpointAtDecision = 0.5 (indica hardcode)
  - feeRateBps = 0 (fee não foi buscada)
  - Sinal UP mas midpoint < 0.5 sem justificativa
```

### Como detectar bug de fonte

```sql
-- Checar se todos os DRY_RUN usaram fonte correta
SELECT
  metadata->>'priceSource' as fonte,
  COUNT(*) as total,
  AVG(CAST(metadata->>'midpointAtDecision' AS FLOAT)) as preco_medio
FROM "BotLog"
WHERE level = 'TRADE'
  AND metadata->>'isDryRun' = 'true'
GROUP BY 1;

-- Resultado esperado:
-- fonte                | total | preco_medio
-- polymarket:midpoint  | N     | 0.60-0.80 (não é 0.50)
```

---

## BLOCO 5 — PLANO DE AÇÃO INCREMENTAL

### ETAPA A — Urgente: corrigir erros de dados (hoje)

**A1 — Corrigir preço hardcoded no ExecutorService**

Arquivo: `apps/backend/src/executor/executor.service.ts`

```typescript
// ANTES (errado):
price: 0.5,
entryPrice: new Decimal('0.5'),

// DEPOIS (correto):
price: signal.suggestedPrice,  // vem do Polymarket via buildSignal()
entryPrice: new Decimal(signal.suggestedPrice.toString()),
```

Também corrigir o `positionId` temporário vazio:
```typescript
// Criar Trade e Position em uma transação
// positionId não pode ser string vazia — criar Position primeiro
```

**Verificação:** Logar antes de cada ordem: `[EXECUTOR] Preço: ${signal.suggestedPrice} | Fonte: polymarket:midpoint`

---

**A2 — Corrigir cálculo de entryLagMs**

Arquivo: `apps/backend/src/executor/executor.service.ts`

```typescript
// ANTES (errado):
entryLagMs: Math.floor(Date.now() - signal.expiresAt + 300000),

// DEPOIS (correto):
entryLagMs: Math.floor(Date.now() - (signal as any).createdAt),
```

---

**A3 — Adicionar BotLog TRADE no DRY_RUN com campos obrigatórios**

Conforme Bloco 4 acima. Sem isso não há auditoria.

---

**A4 — Corrigir Trade.positionId vazio**

O código atual cria Trade com `positionId: ''` e depois tenta atualizar.
Isso viola a integridade do banco. Usar uma transação:

```typescript
// Transação atômica
await this.prismaService.$transaction(async (tx) => {
  const position = await tx.position.create({ data: { ... } });
  const trade = await tx.trade.create({
    data: { positionId: position.id, ... }
  });
  return { trade, position };
});
```

---

### ETAPA B — Observabilidade: orderbook no frontend (2-3 dias)

**B1 — DashboardGateway: emitir dados do book por mercado**

Adicionar no intervalo de `broadcastLatencyUpdate` ou criar intervalo dedicado:

```typescript
// No DashboardGateway — a cada 2 segundos por mercado ativo
private async broadcastMarketOrderBook(): Promise<void> {
  const activeMarket = await this.getActiveBtcMarket();
  if (!activeMarket) return;

  const bookYes = this.polymarketWsService.getBestBidAskSnapshot(activeMarket.yesTokenId);
  const bookNo = this.polymarketWsService.getBestBidAskSnapshot(activeMarket.noTokenId);

  if (bookYes) {
    this.server.emit('market:orderbook', {
      tokenId: activeMarket.yesTokenId,
      marketSlug: activeMarket.slug,
      side: 'YES',
      bestBid: bookYes.bestBid,
      bestAsk: bookYes.bestAsk,
      spread: bookYes.spread,
      midpoint: (parseFloat(bookYes.bestBid) + parseFloat(bookYes.bestAsk)) / 2,
      timestamp: Date.now(),
      source: 'polymarket:ws',
    });
  }
}
```

**B2 — Frontend: MarketCard com preços em tempo real**

Novo componente `MarketCard.tsx` que escuta `market:orderbook`:
- Midpoint YES/NO
- Spread
- Tempo restante (calculado localmente de `endsAt`)
- Último sinal emitido

**B3 — useSocket.ts: adicionar handler `market:orderbook`**

```typescript
// Adicionar no useSocket
const onMarketOrderBook = (payload: MarketOrderBookPayload): void => {
  updateMarketData(payload.tokenId, {
    bestBid: payload.bestBid,
    bestAsk: payload.bestAsk,
    midpoint: payload.midpoint,
    spread: payload.spread,
    lastUpdate: payload.timestamp,
  });
  updateSourceTimestamp(`market:${payload.tokenId}`);
};
socket.on('market:orderbook', onMarketOrderBook);
```

---

### ETAPA C — Auditoria completa de sinal (1 semana)

**C1 — Adicionar tabela `SignalAudit` no Prisma**

```prisma
model SignalAudit {
  id                String   @id @default(cuid())
  signalId          String   @unique
  decisionTraceId   String
  accountId         String
  marketId          String
  tokenId           String
  strategyId        String
  direction         String
  confidence        Float
  priceSource       String   // 'polymarket:midpoint'
  midpointAtDecision Float
  feeRateBps        Int
  orderbookSnapshot Json
  signalsBreakdown  Json
  isDryRun          Boolean  @default(true)
  wasExecuted       Boolean  @default(false)
  rejectionReason   String?
  createdAt         DateTime @default(now())
}
```

**C2 — ExecutorService salvar em SignalAudit para todo sinal (DRY e real)**

Isso permite comparar decisões simuladas vs reais e detectar desvios.

---

### ETAPA D — Multi-mercado (2-4 semanas)

**D1 — PolyStreamService: descobrir e manter múltiplos mercados**

Atualmente descobre 1 mercado BTC 5min. Expandir para:
- N mercados BTC 5min simultâneos (podem ter 2-3 ativos ao mesmo tempo)
- Manter mapa `marketId → { yesTokenId, noTokenId, endsAt }`
- Subscrever no WS para todos os tokens

**D2 — DashboardGateway: namespace por mercado**

Em vez de broadcast global, usar rooms por mercado:
```typescript
this.server.to(`market:${marketId}`).emit('market:orderbook', payload);
```

**D3 — Frontend: grid de cards por mercado**

Ao invés de 1 LatencyPanel fixo, renderizar dinamicamente:
```tsx
{activeMarkets.map(market => (
  <MarketCard key={market.marketId} market={market} />
))}
```

---

## RESUMO DE PRIORIDADES

| # | Item | Risco se não corrigir | Tempo |
|---|---|---|---|
| 1 | Preço hardcoded $0.50 no ExecutorService | Ordens erradas com capital real | 1h |
| 2 | BotLog TRADE no DRY_RUN com auditoria | Impossível validar DRY_RUN | 2h |
| 3 | entryLagMs calculado errado | Dados históricos incorretos | 30min |
| 4 | Trade.positionId vazio (transação) | Inconsistência no banco | 1h |
| 5 | Orderbook no frontend | Operador cego ao book real | 1 dia |
| 6 | Tabela SignalAudit | Sem rastreabilidade completa | 2 dias |
| 7 — | Multi-mercado | Funcional, mas limitado a 1 mercado | 2-4 sem |

---

## REGRAS INEGOCIÁVEIS PARA O AGENTE

```
1. NUNCA hardcodar preço de ordem — sempre signal.suggestedPrice
2. NUNCA hardcodar feeRateBps — sempre getFeeRate(tokenId) dinâmico
3. SEMPRE documentar fonte de preço no BotLog: 'polymarket:midpoint'
4. SEMPRE salvar snapshot do book na auditoria de sinal
5. SEMPRE usar transação para criar Trade + Position juntos
6. JAMAIS executar ordem sem preflight de readiness
7. DRY_RUN deve ser indistinguível do modo real, exceto pela chamada HTTP
```

---

*Documento preparado pelo Mentor Claude*
*Baseado na análise real de todos os arquivos do projeto*
*Sentinel Trading Bot — 2026-03-25*
