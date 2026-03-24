# 📋 PLANO DE AÇÃO — FASE 6.2 OVERVIEW COMPLETA

**Versão:** 2.0 (Corrigida conforme CHECK_LIST.md)
**Data:** 2026-03-24
**Responsabilidade:** Agente IA + Usuário
**Status:** ⏳ AGUARDANDO APROVAÇÃO PARA PROSSEGUIR

---

## 🎯 OBJETIVO FINAL DA ETAPA 6.2

Quando 6.2 estiver 100% completa, o usuário verá ao acessar `/dashboard`:

```
┌───────────────────────────────────────────────────────────────────┐
│ DASHBOARD OVERVIEW — SENTINEL TRADING BOT                         │
├────────────┬────────────────────────────────────┬────────────────┤
│            │                                    │                │
│ COLUNA 1   │         COLUNA 2                  │   COLUNA 3     │
│ (40%)      │         (35%)                     │   (25%)        │
│            │                                    │                │
│ ┌────────┐ │  ┌─────────────────────────────┐ │  ┌───────────┐ │
│ │        │ │  │   POSIÇÕES ABERTAS (3)      │ │  │  LOG      │ │
│ │ BTC    │ │  │                             │ │  │ TERMINAL  │ │
│ │ CHART  │ │  │ ┌─ Market 1: YES  +$50    │ │  │           │ │
│ │        │ │  │ ├─ Market 2: NO   -$20    │ │  │ [12:34:56]│ │
│ │ 1min   │ │  │ ├─ Market 3: YES  +$100   │ │  │ INFO Sinal│ │
│ │        │ │  │ └─ ⏰ Tempo: 2d 3h        │ │  │ TRADE Ord│ │
│ │        │ │  │                             │ │  │ ERROR Bad│ │
│ │ 30min  │ │  └─────────────────────────────┘ │  │           │ │
│ │ data   │ │                                    │  │ 200 logs │ │
│ │        │ │  ┌─────────────────────────────┐ │  │ max      │ │
│ │        │ │  │   SINAIS (últimos 20)       │ │  │           │ │
│ │        │ │  │                             │ │  │ [Filtros]│ │
│ │        │ │  │ ▲ UP | BTC 5min | 78% ✓    │ │  │ ALL TRADE│ │
│ │ 🟢LIVE │ │  │ ▼ DOWN | BTC 5min | 45% ✗  │ │  │ ERROR    │ │
│ └────────┘ │  │ ▲ UP | BTC 5min | 65% @ DRY│ │  │ WARN     │ │
│            │  │                             │ │  │           │ │
│ ┌────────┐ │  │ há 5s | há 12s | há 25s... │ │  │ [Pause] │ │
│ │ LAG    │ │  └─────────────────────────────┘ │  │ [Clear] │ │
│ │PANEL  │ │                                    │  └───────────┘ │
│ │        │ │                                    │                │
│ │Lag:    │ │                                    │                │
│ │456ms   │ │                                    │                │
│ │🟢VIÁVEL│ │                                    │                │
│ │        │ │                                    │                │
│ │Preços: │ │                                    │                │
│ │Bin:95k │ │                                    │                │
│ │Bit:95k │ │                                    │                │
│ │Coin:95k│ │                                    │                │
│ │Ora:95k │ │                                    │                │
│ │        │ │                                    │                │
│ │🟢LIVE  │ │                                    │                │
│ └────────┘ │                                    │                │
│            │                                    │                │
└────────────┴────────────────────────────────────┴────────────────┘
```

---

## 📦 ARQUIVOS A CRIAR (SEQUÊNCIA)

### 1️⃣ btcStore.ts (Suporta BtcPriceChart)
**Status:** ❌ FALTA
**Tempo:** 30 min
**Criação:** Novo arquivo em `apps/frontend/src/store/btcStore.ts`

**O que faz:**
```typescript
{
  candles: CandleData[],        // últimos 30 candles 1min
  referencePrice: number,        // preço do mercado ativo
  lastPrice: number,             // preço atual BTC
  priceChange: number,           // variação %

  // Actions
  addCandle(candle)              // adiciona, remove antigos se > 30
  setReferencePrice(price)
  updateLastPrice(price)

  // Selectors
  getCandles(count)
}
```

---

### 2️⃣ BtcPriceChart.tsx (Coluna 1)
**Status:** ❌ FALTA
**Tempo:** 3-4 horas
**Criação:** Novo arquivo em `apps/frontend/src/components/charts/BtcPriceChart.tsx`

**O que renderiza:**
- TradingView Lightweight Charts (já instalado)
- Candles 1min dos últimos 30 min
- Área colorida: verde/vermelho conforme referência
- Linha tracejada: preço referência do contrato
- Badge: preço atual + variação %
- Badge FreshnessIndicator (integrado)

**Socket.io Events:**
- `btc:candles:1m` → atualiza store
- `btc:price` → atualiza preço atual

---

### 3️⃣ latencyStore.ts (Suporta LatencyPanel)
**Status:** ❌ FALTA
**Tempo:** 30 min
**Criação:** Novo arquivo em `apps/frontend/src/store/latencyStore.ts`

**O que faz:**
```typescript
{
  lagCurrentMs: number,                    // lag atual em ms
  lagHistoryMs: number[],                  // últimos 20 lags
  marginMs: number,                        // tempo disponível
  binancePrice: number,
  bitstampPrice: number,
  coinbasePrice: number,
  oracleEstimated: number,
  oracleUpdateProbability: number,         // 0-1

  // Actions
  updateLagData(data)
  addLagHistory(lag)

  // Selectors
  getStatus()                              // 'VIÁVEL' | 'AGUARDANDO'
}
```

---

### 4️⃣ LatencyPanel.tsx (Coluna 1)
**Status:** ❌ FALTA
**Tempo:** 2-3 horas
**Criação:** Novo arquivo em `apps/frontend/src/components/dashboard/LatencyPanel.tsx`

**O que renderiza:**
```
┌──────────────────────────────┐
│ LAG MONITORING               │
│                              │
│ Lag: 456ms 🟢 VIÁVEL        │  ← Linha 1
│                              │
│ Margem: +544ms disponível    │  ← Linha 2
│                              │
│ Binance:  $95,234.50         │  ← Linha 3
│ Bitstamp: $95,236.20         │
│ Coinbase: $95,235.80         │
│ Oracle:   $95,235.50         │
│                              │
│ Oracle próximos 10s: ███ 65% │  ← Linha 4
│                              │
│ Sparkline (histórico 20 lags)│  ← Gráfico
│ ▁▂▁▃▂▁▂▃▂▁▂▃▂▁▂▃▂▁▂▃       │
│                              │
│ 🟢 LIVE                      │  ← Badge FreshnessIndicator
└──────────────────────────────┘
```

**Socket.io Events:**
- `latency:update` → atualiza dados

---

### 5️⃣ ActivePositions.tsx (Coluna 2)
**Status:** ❌ FALTA
**Tempo:** 3-4 horas
**Criação:** Novo arquivo em `apps/frontend/src/components/dashboard/ActivePositions.tsx`

**O que renderiza:**
```
┌────────────────────────────────┐
│ POSIÇÕES ABERTAS (3)           │
├────────────────────────────────┤
│                                │
│ Will BTC > $95k? [YES] 👁️      │  ← Monitorado
│ Entrada: $0.45 | Atual: $0.52 │
│ PnL: +$35 (+7.8%)              │
│ Tamanho: 500 USDC              │
│ ⏰ Resolução: 2d 3h 15m        │
│ ████░░░░░░░░░░░░░░░░           │
│                                │
├────────────────────────────────┤
│ [Similar cards para mais 2]    │
├────────────────────────────────┤
│ 🟢 LIVE (atualizado há 0.3s)   │  ← Badge FreshnessIndicator
└────────────────────────────────┘
```

**Socket.io Events:**
- `position:update` → atualiza PnL
- `position:early_exit` → remove card + toast

---

### 6️⃣ Integração: /dashboard/page.tsx (Montagem do Grid)
**Status:** ⚠️ PARCIAL (mostra placeholders)
**Tempo:** 1-2 horas
**Arquivo:** `apps/frontend/src/app/dashboard/page.tsx`

**O que fazer:**
Substituir placeholders pelos componentes reais:
```jsx
<div className="grid grid-cols-12 gap-4">
  {/* COLUNA 1: 40% (5 colunas) */}
  <div className="col-span-5 flex flex-col gap-4">
    <BtcPriceChart />      {/* ← Trocar placeholder */}
    <LatencyPanel />        {/* ← Trocar placeholder */}
  </div>

  {/* COLUNA 2: 35% (4 colunas) */}
  <div className="col-span-4 flex flex-col gap-4">
    <ActivePositions />     {/* ← Trocar placeholder */}
    <SignalFeed />         {/* ← Já existe, melhorar */}
  </div>

  {/* COLUNA 3: 25% (3 colunas) */}
  <div className="col-span-3">
    <LogTerminal />        {/* ← Já existe, perfeito */}
  </div>
</div>
```

---

## 🔗 INTEGRAÇÃO DE FreshnessIndicator (Crítico para 6.3)

Cada componente deve incluir `FreshnessIndicator`:

```typescript
// Em BtcPriceChart.tsx:
const freshness = useDataFreshness('btc:price:live', 5000);
<FreshnessIndicator status={freshness.status} ... />

// Em LatencyPanel.tsx:
const freshness = useDataFreshness('lag:current', 10000);
<FreshnessIndicator status={freshness.status} ... />

// Em ActivePositions.tsx:
const freshness = useDataFreshness('position:update', 3000);
<FreshnessIndicator status={freshness.status} ... />

// LogTerminal + SignalFeed já têm FreshnessIndicator integrado
```

---

## ✅ CHECKLIST PARA 6.2 COMPLETA

- [ ] btcStore.ts criado e testado
- [ ] BtcPriceChart.tsx criado e renderiza gráfico
- [ ] latencyStore.ts criado e testado
- [ ] LatencyPanel.tsx criado e renderiza 4 linhas + sparkline
- [ ] ActivePositions.tsx criado e renderiza cards
- [ ] /dashboard/page.tsx atualizado com Grid 3 colunas (sem placeholders)
- [ ] FreshnessIndicator integrado em todos os 5 componentes
- [ ] Compilação sem erros: `pnpm build` ✅
- [ ] Teste manual: `/dashboard` carrega sem erros
- [ ] Teste Socket.io: dados chegam e atualizam em tempo real

**CRITÉRIO DE SUCESSO:** Operador consegue ver o cockpit operacional completo e tomar decisões em < 10 segundos

---

## 🚦 PRÓXIMOS PASSOS APÓS 6.2

### 6.3 — Qualidade de Dados (Validação)
- Confirmar FreshnessIndicator funciona em todos os widgets
- Testar mudança de status: LIVE → STALE → DEGRADED
- Testar reconexão: banner aparece quando fonte crítica cai

### 6.4 — Páginas Secundárias
- /dashboard/positions (histórico)
- /dashboard/signals (análise)
- /dashboard/strategies (controle)
- /dashboard/settings (configurações)

---

## ⏱️ ESTIMATIVA DE TEMPO

| Tarefa | Tempo | Acumulado |
|--------|-------|-----------|
| btcStore.ts | 30 min | 0h 30m |
| BtcPriceChart.tsx | 3-4h | 4h 00m |
| latencyStore.ts | 30 min | 4h 30m |
| LatencyPanel.tsx | 2-3h | 7h 00m |
| ActivePositions.tsx | 3-4h | 11h 00m |
| Integração + Testes | 1-2h | 12h 30m |
| **TOTAL 6.2** | | **~12-13h** |

---

## 🎯 DECISÃO NECESSÁRIA

### ❓ PERGUNTA PARA O USUÁRIO:

**APROVAÇÃO PARA PROSSEGUIR COM PLANO ACIMA?**

Se SIM:
- [ ] Eu começo IMEDIATAMENTE com btcStore.ts
- [ ] Continuo até 6.2 estar 100% completa
- [ ] Deixo comentários em TODOS os arquivos explicando a sequência
- [ ] Atualizo documentação após cada componente

Se NÃO:
- [ ] Aguardo feedback
- [ ] Ajusto plano conforme necessário
- [ ] Não prossigo até ter aprovação

---

**IMPORTANTE:** Esse é o caminho profissional que **respeita o CHECK_LIST.md** sem quebrar nada do que já foi feito.

Confio em você para validar! 🚀

