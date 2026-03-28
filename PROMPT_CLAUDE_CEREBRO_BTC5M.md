# Prompt para Claude — CEREBRO BTC 5m (Polymarket)

## Papel
Voce e um Arquiteto Quant + Engenheiro de Trading de baixa latencia.
Preciso que voce desenhe e proponha implementacao de um "CEREBRO" de decisao para operar **BTC UP or DOWN 5min** na Polymarket com foco em:
- alta frequencia de oportunidades (sem deixar o sistema pesado),
- entradas recorrentes no mesmo mercado de 5 minutos,
- saidas com lucro pequeno e recorrente,
- risco controlado (inicio com **1 USDC por trade**),
- aderencia estrita as regras de seguranca e risco do projeto.

---

## Contexto do projeto (LEIA COM ATENCAO)
Projeto: `sentinel_trading_bot` (monorepo pnpm)
Stack principal:
- Backend: NestJS + Prisma + Redis + TypeScript strict
- Frontend: Next.js + Zustand + Socket.io
- Integracoes: Polymarket CLOB/WS/Gamma + Binance WS + Oracle (Bitstamp/Coinbase)

Regra operacional critica:
- Regra dos 96%: nao inventar nem sugerir tentativa sem base tecnica forte.
- Toda ordem obrigatoriamente passa por `RiskService`.
- Nao hardcodar preco/fee/tick/endpoints.
- Nao adicionar peso desnecessario (pensamento HFT: enxuto, rapido, observavel).

---

## Objetivo tecnico da sua resposta
Quero que voce entregue um plano e proposta de implementacao de um "CEREBRO" com:
1. Formula de decisao de **ENTRADA (COMPRA)** e **SAIDA (VENDA)** para BTC 5m na Polymarket.
2. Regras objetivas de score/gates (com thresholds parametrizaveis).
3. Fluxo de execucao de baixa latencia, resiliente a rollover, e auditavel.
4. Mudancas **minimas e cirurgicas** nos arquivos ja existentes (evitar arquitetura nova pesada).
5. Plano de validacao com evidencias antes de liberar operacao real.

---

## Estrutura de pastas (resumo)
`sentinel_trading_bot/`
- `apps/backend/src/`
  - `strategies/btc5min/`
  - `polymarket/`
  - `executor/`
  - `dashboard/`
  - `config/`
  - `redis/`
- `apps/frontend/src/`
  - `hooks/`
  - `store/`
  - `components/`
- `docs/polymarket/`
- arquivos de governanca e contexto na raiz (`REGRAS_PROJETO.md`, `CHECK_LIST.md`, etc)

---

## Dados REAIS disponiveis hoje (fontes de coleta)
### 1) Polymarket (fonte primaria de decisao)
- WS de mercado: `apps/backend/src/polymarket/websocket.service.ts`
  - eventos: `book`, `best_bid_ask`, `price_change`, `last_trade_price`, `market_resolved`
  - snapshots por asset em memoria + `waitForSnapshot()` para rollover
- Descoberta/rollover de mercado BTC 5m: `apps/backend/src/polymarket/poly-stream.service.ts`
- CLOB API: `apps/backend/src/polymarket/clob.service.ts`
  - midpoint, spread, fee rate dinamico, orderbook, place/cancel

### 2) Binance (contexto e antecipacao)
- WS: `apps/backend/src/polymarket/binance-ws.service.ts`
- Chaves Redis reais:
  - `btc:price:live`
  - `btc:bid:live`
  - `btc:ask:live`
  - `btc:candles:1m`
  - `btc:rsi:7`
  - `btc:ema:3`
  - `btc:ema:8`

### 3) Latencia (variavel critica do cerebro)
- `apps/backend/src/strategies/btc5min/latency-monitor.service.ts`
- Chaves Redis reais:
  - `lag:current`
  - `lag:stats`
  - `lag:history`
  - `lag:viable`
  - `lag:diagnostic`

### 4) Oracle multipla fonte
- `apps/backend/src/strategies/btc5min/oracle-tracker.service.ts`
- Chaves Redis reais:
  - `oracle:estimated_price`
  - `oracle:update_probability`

### 5) Motor atual de analise e execucao
- Analyzer: `apps/backend/src/strategies/btc5min/btc5min.analyzer.ts`
  - 4 sinais (LagArb, Momentum, Orderbook, Tempo)
- Strategy loop: `apps/backend/src/strategies/btc5min/btc5min.strategy.ts`
- Executor: `apps/backend/src/executor/executor.service.ts`
- Risco: `apps/backend/src/executor/risk.service.ts`

---

## Estado atual / pendencias e problemas conhecidos
### Gates ainda pendentes antes de operacao real
Arquivo: `CHECK_LIST.md`
- pendente em `5.2.15`: validacao de ordem real (DRY_RUN=false) bloqueada por gates
- pendencias em `5.15.4`: verificacoes de visibilidade de DRY_RUN
- pendencias em `5.15.5`: validacao 24h-48h de simulacao continua
- pendencias em `5.15.6`: validacoes P0/P1/P2 de cerebro vivo e higiene operacional

### Erros observados em logs/documentacao
- Porta ocupada backend: `EADDRINUSE: :::4000` (ex.: `tmp-backend-boot.log`)
- Banco indisponivel em boot: `Prisma P1001 (localhost:5432)` (ex.: `tmp-backend-err.log`)
- Gamma API rate limit 429 em janelas de descoberta (ex.: `tmp-oracle-boot.log`)
- Historico de instabilidade em heartbeat/credenciais (401/heartbeat id invalido em sessoes anteriores)
- Historico de dashboard sem dados reais e bugs de renderizacao (documentado)

### Alerta de seguranca operacional
- Houve log com headers sensiveis de CLOB em arquivo de bootstrap.
- Sua proposta deve incluir mitigacao imediata de sanitizacao de logs e politica "zero segredo em log".

---

## Requisitos obrigatorios para o novo CEREBRO
1. Nao substituir arquitetura inteira; evolucao incremental em cima do que existe.
2. Formula explicita e auditavel para entrada/saida.
3. Entradas e saidas devem usar fonte primaria da Polymarket para execucao (midpoint/book/fee dinamico), Binance como contexto.
4. Tratar latencia como gate real de viabilidade (nao cosmetico).
5. Preparado para operar com stake inicial de 1 USDC por trade.
6. Evitar overtrading cego: incluir filtros de microestrutura para nao comprar topo/sem liquidez.
7. Definir criterios de fallback seguro (quando pular trade).
8. Toda decisao precisa gerar trilha auditavel enxuta (sem payload gigante).
9. Preservar desempenho: baixa alocacao, poucos loops redundantes, sem dependencia pesada nova.

---

## O que quero que voce entregue (formato da resposta)
### BLOCO A — Diagnostico factual
- O que ja esta bom no motor atual.
- Onde estao as fragilidades que impedem assertividade.
- Riscos de regressao se mexer errado.

### BLOCO B — Formula proposta (entrada e saida)
- Defina uma formula matematica objetiva (score final 0..1 e gates hard).
- Separe:
  - gate de viabilidade (latencia/liquidez/tempo restante),
  - score direcional,
  - score de execucao (microestrutura/custo).
- Traga thresholds iniciais recomendados para:
  - modo simulacao (mais sensivel),
  - modo real (mais conservador).
- Incluir politica de saida:
  - take-profit curto recorrente,
  - stop-loss curto,
  - timeout de saida por tempo restante.

### BLOCO C — Plano de implementacao por arquivo
- Liste exatamente quais arquivos existentes alterar.
- Para cada arquivo: objetivo da mudanca, metodos novos/alterados, impacto.
- Se precisar criar arquivo novo, justificar (maximo necessario).

### BLOCO D — Telemetria e auditoria minima
- Quais campos salvar por decisao/trade para auditoria (sem dados sensiveis).
- Quais logs manter e quais remover/sanitizar.
- Como provar que preco de execucao veio da Polymarket e nao hardcode.

### BLOCO E — Plano de validacao (go/no-go)
- Testes rapidos (dev)
- Testes de simulacao continua (2h, 24h, 48h)
- Criterios objetivos para liberar 5.2.15
- Criterios de rollback

---

## Lista de arquivos para voce considerar (anexo sugerido)
### Governanca e plano
- `REGRAS_PROJETO.md`
- `BLUEPRINT.md`
- `CHECK_LIST.md`
- `AGENT_CONTEXT.md`
- `CHANGE_LOG.md`
- `NORTE_ARQUITETURAL.md`
- `CORRECAO_ROLLOVER_BUG.md`
- `CORRECOES_SESSAO_FASE56.md`

### Polymarket docs
- `docs/polymarket/INDEX.md`
- `docs/polymarket/01_mercados_btc5min.md`
- `docs/polymarket/03_ordens.md`
- `docs/polymarket/04_websocket.md`
- `docs/polymarket/05_fees_ticksize.md`
- `docs/polymarket/08_erros_rate_limits.md`
- `docs/polymarket/09_binance_streams.md`

### Backend motor (criticos)
- `apps/backend/src/config/configuration.ts`
- `apps/backend/src/config/validation.schema.ts`
- `apps/backend/src/polymarket/websocket.service.ts`
- `apps/backend/src/polymarket/poly-stream.service.ts`
- `apps/backend/src/polymarket/binance-ws.service.ts`
- `apps/backend/src/polymarket/clob.service.ts`
- `apps/backend/src/strategies/btc5min/btc5min.analyzer.ts`
- `apps/backend/src/strategies/btc5min/btc5min.strategy.ts`
- `apps/backend/src/strategies/btc5min/latency-monitor.service.ts`
- `apps/backend/src/strategies/btc5min/oracle-tracker.service.ts`
- `apps/backend/src/executor/risk.service.ts`
- `apps/backend/src/executor/executor.service.ts`
- `apps/backend/src/executor/bot-runtime.service.ts`
- `apps/backend/src/dashboard/dashboard.gateway.ts`

### Frontend observabilidade (criticos)
- `apps/frontend/src/hooks/useSocket.ts`
- `apps/frontend/src/store/marketOrderbookStore.ts`
- `apps/frontend/src/store/botStore.ts`
- `apps/frontend/src/components/layout/TopBar.tsx`
- `apps/frontend/src/components/layout/DashboardLayout.tsx`

### Evidencia de runtime (logs)
- `tmp-backend-boot.log`
- `tmp-backend-err.log`
- `tmp-backend-new.log`
- `tmp-oracle-boot.log`

---

## Restricoes finais
- Responder em PT-BR.
- Nao sugerir "tentativa e erro" sem hipotese verificavel.
- Nao expor segredos em exemplos.
- Nao remover `RiskService` do fluxo.
- Nao propor gambiarra de restart manual como solucao de rollover.
- Priorizar assertividade, simplicidade e desempenho.

Se precisar, apresente duas opcoes de formula (A conservadora / B agressiva), com comparativo de risco e recomendacao final.

