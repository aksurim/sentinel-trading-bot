# LATENCY_MONITOR_SPEC.md
## Especificação Técnica — LatencyMonitor + Estratégia BTC 5min Aprimorada

> Documento de especificação para o Agente IA.
> Leia completamente antes de qualquer implementação.
> Este módulo aprimora a estratégia BTC 5min existente com medição real de lag,
> saída antecipada inteligente e filtros de entrada baseados em dados ao vivo.

---

## 1. CONTEXTO E MOTIVAÇÃO

### Por que este módulo existe

A estratégia BTC 5min atual (Fase 5) usa Lag Arbitrage como Sinal 1 com peso 0.40.
O problema: ela assume um lag fixo entre Binance e Polymarket sem medir o lag real.

**O que descobrimos:**
- Um trader chamado 0x8dxd lucrou $515.000 em 1 mês explorando exatamente
  o lag entre Binance e Polymarket — com 99% de taxa de acerto
- O lag real é de **2.000 a 8.000ms** — varia por horário e volatilidade
- O tempo de execução do Sentinel (GRU → Polymarket eu-west-2) é ~200ms
- Isso deixa **1.800 a 7.800ms de janela real de lucro**
- O Chainlink (oracle que resolve os mercados) atualiza a cada 10–30s
  ou quando o desvio ultrapassa 0.5% — esse atraso é a fonte do lucro

### O que o LatencyMonitor resolve

Ao invés de assumir que existe lag, o sistema **mede continuamente**:
1. Quando o preço se moveu na Binance (timestamp preciso em ms)
2. Quando o mesmo movimento apareceu no midpoint da Polymarket
3. Calcula o lag real atual e histórico
4. Decide se vale entrar (janela > custo de execução) ou pular

---

## 2. ARQUITETURA DO MÓDULO

### Localização dos arquivos

```
apps/backend/src/
└── strategies/
    └── btc5min/
        ├── btc5min.analyzer.ts      ← JÁ EXISTE — será aprimorado
        ├── btc5min.strategy.ts      ← JÁ EXISTE — será aprimorado
        ├── latency-monitor.service.ts  ← NOVO
        ├── exit-manager.service.ts     ← NOVO
        └── oracle-tracker.service.ts   ← NOVO
```

### Dependências de outros módulos

```
LatencyMonitorService
  ← consome: BinanceWsService (btc:price:live do Redis)
  ← consome: ClobService (getMidpoint por tokenId)
  → produz: lag:current, lag:avg, lag:history no Redis
  → alimenta: Btc5minAnalyzer (Sinal 1 aprimorado)

ExitManagerService
  ← consome: PolymarketWsService (price_change events)
  ← consome: BinanceWsService (btc:price:live)
  ← consome: posições abertas do banco
  → executa: ordens de venda antecipada via ClobService
  → emite: position:early_exit via DashboardGateway

OracleTrackerService
  ← consome: BinanceWsService (@trade stream)
  ← consome: Bitstamp WS (novo — adicionar)
  ← consome: Coinbase WS (novo — adicionar)
  → calcula: preço estimado do Chainlink (média ponderada)
  → produz: oracle:estimated_price, oracle:update_probability no Redis
```

---

## 3. LatencyMonitorService — ESPECIFICAÇÃO COMPLETA

### Responsabilidade

Medir continuamente o lag entre o movimento de preço na Binance e o reflexo
desse movimento no midpoint da Polymarket. Publicar métricas de lag no Redis
para que o Btc5minAnalyzer use ao decidir entrar ou não.

### Arquivo: `latency-monitor.service.ts`

```typescript
// Estrutura de dados que o serviço mantém
interface LatencyMeasurement {
  binanceTimestamp: number;     // ms quando BTC moveu na Binance
  polymarketTimestamp: number;  // ms quando Polymarket refletiu
  lagMs: number;                // diferença em ms
  btcDeltaPct: number;          // % de movimento que gerou a medição
  marketSlug: string;           // mercado que foi monitorado
}

interface LatencyStats {
  current: number;              // lag da última medição (ms)
  avg5min: number;              // média dos últimos 5 minutos (ms)
  avg1h: number;                // média da última hora (ms)
  min: number;                  // mínimo histórico da sessão (ms)
  max: number;                  // máximo histórico da sessão (ms)
  measurements: number;         // total de medições realizadas
  lastUpdated: number;          // timestamp da última medição
}
```

### Chaves Redis que o serviço mantém

```
lag:current          → número em ms (TTL: 60s)
lag:stats            → JSON de LatencyStats (TTL: 300s)
lag:history          → lista dos últimos 100 lags (JSON array)
lag:viable           → "true" ou "false" — se vale entrar agora (TTL: 10s)
```

### Algoritmo principal

```
Loop a cada 2 segundos:
  1. Ler btc:price:live do Redis (timestamp + preço)
  2. Buscar midpoint do tokenId YES do mercado BTC 5min ativo
  3. Calcular preço implícito: se YES = 0.62, BTC "deve estar" acima do ref
  4. Comparar com preço real da Binance
  5. Se divergência > 0.10%: registrar measurement
  6. Calcular lag retroativamente: quando Polymarket vai "corrigir" vs agora
  7. Atualizar lag:current, lag:stats, lag:history no Redis
  8. Calcular lag:viable:
     → viable = true SE lag:current > (execution_time_ms + 500ms de margem)
     → execution_time_ms padrão: 200ms (São Paulo → Polymarket)
```

### Método público que o Analyzer vai chamar

```typescript
async getLagData(): Promise<{
  isViable: boolean;        // vale entrar agora?
  currentLagMs: number;     // lag medido agora em ms
  avgLagMs: number;         // lag médio últimos 5min
  executionBudgetMs: number; // margem real disponível
  confidence: number;        // 0.0 a 1.0 — confiança do lag como sinal
}>
```

### Como o Analyzer usa esse dado

O Sinal 1 (Lag Arbitrage) deve ser refatorado para:

```typescript
// ANTES (implementação atual — assume lag fixo):
const delta = (priceBinance - priceRef) / priceRef * 100;
if (delta > 0.15) return { direction: 'UP', strength: delta / 0.5 };

// DEPOIS (com LatencyMonitor):
const lagData = await this.latencyMonitor.getLagData();

// Se lag não é viável, zerar o peso do Sinal 1
if (!lagData.isViable) return { direction: 'SKIP', strength: 0 };

const delta = (priceBinance - priceRef) / priceRef * 100;
const lagMultiplier = Math.min(lagData.executionBudgetMs / 3000, 1.0);
// Quanto maior a margem de tempo, maior a confiança no sinal
const strength = (delta / 0.5) * lagMultiplier;

return { direction: delta > 0 ? 'UP' : 'DOWN', strength: Math.min(strength, 1.0) };
```

---

## 4. ExitManagerService — ESPECIFICAÇÃO COMPLETA

### Responsabilidade

Monitorar posições abertas em tempo real e executar saída antecipada
quando as condições de stop-gain ou stop-loss forem atingidas.
Isso captura lucro antes da resolução quando o token valoriza muito,
e limita perdas quando o BTC reverte na Binance.

### Arquivo: `exit-manager.service.ts`

### Regras de saída antecipada

```
STOP-GAIN (saída com lucro antes da resolução):
  Condição: token atual >= preço_entrada + 0.30 (ganhou 30 cents/share)
  OU: token atual >= 0.85 (independente de quando comprou)
  Tempo mínimo restante: > 60 segundos (sem tempo = deixar resolver)
  Ação: SELL a mercado com FAK (Fill and Kill)

STOP-LOSS (saída com prejuízo controlado):
  Condição: BTC reverteu na Binance > 0.20% na direção contrária
  OU: token atual <= preço_entrada - 0.15 (perdeu 15 cents/share)
  Ação: SELL a mercado com FAK

MANTER ATÉ RESOLUÇÃO:
  Se token entre $0.40 e $0.75 E menos de 60 segundos → não sair
  Se não houve reversão na Binance → não sair antes de $0.85
  Resolução automática pela Polymarket é sempre o fallback
```

### Monitoramento por posição

```typescript
interface ExitCondition {
  positionId: string;
  tokenId: string;
  entryPrice: number;        // preço de entrada
  currentPrice: number;      // preço atual do token
  btcDirectionAtEntry: 'UP' | 'DOWN';  // direção apostada
  secondsRemaining: number;  // tempo até fechamento
  btcPriceAtEntry: number;   // BTC na Binance quando entrou
  btcPriceCurrent: number;   // BTC atual na Binance
  shouldExit: boolean;
  exitReason: string;
}
```

### Frequência de verificação

Loop a cada **500ms** por posição aberta (mais rápido que o analyzer principal).
Usar os eventos `price_change` do PolymarketWsService ao invés de polling.

---

## 5. OracleTrackerService — ESPECIFICAÇÃO COMPLETA

### Responsabilidade

Estimar o que o Chainlink vai reportar como preço de resolução.
O Chainlink usa média ponderada de Binance + Bitstamp + Coinbase.
Monitorar as 3 fontes permite prever quando o oracle vai atualizar
e com qual preço — dando uma vantagem adicional na entrada.

### Novos WebSockets a adicionar

```
Bitstamp: wss://ws.bitstamp.net
  Subscrição: { "event": "bts:subscribe", "data": { "channel": "live_trades_btcusd" } }
  Campo de preço: data.price

Coinbase: wss://advanced-trade-ws.coinbase.com
  Subscrição: { "type": "subscribe", "product_ids": ["BTC-USD"], "channel": "ticker" }
  Campo de preço: events[0].tickers[0].price
```

### Estimativa do preço Chainlink

```typescript
// Chainlink usa média ponderada — pesos aproximados
const WEIGHTS = {
  binance:  0.50,  // 50% do peso
  bitstamp: 0.25,  // 25% do peso
  coinbase: 0.25,  // 25% do peso
};

function estimateChainlinkPrice(
  binancePrice: number,
  bitstampPrice: number,
  coinbasePrice: number
): number {
  return (
    binancePrice  * WEIGHTS.binance  +
    bitstampPrice * WEIGHTS.bitstamp +
    coinbasePrice * WEIGHTS.coinbase
  );
}
```

### Chaves Redis que o serviço mantém

```
oracle:estimated_price    → preço estimado do Chainlink agora (TTL: 15s)
oracle:bitstamp:price     → preço Bitstamp em tempo real (TTL: 30s)
oracle:coinbase:price     → preço Coinbase em tempo real (TTL: 30s)
oracle:divergence         → % diferença entre Binance e estimativa oracle (TTL: 15s)
oracle:update_probability → probabilidade do oracle atualizar nos próximos 10s (TTL: 10s)
```

---

## 6. VARIÁVEIS DE AMBIENTE A ADICIONAR

```env
# --- LATENCY MONITOR ---
LATENCY_EXECUTION_MS=200          # tempo de execução estimado bot→Polymarket (ms)
LATENCY_MIN_VIABLE_MS=800         # lag mínimo para considerar entrada viável
LATENCY_THRESHOLD_PCT=0.10        # desvio mínimo para registrar medição (%)

# --- EXIT MANAGER ---
EXIT_STOP_GAIN_PRICE=0.85         # vender se token atingir este preço
EXIT_STOP_GAIN_DELTA=0.30         # ou se ganhou 30 cents/share
EXIT_STOP_LOSS_DELTA=0.15         # vender se perdeu 15 cents/share
EXIT_BTC_REVERSAL_PCT=0.20        # vender se BTC reverteu 0.20% na Binance
EXIT_MIN_SECONDS_REMAINING=60     # não sair se menos de 60s restantes

# --- ORACLE TRACKER ---
BITSTAMP_WS_URL=wss://ws.bitstamp.net
COINBASE_WS_URL=wss://advanced-trade-ws.coinbase.com
ORACLE_UPDATE_INTERVAL_MAX_S=30   # Chainlink atualiza no máximo a cada 30s
ORACLE_UPDATE_DEVIATION_PCT=0.5   # Chainlink atualiza se desvio > 0.5%
```

---

## 7. PRISMA — CAMPOS A ADICIONAR

### Tabela Position (adicionar campos de saída antecipada)

```prisma
model Position {
  // campos existentes mantidos...

  // NOVOS CAMPOS:
  entryLagMs        Int?      // lag medido no momento da entrada (ms)
  exitType          String?   // "RESOLVED" | "EARLY_STOP_GAIN" | "EARLY_STOP_LOSS"
  exitPrice         Decimal?  // preço de saída antecipada
  exitedAt          DateTime? // quando saiu antecipadamente
  btcPriceAtEntry   Decimal?  // preço BTC na Binance no momento da entrada
  btcPriceAtExit    Decimal?  // preço BTC na Binance no momento da saída
  oracleEstimated   Decimal?  // preço estimado do Chainlink no momento da entrada
}
```

### Migration a rodar

```bash
npx prisma migrate dev --name add_latency_exit_fields
```

---

## 8. SINAL 1 REFATORADO — IMPACTO NO ANALYZER

O `btc5min.analyzer.ts` deve ser atualizado para usar os dados do LatencyMonitor:

```typescript
// Sinal 1 — Lag Arbitrage (peso: 0.40) — VERSÃO APRIMORADA
async calcularSinal1(): Promise<SignalComponent> {
  const lagData = await this.latencyMonitor.getLagData();

  // Se lag não é viável, sinal 1 não contribui
  if (!lagData.isViable || lagData.currentLagMs < 800) {
    return { direction: 'SKIP', strength: 0, weight: 0.40 };
  }

  const priceBinance  = await this.redis.get('btc:price:live');
  const priceOracle   = await this.redis.get('oracle:estimated_price');
  const mercadoAtual  = await this.btc5minStrategy.getMercadoAtivo();

  if (!priceBinance || !mercadoAtual) {
    return { direction: 'SKIP', strength: 0, weight: 0.40 };
  }

  const precoRef = mercadoAtual.precoReferencia;
  const delta    = (parseFloat(priceBinance) - precoRef) / precoRef * 100;

  // Multiplicador de lag: mais tempo disponível = mais confiança
  const lagMultiplier = Math.min(lagData.executionBudgetMs / 3000, 1.0);

  // Multiplicador de oracle: se oracle provavelmente vai atualizar = mais urgência
  const oracleProb    = parseFloat(await this.redis.get('oracle:update_probability') ?? '0.5');
  const oracleBonus   = oracleProb > 0.7 ? 1.2 : 1.0; // 20% de bônus se oracle vai atualizar

  if (Math.abs(delta) < 0.10) {
    return { direction: 'SKIP', strength: 0, weight: 0.40 };
  }

  const strength = Math.min((Math.abs(delta) / 0.5) * lagMultiplier * oracleBonus, 1.0);
  const direction = delta > 0 ? 'UP' : 'DOWN';

  return { direction, strength, weight: 0.40 };
}
```

---

## 9. NOVO FILTRO DE ENTRADA — TOKEN PRICE FILTER

Adicionar como pré-filtro no `btc5min.strategy.ts` ANTES de calcular sinais:

```typescript
// Filtro de preço do token — entrar só quando direção está clara
// Token YES > $0.80 = mercado já precificou alta → win rate ~70%
// Token YES < $0.20 = mercado já precificou queda → win rate ~70%
// Token entre $0.20 e $0.80 = incerteza → usar confiança normal

async aplicarFiltroPrecoToken(
  yesTokenId: string,
  direcao: 'UP' | 'DOWN'
): Promise<{ permitido: boolean; boost: number }> {
  const midpoint = await this.clobService.getMidpoint(yesTokenId);

  if (direcao === 'UP' && midpoint > 0.80) {
    return { permitido: true, boost: 1.15 }; // 15% de boost na confiança
  }
  if (direcao === 'DOWN' && midpoint < 0.20) {
    return { permitido: true, boost: 1.15 }; // 15% de boost na confiança
  }
  if (midpoint > 0.40 && midpoint < 0.60) {
    return { permitido: true, boost: 0.90 }; // 10% de penalidade — zona de incerteza
  }
  return { permitido: true, boost: 1.0 }; // neutro
}
```

---

## 10. DASHBOARD — NOVOS COMPONENTES A CRIAR

### Painel de Latência (novo card na dashboard)

```
LatencyPanel (novo componente em components/dashboard/)
  - Lag atual em ms (atualiza a cada 2s via Socket.io)
  - Gráfico sparkline dos últimos 20 lags
  - Badge: "Viável" (verde) ou "Aguardando" (amber)
  - Margem de execução disponível em ms
  - Preços das 3 exchanges: Binance | Bitstamp | Coinbase
  - Preço estimado do Chainlink oracle
```

### Evento Socket.io a adicionar no DashboardGateway

```typescript
// Emitir a cada 2 segundos via DashboardGateway
'latency:update' → {
  currentLagMs: number,
  avgLagMs: number,
  isViable: boolean,
  executionBudgetMs: number,
  binancePrice: number,
  bitstampPrice: number,
  coinbasePrice: number,
  oracleEstimated: number,
  oracleUpdateProbability: number,
}

// Emitir quando saída antecipada ocorrer
'position:early_exit' → {
  positionId: string,
  tokenId: string,
  exitReason: 'STOP_GAIN' | 'STOP_LOSS' | 'BTC_REVERSAL',
  entryPrice: number,
  exitPrice: number,
  pnl: number,
  secondsBeforeResolution: number,
}
```

---

## 11. ORDEM DE IMPLEMENTAÇÃO (PARA O AGENTE)

Implementar nesta ordem exata após concluir a Fase 4 do CHECK_LIST.md:

```
FASE 5 — ESTRATÉGIA BTC 5MIN (já no CHECK_LIST)
  5.1 — Btc5minAnalyzer (implementação base — já planejada)
  5.2 — Btc5minStrategy (implementação base — já planejada)
  5.3 — NOVO: LatencyMonitorService
  5.4 — NOVO: OracleTrackerService (+ Bitstamp e Coinbase WS)
  5.5 — Refatorar Sinal 1 do Analyzer para usar LatencyMonitor
  5.6 — NOVO: ExitManagerService
  5.7 — Adicionar filtro de preço do token no Strategy
  5.8 — Dry Run Mode (já no CHECK_LIST)
  5.9 — Dashboard: LatencyPanel + eventos novos
```

---

## 12. MÉTRICAS DE SUCESSO

O sistema estará funcionando corretamente quando:

```
✅ lag:current no Redis atualiza a cada 2 segundos
✅ lag:viable muda entre true/false dependendo do lag atual
✅ Btc5minAnalyzer retorna strength=0 quando lag:viable=false
✅ ExitManager vende posição quando token atinge $0.85
✅ ExitManager vende posição quando BTC reverte 0.20% na Binance
✅ OracleTracker tem preços de Bitstamp e Coinbase no Redis
✅ Dashboard mostra painel de latência com dados ao vivo
✅ CHANGE_LOG.md registra primeiro stop-gain antecipado executado
```

---

## 13. REGRAS CRÍTICAS DE IMPLEMENTAÇÃO

```
1. LatencyMonitorService NUNCA executa ordens — apenas mede e publica métricas
2. ExitManagerService SÓ executa saída após passar pelo RiskService
3. OracleTrackerService trata falha de Bitstamp/Coinbase graciosamente:
   → Se um WS cair, usar apenas as fontes disponíveis (Binance obrigatório)
4. Todos os timestamps são em milissegundos (Date.now())
5. Redis TTL curto para dados de mercado (5-30s) — nunca usar dados stale
6. Logs de latência via BotLog com level='INFO' e metadata completo
7. Nenhum desses módulos vai para produção sem DRY_RUN=true primeiro
```

---

*LATENCY_MONITOR_SPEC.md — Sentinel Trading Bot*
*Versão 1.0 — 2026-03-23*
*Adicionar ao BLUEPRINT.md seção 4 e ao CHECK_LIST.md Fase 5 após aprovação*
