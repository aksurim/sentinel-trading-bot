# PROMPT — Implementação do LatencyMonitorService
## Sentinel Trading Bot — Fase 5.3 a 5.9

> Cole este prompt inteiro no chat do agente IA (WebStorm Junie).
> Este prompt já contém todo o contexto necessário — não é preciso reenviar
> os arquivos .md separadamente para esta tarefa.

---

## CONTEXTO DO PROBLEMA

O dashboard do Sentinel está exibindo **"Lag Atual: 0ms — AGUARDANDO"** e o painel
de Sinais aparece como **"INDISPONÍVEL"**. A causa raiz é que o **LatencyMonitorService
ainda não foi implementado**.

Hoje, o `btc5min.analyzer.ts` (Sinal 1 — Lag Arbitrage, peso 0.40) compara o
preço da Binance com o preço de referência do mercado BTC 5min, mas **nunca mede
o lag real entre Binance e Polymarket**. Sem essa medição, as chaves Redis
`lag:current` e `lag:viable` não existem, então o Analyzer não consegue calcular
confiança real e os sinais ficam bloqueados.

**O que precisa ser construído (em ordem):**
Fase 5.3 → `latency-monitor.service.ts`
Fase 5.4 → `oracle-tracker.service.ts` (+ WebSockets Bitstamp e Coinbase)
Fase 5.5 → Refatorar Sinal 1 do `btc5min.analyzer.ts`
Fase 5.6 → `exit-manager.service.ts`
Fase 5.7 → Filtro de preço do token no `btc5min.strategy.ts`
Fase 5.8 → Dry Run Mode (verificação)
Fase 5.9 → Dashboard: `LatencyPanel` + eventos Socket.io novos

---

## REGRAS ABSOLUTAS (não negociáveis)

1. **TypeScript strict — proibido `any`** → usar `unknown` + type guard se necessário
2. **Nunca hardcodar valores** → usar `ConfigService` para todas as variáveis de ambiente
3. **LatencyMonitorService NUNCA executa ordens** → apenas mede e publica no Redis
4. **ExitManagerService SÓ vende após passar pelo RiskService** → sem exceção
5. **Trabalhar item a item** → implementar 5.3, pausar, aguardar validação, depois 5.4, etc.
6. **Todos os timestamps em milissegundos** → usar `Date.now()` sempre
7. **TTL curto no Redis** → dados de mercado nunca ficam stale (ver especificação abaixo)
8. **Logs via BotLog** com `level='INFO'` e metadata completo → nunca `console.log` direto
9. **Nenhum módulo vai para produção sem `DRY_RUN=true` primeiro**

---

## FASE 5.3 — LatencyMonitorService

### Arquivo a criar
`apps/backend/src/strategies/btc5min/latency-monitor.service.ts`

### Dependências que o serviço consome (já existem no projeto)
- `BinanceWsService` → lê `btc:price:live` do Redis (chave já existe)
- `ClobService` → método `getMidpoint(tokenId)` (já existe)
- `Btc5minStrategy` → para pegar o mercado ativo atual e seu tokenId YES

### O que o serviço produz no Redis

| Chave Redis     | Tipo   | TTL  | Descrição                                       |
|-----------------|--------|------|-------------------------------------------------|
| `lag:current`   | number | 60s  | Lag da última medição em ms                     |
| `lag:stats`     | JSON   | 300s | Objeto `LatencyStats` completo                  |
| `lag:history`   | JSON   | sem  | Array dos últimos 100 lags                      |
| `lag:viable`    | string | 10s  | `"true"` ou `"false"` — se vale entrar agora    |

### Interfaces TypeScript obrigatórias

```typescript
interface LatencyMeasurement {
  binanceTimestamp: number;    // ms quando BTC moveu na Binance
  polymarketTimestamp: number; // ms quando Polymarket refletiu
  lagMs: number;               // diferença em ms
  btcDeltaPct: number;         // % de movimento que gerou a medição
  marketSlug: string;          // mercado monitorado
}

interface LatencyStats {
  current: number;             // lag da última medição (ms)
  avg5min: number;             // média dos últimos 5 minutos (ms)
  avg1h: number;               // média da última hora (ms)
  min: number;                 // mínimo histórico da sessão (ms)
  max: number;                 // máximo histórico da sessão (ms)
  measurements: number;        // total de medições realizadas
  lastUpdated: number;         // timestamp da última medição
}
```

### Algoritmo do loop principal (a cada 2 segundos)

```
1. Ler btc:price:live do Redis (timestamp + preço atual)
2. Buscar midpoint do tokenId YES do mercado BTC 5min ativo via ClobService
3. Calcular preço implícito: se YES = 0.62, mercado está precificando BTC acima da referência
4. Comparar preço implícito com preço real da Binance
5. SE divergência > LATENCY_THRESHOLD_PCT (padrão 0.10%):
   a. Registrar um LatencyMeasurement
   b. O lagMs é o tempo entre o último movimento detectado na Binance e agora
   c. Atualizar lag:current, lag:stats e lag:history no Redis
6. Calcular lag:viable:
   → viable = "true" SE lag:current > (LATENCY_EXECUTION_MS + 500ms de margem)
   → LATENCY_EXECUTION_MS padrão: 200ms (configurável via ConfigService)
   → Logo: lag:viable = "true" SE lag:current > 700ms
   → Se não há medições ainda: lag:viable = "false"
```

### Método público que o Analyzer vai chamar

```typescript
async getLagData(): Promise<{
  isViable: boolean;
  currentLagMs: number;
  avgLagMs: number;
  executionBudgetMs: number;  // lagAtual - tempoExecução
  confidence: number;          // 0.0 a 1.0
}>
```

### Variáveis de ambiente que o serviço usa (via ConfigService)

```
LATENCY_EXECUTION_MS=200       # tempo estimado de execução bot→Polymarket
LATENCY_MIN_VIABLE_MS=800      # lag mínimo para considerar viável
LATENCY_THRESHOLD_PCT=0.10     # desvio mínimo para registrar medição (%)
```

Adicionar essas variáveis ao `.env.example` e ao `validation.schema.ts`.

---

## FASE 5.4 — OracleTrackerService

### Arquivo a criar
`apps/backend/src/strategies/btc5min/oracle-tracker.service.ts`

### Responsabilidade
Estimar o preço que o Chainlink vai reportar como preço de resolução.
O Chainlink usa média ponderada de Binance + Bitstamp + Coinbase.
Monitorar as 3 fontes permite prever quando o oracle vai atualizar.

### Novos WebSocket connections a adicionar

```
Bitstamp:  wss://ws.bitstamp.net
           Canal: live_trades_btcusd
           Evento de subscrição:
           { "event": "bts:subscribe", "data": { "channel": "live_trades_btcusd" } }

Coinbase:  wss://advanced-trade-ws.coinbase.com
           Canal: market_trades
           Evento de subscrição:
           { "type": "subscribe", "product_ids": ["BTC-USD"], "channel": "market_trades" }
```

### Chaves Redis que o serviço produz

| Chave Redis                  | TTL | Descrição                                    |
|------------------------------|-----|----------------------------------------------|
| `oracle:estimated_price`     | 15s | Média ponderada das 3 fontes                 |
| `oracle:update_probability`  | 10s | Prob. do Chainlink atualizar nos próximos 10s|
| `oracle:bitstamp:price`      | 30s | Preço Bitstamp ao vivo                       |
| `oracle:coinbase:price`      | 30s | Preço Coinbase ao vivo                       |
| `oracle:divergence`          | 15s | % diferença entre Binance e estimativa       |

### Lógica de estimativa do oracle

```typescript
// Pesos aproximados que o Chainlink usa
const PESO_BINANCE  = 0.50;
const PESO_BITSTAMP = 0.25;
const PESO_COINBASE = 0.25;

// Se uma fonte cair, redistribuir pesos entre as disponíveis
// Binance é obrigatória — se cair, oracle:estimated_price não é publicado
```

### Cálculo de oracle:update_probability

```
Chainlink atualiza quando:
  a) Passou mais de 30s desde a última atualização (ORACLE_UPDATE_INTERVAL_MAX_S)
  b) Desvio entre preço atual e último preço reportado > 0.5% (ORACLE_UPDATE_DEVIATION_PCT)

Probabilidade sobe progressivamente:
  - 0% a 50%: quando desvio < 0.2% e tempo < 15s
  - 50% a 80%: quando desvio entre 0.2% e 0.5% OU tempo entre 15s e 25s
  - 80% a 100%: quando desvio > 0.5% OU tempo > 25s
```

### Variáveis de ambiente

```
BITSTAMP_WS_URL=wss://ws.bitstamp.net
COINBASE_WS_URL=wss://advanced-trade-ws.coinbase.com
ORACLE_UPDATE_INTERVAL_MAX_S=30
ORACLE_UPDATE_DEVIATION_PCT=0.5
```

### Regra crítica de resiliência

```
Se Bitstamp WS cair:  usar apenas Binance (peso 0.70) + Coinbase (peso 0.30)
Se Coinbase WS cair:  usar apenas Binance (peso 0.70) + Bitstamp (peso 0.30)
Se ambos caírem:      usar apenas Binance (peso 1.0) — logar WARN mas não parar
Se Binance cair:      não publicar oracle:estimated_price — logar ERROR
```

---

## FASE 5.5 — Refatorar Sinal 1 do Btc5minAnalyzer

### Arquivo a modificar
`apps/backend/src/strategies/btc5min/btc5min.analyzer.ts`

### O que muda
Injetar `LatencyMonitorService` e `OracleTrackerService` no Analyzer.
Refatorar o método `calcularSinal1()` (Lag Arbitrage, peso 0.40):

```typescript
// ANTES (assume lag fixo — remover esta lógica):
// const delta = (priceBinance - priceRef) / priceRef * 100;
// if (delta > 0.15) return { direction: 'UP', strength: delta / 0.5 };

// DEPOIS (usar dados reais do LatencyMonitor):
async calcularSinal1(): Promise<SignalComponent> {
  const lagData = await this.latencyMonitor.getLagData();

  // Se lag não é viável, sinal 1 não contribui para confiança
  if (!lagData.isViable || lagData.currentLagMs < 800) {
    return { direction: 'SKIP', strength: 0, weight: 0.40 };
  }

  const priceBinanceStr = await this.redis.get('btc:price:live');
  const priceOracleStr  = await this.redis.get('oracle:estimated_price');
  const mercadoAtual    = await this.btc5minStrategy.getMercadoAtivo();

  if (!priceBinanceStr || !mercadoAtual) {
    return { direction: 'SKIP', strength: 0, weight: 0.40 };
  }

  const priceBinance = parseFloat(priceBinanceStr);
  const precoRef     = mercadoAtual.precoReferencia;
  const delta        = (priceBinance - precoRef) / precoRef * 100;

  // Multiplicador de lag: mais margem de tempo = mais confiança
  const lagMultiplier = Math.min(lagData.executionBudgetMs / 3000, 1.0);

  // Bônus se oracle vai atualizar em breve
  const oracleProbStr = await this.redis.get('oracle:update_probability');
  const oracleProb    = parseFloat(oracleProbStr ?? '0.5');
  const oracleBonus   = oracleProb > 0.7 ? 1.2 : 1.0;

  if (Math.abs(delta) < 0.10) {
    return { direction: 'SKIP', strength: 0, weight: 0.40 };
  }

  const strength  = Math.min(
    (Math.abs(delta) / 0.5) * lagMultiplier * oracleBonus,
    1.0
  );
  const direction = delta > 0 ? 'UP' : 'DOWN';

  return { direction, strength, weight: 0.40 };
}
```

---

## FASE 5.6 — ExitManagerService

### Arquivo a criar
`apps/backend/src/strategies/btc5min/exit-manager.service.ts`

### Dependências que consome
- `PolymarketWsService` → eventos `price_change`
- `BinanceWsService` → `btc:price:live` do Redis
- `PrismaService` → posições abertas do banco
- `ClobService` → executa ordens de venda via `placeOrder`
- `RiskService` → toda venda passa pela validação de risco
- `DashboardGateway` → emite `position:early_exit`

### Regras de saída antecipada (implementar exatamente assim)

```
STOP-GAIN (saída com lucro):
  Condição A: token atual >= preço_entrada + 0.30 (ganhou 30 cents/share)
  Condição B: token atual >= 0.85 (independente do preço de entrada)
  Restrição:  tempo restante > 60 segundos (se < 60s → deixar resolver)
  Ação:       SELL com FAK (Fill and Kill)

STOP-LOSS (prejuízo controlado):
  Condição A: BTC reverteu na Binance > 0.20% na direção contrária à aposta
  Condição B: token atual <= preço_entrada - 0.15 (perdeu 15 cents/share)
  Ação:       SELL com FAK

NÃO SAIR (manter até resolução):
  Se token entre 0.40 e 0.75 E menos de 60 segundos restantes
  Se não houve reversão na Binance
```

### Interface da condição de saída

```typescript
interface ExitCondition {
  positionId: string;
  tokenId: string;
  entryPrice: number;
  currentPrice: number;
  btcDirectionAtEntry: 'UP' | 'DOWN';
  secondsRemaining: number;
  btcPriceAtEntry: number;
  btcPriceCurrent: number;
  shouldExit: boolean;
  exitReason: string;
}
```

### Frequência de verificação
Loop a cada **500ms** por posição aberta.
Priorizar eventos `price_change` do PolymarketWsService (evitar polling puro).

---

## FASE 5.7 — Filtro de Preço do Token

### Arquivo a modificar
`apps/backend/src/strategies/btc5min/btc5min.strategy.ts`

### Adicionar como pré-filtro ANTES de calcular os 4 sinais

```typescript
async aplicarFiltroPrecoToken(
  yesTokenId: string,
  direcao: 'UP' | 'DOWN'
): Promise<{ permitido: boolean; boost: number }> {
  const midpoint = await this.clobService.getMidpoint(yesTokenId);

  if (direcao === 'UP' && midpoint > 0.80) {
    return { permitido: true, boost: 1.15 }; // 15% de boost — mercado confirma alta
  }
  if (direcao === 'DOWN' && midpoint < 0.20) {
    return { permitido: true, boost: 1.15 }; // 15% de boost — mercado confirma queda
  }
  if (midpoint > 0.40 && midpoint < 0.60) {
    return { permitido: true, boost: 0.90 }; // 10% de penalidade — zona de incerteza
  }
  return { permitido: true, boost: 1.0 };    // neutro
}
```

O `boost` deve ser multiplicado na confiança final **após** o cálculo dos 4 sinais.

---

## FASE 5.8 — Verificação Dry Run

Antes de qualquer teste com os novos módulos:
- Confirmar que `DRY_RUN=true` está no `.env`
- Verificar nos logs que `LatencyMonitorService` está publicando `lag:current` no Redis
- Verificar que `lag:viable` alterna entre `"true"` e `"false"` corretamente
- Verificar que o Sinal 1 retorna `strength=0` quando `lag:viable="false"`
- Verificar que o `ExitManagerService` loga a intenção de saída mas NÃO envia ordem quando `DRY_RUN=true`

---

## FASE 5.9 — Dashboard: LatencyPanel

### Novo componente frontend
`apps/frontend/src/components/dashboard/LatencyPanel.tsx`

O componente já existe visualmente no dashboard (card "LATÊNCIA").
Ele precisa ser conectado aos novos eventos Socket.io.

### Evento Socket.io a implementar no DashboardGateway

```typescript
// Emitir a cada 2 segundos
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

### O que o LatencyPanel deve exibir (já parcialmente implementado no UI)

```
- Lag atual em ms (atualiza a cada 2s)
- Badge: "LIVE" (verde) quando viable=true / "AGUARDANDO" (amber) quando viable=false
- Margem disponível: executionBudgetMs em ms
- Preços ao vivo: Binance | Bitstamp | Coinbase
- Preço estimado do oracle Chainlink
- Barra de progresso: oracle:update_probability (0% a 100%)
```

---

## SCHEMA PRISMA — CAMPOS A ADICIONAR

### Migration necessária

Adicionar estes campos ao model `Position` no `prisma/schema.prisma`:

```prisma
model Position {
  // ... todos os campos existentes, mantidos sem alteração ...

  // NOVOS — Latency & Exit Manager:
  entryLagMs        Int?      // lag medido no momento da entrada (ms)
  exitType          String?   // "RESOLVED" | "EARLY_STOP_GAIN" | "EARLY_STOP_LOSS"
  exitPrice         Decimal?  // preço de saída antecipada
  exitedAt          DateTime? // quando saiu antecipadamente
  btcPriceAtEntry   Decimal?  // preço BTC Binance no momento da entrada
  btcPriceAtExit    Decimal?  // preço BTC Binance no momento da saída
  oracleEstimated   Decimal?  // preço estimado Chainlink no momento da entrada
}
```

Após alterar o schema:
```bash
npx prisma migrate dev --name add_latency_exit_fields
```

---

## CRITÉRIOS DE SUCESSO (verificar ao final)

O sistema estará correto quando TODOS estes itens forem verdadeiros:

```
✅ lag:current no Redis atualiza a cada ~2 segundos
✅ lag:viable alterna entre "true" e "false" conforme o lag real
✅ Btc5minAnalyzer retorna strength=0 quando lag:viable="false"
✅ Dashboard mostra lag real em ms (não mais "0ms")
✅ Badge "LIVE" aparece quando lag é viável
✅ Preços de Bitstamp e Coinbase aparecem no painel de latência
✅ oracle:estimated_price existe no Redis
✅ ExitManager detecta condição de stop-gain em DRY_RUN e loga (sem executar)
✅ ExitManager detecta condição de stop-loss em DRY_RUN e loga (sem executar)
✅ Evento latency:update chega no frontend via Socket.io
```

---

## PROTOCOLO DE TRABALHO

1. Leia **REGRAS_PROJETO.md** antes de começar
2. Consulte `docs/polymarket/04_websocket.md` antes de implementar qualquer WS
3. Consulte `docs/polymarket/03_ordens.md` antes de implementar o ExitManager
4. Implemente **uma fase por vez** — 5.3 → validação → 5.4 → validação → etc.
5. Após cada fase: atualizar `CHECK_LIST.md` marcando `[x]` nos itens concluídos
6. Se encontrar bug: registrar em `CHANGE_LOG.md` antes de continuar
7. **Nunca pule a validação entre fases** — cada fase depende da anterior funcionando

---

*Prompt gerado em: 2026-03-24*
*Baseado em: BLUEPRINT.md + CHECK_LIST.md + LATENCY_MONITOR_SPEC.md + AGENT_CONTEXT.md*
*Problema diagnosticado: lag:current e lag:viable ausentes no Redis → Sinal 1 bloqueado*
