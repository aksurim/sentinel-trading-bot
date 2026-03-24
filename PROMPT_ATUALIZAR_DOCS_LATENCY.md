# PROMPT — Atualizar Documentos de Produção com LatencyMonitor

## Contexto

O operador aprovou uma melhoria estratégica importante para a Fase 5.
O sistema de Lag Arbitrage atual assume um lag fixo. Vamos aprimorá-lo
com medição real de latência, saída antecipada inteligente e monitoramento
de múltiplos oracles (Bitstamp + Coinbase além da Binance).

Este prompt instrui você a atualizar os documentos de produção.
NÃO escrever código ainda — apenas atualizar documentação.

---

## AÇÃO 1 — Ler o documento de especificação

Ler completamente o arquivo:
  D:\Aksurim_Software\projeto_novo_vortex\sentinel_trading_bot\LATENCY_MONITOR_SPEC.md

Confirmar leitura antes de qualquer alteração.

---

## AÇÃO 2 — Atualizar BLUEPRINT.md

### 2A — Na seção 4 (ESTRATÉGIA PRINCIPAL — BTC 5MIN), substituir:

ENCONTRAR:
  "#### Sinal 1 — Lag Arbitrage (peso: 0.40)"

ADICIONAR após o bloco do Sinal 1 existente (não substituir — adicionar):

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

Novas URLs de WebSocket:
  Bitstamp: wss://ws.bitstamp.net
  Coinbase: wss://advanced-trade-ws.coinbase.com

Chaves Redis adicionadas:
  lag:current, lag:stats, lag:viable, lag:history
  oracle:estimated_price, oracle:bitstamp:price
  oracle:coinbase:price, oracle:update_probability
```

### 2B — Na seção de variáveis de ambiente, adicionar:

```env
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
```

### 2C — No modelo Position (Prisma schema na seção 5), adicionar campos:

```
  entryLagMs        Int?
  exitType          String?   // "RESOLVED" | "EARLY_STOP_GAIN" | "EARLY_STOP_LOSS"
  exitPrice         Decimal?
  exitedAt          DateTime?
  btcPriceAtEntry   Decimal?
  btcPriceAtExit    Decimal?
  oracleEstimated   Decimal?
```

---

## AÇÃO 3 — Atualizar CHECK_LIST.md

### 3A — Na Fase 5, APÓS o item 5.2 (Btc5minStrategy), adicionar:

```markdown
### 5.3 — LatencyMonitorService (NOVO — aprimora Sinal 1)
- [ ] Criar `src/strategies/btc5min/latency-monitor.service.ts`
- [ ] Loop a cada 2s: medir lag entre Binance e midpoint Polymarket
- [ ] Publicar no Redis: `lag:current`, `lag:stats`, `lag:viable`, `lag:history`
- [ ] Método público `getLagData()` retornando isViable, currentLagMs, executionBudgetMs
- [ ] **Verificar:** `lag:current` no Redis atualiza a cada 2 segundos
- [ ] **Verificar:** `lag:viable` muda para false quando lag < 800ms

### 5.4 — OracleTrackerService (NOVO — múltiplas fontes de preço)
- [ ] Criar `src/strategies/btc5min/oracle-tracker.service.ts`
- [ ] Conectar Bitstamp WS: `wss://ws.bitstamp.net`
- [ ] Conectar Coinbase WS: `wss://advanced-trade-ws.coinbase.com`
- [ ] Calcular preço estimado Chainlink: Binance(50%) + Bitstamp(25%) + Coinbase(25%)
- [ ] Publicar no Redis: `oracle:estimated_price`, `oracle:update_probability`
- [ ] Reconexão automática com backoff para ambos os WS
- [ ] **Verificar:** `oracle:estimated_price` no Redis atualiza em tempo real
- [ ] **Verificar:** falha de Bitstamp/Coinbase não para o serviço

### 5.5 — Refatorar Sinal 1 do Analyzer (usar LatencyMonitor + OracleTracker)
- [ ] Atualizar `btc5min.analyzer.ts` — método `calcularSinal1()`
- [ ] Se `lag:viable = false` → sinal 1 retorna strength=0 (sem entrada)
- [ ] Aplicar `lagMultiplier`: quanto mais margem de tempo, mais confiança
- [ ] Aplicar `oracleBonus`: +20% se oracle provavelmente vai atualizar
- [ ] **Verificar:** quando lag:viable=false, analyzer retorna SKIP independente do delta

### 5.6 — ExitManagerService (NOVO — saída antecipada inteligente)
- [ ] Criar `src/strategies/btc5min/exit-manager.service.ts`
- [ ] Loop a cada 500ms por posição aberta
- [ ] STOP-GAIN: token >= $0.85 OU ganho >= $0.30/share → vender com FAK
- [ ] STOP-LOSS: BTC reverteu 0.20% na Binance → vender com FAK
- [ ] STOP-LOSS: perda >= $0.15/share → vender com FAK
- [ ] NÃO sair se < 60 segundos restantes (deixar resolver)
- [ ] Toda saída passa pelo RiskService antes de executar
- [ ] Registrar exitType, exitPrice, exitedAt no banco (migration necessária)
- [ ] Emitir `position:early_exit` via DashboardGateway
- [ ] **Verificar:** com DRY_RUN=true, log mostra "would exit" sem executar ordem

### 5.7 — Filtro de preço do token (Late Entry Filter)
- [ ] Em `btc5min.strategy.ts`, adicionar `aplicarFiltroPrecoToken()`
- [ ] Token YES > $0.80 E direção UP → boost +15% na confiança
- [ ] Token YES < $0.20 E direção DOWN → boost +15% na confiança
- [ ] Token entre $0.40 e $0.60 → penalidade -10% na confiança
- [ ] **Verificar:** log mostra filtro aplicado antes de cada entrada

### 5.8 — Migration do banco (novos campos em Position)
- [ ] Adicionar campos no `prisma/schema.prisma` model Position:
  `entryLagMs`, `exitType`, `exitPrice`, `exitedAt`,
  `btcPriceAtEntry`, `btcPriceAtExit`, `oracleEstimated`
- [ ] Rodar: `npx prisma migrate dev --name add_latency_exit_fields`
- [ ] **Verificar:** `npx prisma studio` mostra novos campos na tabela Position

### 5.9 — Dashboard: Painel de Latência
- [ ] Criar `src/components/dashboard/LatencyPanel.tsx`
- [ ] Mostrar: lag atual em ms, badge Viável/Aguardando, margem de execução
- [ ] Mostrar: preços Binance | Bitstamp | Coinbase | Oracle estimado
- [ ] Sparkline dos últimos 20 lags
- [ ] Evento Socket.io `latency:update` (emitir a cada 2s no DashboardGateway)
- [ ] Evento Socket.io `position:early_exit` (emitir quando saída antecipada)
- [ ] **Verificar:** painel atualiza em tempo real sem refresh
```

### 3B — Renumerar os itens originais da Fase 5

Os itens que eram 5.3, 5.4, 5.5, 5.6 passam a ser 5.10, 5.11, 5.12, 5.13:

```markdown
### 5.10 — SignalBus (era 5.3)
### 5.11 — RiskService (era 5.4)
### 5.12 — ExecutorService (era 5.5)
### 5.13 — Dry Run Mode (era 5.6)
```

---

## AÇÃO 4 — Atualizar AGENT_CONTEXT.md

Adicionar após a seção "ESTRATÉGIA PRINCIPAL: BTC 5MIN":

```markdown
## LATENCY MONITOR — MÓDULO DE APRIMORAMENTO (Fase 5.3+)

O sistema mede o lag real entre Binance e Polymarket para decidir entradas.
Especificação completa: LATENCY_MONITOR_SPEC.md na raiz do projeto.

Resumo dos módulos novos (Fase 5.3 a 5.9):
  LatencyMonitorService  → mede lag em ms, publica lag:current no Redis
  OracleTrackerService   → monitora Bitstamp + Coinbase, estima preço Chainlink
  ExitManagerService     → saída antecipada: stop-gain $0.85, stop-loss -$0.15/share

Novas chaves Redis críticas:
  lag:current, lag:viable → usadas pelo Sinal 1 do Analyzer
  oracle:estimated_price  → usada pelo Sinal 1 para oracleBonus
```

---

## AÇÃO 5 — Atualizar ENV_VARS_GUIDE.md

Adicionar nova seção após "BINANCE":

```markdown
## LATENCY MONITOR E ORACLE TRACKER

| Variável | Badge | Descrição |
|---|---|---|
| `LATENCY_EXECUTION_MS` | `FIXO = 200` | Tempo estimado de execução bot→Polymarket em ms |
| `LATENCY_MIN_VIABLE_MS` | `FIXO = 800` | Lag mínimo para considerar entrada viável |
| `LATENCY_THRESHOLD_PCT` | `FIXO = 0.10` | Desvio mínimo BTC para registrar medição |
| `EXIT_STOP_GAIN_PRICE` | `VOCÊ DECIDE` | Vender token se atingir este preço (padrão: 0.85) |
| `EXIT_STOP_GAIN_DELTA` | `VOCÊ DECIDE` | Ou se ganhou N cents/share (padrão: 0.30) |
| `EXIT_STOP_LOSS_DELTA` | `VOCÊ DECIDE` | Vender se perdeu N cents/share (padrão: 0.15) |
| `EXIT_BTC_REVERSAL_PCT` | `VOCÊ DECIDE` | Vender se BTC reverteu N% (padrão: 0.20) |
| `EXIT_MIN_SECONDS_REMAINING` | `FIXO = 60` | Não sair se menos de 60s restantes |
| `BITSTAMP_WS_URL` | `FIXO` | wss://ws.bitstamp.net |
| `COINBASE_WS_URL` | `FIXO` | wss://advanced-trade-ws.coinbase.com |
| `ORACLE_UPDATE_INTERVAL_MAX_S` | `FIXO = 30` | Chainlink atualiza no máximo a cada 30s |
| `ORACLE_UPDATE_DEVIATION_PCT` | `FIXO = 0.5` | Chainlink atualiza se desvio > 0.5% |
```

---

## AÇÃO 6 — Adicionar entrada no CHANGE_LOG.md

```markdown
## [DATA_ATUAL] — Especificação: LatencyMonitor + Exit Manager + Oracle Tracker

**Tipo:** Melhoria estratégica (aprimora Fase 5)

**Motivação:**
Pesquisa confirmou que trader 0x8dxd lucrou $515k/mês explorando lag
entre Binance e Polymarket. Estratégia atual (Lag Arbitrage) assumia lag
fixo sem medir. Novos módulos medem o lag real e permitem saída antecipada.

**Módulos adicionados à especificação:**
- LatencyMonitorService: mede lag real em ms, publica no Redis
- OracleTrackerService: monitora Bitstamp + Coinbase, estima Chainlink
- ExitManagerService: stop-gain $0.85, stop-loss -$0.15/share

**Impacto esperado:**
- Win rate: de ~55% para ~65–70% (entrada apenas quando lag viável)
- Captura de lucro antecipado em janelas de alta volatilidade
- Redução de drawdown com stop-loss automático por reversão BTC

**Arquivos de especificação criados:**
- LATENCY_MONITOR_SPEC.md (raiz do projeto)

**Próxima ação:**
Implementar após conclusão da Fase 4 (WebSocket e Dados ao Vivo).
Seguir ordem: 5.3 → 5.4 → 5.5 → 5.6 → 5.7 → 5.8 → 5.9
```

---

## VALIDAÇÃO FINAL

Após todas as atualizações, confirmar:

```
[ ] BLUEPRINT.md tem seção 4.1 com os 3 novos módulos
[ ] BLUEPRINT.md tem as novas variáveis de ambiente
[ ] BLUEPRINT.md tem os novos campos no model Position
[ ] CHECK_LIST.md tem itens 5.3 a 5.9 na Fase 5
[ ] CHECK_LIST.md tem os itens originais renumerados para 5.10+
[ ] AGENT_CONTEXT.md menciona LatencyMonitor
[ ] ENV_VARS_GUIDE.md tem a nova seção de variáveis
[ ] CHANGE_LOG.md tem a entrada no topo
[ ] pnpm --filter backend build passa (não alteramos código ainda)
```

NÃO escrever nenhum código TypeScript neste prompt.
Apenas documentação. Código vem na Fase 5.3+ do CHECK_LIST.

Após concluir todas as 6 ações, mostrar o CHECK_LIST.md atualizado
da Fase 5 completa para o operador validar.
```
