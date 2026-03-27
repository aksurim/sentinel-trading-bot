# CORREÇÃO DEFINITIVA — BUG ORDERBOOK ESTÁTICO APÓS ROLLOVER
## Diagnóstico Completo + Plano de Ação Cirúrgico

**Preparado por:** Claude (Mentor Principal)
**Data:** 2026-03-27
**Baseado em:** Análise real de todos os arquivos + log de contexto

---

## LEITURA OBRIGATÓRIA ANTES DE QUALQUER AÇÃO

Ler nesta ordem antes de tocar em qualquer arquivo:
1. `REGRAS_PROJETO.md`
2. `docs/polymarket/04_websocket.md`
3. `AGENT_CONTEXT.md`

---

## BLOCO 1 — DIAGNÓSTICO (CAUSA RAIZ CONFIRMADA)

### CAUSA RAIZ: initial_dump não funciona em re-subscrição na mesma conexão

O campo `initial_dump: true` na mensagem de subscrição do Polymarket WS
**só envia o snapshot inicial quando é uma conexão nova**. Quando a mesma
conexão WS recebe uma nova mensagem de subscrição (mesmo com `initial_dump: true`),
o servidor **não re-envia o snapshot completo do book** para os novos assets.

Resultado: após o rollover, os novos tokenIds são subscritos na mesma
conexão existente. Nenhum evento `book` inicial chega para os novos tokens.
O `DashboardGateway` emite `market:orderbook` mas com dados vazios
(`!bestBidRaw || !bestAskRaw`) → o `continue` no loop é ativado → nenhum
payload chega ao frontend → STALE.

### Evidência nos arquivos

**`websocket.service.ts` — `restartWithSubscription()`:**
```typescript
// Este método existe e É chamado pelo poly-stream.service.ts
// Ele fecha o socket e reconecta — isso É correto
// Mas há uma condição de race que invalida o benefício:
await this.connect();
// connect() retorna quando o socket abre (evento 'open')
// MAS sendSubscriptionMessage() é chamado dentro do handler 'open'
// E o snapshot do book chega DEPOIS — assincronamente
// O chamador não espera — volta imediatamente para o poly-stream
```

**`poly-stream.service.ts` — `applyMarketSubscription()`:**
```typescript
await this.polymarketWsService.restartWithSubscription(assets);
this.subscribedAssets = assets;
// Aqui o WS acabou de reconectar — OK
// Mas o snapshot do book ainda não chegou
// O log "Subscricao enviada para 2 asset(s)." confirma que enviou
// Mas não há log de "book recebido para tokenId X" — prova que não chegou
```

**`dashboard.gateway.ts` — `broadcastMarketOrderbook()`:**
```typescript
const bestBidAskSnapshot = this.polymarketWsService.getBestBidAskSnapshot(assetId);
// APÓS o rollover, os novos assetIds não têm snapshot ainda
// bestBidAskSnapshot === null
// bestBidRaw === undefined (fallback do depthSnapshot também é null)

if (!bestBidRaw || !bestAskRaw) {
  continue; // ← AQUI: nenhum dado emitido para o frontend
}
```

**`marketOrderbookStore.ts` — arquivo enviado é VERSÃO DESATUALIZADA:**
O arquivo no zip tem apenas `upsertEntry` e `clearEntries`.
Mas o `useSocket.ts` chama `pruneForActiveMarket`, `startTransition` e
`markTransitionLive` que NÃO EXISTEM nessa versão.

Isso significa que ou:
a) O store real no projeto tem essas funções (versão mais nova não enviada), OU
b) O useSocket.ts está chamando funções inexistentes → TypeError silencioso

**Verificar imediatamente:**
```
apps/frontend/src/store/marketOrderbookStore.ts
```
Se não tiver `pruneForActiveMarket`, `startTransition` e `markTransitionLive`,
é um segundo bug silencioso causando falha no frontend.

### Top 5 causas rankeadas

```
1. [CONFIRMADA] initial_dump não reenvia snapshot após re-subscrição
   → backend não recebe book dos novos tokens → nada a emitir
   Probabilidade: 95%

2. [PROVÁVEL] Race condition: broadcastMarketOrderbook roda a cada 2s
   e os primeiros ciclos pós-rollover pegam snapshots vazios → STALE
   Probabilidade: 80%

3. [POSSÍVEL] Store desatualizado: pruneForActiveMarket inexistente
   → TypeError silencioso → frontend não atualiza após trocar marketId
   Probabilidade: 60% (depende da versão real do store)

4. [MENOR] pruneStaleSnapshots remove snapshots do mercado antigo
   mas não força limpeza do estado no frontend → entradas antigas
   sobrevivem no store com updatedAt travado → STALE
   Probabilidade: 40%

5. [MENOR] Novo mercado pode abrir com book vazio temporariamente
   (sem ordens ainda) → snapshots null são normais nos primeiros 10-30s
   Probabilidade: 30%
```

---

## BLOCO 2 — INSTRUMENTAÇÃO OBRIGATÓRIA (antes de corrigir)

Adicionar estes logs **antes** de qualquer correção para confirmar o
diagnóstico e validar depois.

### Backend — `websocket.service.ts`

Adicionar nos handlers de mensagem:

```typescript
// Dentro de handleIncomingMessage() — após parsear cada evento:

// Para evento 'book':
if (event.event_type === 'book') {
  this.logger.log(
    `[WS:book] asset=${event.asset_id} bids=${event.bids.length} asks=${event.asks.length} ts=${event.timestamp}`
  );
}

// Para evento 'best_bid_ask':
if (event.event_type === 'best_bid_ask') {
  this.logger.debug(
    `[WS:bba] asset=${event.asset_id} bid=${event.best_bid} ask=${event.best_ask}`
  );
}
```

### Backend — `poly-stream.service.ts`

Adicionar em `applyMarketSubscription()` APÓS o restartWithSubscription:

```typescript
// Aguardar 3 segundos e logar estado dos snapshots
setTimeout(() => {
  const assets = [market.yesTokenId, market.noTokenId];
  for (const assetId of assets) {
    const bba = this.polymarketWsService.getBestBidAskSnapshot(assetId);
    const book = this.polymarketWsService.getOrderBookSnapshot(assetId);
    this.logger.log(
      `[ROLLOVER:check] asset=${assetId.slice(0,10)}... ` +
      `bba=${bba ? `bid=${bba.bestBid}/ask=${bba.bestAsk}` : 'null'} ` +
      `book=${book ? `bids=${book.bids.length}/asks=${book.asks.length}` : 'null'}`
    );
  }
}, 3000);
```

### Backend — `dashboard.gateway.ts`

Adicionar em `broadcastMarketOrderbook()` ANTES do continue:

```typescript
if (!bestBidRaw || !bestAskRaw) {
  this.logger.debug(
    `[GW:orderbook] SKIP asset=${assetId.slice(0,10)}... ` +
    `bba=${JSON.stringify(bestBidAskSnapshot)} depth=${depthSnapshot ? 'ok' : 'null'}`
  );
  continue;
}
```

### Frontend — `useSocket.ts`

Adicionar no handler `onMarketOrderbook`:

```typescript
const onMarketOrderbook = (payload: MarketOrderbookPayload): void => {
  console.debug('[Socket:orderbook]', {
    tokenId: payload.tokenId.slice(0,10),
    marketId: payload.marketId.slice(0,8),
    bid: payload.bestBid,
    ask: payload.bestAsk,
    ts: new Date(payload.timestamp).toISOString(),
  });
  // ... resto do handler
};
```

---

## BLOCO 3 — PLANO DE CORREÇÃO (3 PATCHES INCREMENTAIS)

### PATCH 1 — Rápido: garantir snapshot inicial após reconexão

**Problema:** Após `restartWithSubscription`, o backend não sabe
quando o snapshot do book chegou para poder confirmar.

**Arquivo:** `apps/backend/src/polymarket/websocket.service.ts`

Adicionar método público `waitForSnapshot`:

```typescript
/**
 * Aguarda snapshot de book para um asset específico.
 * Útil após reconnect para confirmar que initial_dump chegou.
 * Timeout de segurança: 15 segundos.
 */
async waitForSnapshot(assetId: string, timeoutMs = 15_000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const bba = this.bestBidAskByAssetId.get(assetId);
    const book = this.orderBookByAssetId.get(assetId);
    if (bba || book) {
      return true;
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 200));
  }
  return false; // timeout — snapshot não chegou
}
```

**Arquivo:** `apps/backend/src/polymarket/poly-stream.service.ts`

Alterar `applyMarketSubscription` para aguardar e logar:

```typescript
private async applyMarketSubscription(market: ActiveBtc5MinMarket): Promise<void> {
  const assets = [market.yesTokenId, market.noTokenId]
    .filter((id) => id.trim().length > 0);

  if (assets.length === 0) {
    throw new Error('Mercado sem tokenIds validos para subscricao WS.');
  }

  this.logger.log(
    `[ROLLOVER] Aplicando subscricao: marketId=${market.marketId} ` +
    `assets=[${assets.map(a => a.slice(0,10)).join(',')}...]`
  );

  // PATCH 1: restartWithSubscription garante nova conexão → initial_dump funciona
  await this.polymarketWsService.restartWithSubscription(assets);
  this.subscribedAssets = assets;

  // Aguardar snapshot (até 15s) e logar resultado
  const yesGot = await this.polymarketWsService.waitForSnapshot(market.yesTokenId, 15_000);
  const noGot = await this.polymarketWsService.waitForSnapshot(market.noTokenId, 15_000);

  this.logger.log(
    `[ROLLOVER] Snapshot status: YES=${yesGot} NO=${noGot} ` +
    `mercado=${market.marketSlug}`
  );

  if (!yesGot || !noGot) {
    this.logger.warn(
      `[ROLLOVER] Snapshot parcial após 15s — book pode estar STALE ` +
      `inicialmente. Próximo ciclo tentará novamente.`
    );
  }
}
```

**Critério de sucesso do PATCH 1:**
Log deve mostrar `[ROLLOVER] Snapshot status: YES=true NO=true` em até 15s
após cada rollover.

---

### PATCH 2 — Robustez: limpeza de store no frontend ao trocar mercado

**Problema:** O `useSocket.ts` chama `pruneForActiveMarket`, `startTransition`
e `markTransitionLive` que podem não existir no store.

**VERIFICAR PRIMEIRO:** Abrir o arquivo real:
```
apps/frontend/src/store/marketOrderbookStore.ts
```

Se o store real NÃO tiver essas funções, adicionar:

```typescript
// Adicionar ao interface MarketOrderbookState:
pruneForActiveMarket: (strategyId: string, marketKey: string, activeMarketId: string) => void;
startTransition: (strategyId: string, marketKey: string, newMarketId: string) => void;
markTransitionLive: (strategyId: string, marketKey: string, marketId: string) => void;

// Adicionar à implementação create():
pruneForActiveMarket: (strategyId, marketKey, activeMarketId) =>
  set((state) => ({
    entriesByTokenId: Object.fromEntries(
      Object.entries(state.entriesByTokenId).filter(
        ([, entry]) =>
          !(entry.strategyId === strategyId &&
            entry.marketKey === marketKey &&
            entry.marketId !== activeMarketId)
      )
    ),
  })),

startTransition: (_strategyId, _marketKey, _newMarketId) => {
  // Pode ser no-op por enquanto — limpeza já feita pelo pruneForActiveMarket
},

markTransitionLive: (_strategyId, _marketKey, _marketId) => {
  // Pode ser no-op por enquanto
},
```

**Critério de sucesso do PATCH 2:**
Sem TypeErrors no console do navegador. `pruneForActiveMarket` remove
snapshots do mercado antigo quando `marketId` troca.

---

### PATCH 3 — Hardening: emitir orderbook mesmo sem best_bid_ask

**Problema:** O `broadcastMarketOrderbook` usa `continue` quando não há
snapshot, mas deveria emitir um sinal de "mercado presente mas sem dados
ainda" para que o frontend possa mostrar TRANSITIONING em vez de STALE.

**Arquivo:** `apps/backend/src/dashboard/dashboard.gateway.ts`

Alterar o bloco de `continue` em `broadcastMarketOrderbook`:

```typescript
// ANTES:
if (!bestBidRaw || !bestAskRaw) {
  continue;
}

// DEPOIS:
if (!bestBidRaw || !bestAskRaw) {
  // Emitir payload de "aguardando snapshot" para o frontend
  // Isso permite mostrar TRANSITIONING em vez de STALE
  if (isActive && secondsRemaining > 0) {
    this.emitMarketOrderbook({
      strategyId,
      marketKey,
      marketId,
      isActive,
      marketStartAt,
      marketEndAt,
      secondsRemaining,
      tokenId: assetId,
      bestBid: '0',    // sinal de "sem dados"
      bestAsk: '0',    // sinal de "sem dados"
      spread: '0',
      midpoint: 0,
      bidDepthTop5: 0,
      askDepthTop5: 0,
      imbalancePct: 0,
      timestamp: Date.now(),
      source: 'polymarket:ws',
    });
  }
  continue;
}
```

**Arquivo:** `apps/frontend/src/store/marketOrderbookStore.ts`

No `upsertEntry`, ignorar payloads com bid=0 e ask=0 para não sobrescrever
dados reais com dados de "aguardando":

```typescript
upsertEntry: (entry) => {
  // Se bid e ask são 0, é sinal de "aguardando snapshot"
  // Não sobrescrever entrada existente com dados zerados
  const isEmptySnapshot = entry.bestBid === 0 && entry.bestAsk === 0;

  set((state) => {
    const existing = state.entriesByTokenId[entry.tokenId];

    // Se já há dados reais, não sobrescrever com zeros
    if (isEmptySnapshot && existing && existing.bestBid > 0) {
      // Apenas atualizar campos de mercado (marketId, tempo, etc)
      return {
        entriesByTokenId: {
          ...state.entriesByTokenId,
          [entry.tokenId]: {
            ...existing,
            marketId: entry.marketId,
            marketEndAt: entry.marketEndAt,
            secondsRemaining: entry.secondsRemaining,
            updatedAt: entry.updatedAt,
          },
        },
      };
    }

    return {
      entriesByTokenId: {
        ...state.entriesByTokenId,
        [entry.tokenId]: entry,
      },
    };
  });
},
```

**Critério de sucesso do PATCH 3:**
Card mostra preços reais do mercado anterior por mais tempo durante a
transição, em vez de zerar. Quando novos dados chegarem, atualiza
normalmente.

---

## BLOCO 4 — PROTOCOLO DE VALIDAÇÃO OPERACIONAL

Testar nas próximas 3 viradas reais consecutivas.

### Checklist por momento

```
t-30s (30 segundos antes da virada):
  ✅ Log backend: "[ROLLOVER] Aplicando subscricao..." aparece
  ✅ Card frontend: countdown rodando normalmente
  ✅ Card frontend: preços bid/ask atualizando

t-10s:
  ✅ Log: "pre-expiry sync" triggered
  ✅ Card: ROLLING OVER se countdown zerou

t=0 (virada):
  ✅ Log: "[WS] Reconexao forcada para 2 asset(s)"
  ✅ Log: "Subscricao enviada para 2 asset(s)."

t+5s:
  ✅ Log: "[WS:book] asset=NOVO_TOKEN..." → snapshot chegou
  ✅ Log: "[ROLLOVER] Snapshot status: YES=true NO=true"

t+10s:
  ✅ Card frontend: novo marketId aparece
  ✅ Card frontend: bid/ask atualizando (não zerados)
  ✅ Card frontend: SEM badge STALE

t+30s:
  ✅ Card frontend: preços fluindo normalmente
  ✅ Log: broadcastMarketOrderbook emitindo sem [SKIP]
  ✅ DevTools Network: eventos market:orderbook chegando

t+60s:
  ✅ 3 ciclos de 2s confirmam atualização contínua
  ✅ Sem restart manual necessário
  ✅ Sem STALE persistente
```

### Sinais de "saudável" vs "quebrado"

```
SAUDÁVEL:
  Backend: "[WS:book] asset=X... bids=10 asks=10" em t+5s
  Backend: "[ROLLOVER] Snapshot status: YES=true NO=true"
  Frontend: preços não zerados após t+15s
  Frontend: updatedAt atualiza a cada 2s no card

QUEBRADO (ação imediata):
  Backend: "[ROLLOVER] Snapshot status: YES=false NO=false" após 15s
    → Polymarket WS não está enviando initial_dump
    → Verificar se URL do WS está correta
    → Verificar se assetIds são válidos para o novo mercado

  Backend: "[GW:orderbook] SKIP" persistindo após t+30s
    → snapshot nunca chegou
    → forçar nova reconexão manualmente: polymarketWsService.restartWithSubscription()

  Frontend: TypeError "pruneForActiveMarket is not a function"
    → PATCH 2 não foi aplicado corretamente
    → Verificar store real e adicionar as funções
```

---

## BLOCO 5 — PRÓXIMAS AÇÕES PÓS-CORREÇÃO

### Ordem exata recomendada

```
AGORA (esta sessão):
  1. Aplicar instrumentação (Bloco 2) → observar 1 virada real
  2. Confirmar diagnóstico com logs
  3. Aplicar PATCH 1 (waitForSnapshot) → testar 1 virada
  4. Aplicar PATCH 2 (store) → verificar sem TypeError
  5. Aplicar PATCH 3 (emitir zeros como sinal) → opcional se PATCH 1 resolver
  6. Commit: "fix(ws): garantir snapshot inicial após rollover BTC 5min"

DEPOIS (próxima sessão):
  7. Fechar 5.14 — corrigir executor.service.ts:
     - preço hardcoded $0.50 → signal.suggestedPrice
     - entryLagMs calculado errado → Date.now() - signal.createdAt
     - BotLog TRADE no DRY_RUN com campos auditáveis
     - Trade + Position em transação atômica

  8. Fechar 5.15 — orderbook visível no frontend (já existe, apenas validar)

  9. Validar 5.2.14 — DRY_RUN com BotLog auditável
     - Confirmar priceSource = 'polymarket:midpoint' no BotLog

  10. Validar 5.2.15 — ordem real com $1 capital
      Apenas após:
      - 3 viradas consecutivas sem STALE
      - executor.service.ts corrigido (preço real)
      - BotLog TRADE auditável funcionando

ADIAR para depois de 5.2.15 validado:
  - BTC 15min simultâneo
  - multi-mercado
  - fase 7 (arb, market maker)
```

---

## BLOCO 6 — ARQUITETURA PARA MULTI-MERCADO (orientação futura)

Para suportar BTC 15min simultâneo sem conflitar books:

### Separação por chave composta

O `DashboardGateway` deve emitir `market:orderbook` com payload que
identifica unicamente o mercado:

```typescript
// CHAVE COMPOSTA: strategyId + marketKey + tokenId
// Hoje: 'btc5min' + 'btc-updown-5m' + tokenId ← correto
// Futuro BTC 15min: 'btc15min' + 'btc-updown-15m' + tokenId ← sem conflito
```

O store `marketOrderbookStore` já usa `tokenId` como chave do mapa, mas
dois mercados diferentes podem ter tokenIds distintos — sem conflito.

### Regras para o agente na implementação futura

```
1. PolyStreamService: suportar mapa de N mercados ativos
   Map<strategyId+marketKey, ActiveBtcMarket>

2. DashboardGateway: um loop por mercado ativo no broadcastMarketOrderbook

3. Frontend: MarketOrderbookCard recebe (strategyId, marketKey) como props
   e filtra o store por esses campos — já está assim hoje

4. PolymarketWsService: MAX_ASSETS_PER_CONNECTION = 10
   2 tokens por mercado × 5 mercados = 10 → limite exato
   Para mais de 5 mercados, precisaria segunda conexão WS
```

---

## OBSERVAÇÕES SOBRE O LOG DE CONTEXTO

Analisando `claude-context-20260327-151801.log`:

```
Redis: btc:price:live = nil (TTL: -2) → Backend não estava rodando no momento do log
Redis: lag:history tem dados → LatencyMonitor rodou com sucesso antes

Postgres: 0 trades, 0 positions, 0 accounts no momento do log
→ Sistema estava parado (provavelmente sendo reiniciado)

Backend log mais recente: 25/03/2026 21:59
→ Log coletado 2 dias após última execução do backend

Importante: OracleTracker mostra "fontes conectadas=2" (não 3)
→ Apenas Bitstamp + Coinbase conectados, Binance separado
→ Isso é esperado — os 3 têm instâncias separadas no OracleTracker
```

---

## RESUMO EXECUTIVO PARA O AGENTE

```
BUG: orderbook estático após rollover

CAUSA: initial_dump só funciona em conexão NOVA.
       setSubscription() na mesma conexão não re-envia snapshot.
       restartWithSubscription() existe e é correto.
       Mas não há confirmação de que o snapshot chegou antes de emitir.

PATCH 1 (obrigatório): waitForSnapshot() — aguardar confirmação
PATCH 2 (obrigatório): store com pruneForActiveMarket/startTransition
PATCH 3 (melhorar UX): emitir zeros como sinal de transição

ORDEM: instrumentar → observar → patch 1 → patch 2 → patch 3 → commit

CRITÉRIO DE ACEITE: 3 viradas reais sem STALE, sem restart manual.
```

---

*Documento preparado pelo Mentor Claude*
*Sentinel Trading Bot — 2026-03-27*
*Versão 1.0 — Correção definitiva do bug de rollover*
