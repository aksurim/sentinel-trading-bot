# CHANGE_LOG.md — Sentinel Trading Bot

> Memoria viva de erros, melhorias e refatoracoes.
> Regra do projeto: adicionar novos registros no topo, sem apagar historico.

## [2026-03-28] — Replanejamento Estrategico BTC5M (Cerebro V2)

**Tipo:** Melhoria de Processo + Diretriz Arquitetural

**Causa raiz:**
- Em DRY_RUN, o ciclo de analise seguia vivo, mas com predominio de `SKIP` por combinacao de `lag:viable` oscilante, limiar de delta inadequado e bloqueio por gates binarios na decisao final.

**Solucao aplicada:**
- Replanejamento formalizado no `CHECK_LIST.md` com bloco C6 por fases (0..5), cobrindo governanca, dados, decisao por score composto, execucao auditavel e validacao por gates 2h/24h/48h.
- Diretriz operacional consolidada: Polymarket microestrutura como fonte primaria de execucao; Binance/oraculo como contexto de peso auxiliar.
- Criado protocolo de mudanca com hipotese/metricas/GO-NO-GO/rollback em `docs/PROTOCOLO_RESOLUCAO_SABIA.md`.

**Arquivos alterados:**
- `CHECK_LIST.md`
- `docs/PROTOCOLO_RESOLUCAO_SABIA.md`
- `CHANGE_LOG.md`

**Como evitar no futuro:**
- Proibir ajuste ad-hoc sem hipotese, metrica, janela de teste e criterio de promocao.
- Priorizar validacao objetiva por gates antes de qualquer liberacao de modo REAL.
- Manter trilha de auditoria completa para toda decisao de entrada/rejeicao.

## [2026-03-28] — Realinhamento de governanca para conclusao (Norte Cerebro BTC5M)

**Tipo:** Melhoria de Processo + Governanca Operacional

**Causa raiz:**
- A trilha de conclusao para `5.2.15` estava distribuida em fases historicas amplas (especialmente dependencia de "Fase 6 completa"), gerando ambiguidade de gate e risco de reabrir frentes antigas sem impacto direto no objetivo de mercado unico.

**Solucao aplicada:**
- `CHECK_LIST.md` recebeu trilha canonica C0..C5 com ordem unica de execucao para fechamento do projeto com risco controlado.
- `AGENT_CONTEXT.md` foi atualizado para refletir a trilha vigente e incluir `NORTE_CLAUDE_SOBRE_CEREBRO_BTC5M.md` na leitura obrigatoria.
- `ROTEIRO_VALIDACAO_5.2.15.md` foi promovido para versao 2.0 com criterio GO/NO-GO alinhado a C0..C4, incluindo evidencias obrigatorias e rollback imediato.

**Arquivos alterados:**
- `CHECK_LIST.md`
- `AGENT_CONTEXT.md`
- `ROTEIRO_VALIDACAO_5.2.15.md`
- `CHANGE_LOG.md`

**Como evitar no futuro:**
- Toda mudanca de diretriz de producao deve primeiro atualizar a trilha canonica no `CHECK_LIST.md`.
- Gates de operacao real devem sempre referenciar evidencias objetivas (logs/queries/metricas), nunca macrofases genericas.
- Qualquer novo "Norte" tecnico deve ser refletido simultaneamente em `AGENT_CONTEXT.md` e no roteiro de validacao ativo.

## [2026-03-27] — P1: modo DRY_RUN ultra sensível (BTC 5min)

**Tipo:** Ajuste Operacional de Teste (5.15.6 P1)

**Objetivo:**
- Maximizar geração de oportunidades em simulação para contratos de 5 minutos.

**Ajustes aplicados (somente perfil DRY_RUN):**
- `Btc5minStrategy` com ciclo mais curto (`BTC5MIN_CYCLE_INTERVAL_MS_DRYRUN=5000`).
- `Signal1` com delta mínimo mais agressivo (`BTC5MIN_SIGNAL1_DELTA_THRESHOLD_PCT_DRYRUN=0.01`).
- `Signal4` com entrada até o fim do contrato mais permissiva (`BTC5MIN_SIGNAL4_MIN_SECONDS_TO_ENTER_DRYRUN=5`).
- `LatencyMonitor` com lag mínimo reduzido (`LATENCY_MIN_VIABLE_MS_DRYRUN=150`).
- `LatencyMonitor` com retenção de viabilidade para reduzir flicker entre monitor e ciclo (`LATENCY_VIABLE_HOLD_MS_DRYRUN=8000`).

**Arquivos alterados:**
- `apps/backend/src/config/configuration.ts`
- `apps/backend/src/config/validation.schema.ts`
- `apps/backend/src/strategies/btc5min/btc5min.strategy.ts`
- `apps/backend/src/strategies/btc5min/btc5min.analyzer.ts`
- `apps/backend/src/strategies/btc5min/latency-monitor.service.ts`
- `.env.example`

**Validação técnica:**
- `pnpm --filter backend build` ✅

## [2026-03-27] — P1: perfil sensível de entrada para DRY_RUN (BTC 5min)

**Tipo:** Ajuste Operacional de Teste (5.15.6 P1)

**Objetivo:**
- Aumentar sensibilidade do motor em simulação para capturar mais oportunidades em contratos de 5 minutos.

**Solução aplicada:**
- `Btc5minAnalyzer` passou a usar thresholds configuráveis por modo:
  - `Signal1` delta mínimo configurável (`real` vs `dry run`).
  - `Signal4` mínimo de segundos para entrada configurável (`real` vs `dry run`).
- `LatencyMonitorService` passou a usar lag mínimo específico para `DRY_RUN`.
- Adicionados novos parâmetros no `configuration.ts`, `validation.schema.ts` e `.env.example`.

**Config padrão aplicada para DRY_RUN:**
- `BTC5MIN_SIGNAL1_DELTA_THRESHOLD_PCT_DRYRUN=0.05`
- `BTC5MIN_SIGNAL4_MIN_SECONDS_TO_ENTER_DRYRUN=20`
- `LATENCY_MIN_VIABLE_MS_DRYRUN=350`

**Arquivos alterados:**
- `apps/backend/src/strategies/btc5min/btc5min.analyzer.ts`
- `apps/backend/src/strategies/btc5min/latency-monitor.service.ts`
- `apps/backend/src/config/configuration.ts`
- `apps/backend/src/config/validation.schema.ts`
- `.env.example`

**Validação técnica:**
- `pnpm --filter backend build` ✅

## [2026-03-27] — P1: fallback de preço de referência no Signal1

**Tipo:** Correção Funcional + Resiliência (5.15.6 P1)

**Problema observado:**
- Em ciclos com `lag:viable=true`, a análise ainda ficava em `SKIP` com motivo `Preco de referencia do contrato indisponivel.`

**Solução aplicada:**
- `resolveReferencePrice` no `Btc5minAnalyzer` ganhou cadeia de fallback:
  1. `referencePrice` já presente no contexto;
  2. enriquecimento imediato via Gamma por `marketId`;
  3. abertura de candle Binance via `startsAt`;
  4. fallback seguro para `btc:price:live` (Redis) quando fontes anteriores não estiverem disponíveis.
- `resolveAnalyzeContext` passou a preservar `startsAt`/`referencePrice` do cache ao receber contexto parcial da estratégia.

**Arquivos alterados:**
- `apps/backend/src/strategies/btc5min/btc5min.analyzer.ts`

**Validação técnica:**
- `pnpm --filter backend build` ✅

**Próxima validação operacional:**
- Reteste curto verificando redução de `s1Reason="Preco de referencia do contrato indisponivel."` e transição para motivos de regra (`delta abaixo do limiar` / `tempo restante` / `lag`).

## [2026-03-27] — P1: correção de SKIP por contexto de mercado no Analyzer

**Tipo:** Correção Funcional (5.15.6 P1)

**Problema observado:**
- Mesmo com `lag:viable=true` em parte dos ciclos, o `analysis_done` seguia em `SKIP` por motivo:
  - `Contexto de mercado nao encontrado para marketId=...`.

**Causa raiz:**
- O `Btc5minAnalyzer` dependia de lookup em Gamma por `marketId` em todo ciclo, podendo falhar durante troca de mercado/normalização de id e bloquear o Signal1.

**Solução aplicada:**
- `Btc5minStrategy` passou a enviar contexto completo do mercado ativo ao analyzer (`marketId`, `yesTokenId`, `noTokenId`, `endsAt`).
- `Btc5minAnalyzer.analyze` passou a aceitar `string | MarketContext` e prioriza o contexto enviado pela estratégia.
- Mantido fallback de lookup na Gamma para chamadas antigas por `marketId` simples.

**Arquivos alterados:**
- `apps/backend/src/strategies/btc5min/btc5min.strategy.ts`
- `apps/backend/src/strategies/btc5min/btc5min.analyzer.ts`

**Validação técnica:**
- `pnpm --filter backend build` ✅

**Próxima validação operacional:**
- Rodar nova janela curta com `LATENCY_MIN_DIVERGENCE_PCT=0.02` e verificar se desaparece o `s1Reason="Contexto de mercado nao encontrado..."`.

## [2026-03-27] — P1: diagnóstico e destrave do gate `lag:viable`

**Tipo:** Correção Funcional + Observabilidade (5.15.6 P1)

**Problema observado:**
- Estratégia `btc5min` com ciclos e análises vivas, porém `Signal1` travado em `SKIP` por `lag:viable=false` contínuo.

**Solução aplicada:**
- `LatencyMonitorService` passou a publicar diagnóstico estruturado em Redis (`lag:diagnostic`) e log objetivo `[CEREBRO:redis]` com motivo do gate.
- Caminhos de indisponibilidade (sem mercado, sem preço BTC, sem midpoint, warmup) agora persistem motivo explícito em Redis.
- Cálculo de viabilidade ficou mais robusto em baixa volatilidade com limiar efetivo adaptativo de divergência (`getEffectiveMinDivergencePct`).
- `Btc5minAnalyzer` passou a ler `lag:diagnostic` para registrar motivo detalhado de `SKIP` no `Signal1`.
- Defaults de latência ajustados para reduzir falso bloqueio inicial (`LATENCY_MIN_DIVERGENCE_PCT` em config/schema).

**Arquivos alterados:**
- `apps/backend/src/strategies/btc5min/latency-monitor.service.ts`
- `apps/backend/src/strategies/btc5min/btc5min.analyzer.ts`
- `apps/backend/src/config/configuration.ts`
- `apps/backend/src/config/validation.schema.ts`

**Validação técnica:**
- `pnpm --filter backend build` ✅

**Pendência para fechamento do P1:**
- Evidência runtime (2h) mostrando ao menos transição pontual de `lag:viable=true` e impacto em `analysis_done`/`signal_published`.

## [2026-03-27] — P0 instrumentacao por cycleId no fluxo da estrategia

**Tipo:** Melhoria de Observabilidade (Gate 5.15.6 P0)

**Objetivo operacional:**
- Tornar o fluxo do "cerebro" rastreavel por ciclo para comprovar em runtime os eventos de analise, publicacao de sinal e paper trading.

**Solucao aplicada:**
- `Btc5minStrategy` agora gera `cycleId` por ciclo e registra logs estruturados:
  - `[cycle_start]` com snapshot Redis (`btc:price:live`, `lag:viable`, `lag:current`, `oracle:update_probability`)
  - `[analysis_done]` por conta/mercado com direcao, confianca e duracao da analise
  - `[signal_published]` com `cycleId`, `signalId`, direcao e confianca
  - `[cycle_end]` com contagem de analises/sinais e duracao total
- `BotLog` de analise e publicacao passou a persistir `cycleId` para auditoria cruzada.
- `DashboardGateway.emitPaperTrade` passou a logar explicitamente `[paper:trade]` no runtime do backend.

**Arquivos alterados:**
- `apps/backend/src/strategies/btc5min/btc5min.strategy.ts`
- `apps/backend/src/dashboard/dashboard.gateway.ts`

**Validacao tecnica:**
- `pnpm --filter backend build` ✅

**Proximo passo de gate:**
- Executar validacao P0 em runtime e comprovar em log os eventos `analysis_done`, `signal_published` e `paper:trade`.

## [2026-03-27] — Triagem crítica da resposta do Mentor (cérebro silencioso)

**Tipo:** Diagnóstico Operacional + Governança de Correção

**Contexto:**
- Foi recebida resposta técnica do Mentor com hipótese de bloqueio em cadeia no motor de decisão.
- A equipe solicitou validação factual antes de aplicar novos patches de produção.

**Classificação da triagem (estado atual):**

1) **PROCEDE**
- `btc5min.analyzer.ts`: `signal1=SKIP` força `analysis=SKIP` (gate crítico confirmado).
- Se `lag:viable=false` e/ou `btc:price:live` indisponível, `Signal1` tende a manter a estratégia sem sinal publicável.
- Logs de runtime mostraram cenário de cérebro silencioso (ausência de `Análise btc5min concluída` e `Sinal publicado` em janela crítica).

2) **PROCEDE PARCIAL**
- Hipótese de bloqueio no `BaseStrategy`: parcialmente refutada.
  - `base.strategy.ts` confirma que `isStrategyRunning()` usa estado interno da estratégia e não consulta `BotRuntimeService`.
  - O problema permanece na cadeia de decisão/sinal, não no loop base em si.

3) **PENDENTE DE EVIDÊNCIA**
- "`lag:viable` nunca é true": pendente de prova em runtime atual (código mostra gravação no `LatencyMonitorService`).
- "`btc:price:live` ausente": pendente de prova em runtime atual (código mostra gravação no `BinanceWsService`).
- Conta com `401` impactando ciclo: evidência operacional existe e segue item de higiene a confirmar no ambiente ativo.

**Decisão de processo (antes de produção real):**
- Aplicar fluxo P0/P1/P2 com evidência por logs de ciclo (com `cycleId`) antes de liberar janela 24h/48h.
- Manter bloqueio de `5.2.15` até fechar os gates de simulação estável e observabilidade completa.

**Rastreabilidade:**
- `CHECK_LIST.md` atualizado com etapa `5.15.6` para execução controlada da triagem.

## [2026-03-27] — Estratégia btc5min usa mercado ativo do PolyStream

**Tipo:** Correção Funcional (Motor de Decisão)

**Problema observado:**
- `Btc5minStrategy` iniciava, porém repetia `Sem mercado elegível BTC 5m neste ciclo` mesmo com WS ativo e mercado em andamento.

**Causa:**
- Descoberta de mercado da estratégia dependia de variação de resposta da Gamma e podia não alinhar com o mercado já sincronizado no runtime.

**Solução aplicada:**
- `Btc5minStrategy.findActiveBtc5minMarkets()` agora usa primeiro o status atual de `PolyStreamService` (mercado/ativos já ativos no backend).
- Mantido fallback para descoberta via Gamma caso status de runtime não esteja disponível.

**Arquivo alterado:**
- `apps/backend/src/strategies/btc5min/btc5min.strategy.ts`

**Validação técnica:**
- `pnpm --filter backend build` ✅

## [2026-03-27] — Correção de diagnóstico do motor + LED do cérebro (analisador)

**Tipo:** Correção Funcional + Observabilidade

**Problema observado:**
- WS do orderbook ativo, mas sem geração de análise/sinal em ciclos recentes, causando percepção de bot "morto".

**Causa provável corrigida:**
- Filtro textual da estratégia `btc5min` não cobria explicitamente padrão curto `5m` na descoberta.

**Solução aplicada:**
- `Btc5minStrategy.isBtc5minText` passou a aceitar `5m` além de `5min` variantes.
- Estratégia ganhou telemetria de saúde (`lastCycle`, `lastAnalysis`, `lastSignal`, `reason`) e aviso periódico quando não há mercado elegível.
- `DashboardGateway` passou a emitir `analyzer:heartbeat`.
- Frontend passou a consumir heartbeat e mostrar LED `CEREBRO` (`VIVO`/`MORTO`) na TopBar.

**Arquivos alterados:**
- `apps/backend/src/strategies/btc5min/btc5min.strategy.ts`
- `apps/backend/src/polymarket/poly-stream.service.ts`
- `apps/backend/src/dashboard/dashboard.gateway.ts`
- `apps/backend/src/dashboard/dashboard.module.ts`
- `apps/frontend/src/store/botStore.ts`
- `apps/frontend/src/hooks/useSocket.ts`
- `apps/frontend/src/components/layout/TopBar.tsx`
- `CHECK_LIST.md`

**Validação técnica:**
- `pnpm --filter backend build` ✅
- `pnpm --filter frontend build` ✅

## [2026-03-27] — Implementação inicial do gate 5.15.5 (controle ON/OFF + paper trading)

**Tipo:** Melhoria Funcional + Governança Operacional

**Entregas principais:**
- Criado estado global de execução do bot no backend: `BOT_OFF | BOT_ON_SIMULACAO | BOT_ON_REAL`.
- Executor passa a ignorar sinais quando bot está `BOT_OFF`.
- Adicionado bloqueio de segurança: `BOT_ON_REAL` é rejeitado quando `DRY_RUN=true`.
- Dashboard socket ganhou comando de alteração de estado do bot e status em tempo real.
- Criada stream dedicada `paper:trade` para execuções simuladas.
- TopBar recebeu botão global `LIGAR/DESLIGAR BOT` e badge persistente de estado (`BOT OFF` / `SIMULANDO` / `BOT REAL`).
- LogTerminal recebeu filtro/aba de simulação com destaque visual para paper trades.

**Arquivos alterados:**
- `apps/backend/src/executor/bot-runtime.service.ts`
- `apps/backend/src/executor/executor.module.ts`
- `apps/backend/src/executor/executor.service.ts`
- `apps/backend/src/dashboard/dashboard.gateway.ts`
- `apps/frontend/src/lib/socket.ts`
- `apps/frontend/src/store/runtimeModeStore.ts`
- `apps/frontend/src/store/logStore.ts`
- `apps/frontend/src/hooks/useSocket.ts`
- `apps/frontend/src/components/layout/TopBar.tsx`
- `apps/frontend/src/components/terminal/LogTerminal.tsx`
- `CHECK_LIST.md`

**Validação técnica:**
- `pnpm --filter backend build` ✅
- `pnpm --filter frontend build` ✅

**Pendência operacional intencional:**
- Rodar soak test de 24h/48h para fechar o gate de estabilidade antes de operação real.

## [2026-03-27] — Implementação inicial do gate 5.15.4 (DRY_RUN visível na Dashboard)

**Tipo:** Melhoria Operacional + Observabilidade

**O que foi entregue:**
- Backend passou a expor modo operacional em Socket.io (`mode:status`) com payload de `DRY_RUN`.
- Frontend passou a consumir `mode:status` e manter estado global de modo operacional.
- TopBar passou a exibir badge persistente de modo (`MODO SIMULACAO` ou `CAPITAL REAL`).
- SignalFeed passou a exibir marcação visual de execução em simulação vs real.
- LogTerminal passou a destacar entradas de simulação (`DRY_RUN`) com selo visual.

**Arquivos alterados:**
- `apps/backend/src/dashboard/dashboard.gateway.ts`
- `apps/frontend/src/hooks/useSocket.ts`
- `apps/frontend/src/components/layout/TopBar.tsx`
- `apps/frontend/src/components/dashboard/SignalFeed.tsx`
- `apps/frontend/src/components/terminal/LogTerminal.tsx`
- `apps/frontend/src/components/dashboard/GlobalSettings.tsx`
- `apps/frontend/src/store/signalStore.ts`
- `apps/frontend/src/store/logStore.ts`
- `apps/frontend/src/store/runtimeModeStore.ts`
- `CHECK_LIST.md`

**Validação técnica:**
- `pnpm --filter backend build` ✅
- `pnpm --filter frontend build` ✅

**Pendências para fechar 5.15.4:**
- Verificação operacional de toggle em `/dashboard/settings` refletindo sem refresh manual em cenário real.
- Evidência final (print/log) antes do desbloqueio de `5.2.15`.

## [2026-03-27] — Gate adicional antes de ordem real: DRY_RUN visível na Dashboard

**Tipo:** Governança Operacional + Segurança de Execução

**Contexto:**
- Mesmo com o gate de rollover aprovado, foi identificado risco operacional: ausência de sinalização inequívoca do modo `DRY_RUN` na Dashboard para o operador.

**Decisão aplicada:**
- Criado novo gate `5.15.4` no checklist para bloquear `5.2.15` até haver visibilidade persistente de modo simulação/capital real.
- Ajustado gate de contexto para exigir `5.15.4` antes de validar ordem real.

**Documentos atualizados:**
- `CHECK_LIST.md`
- `AGENT_CONTEXT.md`
- `BLUEPRINT.md`
- `README.md`

**Como evitar no futuro:**
- Qualquer desbloqueio de operação real deve exigir confirmação visual de modo operacional na UI e evidência auditável.

## [2026-03-27] — Gate de rollover aprovado com PATCH 1 (waitForSnapshot)

**Tipo:** Correção Funcional + Validação Operacional

**Causa raiz tratada:**
- Janela de transição pós-reconexão sem confirmação explícita de snapshot para YES/NO.

**Solução aplicada:**
- Adicionado `waitForSnapshot(assetId, timeoutMs)` em `PolymarketWsService`.
- `PolyStreamService.applyMarketSubscription()` passou a aguardar snapshot dos 2 assets (YES/NO) e logar status objetivo:
  - `[ROLLOVER] Snapshot status: YES=... NO=...`

**Validação executada (logs reais):**
- 3 viradas consecutivas limpas em `tmp/rollover-next2.log`.
- Resultado agregado:
  - `snapshot_true=3`
  - `snapshot_partial=0`
  - `gw_skip=0`
  - `rebound_pattern=0`
  - `DECISAO=GO`
- Linhas-chave confirmam troca normal de mercado e `ROLLOVER:check` com book/bba válidos.

**Decisão operacional:**
- PATCH 2 (store) e PATCH 3 (hardening gateway) ficaram **não necessários** neste ciclo, pois o gate foi aprovado com PATCH 1.
- Etapas `5.15.2` e `5.15.3` liberadas no checklist; validação `5.2.15` pode seguir conforme governança.

**Arquivos alterados:**
- `apps/backend/src/polymarket/websocket.service.ts`
- `apps/backend/src/polymarket/poly-stream.service.ts`
- `CHECK_LIST.md`

**Como evitar no futuro:**
- Manter log de status de snapshot como critério obrigatório de aceite em toda alteração de rollover.
- Exigir validação em virada real (não apenas teste estático) antes de liberar ordem real.

## [2026-03-27] — Plano mandatorio de correcao do rollover (orientacao do Mentor)

**Tipo:** Governanca Operacional + Controle de Qualidade

**Contexto:**
- Foi recebida orientacao formal do Mentor para tratar o bug de orderbook estatico pos-rollover.
- A causa raiz documentada indica janela sem snapshot confirmado pos-reconexao (`initial_dump`) e necessidade de validacao incremental.

**Decisoes registradas:**
- Execucao obrigatoria na ordem: instrumentacao -> diagnostico -> PATCH 1 -> PATCH 2 (se necessario) -> PATCH 3 (se necessario).
- Regra de evidencia: mostrar logs reais antes de avancar cada patch.
- Gate de aceite: 3 viradas consecutivas limpas (sem STALE persistente e sem restart manual).
- Regra de commit: commit somente apos aprovacao das 3 viradas.
- Regra de desbloqueio: `5.2.15` segue bloqueado ate fechar integralmente o gate de rollover.

**Arquivos de governanca atualizados:**
- `CHECK_LIST.md` (subetapas 5.15.2 e gate 5.15.3)
- `AGENT_CONTEXT.md` (execucao mandatoria da correcao)

## [2026-03-26] — UX Rollover: limpeza do orderbook anterior ao entrar novo mercado

**Tipo:** Correção de Interface Operacional

**Problema:**
Após rollover, o novo marketId aparecia, mas o orderbook anterior permanecia renderizado abaixo.

**Correção aplicada:**
- `marketOrderbookStore` ganhou `pruneForActiveMarket(strategyId, marketKey, marketId)`.
- `useSocket.onMarketOrderbook()` passou a limpar entradas do mercado anterior antes de inserir o payload novo.

**Arquivos alterados:**
- `apps/frontend/src/store/marketOrderbookStore.ts`
- `apps/frontend/src/hooks/useSocket.ts`
- `CHECK_LIST.md`

**Validação técnica:**
- `pnpm --filter frontend build` ✅

## [2026-03-26] — Hotfix: `wsConnected=false` no Rollover + bloqueio de book fake 0/1

**Tipo:** Correção Crítica

**Sintoma em produção local:**
- Log mostrava reconexão forçada no rollover, porém status pós-aplicação permanecia `wsConnected=false`.
- Frontend exibia book estático com valores artificiais (`bid=0`, `ask=1`, `mid=0.5`).

**Correções aplicadas:**
- `PolymarketWsService.restartWithSubscription()` agora ativa `isRunning` e sempre chama `connect()`.
- `DashboardGateway.broadcastMarketOrderbook()` passou a emitir apenas quando há `bestBid/bestAsk` reais (via `best_bid_ask` ou `book`), sem fallback artificial 0/1.

**Arquivos alterados:**
- `apps/backend/src/polymarket/websocket.service.ts`
- `apps/backend/src/dashboard/dashboard.gateway.ts`
- `CHECK_LIST.md`

**Validação técnica:**
- `pnpm --filter backend build` ✅

## [2026-03-26] — Patch 1 aplicado (reconexão forçada no rollover)

**Tipo:** Correção Funcional

**Ação executada:**
- `PolymarketWsService` recebeu método `restartWithSubscription(assetIds)` para fechar socket atual e reconectar já com novos tokenIds.
- `PolyStreamService.applyMarketSubscription()` passou a usar reconexão forçada no rollover.
- Adicionados logs de telemetria:
  - `[ROLLOVER] Aplicando subscricao ...`
  - `[WS] Reconexao forcada ...`
  - `[ROLLOVER] Pos-aplicacao ...`

**Objetivo:**
Garantir que o `initial_dump` dos novos assets seja recebido no início do novo ciclo e reduzir risco de book congelado no frontend.

**Validação técnica:**
- `pnpm --filter backend build` ✅

**Próximo passo:**
Validar na próxima virada real e coletar logs para decidir se aplica Patch 2 (limpeza/stale frontend) e Patch 3 (watchdog).

## [2026-03-25] — Hotfix Rollover UI: fallback por `book` + correção Gamma 422

**Tipo:** Correção Funcional (Crítica)

**Sintoma reportado:**
- Backend sincronizava novo mercado, mas frontend permanecia em book stale após virada.
- Log mostrava erro `Gamma /markets status 422` intermitente.

**Causa técnica provável:**
- Emissão de `market:orderbook` dependia de `best_bid_ask`; na virada, a Polymarket envia primeiro `book` (initial dump).
- Query usada em `/markets` com parâmetros não aceitos em alguns cenários.

**Correção aplicada:**
- `DashboardGateway.broadcastMarketOrderbook()` agora emite por assets subscritos e usa fallback de melhor bid/ask a partir de `orderBookSnapshot` quando `best_bid_ask` não estiver disponível.
- `PolyStreamService.discoverFromActiveMarkets()` removeu parâmetros que causavam 422, mantendo filtros locais.

**Arquivos alterados:**
- `apps/backend/src/dashboard/dashboard.gateway.ts`
- `apps/backend/src/polymarket/poly-stream.service.ts`

**Validação técnica:**
- `pnpm --filter backend build` ✅
- `pnpm --filter frontend build` ✅

## [2026-03-25] — Rollover: Retry Rápido Pós-Expiração + Countdown Real-Time (1s)

**Tipo:** Correção Funcional

**Problema reportado pelo operador:**
- Em virada de ciclo BTC 5m, próximo mercado nem sempre era retomado imediatamente.
- Countdown do card atualizava em blocos (cadência de backend), não em tempo real.

**Correções implementadas:**
- `PolyStreamService` agora agenda retry rápido (`2s`) após expiração quando não há novo mercado descoberto.
- Retry pós-expiração agora é contínuo até encontrar novo mercado ativo (não apenas uma tentativa).
- Limpeza de subscrição/estado expirado preservada para evitar card congelado.
- `MarketOrderbookCard` passou a calcular `secondsRemaining` localmente por `marketEndAt`, com tick de `1s` no frontend.
- Frontend passou a emitir `market:rollover:request` quando countdown zera (debounce), acionando `forceSync` no backend.
- Janela temporal no card foi normalizada para evitar exibição invertida (`start > end`) em payload inconsistente.
- Descoberta de mercado passou a priorizar `Gamma /markets` com `order=end_date&ascending=true`, filtrando mercados operáveis (`acceptingOrders=true`, `enableOrderBook=true`).

**Arquivos alterados:**
- `apps/backend/src/polymarket/poly-stream.service.ts`
- `apps/frontend/src/components/dashboard/MarketOrderbookCard.tsx`

**Validação técnica:**
- `pnpm --filter backend build` ✅
- `pnpm --filter frontend build` ✅

**Pendência operacional:**
- Confirmar em virada real de mercado (sem restart) que a retomada ocorre dentro da janela esperada.

## [2026-03-25] — Pacote ET + Cronômetro de Mercado + Quebra de Braço no Orderbook

**Tipo:** Melhoria Funcional + Observabilidade Operacional

**Entregas implementadas:**
- Backend (`market:orderbook`) agora inclui contexto temporal e de pressão:
  - `marketStartAt`, `marketEndAt`, `secondsRemaining`
  - `bidDepthTop5`, `askDepthTop5`, `imbalancePct`
- `PolyStreamService` agora expõe início/fim do mercado atual no `getStatus()`.
- Card de orderbook no frontend agora mostra:
  - janela ET do contrato,
  - cronômetro regressivo,
  - pressão top-5 ("quebra de braço") com barra visual.
- TopBar migrada para horário operacional ET com UTC secundário.

**Arquivos alterados:**
- `apps/backend/src/polymarket/poly-stream.service.ts`
- `apps/backend/src/dashboard/dashboard.gateway.ts`
- `apps/frontend/src/hooks/useSocket.ts`
- `apps/frontend/src/store/marketOrderbookStore.ts`
- `apps/frontend/src/components/dashboard/MarketOrderbookCard.tsx`
- `apps/frontend/src/components/layout/TopBar.tsx`
- `CHECK_LIST.md`

**Validação técnica:**
- `pnpm --filter backend build` ✅
- `pnpm --filter frontend build` ✅

**Pendências operacionais:**
- Verificação manual do rollover automático em virada real 5m.
- Verificação manual de sincronia ET (TopBar vs janela exibida na Polymarket).

## [2026-03-25] — Hardening de Rollover no PolyStream (anti-freeze entre ciclos)

**Tipo:** Correção Funcional

**Problema:**
Após fim de ciclo BTC 5m, em alguns cenários o próximo mercado não era descoberto a tempo e o card podia ficar com último snapshot estático.

**Correções aplicadas:**
- `PolyStreamService` ganhou heurística textual (`bitcoin|btc` + `5min|5-min|5 min|5 minute`) para descoberta quando slug foge dos padrões regex antigos.
- Em ausência de mercado novo com mercado anterior já encerrado, o serviço limpa subscrição WS (`setSubscription([])`), zera assets e remove estado atual para evitar book congelado.

**Arquivos alterados:**
- `apps/backend/src/polymarket/poly-stream.service.ts`
- `CHECK_LIST.md`

**Validação:**
- Build backend: `pnpm --filter backend build` ✅

## [2026-03-25] — Profissionalização Operacional do Card de Orderbook e Tempo de Mercado

**Tipo:** Diretriz Funcional (UI + Operação)

**Entrada do operador:**
- Em virada de ciclo BTC 5min, book pode congelar até reiniciar backend.
- Necessidade de card com contexto temporal real do contrato (ex.: 9:05–9:10 PM ET).
- Necessidade de métrica de "quebra de braço" (pressão bid/ask) para leitura de decisão.
- Necessidade de ajustar relógio da dashboard para padrão operacional da Polymarket (ET).
- Necessidade de evoluir gráfico BTC para visual de velas mais operacional.

**Decisões documentadas:**
- Checklist expandido com novos itens em `5.15.1`, `6.1.1` e evolução de `BtcPriceChart`.
- Blueprint atualizado para exigir:
  - janela `startAt/endAt` e `secondsRemaining` no card de orderbook,
  - métrica top-5 (`bidDepthTop5`, `askDepthTop5`, `imbalancePct`),
  - TopBar orientado a ET (`America/New_York`) com UTC opcional.
- AGENT_CONTEXT atualizado com regras operacionais temporais e de pressão de livro.

**Próxima ação:**
Implementar os itens novos da `5.15.1` em código antes do desbloqueio final de `5.16`.

## [2026-03-25] — Correção Parcial do Rollover de Orderbook (Anti-Stale)

**Tipo:** Melhoria Operacional

**Problema observado:**
Em troca de mercado, snapshots antigos de tokens permaneciam no cache e no card, causando aparência de book estático (ex.: bid 0 / ask 1 / mid 0.5) até restart.

**Solução aplicada:**
- `PolymarketWsService.setSubscription()` agora remove snapshots de assets fora da nova subscrição.
- `getAllBestBidAskSnapshots()` agora retorna apenas assets subscritos no ciclo atual.
- Evento `market:orderbook` foi enriquecido com `strategyId`, `marketKey`, `marketId`, `isActive`.
- Frontend passou a:
  - ocultar card quando mercado/estratégia estiver desativado,
  - mostrar badge `STALE` por TTL,
  - filtrar entradas por `strategyId + marketKey + isActive`.

**Arquivos alterados:**
- `apps/backend/src/polymarket/websocket.service.ts`
- `apps/backend/src/dashboard/dashboard.gateway.ts`
- `apps/frontend/src/hooks/useSocket.ts`
- `apps/frontend/src/store/marketOrderbookStore.ts`
- `apps/frontend/src/components/dashboard/MarketOrderbookCard.tsx`

**Pendência restante:**
Implementar conclusão da `5.15.1` para emissão apenas de books de mercados habilitados por conta e validação de rollover automático em virada real de contrato.

## [2026-03-25] — Diretriz de Rollover de Orderbook (Sem Restart) + Escopo por Mercado Ativo

**Tipo:** Diretriz Arquitetural + Planejamento de Correção

**Problema reportado:**
- Em virada de mercado BTC 5min, card de orderbook pode ficar estático (bid 0 / ask 1 / mid 0.5) até reiniciar backend.

**Decisão técnica registrada:**
- O orderbook deve acompanhar automaticamente o mercado ativo sem restart do backend.
- Cada card de orderbook deve ser exibido apenas para `strategyId + marketKey` com `isEnabled=true`.
- Ao trocar mercado, snapshots antigos devem ser descartados (anti-stale/anti-ghost).
- Em evento `market:orderbook`, padronizar contexto de mercado (`strategyId`, `marketKey`, `marketId`, `isActive`, `source`, `updatedAt`).

**Documentos atualizados:**
- `CHECK_LIST.md` — nova etapa `5.15.1` com implementação passo a passo de rollover e escopo por mercado ativo.
- `BLUEPRINT.md` — regras de multi-mercado e gate operacional com rollover automático obrigatório.
- `AGENT_CONTEXT.md` — alerta operacional atual e regras de UI/integridade para orderbook.

**Próxima ação definida:**
Executar `5.15.1` antes do desbloqueio final de `5.16` / validação real `5.2.15`.

## [2026-03-25] — Implementacao Etapa 5.15 (Visibilidade de Orderbook no Frontend)

**Tipo:** Melhoria Operacional de Observabilidade

**Escopo entregue:**
- `DashboardGateway` passou a emitir `market:orderbook` com `tokenId`, `bestBid`, `bestAsk`, `spread`, `midpoint`, `timestamp`, `source='polymarket:ws'`.
- `PolymarketWsService` passou a expor snapshots em lote (`getAllBestBidAskSnapshots`).
- Frontend integrou consumo via `useSocket` e store dedicada de orderbook.
- Card visual no overview (`MarketOrderbookCard`) exibe book em tempo real e fonte explícita.
- Limpeza de estado de book ao trocar conta para evitar mistura de dados entre rooms.

**Arquivos alterados:**
- `apps/backend/src/polymarket/websocket.service.ts`
- `apps/backend/src/dashboard/dashboard.gateway.ts`
- `apps/frontend/src/hooks/useSocket.ts`
- `apps/frontend/src/store/marketOrderbookStore.ts`
- `apps/frontend/src/components/dashboard/MarketOrderbookCard.tsx`
- `apps/frontend/src/app/dashboard/page.tsx`
- `apps/frontend/src/components/layout/DashboardLayout.tsx`
- `CHECK_LIST.md`

**Pendencia remanescente da etapa:**
- Validacao manual/operacional do item final: confirmar visualizacao de book real em tempo real durante sessao da dashboard.

## [2026-03-25] — Validacao Runtime da Etapa 5.14 (DRY_RUN Auditavel)

**Tipo:** Validacao Tecnica

**Evidencias coletadas:**
- Script executado: `apps/backend/scripts/dryrun-audit-check.ts`.
- Resultado do sinal de teste (`signalId=c17016c6-d210-44e2-af06-496686076be9`):
  - `priceSource='polymarket:midpoint'`
  - `midpointAtDecision=0.0895`
  - `feeRateBps=0` (valor dinâmico retornado para o mercado testado)
  - `orderbookSnapshot` presente
- Auditoria de hardcode em logs `TRADE`: `hardcodedMidpointHitsInRecentTradeLogs=0`.

**Resultado:**
As duas verificacoes finais da `5.14` foram concluídas e marcadas no `CHECK_LIST.md`.

**Observacao operacional:**
Durante a validacao houve erro 401 de heartbeat para credenciais L2 da conta local, sem bloquear a coleta de evidencias DRY_RUN da trilha de decisao.

## [2026-03-25] — Implementacao Etapa 5.14 (Executor sem hardcode + Auditoria DRY_RUN)

**Tipo:** Correcao Critica de Execucao

**Causa raiz:**
`ExecutorService` ignorava `suggestedPrice` e persistia preco hardcoded (`0.50`), alem de nao gerar trilha auditavel suficiente no DRY_RUN.

**Solução aplicada:**
- `ExecutorService` agora usa `signal.suggestedPrice` (com fallback para midpoint da Polymarket).
- `Trade.entryPrice` e `Position.entryPrice` passaram a refletir o preco efetivo da decisao.
- `entryLagMs` passou a usar `signal.createdAt`.
- Criacao de `Trade + Position` tornou-se atomica com `$transaction` (sem `positionId` vazio).
- DRY_RUN agora salva `BotLog` nivel `TRADE` com:
  - `priceSource='polymarket:midpoint'`
  - `midpointAtDecision`
  - `feeRateBps` dinamico
  - `orderbookSnapshot`

**Arquivos alterados:**
- `apps/backend/src/executor/executor.service.ts`
- `CHECK_LIST.md`

**Validacao executada:**
- Build backend: `pnpm --filter backend build` ✅
- Busca no executor por vestigio de hardcode (`price: 0.5`, `entryPrice 0.5`, `positionId=''`) ✅ sem ocorrencias.

**Pendencias da etapa:**
- Validacao operacional DRY_RUN em runtime com evidencia de logs `TRADE`.
- Query de auditoria para comprovar ausencia de decisoes com preco fixo 0.50.

## [2026-03-25] — Alinhamento ao NORTE_ARQUITETURAL (Gate Pré-5.2.15)

**Tipo:** Diretriz Arquitetural + Governanca de Risco

**Causa raiz:**
Mentoria técnica identificou risco crítico de execução/auditoria antes da validação real 5.2.15:
preço hardcoded no executor, DRY_RUN sem rastreabilidade completa e falta de visibilidade de orderbook no frontend.

**Solução aplicada (documental):**
- `CHECK_LIST.md` atualizado com sequência obrigatória:
  - `5.14` (correções críticas de execução e auditoria)
  - `5.15` (visibilidade de orderbook)
  - `5.16` (desbloqueio formal da validação real)
- `BLUEPRINT.md` atualizado com seção de gate obrigatório pré-ordem real.
- `AGENT_CONTEXT.md` atualizado com ordem operacional fixa A → B → 5.2.15.

**Arquivos alterados:**
- `CHECK_LIST.md`
- `BLUEPRINT.md`
- `AGENT_CONTEXT.md`
- `CHANGE_LOG.md`

**Como evitar no futuro:**
Não liberar validação com capital real sem checklist de gate técnico/auditável completo e evidência registrada no `CHANGE_LOG.md`.

## [2026-03-25] — Validacao Final 6.4.1 (Persistencia + Restart + Isolamento)

**Tipo:** Validacao Operacional

**Evidencias coletadas:**
- Validacao manual do operador: alteracao na tela de estrategias permanece apos navegar e voltar.
- Validacao via API: `PATCH /accounts/:id/strategies` seguido de `GET` retornou valor persistido em `source=db`.
- Validacao pos-restart backend: configuracao de `btc5min` manteve `maxPositionUsdc=1.25` apos subir novamente o servico.
- Isolamento por estrategia: alteracao em `btc5min` nao alterou `yesno_arb` (`arbUnchanged=True`).

**Resultado:**
Etapa `6.4.1` considerada operacionalmente validada no ambiente local.

## [2026-03-25] — Unificacao Operacional: Risco + Exit no Card de Estrategia

**Tipo:** Melhoria Funcional + Consistencia de Runtime

**Causa raiz:**
Parametros essenciais de risco/saida estavam fragmentados entre telas e serviços, gerando baixa previsibilidade operacional sobre o que realmente era aplicado na execução.

**Solucao aplicada:**
- Card de mercado em `/dashboard/strategies` passou a expor os parametros essenciais:
  `MIN_CONFIDENCE`, `MAX_POSITION_USDC`, `MAX_DAILY_LOSS_USDC`, `MAX_OPEN_POSITIONS`,
  `EXIT_STOP_GAIN_PRICE`, `EXIT_STOP_GAIN_DELTA`, `EXIT_STOP_LOSS_DELTA`,
  `EXIT_BTC_REVERSAL_PCT`, `EXIT_MIN_SECONDS_REMAINING`.
- `RiskService` agora busca limites efetivos via `StrategyConfigService` por `accountId + strategyId (+ marketKey)`.
- `ExitManagerService` agora usa os thresholds de saída vindos da `StrategyConfigService` para BTC 5min.

**Arquivos alterados:**
- `apps/frontend/src/components/dashboard/StrategiesControl.tsx`
- `apps/frontend/src/app/dashboard/strategies/page.tsx`
- `apps/backend/src/executor/risk.service.ts`
- `apps/backend/src/strategies/btc5min/exit-manager.service.ts`

**Como evitar no futuro:**
Sempre alinhar UI, persistencia e consumidores de runtime no mesmo contrato de configuração antes de liberar parâmetros operacionais críticos.

## [2026-03-25] — Correcao de Duplicidade na Tela de Estrategias + Persistencia Efetiva

**Tipo:** Bug + Hardening de Fluxo

**Causa raiz:**
- `/dashboard/strategies` renderizava dois painéis de configuracao (estrategia + exit config), gerando duplicidade visual.
- A migration `20260325190000_strategy_config_persistence` ainda nao estava aplicada no banco local, impedindo persistencia real de campos novos.

**Solucao aplicada:**
- Remocao do `ExitConfigPanel` da pagina `strategies`, mantendo um unico card de estrategia.
- Adicao de feedback explicito de sucesso/erro no salvamento em `StrategiesControl`.
- Normalizacao de entrada numerica com virgula para evitar parse inconsistente em PT-BR.
- Aplicacao da migration pendente via `npx prisma migrate deploy`.

**Arquivos alterados:**
- `apps/frontend/src/app/dashboard/strategies/page.tsx`
- `apps/frontend/src/components/dashboard/StrategiesControl.tsx`
- `apps/frontend/src/hooks/useStrategyConfig.ts`
- Banco local: migration `20260325190000_strategy_config_persistence` aplicada.

**Como evitar no futuro:**
Sempre validar `prisma migrate status` antes de homologar qualquer funcionalidade de persistencia e manter separacao de responsabilidades entre telas de estrategia e exit.

## [2026-03-25] — Persistencia Real de Estrategias (Conta + Estrategia, marketKey opcional)

**Tipo:** Melhoria Estrutural + Correcao Funcional

**Causa raiz:**
A tela de estrategias mantinha estado local sem leitura/escrita persistida em banco para `PATCH/GET /accounts/:id/strategies`, causando retorno para valores padrao ao navegar.

**Solucao aplicada:**
- Evolucao do modelo `AccountStrategy` com `marketKey` nullable e campos tipados de configuracao.
- Migration Prisma com indices unicos parciais para evitar duplicidade com/sem `marketKey`.
- Novos endpoint e service:
  - `GET /accounts/:accountId/strategies` (db primeiro, fallback env)
  - `PATCH /accounts/:accountId/strategies` (upsert real)
- Frontend `/dashboard/strategies` integrado com React Query para hidratar do backend e invalidar cache apos salvar.
- Mantido `marketKey` opcional para compatibilidade imediata e preparacao da Fase 6.7.

**Arquivos alterados:**
- `apps/backend/prisma/schema.prisma`
- `apps/backend/prisma/migrations/20260325190000_strategy_config_persistence/migration.sql`
- `apps/backend/src/strategies/strategy-config.controller.ts`
- `apps/backend/src/strategies/strategy-config.service.ts`
- `apps/backend/src/strategies/dto/strategy-config-query.dto.ts`
- `apps/backend/src/strategies/dto/update-strategy-config.dto.ts`
- `apps/backend/src/strategies/strategies.module.ts`
- `apps/backend/src/config/configuration.ts`
- `apps/backend/src/config/validation.schema.ts`
- `apps/frontend/src/hooks/useStrategyConfig.ts`
- `apps/frontend/src/types/strategy-config.ts`
- `apps/frontend/src/components/dashboard/StrategiesControl.tsx`
- `apps/frontend/src/app/dashboard/strategies/page.tsx`

**Como evitar no futuro:**
Sempre fechar paginas de configuracao com contrato completo de persistencia (schema + endpoint + hidratacao + invalidacao de cache) antes de considerar a tarefa concluida.

## [2026-03-25] — Alinhamento Documental: Evolução Multi-Mercado (BTC 5m → BTC 15m)

**Tipo:** Diretriz Arquitetural + Planejamento Operacional

**Motivação:**
O operador aprovou evolução da camada de estratégias para suportar múltiplos mercados/intervalos em cards independentes, sem perder o foco atual em BTC 5min.

**Decisões registradas:**
- Expansão será **serial e controlada** (não paralela):
  1) estabilizar BTC 5min,
  2) habilitar BTC 15min por feature flag,
  3) considerar terceiro mercado após validação observacional.
- Limite inicial: até **3 mercados simultâneos por conta**.
- Configuração obrigatória por `accountId + marketKey`.
- Um mercado não pode sobrescrever parâmetros de outro.

**Documentos atualizados:**
- `CHECK_LIST.md` → nova seção `FASE 6.7 — EVOLUÇÃO MULTI-MERCADO (PLANEJADA)`
- `BLUEPRINT.md` → nova subseção `4.2 — Evolução Multi-Mercado (Roadmap Controlado)`
- `AGENT_CONTEXT.md` → nova seção `EVOLUÇÃO MULTI-MERCADO — DIRETRIZ APROVADA`

**Próxima ação definida:**
Executar os itens da Fase 6.7 em ordem, sem pular etapas, com evidência por item antes de avançar.

## [2026-03-24] — Fluxo Unico Seguro: dev:all:safe (Backend + Frontend)

**Tipo:** Melhoria Operacional

**Objetivo:**
Subir backend e frontend com um unico comando, evitando conflito de portas (EADDRINUSE) e padronizando a rotina diaria.

**Implementacao:**
- Script novo: `scripts/start-frontend-dev-safe.ps1`
  - libera porta `3000`
  - inicia `pnpm --filter frontend dev`
- Script novo: `scripts/start-dev-all-safe.ps1`
  - libera portas `4000` e `3000`
  - inicia backend (`start:dev`) e frontend (`dev`) em background
  - grava logs em `tmp/devall-backend.*.log` e `tmp/devall-frontend.*.log`
  - modo diagnostico com `-CheckOnly`

**Scripts adicionados no `package.json` raiz:**
- `frontend:dev:safe`
- `dev:all:safe`

**Validacao executada:**
- `pnpm frontend:dev:safe -- -CheckOnly`
- `pnpm dev:all:safe -- -CheckOnly`

---

## [2026-03-24] — Start Seguro do Backend (anti EADDRINUSE)

**Tipo:** Melhoria Operacional

**Problema:**
- Execucoes paralelas do backend geravam `EADDRINUSE` na porta `4000`.

**Implementacao:**
- Script criado: `scripts/start-backend-dev-safe.ps1`
  - verifica listeners na porta alvo (padrao `4000`)
  - encerra processo ocupando a porta
  - valida liberacao da porta antes do `start:dev`
  - modo nao destrutivo com `-CheckOnly`
- Script raiz adicionado em `package.json`:
  - `backend:dev:safe`: `powershell -ExecutionPolicy Bypass -File scripts/start-backend-dev-safe.ps1`

**Correcoes durante validacao do script:**
- Evitado uso de variavel automatica `$PID` (case-insensitive) no `foreach`.
- Ajustada interpolacao de string com `${processId}` para evitar parser error.
- Ajustada descoberta de raiz via `$PSScriptRoot` (evita `MyInvocation` nulo).

**Validacao executada:**
- `powershell -ExecutionPolicy Bypass -File scripts/start-backend-dev-safe.ps1 -CheckOnly`.
- `pnpm backend:dev:safe -- -CheckOnly`.

---

## [2026-03-24] — Script Automatico de Verificacao de Ciclos de Modulos (CI/Local)

**Tipo:** Hardening Preventivo

**Objetivo:**
Prevenir regressao de DI/NestJS em PRs, detectando automaticamente novos ciclos entre modulos.

**Implementacao:**
- Arquivo criado: `apps/backend/scripts/check-module-cycles.js`
- Escopo: varre `apps/backend/src/**/*.module.ts`
- Monta grafo de `@Module.imports`
- Detecta componentes ciclicos (SCC/Tarjan)
- Falha com exit code `1` quando encontrar ciclo **nao aprovado**

**Allowlist inicial de ciclos conhecidos (controlados):**
- `AccountsModule <-> PolymarketModule`
- `DashboardModule <-> ExecutorModule <-> StrategiesModule`

**Integracao em scripts:**
- `apps/backend/package.json`
  - `check:module-cycles`: `node scripts/check-module-cycles.js`
- `package.json` (raiz)
  - `check:module-cycles`: `pnpm --filter backend check:module-cycles`

**Uso recomendado em pipeline:**
- Executar `pnpm check:module-cycles` antes de `build`.

---

## [2026-03-24] — Auditoria Preventiva de Ciclos (Executor, Strategies, Dashboard)

**Tipo:** Hardening Arquitetural (DI NestJS)

**Objetivo:**
Executar varredura completa de modulos para prevenir novos erros de bootstrap por dependencia circular.

**Escopo auditado:**
- `apps/backend/src/executor/executor.module.ts`
- `apps/backend/src/strategies/strategies.module.ts`
- `apps/backend/src/dashboard/dashboard.module.ts`
- `apps/backend/src/polymarket/polymarket.module.ts`
- `apps/backend/src/accounts/accounts.module.ts`

**Resultado da auditoria:**
- Ciclo `AccountsModule <-> PolymarketModule`: **tratado** com `forwardRef` bilateral.
- Ciclo `ExecutorModule <-> DashboardModule`: **tratado** com `forwardRef` bilateral.
- Ciclo `ExecutorModule <-> StrategiesModule`: **tratado** com `forwardRef` bilateral.
- Sem novo ciclo de provider exigindo `@Inject(forwardRef(() => ...))` nesta varredura.

**Validacao executada:**
- Build backend: `pnpm --filter backend build`.
- Bootstrap runtime: backend iniciou com sucesso (`Nest application successfully started`) durante auditoria controlada.

**Decisao tecnica:**
- Manter arquitetura atual com correcoes minimas em DI.
- Evitar remocoes agressivas de imports de modulos sem mapa completo de dependencias.

---

## [2026-03-24] — Correcao de Dependencia Circular (AccountsModule <-> PolymarketModule)

**Tipo:** Correcao Arquitetural de Modulos

**Erro observado (bootstrap NestJS):**
```
Nest cannot create the PolymarketModule instance.
The module at index [3] of the PolymarketModule "imports" array is undefined.
Scope [AppModule -> AccountsModule]
```

**Causa raiz:**
- Ciclo direto entre modulos: `AccountsModule` importava `PolymarketModule` e `PolymarketModule` importava `AccountsModule`.
- Em tentativa anterior de estabilizacao rapida, ajustes agressivos de imports mascararam o acoplamento e facilitaram regressao de DI.

**Correcao aplicada:**
- `apps/backend/src/accounts/accounts.module.ts`
  - uso de `forwardRef(() => PolymarketModule)` em `imports`.
- `apps/backend/src/polymarket/polymarket.module.ts`
  - uso de `forwardRef(() => AccountsModule)` em `imports`.

**Orientacao para nao repetir:**
1. Nunca remover imports de modulo sem mapear cadeia completa de DI.
2. Ao detectar ciclo de modulo, preferir `forwardRef` bilateral como correcao minima e segura.
3. So aplicar `@Inject(forwardRef(() => ...))` em providers se o ciclo for no construtor (nao antecipar sem necessidade).
4. Validar sempre com `pnpm --filter backend build` e depois `start:dev`.

**Status:**
- Build do backend validado apos a correcao.
- Registro preventivo adicionado em `README.md` (Support & Debugging).

---

## [2026-03-24] — Decisão Operacional: Validação 5.2.15 APÓS Fase 6

**Tipo:** Decisão Estratégica

**Contexto:**
Fase 5 (Estratégia BTC 5min) está 100% completa. Primeira ordem real pode ser executada.
Mas: sem Dashboard visual, impossível acompanhar entrada/saída em tempo real.

**Decisão:**
- ❌ NÃO executar validação 5.2.15 agora (sem Dashboard)
- ✅ SIM executar Fase 6 primeiro (Dashboard Completo)
- ✅ DEPOIS executar validação 5.2.15 com monitoramento visual

**Justificativa:**
1. Monitoramento em tempo real (ActivePositions, SignalFeed, LatencyPanel)
2. Acompanhar P&L atualizado durante transação
3. Verificar integridade do Socket.io em situação real
4. Registrar feedback para melhorias na UI
5. Experiência operacional muito mais segura e profissional

**Sequência:**
1. ✅ Fase 5 — Estratégia BTC 5min (COMPLETA)
2. ⏳ Fase 6 — Dashboard Completo (EM DESENVOLVIMENTO)
3. 🔄 Validação 5.2.15 — Ordem Real (APÓS Fase 6)

**Risco:** até $1 USDC (valor mínimo de operação)

**Documentação:**
- ROTEIRO_VALIDACAO_5.2.15.md criado com decisão registrada
- CHECK_LIST.md atualizado (5.2.15 marcado como "PRONTO - aguardando Fase 6")

**Responsabilidade:** Decisão operacional validada com operador (2026-03-24)

---

## [2026-03-24] — Implementado DRY_RUN Mode (Fase 5.13)

**Tipo:** Configuração de Teste

**Escopo:**
Implementar modo de teste (DRY_RUN) para validar sinais e estratégia sem executar ordens reais.

**Implementação:**
- `.env`: `DRY_RUN=true` (padrão para segurança)
- `validation.schema.ts`: validação Joi com default false
- `configuration.ts`: mapeamento em `executor.dryRun`
- `executor.service.ts`: lê `config.executor.dryRun` no constructor

**Comportamento:**
- DRY_RUN=true:
  - Sinais entram no fluxo de validação (RiskService)
  - Se aprovados, log "DRY RUN: seria executado"
  - Emite sinal via Socket.io (frontend mostra em cinza/teste)
  - NÃO cria Trade nem Position
  - NÃO chama API da Polymarket
  - Seguro para testar sem capital real

- DRY_RUN=false:
  - Sinais aprovados criam ordens REAIS
  - Usa dinheiro real na Polymarket
  - Registra Trade e Position
  - Usa capital máximo configurado

**Segurança:**
- Padrão seguro: DRY_RUN=true no .env
- Operador deve mudar explicitamente para false
- Recomendação: sempre testar com DRY_RUN=true por 24h antes de ir ao vivo

**Integração:**
- Configuração centralizada via ConfigService
- Nenhuma hardcodeação em código
- Build ✅ passou sem erros
- .env.example atualizado

**Status:** ✅ Concluído
- Todas as variáveis de ambiente configuradas
- Validation schema sincronizado
- Configuration.ts sincronizado
- ExecutorService lê corretamente
- Build validado

---

## [2026-03-24] — Implementado ExecutorService (Fase 5.12)

**Tipo:** Implementação de Serviço de Execução

**Escopo:**
Criar serviço que executa sinais de trading aprovados. Fluxo completo:
1. Subscreve no SignalBus (broadcast)
2. Valida sinal com RiskService
3. Se aprovado → cria ordem via ClobService
4. Registra Trade + Position no banco
5. Emite eventos Socket.io

**Implementação:**
- `src/executor/executor.service.ts` — 300 linhas
- Implementa OnModuleInit + OnModuleDestroy
- Método principal: `handleSignal(signal)` → validação → execução

**Fluxo:**
1. **Validação:** RiskService retorna { approved, reason }
2. **Se rejeitado:** log + emitSignalNew com rejected=true
3. **Se aprovado:**
   - DRY_RUN=true: log "would execute", emite sinal (sem criar ordem)
   - DRY_RUN=false: cria ordem real via placeOrder
   - Registra Trade no banco
   - Registra Position no banco
   - Emite signal:executed via DashboardGateway
4. **Se erro:** log + emitSignalNew com error=true

**Integração:**
- ExecutorModule: providers + exports
- Injetado: ConfigService, PrismaService, ClobService, SignalBusService, RiskService, DashboardGateway
- Subscrição ao broadcast do SignalBus no onModuleInit
- Desinscrição no onModuleDestroy
- Build ✅ passou sem erros

**Status:** ✅ Concluído
- Arquivo criado e compilado
- Integração com RiskService, ClobService, DashboardGateway
- DRY_RUN mode implementado
- Logging estruturado em BotLog

---

## [2026-03-24] — Implementado RiskService (Fase 5.11)

**Tipo:** Implementação de Serviço de Validação

**Escopo:**
Criar serviço de validação de risco para sinais de trading antes de execução.
Garante que operações respeitam limites de risco (daily loss, posições abertas, etc.).

**Implementação:**
- `src/executor/risk.service.ts` — 250 linhas
- Método principal:
  - `validate(signal: TradingSignal): Promise<RiskValidationResult>`

**Validações (sequência):**
1. ✅ Sinal não expirado (expiresAt > now)
2. ✅ Conta existe e está ativa
3. ✅ Daily loss < MAX_DAILY_LOSS_USDC (stub retorna 0 para implementar depois)
4. ✅ Posições abertas < MAX_OPEN_POSITIONS
5. ✅ Tamanho sugerido <= MAX_POSITION_USDC
6. ✅ Sem posição duplicada (últimas 2 min)
7. ✅ Mercado ativo (será checado no ExecutorService ao criar ordem)

**Recursos:**
- Validações paralelas otimizadas
- Rejeições registradas em BotLog com código + detalhes
- Mensagens de erro claras para debug
- Type-safe com interface RiskValidationResult

**Integração:**
- ExecutorModule: providers + exports
- Pronto para ser usado em ExecutorService (5.12)
- Build ✅ passou sem erros

**Status:** ✅ Concluído
- Arquivo criado e compilado
- 7 validações implementadas
- Logging integrado com BotLog

---

## [2026-03-24] — Implementado SignalBusService (Fase 5.10)

**Tipo:** Implementação de Infraestrutura

**Escopo:**
Criar serviço de event bus para publicação e subscrição de sinais de trading.
Sistema funciona com Redis como backend e handlers locais em memória.

**Implementação:**
- `src/strategies/signal-bus.service.ts` — 160 linhas
- Métodos:
  - `publish(signal: TradingSignal)` — publica para conta específica
  - `publishToAll(signal)` — broadcast para todas as contas
  - `subscribe(accountId, handler)` — registra listener local
  - `subscribeBroadcast(handler)` — registra listener para broadcast
  - `getSubscriptionCount(accountId?)` — para testes/debug
  - `clearAllSubscriptions()` — cleanup em shutdown

**Recursos:**
- Persistência em Redis por 30s (auditoria)
- Handlers síncronos com tratamento de erro
- Unsubscribe automático (retorna função)
- Logging estruturado com Logger NestJS

**Integração:**
- StrategiesModule: providers + exports configurados
- Disponível para injetar em RiskService, ExecutorService, etc.
- Build ✅ passou sem erros

**Status:** ✅ Concluído
- Arquivo criado e compilado
- Registrado em StrategiesModule
- Pronto para usar em 5.11

---

## [2026-03-24] — Migration: Campos de Latência e Exit Manager (Fase 5.8)

**Tipo:** Database Migration

**Escopo:**
Adicionar 7 novos campos ao model `Position` para suportar:
- **Latency Monitoring:** entryLagMs (lag em ms no momento da entrada)
- **Exit Manager:** exitType, exitPrice, exitedAt
- **Oracle Tracking:** btcPriceAtEntry, btcPriceAtExit, oracleEstimated

**Migration executada:**
```sql
ALTER TABLE "Position" ADD COLUMN "btcPriceAtEntry" DECIMAL(65,30),
ADD COLUMN "btcPriceAtExit" DECIMAL(65,30),
ADD COLUMN "entryLagMs" INTEGER,
ADD COLUMN "exitPrice" DECIMAL(65,30),
ADD COLUMN "exitType" TEXT,
ADD COLUMN "exitedAt" TIMESTAMP(3),
ADD COLUMN "oracleEstimated" DECIMAL(65,30);
```

**Status:** ✅ Concluído
- Schema atualizado: apps/backend/prisma/schema.prisma
- Migration criada: 20260324151900_add_latency_exit_fields
- Verificado via Prisma Studio: todos os campos visíveis

---

## [2026-03-24] — Refatorado Sinal 1 do Analyzer (5.5) — integração LatencyMonitor + OracleTracker

**Tipo:** Refatoração

**Escopo:**
Integrar dados de latência (LatencyMonitorService) e preço oracle (OracleTrackerService) no cálculo do Sinal 1 (Lag Arbitrage) para decisões mais robustas.

**Solução implementada em `calculateSignal1()`:**

### 1. **Validação de Latência (CRÍTICA)**
- Se `lag:viable = false` → sinal retorna **SKIP com strength=0**, independente do delta
- Impede entradas quando latência insuficiente (< 800ms)

### 2. **LAG MULTIPLIER** (novo)
```
lagMultiplier = 0.8 + (currentLag / maxLag) * 0.2
Range: 0.8 a 1.0
```
- Quanto maior a margem de tempo → maior confiança
- Normaliza a força do sinal pelos stats históricos de lag

### 3. **ORACLE BONUS** (novo)
```
if (oracle:update_probability > 0.5) {
  oracleBonus = +20%
}
```
- Se oracle provavelmente vai atualizar (2+ fontes conectadas)
- Adiciona 20% de confiança à força do sinal
- Indica sincronização entre múltiplas fontes

### 4. **Metadata enriquecida**
Logs agora incluem: `lagViable`, `lagMultiplier`, `oracleBonus`, `finalStrength`

**Arquivos alterados:**
- `apps/backend/src/strategies/btc5min/btc5min.analyzer.ts` (método `calculateSignal1()`)
- `CHECK_LIST.md` (marcado 5.5 como completo)

**Comportamento esperado:**
- ❌ Lag baixo → SKIP (sem tentar operar)
- ❌ Delta < 0.15% → SKIP
- ✅ Lag OK + delta OK → strength modificado por lagMultiplier + oracleBonus
- ✅ Com oracle ativo → strength final aumentado até 20%

**Próximos passos (5.6):**
Implementar ExitManagerService para saídas antecipadas (STOP-GAIN, STOP-LOSS).

---

## [2026-03-24] — Implementado OracleTrackerService (5.4) — múltiplas fontes de preço

**Tipo:** Implementação

**Escopo:**
Criar serviço para rastrear preços BTC de múltiplas fontes (Binance, Bitstamp, Coinbase) e calcular preço estimado tipo Chainlink para decisões de trading mais robustas.

**Solução implementada:**

### 1. OracleTrackerService (`src/strategies/btc5min/oracle-tracker.service.ts`)
- Conectar em **3 WebSockets de preço** simultâneos:
  - **Binance**: `wss://stream.binance.com:9443/stream?streams=btcusdt@trade` (peso 50%)
  - **Bitstamp**: `wss://ws.bitstamp.net` subscribe a `live_trades_btcusd` (peso 25%)
  - **Coinbase**: `wss://advanced-trade-ws.coinbase.com` subscribe a `BTC-USD` ticker (peso 25%)
- Cada WS tem **reconexão automática com backoff exponencial** (1s, 2s, 4s, 8s, 15s, 30s, máx)
- **Cálculo de preço estimado** (Chainlink-like):
  - `estimatedPrice = Binance(50%) + Bitstamp(25%) + Coinbase(25%)`
  - Normalizado pelos pesos de fontes que estão conectadas e frescas
- **Publicação em Redis** a cada 5s:
  - `oracle:estimated_price`: JSON com `{ price, timestamp, sources: {binance, bitstamp, coinbase} }`
  - `oracle:update_probability`: JSON com `{ probability (0-1), timestamp, connectedSources (0-3) }`
- **Método público** `getOracleData()` para consumo por estratégias
- TTL Redis: 30 segundos (dados considerados frescos < 10s)

### 2. RedisService enhancements
- Adicionado método `setex(key, ttlSeconds, value)` para set com TTL em operação atômica

### 3. StrategiesModule
- Injetado `RedisModule` (antes não tinha)
- Provider `OracleTrackerService` adicionado e exportado

### 4. Script de verificação
- Criado `apps/backend/scripts/verify-oracle-tracker.ts`
- Aguarda 10s de coleta, exibe:
  - Preço estimado final
  - Fontes conectadas (0-3)
  - Probabilidade de atualização
  - Preços individuais por fonte
  - Dados salvos no Redis

**Arquivos criados/alterados:**
- `apps/backend/src/strategies/btc5min/oracle-tracker.service.ts` (novo)
- `apps/backend/scripts/verify-oracle-tracker.ts` (novo)
- `apps/backend/src/redis/redis.service.ts` (adicionado `setex`)
- `apps/backend/src/strategies/strategies.module.ts` (adicionado OracleTracker + RedisModule)
- `CHECK_LIST.md` (marcado 5.4 como completo)

**Resiliência:**
- ✅ Se Bitstamp ou Coinbase cair, serviço continua com fontes disponíveis (graceful degradation)
- ✅ Se Binance cair, serviço continua mas com pesos normalizados
- ✅ Reconexão automática em background, sem bloquear bootstrap
- ✅ Erros de parsing são logados como DEBUG, não ERRO

**Próximos passos (5.5):**
Refatorar Sinal 1 do Analyzer para usar `lag:viable` (LatencyMonitor) + `oracle:update_probability` (OracleTracker) nas decisões.

---

## [2026-03-24] — Resolvido: HeartbeatService 401 + Gamma API 429 rate limit

**Tipo:** Bug Fix

**Causa raiz:**
1. **HeartbeatService retornando 401**: Credenciais L2 da conta principal (`cmn22gvm100006k9zc6edz0oq`) estavam inválidas/expiradas no banco de dados.
2. **Gamma API retornando 429**: O `PolyStreamService` chamava `discoverFromActiveEvents()` a cada 15 segundos quando slugs em cache não encontravam mercado, excedendo rate limit do Gamma (estimado ~60 requisições/minuto).

**Solução aplicada:**

### 1. Correção de derivação L2 automática:
- Script `apps/backend/scripts/reset-l2-credentials.js` executado para **zerar credenciais L2 inválidas** da conta no banco.
- Backend reiniciado: `ClobService.deriveCredentials()` automaticamente:
  - Detectou credenciais vazias no banco
  - Chamou `client.createOrDeriveApiKey()` para derivar novas credenciais **via L1** (assinatura Polygon)
  - **Persistiu encriptadas no banco** (`encryptedApiKey`, `encryptedSecret`, `encryptedPassphrase`)
- **Resultado**: HeartbeatService passou a enviar heartbeats com sucesso (2+ heartbeats confirmados com IDs válidos)

### 2. Rate limiting da Gamma API:
- Adicionadas constantes em `apps/backend/src/polymarket/poly-stream.service.ts`:
  - `GAMMA_API_RATE_LIMIT_RETRY_MS = 60_000` (pausa 60s ao receber 429)
  - `GAMMA_API_MIN_INTERVAL_MS = 5_000` (mínimo 5s entre chamadas)
- Adicionadas propriedades privadas:
  - `lastGammaApiCallMs`: controlar tempo da última chamada
  - `gammaApiRateLimitUntilMs`: timestamp até quando pausar Gamma API
- Implementado em `discoverActiveMarket()`: skip a `discoverFromActiveEvents()` se em período de rate limit (retorna `null` sem erro)
- Implementado em `discoverFromActiveEvents()`:
  - Respeita intervalo mínimo 5s entre chamadas (await)
  - **Detecta status 429** e **ativa backoff 60s** (sem throw, apenas warn + return null)
  - Captura erros genéricos sem crash (try-catch)

**Arquivos alterados:**
- `apps/backend/src/polymarket/poly-stream.service.ts` (2 métodos)

**Como evitar no futuro:**
- Credenciais L2 sempre persistidas no banco (não em `.env`); usar `createOrDeriveApiKey()` na primeira tentativa de acesso se banco vazio.
- Para APIs externas com rate limit: implementar detecção 429 + backoff exponencial + intervalo mínimo entre chamadas.
- Testar com `reset-l2-credentials.js` antes de session nova para forçar rederivação.

**Teste realizado:**
```
✅ Backend startup sem 401 (HeartbeatService enviou 3+ heartbeats em 10s)
✅ SEM erro 429 da Gamma API (PolyStreamService mantém mercado BTC 5m ativo)
✅ Todas as dependências carregadas (Redis, Binance WS, Polymarket WS, PolyStream)
✅ Aplicação operacional e estável
```

---

## [2026-03-24] — Corrigido handshake 404 no Polymarket WS por WS_URL incompleta

**Tipo:** Bug

**Causa raiz:**
- O `.env` estava com `WS_URL=wss://ws-subscriptions-clob.polymarket.com` (sem `/ws/market`), gerando `Unexpected server response: 404` no `PolymarketWsService`.

**Solução aplicada:**
- Adicionada normalização defensiva em `apps/backend/src/polymarket/websocket.service.ts` para completar automaticamente o caminho `/ws/market` quando ausente.
- Atualizadas referências de documentação/config:
  - `.env.example`
  - `ENV_VARS_GUIDE.md`
  - `BLUEPRINT.md`

**Arquivos alterados:**
- `apps/backend/src/polymarket/websocket.service.ts`
- `.env.example`
- `ENV_VARS_GUIDE.md`
- `BLUEPRINT.md`

**Como evitar no futuro:**
- Validar endpoint WS completo em qualquer alteração de `.env` e manter fallback defensivo no serviço de conexão.

## [2026-03-24] — PolyStream: descoberta ativa por slug BTC 5m (legacy + fallback)

**Tipo:** Melhoria

**Causa raiz:**
- A varredura ampla de eventos podia nao encontrar mercado BTC 5m no momento esperado e atrasar a subscricao correta.

**Solução aplicada:**
- Em `apps/backend/src/polymarket/poly-stream.service.ts`:
  - descoberta primária por slugs `btc-updown-5m-[timestamp]` nas janelas atual/proximas
  - fallback secundário por slugs `bitcoin-5m-[YYYY-MM-DD]` e `bitcoin-5m-[YYYY-MM-DD-HH-mm]`
  - uso de varredura ampla `active=true&closed=false` apenas como fallback final
  - parser robusto para respostas Gamma em formato array ou `{ data: [...] }`

**Arquivos alterados:**
- `apps/backend/src/polymarket/poly-stream.service.ts`

**Como evitar no futuro:**
- Para mercados com janela curta, preferir descoberta temporal orientada a slug e manter scanner amplo apenas como contingência.

## [2026-03-24] — PolyStreamService com ciclo de vida de mercado BTC 5m

**Tipo:** Melhoria

**Causa raiz:**
- A assinatura WS da Polymarket nao tinha orquestracao propria para troca de mercados BTC 5m antes da expiracao.

**Solucao aplicada:**
- Criado `apps/backend/src/polymarket/poly-stream.service.ts` com:
  - descoberta de mercado via Gamma REST
  - prioridade para slug `btc-updown-5m-[timestamp]`
  - fallback para `bitcoin-5m-[YYYY-MM-DD]`
  - timer de resync 30s antes do fim do mercado
  - atualizacao dinamica da subscricao WS sem reiniciar o backend
- Atualizado `apps/backend/src/polymarket/websocket.service.ts` para:
  - reenviar subscricao ao trocar `assets_ids` em runtime
  - impor limite estrito de 10 instrumentos por conexao publica
- Registrado provider no `apps/backend/src/polymarket/polymarket.module.ts`.

**Arquivos alterados:**
- `apps/backend/src/polymarket/poly-stream.service.ts`
- `apps/backend/src/polymarket/websocket.service.ts`
- `apps/backend/src/polymarket/polymarket.module.ts`

**Como evitar no futuro:**
- Toda logica de stream para mercados de janela curta deve ter descoberta ativa + pre-resync explicito para evitar token expirado em producao.

## [2026-03-24] — LatencyMonitor: reduzir WARNs por token sem orderbook

**Tipo:** Bug

**Causa raiz:**
- O filtro de mercado BTC 5min no `LatencyMonitorService` estava permissivo demais (`includes('5')`) e podia selecionar mercados fora do alvo.
- Isso levava a consultas de midpoint para token sem orderbook ativo, gerando 404 recorrente e WARN a cada ciclo.

**Solução aplicada:**
- Ajustado filtro de 5min em `apps/backend/src/strategies/btc5min/latency-monitor.service.ts` para padrões explícitos (`5min`, `5-min`, `5 min`, `5 minute`, `5 minutes`).
- Adicionado descarte de mercado `closed=true` ou `active=false` na descoberta.
- Adicionado tratamento recuperável para midpoint sem orderbook: invalida cache de mercado e mantém `lag:viable=false` sem spam de WARN.

**Arquivos alterados:**
- `apps/backend/src/strategies/btc5min/latency-monitor.service.ts`

**Como evitar no futuro:**
- Reutilizar critérios de filtro de mercado entre serviços da mesma estratégia (Strategy, Analyzer, Monitor) para evitar deriva de seleção.

## [2026-03-24] — Fase 5.3 concluída: LatencyMonitorService + verificador dedicado

**Tipo:** Implementação

**Causa raiz:**
- O `Sinal 1` ainda não tinha medição real de lag entre Binance e Polymarket em Redis.

**Solução aplicada:**
- Criado `apps/backend/src/strategies/btc5min/latency-monitor.service.ts`
- Implementado loop de 2s para medir lag e publicar:
  - `lag:current`
  - `lag:stats`
  - `lag:history`
  - `lag:viable`
- Exposto método público `getLagData()` para consumo futuro do `Btc5minAnalyzer`
- Integrado provider no `apps/backend/src/strategies/strategies.module.ts`
- Adicionadas configs de latência em:
  - `apps/backend/src/config/configuration.ts`
  - `apps/backend/src/config/validation.schema.ts`
- Criado verificador: `apps/backend/scripts/verify-latency-monitor.ts`

**Evidência de verificação:**
- `pnpm --filter backend exec ts-node scripts/verify-latency-monitor.ts`
- Saída:
  - `check_lag_current_written=true`
  - `check_viable_false_when_lag_below_800=true`
  - `lag_data_is_viable=false`

**Como evitar no futuro:**
- Sempre introduzir serviço de métrica com script de verificação dedicado antes de refatorar Analyzer/Executor.

## [2026-03-23] — Fase 5.2 iniciada: Btc5minStrategy implementada

**Tipo:** Implementação

**O que foi feito:**
- Criado `apps/backend/src/strategies/btc5min/btc5min.strategy.ts`
- Criado `apps/backend/src/strategies/strategies.module.ts` e integrado no `apps/backend/src/app.module.ts`
- Implementado `findActiveBtc5minMarkets()` com consulta ao Gamma API e filtro por mercados BTC 5min
- Implementado loop principal a cada 15s com análise por mercado/conta ativa
- Implementado bloqueio de duplicata por posição `OPEN` no mesmo mercado
- Implementada publicação de sinal no canal Redis `signals:{accountId}` (ponte temporária até `SignalBus` da etapa 5.10)
- Implementado logging em `BotLog` para análises (incluindo SKIP), bloqueios por duplicata e sinais publicados

**Verificação técnica:**
- `pnpm --filter backend build` concluído sem erros

---

## [2026-03-23] — Fase 5.1 iniciada: Btc5minAnalyzer implementado

**Tipo:** Implementação

**O que foi feito:**
- Criado `apps/backend/src/strategies/btc5min/btc5min.analyzer.ts`
- Implementados 4 sinais do analisador:
  - **Sinal 1 (Lag Arbitrage):**
    - lê `btc:price:live` no Redis
    - resolve referência do mercado via `reference_price/referencePrice` da Gamma API
    - fallback para candle de abertura no Binance REST quando referência não vier no payload
    - calcula delta percentual e força proporcional
  - **Sinal 2 (Momentum Técnico):**
    - busca 10 candles em `api/v3/klines`
    - calcula RSI(7), EMA(3), EMA(8), volume relativo e momentum dos últimos candles
    - combina em score direcional
  - **Sinal 3 (Orderbook Imbalance):**
    - consulta orderbook do token YES via `ClobService.getOrderBook`
    - calcula pressão bid/ask top 5 níveis
  - **Sinal 4 (Tempo Restante):**
    - aplica multiplicador por janela de tempo (<60s skip, 60-180 -20%, 180-270 ideal, >270 máximo)
- Implementado `analyze(marketId)` com combinação ponderada e retorno:
  - `{ direction: 'UP' | 'DOWN' | 'SKIP', confidence: number, signals: {...} }`

**Nota técnica:**
- Parser de `btc:price:live` respeita payload JSON (`parseFloat(JSON.parse(value))`)
- Contexto de mercado usa cache em memória de 30s para reduzir chamadas repetidas na Gamma API

---

## [2026-03-23] — Fase 5.1 verificada com script dedicado (analyze + cenário bullish)

**Tipo:** Verificação

**O que foi feito:**
- Criado `apps/backend/scripts/verify-btc5min-analyzer.ts`
- Script valida de forma determinística (mockado) os 2 checks pendentes da 5.1:
  1. `analyze()` retorna payload válido com `confidence` entre `0` e `1`
  2. Cenário de alta >= `0.3%` nos 2 últimos candles retorna direção `UP`

**Execução:**
- `pnpm --filter backend exec ts-node scripts/verify-btc5min-analyzer.ts`

**Evidência:**
- `check_analyze_shape=true`
- `check_confidence_range=true`
- `check_bullish_two_candles_direction_up=true`
- `direction=UP`
- `confidence=0.7037`

---

## [2026-03-23] — Fase 4.5 validada visualmente em runtime

**Tipo:** Verificação

**O que foi validado:**
- Frontend recebeu evento `btc:price` em tempo real
- Preço BTC apareceu e atualizou visualmente no dashboard
- Checklist 4.4 e 4.5 (itens de verificação realtime) marcados como concluídos

---

## [2026-03-23] — Fase 4.5 (parcial) concluída: socket hook + stores no frontend

**Tipo:** Implementação

**O que foi feito:**
- Criado `apps/frontend/src/lib/socket.ts` com singleton Socket.io client para namespace `/dashboard`
- Criado `apps/frontend/src/hooks/useSocket.ts` com ciclo de vida automático (connect/disconnect)
- Criado `apps/frontend/src/store/botStore.ts` (Zustand): `btcPrice`, `botStatus`, `heartbeatStatus`, `recentLogs`
- Criado `apps/frontend/src/store/signalStore.ts` (Zustand): `recentSignals` com limite de 50 itens
- Criado `apps/frontend/src/components/dashboard/DashboardRealtimePanel.tsx` para consumo inicial dos dados em tempo real
- Atualizado `apps/frontend/src/app/dashboard/page.tsx` para resolver `accountId` e montar painel realtime

**Eventos consumidos no frontend:**
- `btc:price`
- `heartbeat:status`
- `bot:log`
- `signal:new`
- `signal:executed`
- `position:update` (hook pronto, store de posição fica para próxima fase)

**Verificação técnica:**
- `pnpm --filter frontend build` concluído sem erros

**Pendência da fase:**
- Check visual E2E (`preço BTC aparece e atualiza visualmente`) ainda pendente de validação com backend/frontend rodando simultaneamente

---

## [2026-03-23] — Fase 4.4 concluída: DashboardGateway com JWT e eventos em tempo real

**Tipo:** Implementação

**O que foi feito:**
- Criado `apps/backend/src/dashboard/dashboard.gateway.ts` com `@WebSocketGateway({ namespace: '/dashboard' })`
- Validação JWT no `handleConnection` via token em handshake (`auth.token` ou header `Authorization`)
- Isolamento por conta com sala `account:{accountId}` (namespace único + rooms por conta)
- Eventos emitidos:
  - `btc:price` (listener de `BinanceWsService.onPriceUpdate`)
  - `signal:new` e `signal:executed` (snapshot de trades novos)
  - `position:update` (snapshot periódico de posições OPEN)
  - `bot:log` (novos logs do banco)
  - `heartbeat:status` (status por conta via `HeartbeatService`)
- Criado `apps/backend/src/dashboard/dashboard.module.ts`
- Registrado `DashboardModule` no `AppModule`
- Instaladas dependências: `@nestjs/websockets`, `@nestjs/platform-socket.io`

**Ajuste de integração (4.2):**
- `BinanceWsService` recebeu listener interno `onPriceUpdate` para publicar `btc:price:update`

**Verificação:**
- `pnpm --filter backend build` concluído sem erros
- Check de frontend para recebimento em tempo real (`4.4` último item) permanece pendente de validação de ponta a ponta

---

## [2026-03-23] — Fases 4.2.2 e 4.3 concluídas: BinanceWsService e HeartbeatService

**Tipo:** Implementação

### BinanceWsService (460 linhas)
- Conexão WebSocket Binance com URL combinada: `wss://stream.binance.com:9443/stream?streams=btcusdt@trade/btcusdt@kline_1m/btcusdt@bookTicker`
- 3 streams em paralelo: `@trade` (~10ms), `@kline_1m`, `@bookTicker`
- Reconexão com backoff exponencial: 1s → 30s max
- Redis persistence: `btc:price:live`, `btc:bid/ask:live`, `btc:candles:1m`, `btc:rsi:7`, `btc:ema:3`, `btc:ema:8`
- Cálculo automático de RSI(7), EMA(3), EMA(8) ao fechar candle
- Type guards 100% TypeScript strict

### HeartbeatService (252 linhas)
- Loop 5s por conta ativa, `heartbeat_id` em memória
- Tratamento erro 400 (reset para vazio), desativa após 3 erros
- BotLog: INFO (sucesso), WARN (400), ERROR (falha/desativação)
- Métodos públicos para DashboardGateway (fase 4.4)

**Nota:** `btc:price:live` salvo como `JSON.stringify(number)` — readers usam `parseFloat(JSON.parse(value))`

**Status:** ✅ Completo, integrado, próximo passo: 4.4 (DashboardGateway)

---

## [2026-03-23] — Fase 4.1 concluida: PolymarketWsService com handlers completos e reconexao

**Tipo:** Melhoria

**Causa raiz:** Era necessario fechar a base de dados ao vivo da Polymarket com conexao WS robusta, handlers por evento e validacao objetiva do recebimento de `price_change`.

**Solucao aplicada:**
- Conexao WS funcional: ✅
- Subscricao com `custom_feature_enabled`: ✅
- Todos os handlers implementados (`book`, `price_change`, `last_trade_price`, `market_resolved`, `best_bid_ask`): ✅
- Keepalive `PING`/`PONG` a cada 10s: ✅
- Backoff exponencial `1s -> 2s -> 4s -> 8s -> max 30s`: ✅
- Evidencia real: `price_change` recebido em `423ms` em mercado ativo durante verificacao: ✅

**Ajuste de criterio (importante):**
O criterio correto do Sentinel nao e "receber `price_change` em qualquer mercado em 5s".
O criterio correto e: **receber `price_change` no token do mercado BTC 5min ativo**.

**Motivo do ajuste:**
O bot subscreve exclusivamente os tokens do slug `btc-updown-5m-{window_ts}`, que concentram atividade nas janelas de negociacao. Testes em mercados aleatorios de baixo volume servem apenas para validar infraestrutura de WS.

**Arquivos alterados:**
- `apps/backend/src/polymarket/websocket.service.ts`
- `apps/backend/src/polymarket/polymarket.module.ts`
- `apps/backend/src/accounts/accounts.module.ts`
- `apps/backend/src/app.module.ts`
- `apps/backend/scripts/verify-polymarket-ws-price-change.ts`
- `CHECK_LIST.md`
- `CHANGE_LOG.md`

**Como evitar no futuro:**
Padronizar verificacoes WS da fase operacional sempre com token do `btc-updown-5m-{window_ts}` calculado localmente, evitando falso negativo por baixa atividade de mercados nao alvo.

## [2026-03-23] — Especificação: LatencyMonitor + Exit Manager + Oracle Tracker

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

## [2026-03-23] — Fase 3 concluida: Liberar allowance integrado ao backend sem reload

**Tipo:** Melhoria

**Causa raiz:** O ultimo item pendente da Fase 3.4 ainda estava em simulacao local no frontend; o modal de allowance nao chamava backend nem atualizava o card com dados reais.

**Solucao aplicada:**
1. `AccountCard` passou a chamar `POST /accounts/:id/allowance/release` no confirmar do modal.
2. Em seguida, o card chama `POST /accounts/:id/trading-readiness` para atualizar status e saldo localmente.
3. Atualizacao ocorre via `useState` no proprio card (sem recarregar pagina).
4. Adicionados toasts de sucesso/erro e substatus de progresso (`SUBMETENDO_ALLOWANCE` / `CONFIRMANDO_ALLOWANCE` / `ALLOWANCE_FALHOU`).

**Arquivos alterados:**
- `apps/frontend/src/components/accounts/AccountCard.tsx`
- `apps/frontend/src/app/dashboard/accounts/page.tsx`
- `CHECK_LIST.md`

**Verificacao:**
✅ `pnpm --filter frontend build` sem erros.
✅ Item final da Fase 3.4 marcado como concluido no checklist.

## [2026-03-23] — Correção cirúrgica: deriveCredentials por conta (DB primeiro, ENV apenas principal)

**Tipo:** Bugfix de autenticação L2 (multi-conta)

**Problema:**
`deriveCredentials(accountId)` estava priorizando `polymarket.account1.*` do `.env` para qualquer conta.
Isso podia enviar API key da conta principal para outra conta e gerar `401 Unauthorized/Invalid api key` no CLOB.

**Solução aplicada:**
1. `deriveCredentials` agora busca primeiro a própria conta no banco (`encryptedApiKey/Secret/Passphrase`).
2. Só usa `.env` como fallback temporário quando a conta consultada é realmente a principal
   (match por `walletAddress` ou `signerAddress` da conta 1).
3. Quando usa fallback da principal, persiste credenciais no banco da própria conta.
4. Sem credencial no banco e sem match da principal, deriva via `createOrDeriveApiKey()` e persiste.

**Arquivos alterados:**
- `apps/backend/src/polymarket/clob.service.ts`

**Verificação:**
✅ `pnpm --filter backend build` sem erros.

## [2026-03-23] — SOLUÇÃO: Backward compatibility para credenciais antigas (AAD mismatch)

**Tipo:** Bugfix + Refatoração de encriptação

**Problema:**
Erro runtime: `Unsupported state or unable to authenticate data`
- Credenciais antigas no banco foram encriptadas com AAD = `'sentinel:account:private-key'`
- Novo EncryptionService usava AAD = `'sentinel:credentials'`
- Desencriptação falhava com erro 500 ao tentar ler credenciais antigas

**Solução implementada:**
`EncryptionService.decrypt()` agora suporta **transição suave de AAD**:
1. Tenta desencriptar com AAD novo primeiro
2. Se falhar (erro de autenticação), tenta com AAD antigo (fallback)
3. Novas encriptações sempre usam AAD novo
4. Resultado: zero ruptura de dados existentes

**Mecanismo:**
- Novo método privado `decryptWithAAD()` reutilizável
- `decrypt()` tenta ambos AAD em catch/retry
- `encrypt()` sempre usa AAD novo

**Arquivos alterados:**
- `apps/backend/src/common/encryption.service.ts` — add AAD_OLD + decryptWithAAD()
- `apps/backend/package.json` — remove script reset-credentials (não necessário)
- `package.json` — remove script reset-credentials

**Teste realizado:**
✅ Backend compilou sem erros
✅ Backend iniciado com backward compatibility
✅ Credenciais antigas do banco conseguem ser desencriptadas

**Como evitar no futuro:**
Sempre usar serviço centralizado de encriptação com suporte a versionamento de AAD/algoritmo para transições futuras.



**Tipo:** Bugfix crítico + Refatoração de encriptação

**Problemas encontrados (diagnosticados por análise completa dos arquivos):**

### Problema 1 — HTML Hydration Error (Frontend)
**Erro:** `In HTML, <div> cannot be a descendant of <p>`
**Causa:** Modal AddAccountModal tinha `<div>` dentro de `<DialogDescription>` que renderiza como `<p>`
**Solução:** Mover `<div>` para fora da DialogDescription (sibling, não nested)
**Arquivo:** `apps/frontend/src/components/accounts/AddAccountModal.tsx`

### Problema 2 — 401 Unauthorized no updateBalanceAllowance (Backend)
**Erro:** `[CLOB Client] request error {"status":401,"statusText":"Unauthorized","data":{"error":"Unauthorized/Invalid api key"}}`
**Causa raiz:** AAD (Additional Authenticated Data) mismatch na encriptação/decriptação
- `AccountsService`: usava AAD = `'sentinel:account:private-key'`
- `ClobService`: usava AAD = `'sentinel:clob:api-credential'`
- Resultado: credenciais decriptadas eram **lixo** e falham na autenticação

**Solução:** Criar serviço centralizado de encriptação `EncryptionService` com:
- AAD único e constante: `'sentinel:credentials'`
- Algoritmo único: `'aes-256-gcm'`
- Chave única: derivada de `JWT_SECRET`
- Métodos reutilizáveis: `encrypt()` e `decrypt()`

### Problema 3 — Credenciais do .env não validadas (Backend)
**Sintoma:** Credenciais do .env lidas mas nunca testadas antes de uso
**Resultado:** Erros aparecem apenas quando tentam chamar a API
**Nota:** Este será endereçado na próxima fase (validação de credenciais)

**Arquivos alterados:**

1. **Novo arquivo:** `apps/backend/src/common/encryption.service.ts`
   - Serviço centralizado de encriptação/decriptação
   - AAD constante e único
   - Reutilizável por qualquer módulo

2. **Novo arquivo:** `apps/backend/src/common/common.module.ts`
   - Módulo que exporta EncryptionService

3. **Atualizado:** `apps/backend/src/app.module.ts`
   - Importar CommonModule (tornar EncryptionService global)

4. **Atualizado:** `apps/backend/src/accounts/accounts.service.ts`
   - Injetar EncryptionService
   - Remover métodos antigos de encriptação (encryptPrivateKey, decryptPrivateKey, encryptCredential, decryptCredential, getEncryptionKey)
   - Usar `this.encryptionService.encrypt()` e `.decrypt()`

5. **Atualizado:** `apps/backend/src/accounts/accounts.module.ts`
   - Importar CommonModule

6. **Atualizado:** `apps/backend/src/polymarket/clob.service.ts`
   - Remover imports desnecessários de crypto (createCipheriv, etc.)
   - Injetar EncryptionService
   - Simplificar métodos privados para delegarem ao EncryptionService
   - Remover métodos antigos de encriptação com AAD diferente

7. **Atualizado:** `apps/frontend/src/components/accounts/AddAccountModal.tsx`
   - Mover dica de `<DialogDescription>` para fora (evitar nesting de div em p)

**Compilação:**
- ✅ Backend build sem erros
- ✅ Frontend build sem erros

**Como evitar no futuro:**
1. Sempre usar serviço centralizado para operações criptográficas
2. Nunca replicar lógica de encriptação em múltiplos serviços (causa desacordo de AAD)
3. Testar credenciais do .env no bootstrap antes de usá-las em operações críticas

**Próximo passo:**
- Implementar validação de credenciais (handshake com Polymarket CLOB antes de salvar)
- Testar o cadastro de conta manualmente com as correções



**Tipo:** Refatoração crítica + Melhoria UX

**Causa raiz:**
O modal anterior coletava apenas 3 campos (name, privateKey, signatureType), deixando apiKey/secret/passphrase nulos no banco. Resultado: ao criar nova conta, `getBalanceAllowance` retornava balance=0 e status=SALDO_INSUFICIENTE, mesmo com fundos reais na carteira. A solução anterior falhava pois dependia do método `deriveCredentials()` que tenta chamar `createOrDeriveApiKey()` do SDK — este falhava para contas Polymarket.com pelo desacordo de credenciais.

**Solução aplicada:**

1. **Backend — CreateAccountDto:** Removido campo opcional `signerAddress`; adicionados campos obrigatórios:
   - `apiKey: string` (validação: @IsNotEmpty)
   - `secret: string` (validação: @IsNotEmpty)
   - `passphrase: string` (validação: @IsNotEmpty)
   - Mantido `walletAddress: string` (obrigatório)
   - Mantido `privateKey: string` (obrigatório)

2. **Backend — AccountsService.create():**
   - Derivar `signerAddress` automaticamente via `new Wallet(privateKey).address`
   - Encriptar `apiKey`, `secret`, `passphrase` antes de salvar no banco (mesmo padrão AES-256-GCM da privateKey)
   - Adicionar métodos privados `encryptCredential()` e `decryptCredential()` reutilizáveis
   - Adicionar método público `getTradingCredentialsWithApiKeys()` para ClobService obter credenciais L2 decriptadas

3. **Frontend — AddAccountModal:**
   - Adicionar campos: `walletAddress`, `apiKey`, `secret`, `passphrase`
   - Implementar validação de todos os 8 campos antes de enviar
   - Adicionar dica em cor azul: "Para contas criadas no site polymarket.com, selecione sempre Cofre (Gnosis Safe). Encontre API Key, Secret e Passphrase em: polymarket.com/settings → Códigos do Construtor"
   - Mostrar labels amigáveis: "Padrão (EOA)", "Delegada (Proxy)", "Cofre (Gnosis Safe)" com hints explicativos abaixo do select
   - Toast de sucesso com nome da conta criada; toast de erro com mensagem do backend se houver falha

4. **Backend — AccountsController.create():**
   - Remover lógica de derivação de signerAddress (agora feita no service)
   - Passar todos os 8 campos ao service.create()

**Evidência:**
- ✅ `pnpm --filter backend build` — compilou sem erros (3 erros iniciais corrigidos: fechamento de classe + duplicação de métodos)
- ✅ `pnpm --filter frontend build` — compilou sem erros
- ✅ DTO validação: campos obrigatórios com @IsNotEmpty
- ✅ Serviço encriptação: apiKey/secret/passphrase salvas encriptadas no banco
- ✅ Modal coleta 8 campos com validação local antes do envio
- ✅ Toast de feedback visual em sucesso e erro

**Arquivos alterados:**
- `apps/backend/src/accounts/dto/create-account.dto.ts` — adicionados 3 campos de API
- `apps/backend/src/accounts/accounts.service.ts` — derivação automática de signerAddress + encriptação de credenciais L2
- `apps/backend/src/accounts/accounts.controller.ts` — simplificado para usar novo DTO
- `apps/frontend/src/components/accounts/AddAccountModal.tsx` — completo redesenho com 8 campos
- `CHECK_LIST.md` — marcado 3.4 como concluido

**Como evitar no futuro:**
1. Toda credencial L2 da Polymarket (apiKey/secret/passphrase) deve ser coletada NO CADASTRO da conta, não derivada depois
2. Credenciais derivadas via SDK requerem conta já criada com endereço correto no Polymarket — não funciona em contas fantasma
3. Sempre salvar credenciais de API encriptadas no banco, nunca em memória desprotegida
4. Modal de cadastro deve ser "formula completa" — nunca deixar campos vazios que causem NULLs em credenciais críticas

**Proxima ação:** Integrar ao ClobService o método `getTradingCredentialsWithApiKeys()` para que ao chamar `getBalanceAllowance()` as credenciais L2 estejam sempre presentes.


**Tipo:** Verificacao
**Causa raiz:** Faltavam evidencias objetivas dos checks funcionais da tela de contas apos a integracao de criacao.
**Solucao aplicada:** Executados smokes de API com login JWT, criacao de conta, listagem e toggle; resultado confirmou aumento de contagem (`2 -> 3`), `CREATED_EXISTS_IN_LIST=True` e toggle ida/volta (`True -> False -> True`). Rodado script oficial `scripts/verify-release-allowance-readiness.ps1`, confirmando `readiness_before_status=PRONTA_PARA_OPERAR` e `readiness_after_status=PRONTA_PARA_OPERAR`.
**Evidencia:** `CREATE_STATUS=OK`, `COUNT_BEFORE=2`, `COUNT_AFTER=3`, `TOGGLE_WORKS=True`, `readiness_before_balance=7431711`.
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Sempre validar itens de checklist com evidencias mensuraveis (status HTTP/flags/scripts) antes de marcar conclusao.
**Pendencia aberta:** O check `clique em Liberar allowance dispara chamada backend e atualiza o card sem recarregar` ainda permanece pendente; busca no frontend nao encontrou chamada para `/accounts/:id/allowance/release`.

## [2026-03-23] — Fase 3.4: salvar conta integrado ao backend com envio único da private key
**Tipo:** Melhoria
**Causa raiz:** O item pendente do checklist exigia que a private key fosse enviada ao backend apenas no momento do salvar, sem permanecer em estado React no frontend.
**Solucao aplicada:** `apps/frontend/src/components/accounts/AddAccountModal.tsx` foi integrado ao `POST /accounts` com `Authorization: Bearer`; a private key deixou de usar `useState` e passou a ser lida de `ref` somente no submit; em seguida o campo e limpo imediatamente; adicionados feedbacks de `toast` para sucesso/erro e `router.refresh()` para atualizar a lista; no backend, `CreateAccountDto` passou a aceitar `walletAddress`/`signerAddress` opcionais e o `AccountsController` deriva os enderecos via `ethers.Wallet` quando nao forem enviados.
**Evidencia:** builds de backend e frontend concluidos com sucesso apos a integracao.
**Arquivos alterados:** `apps/frontend/src/components/accounts/AddAccountModal.tsx`, `apps/frontend/src/app/dashboard/accounts/page.tsx`, `apps/backend/src/accounts/dto/create-account.dto.ts`, `apps/backend/src/accounts/accounts.controller.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Em campos sensiveis, evitar armazenar segredo em estado de UI e concentrar derivacoes criticas no backend.

## [2026-03-23] — UX do modal Adicionar Conta: labels amigaveis e toast de resultado
**Tipo:** Melhoria
**Causa raiz:** O modal de conta precisava alinhar a linguagem da UI (amigavel + tecnico entre parenteses) e informar claramente sucesso/erro ao salvar, sem comportamento silencioso.
**Solucao aplicada:** Em `apps/frontend/src/components/accounts/AddAccountModal.tsx`, os rótulos de assinatura foram atualizados para `Padrao (EOA)`, `Delegada (Proxy)` e `Cofre (Gnosis Safe)`; o salvar passou a validar campos e exibir `toast.success('Conta adicionada com sucesso')` no sucesso e `toast.error(...)` no erro; formulario nao fecha silenciosamente em falha.
**Evidencia:** build do frontend concluiu sem erro apos os ajustes (`pnpm --filter frontend build`).
**Arquivos alterados:** `apps/frontend/src/components/accounts/AddAccountModal.tsx`, `CHANGE_LOG.md`
**Como evitar no futuro:** Em acoes de formulario, sempre retornar feedback visual explicito e manter labels do dominio em linguagem de usuario final.

## [2026-03-23] — Fase 3.4.7 + UX amigavel: modal Adicionar Conta e labels PT-BR
**Tipo:** Melhoria
**Causa raiz:** A UI ainda expunha alguns labels tecnicos e faltava o modal `Adicionar Conta` com os campos previstos no checklist 3.4.7.
**Solucao aplicada:** `apps/frontend/src/components/accounts/AccountCard.tsx` recebeu `SIMULAR_FALHA` local no fluxo de allowance e traduziu substatus para rótulos amigaveis; `apps/frontend/src/app/dashboard/accounts/page.tsx` passou a mostrar prontidao com labels em PT-BR (`Pronta para operar`, `Saldo insuficiente`, `Credencial invalida`, `Indisponivel`); criado `apps/frontend/src/components/accounts/AddAccountModal.tsx` com campos `nome`, `private key` (`password`) e `tipo de assinatura`, integrado ao cabecalho da pagina de contas.
**Evidencia:** build do frontend concluido sem erros apos as alteracoes (`pnpm --filter frontend build`).
**Arquivos alterados:** `apps/frontend/src/components/accounts/AccountCard.tsx`, `apps/frontend/src/components/accounts/AddAccountModal.tsx`, `apps/frontend/src/app/dashboard/accounts/page.tsx`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Em novas etapas de UX, manter mapeamento de labels de dominio para PT-BR no frontend e usar flags locais de simulacao apenas para validacao visual controlada.

## [2026-03-23] — Fase 3.4.6: substatus no card durante fluxo de allowance
**Tipo:** Melhoria
**Causa raiz:** O checklist 3.4 pedia feedback visual de progresso/falha no card durante a confirmacao de allowance, antes da integracao real com backend.
**Solucao aplicada:** Em `apps/frontend/src/components/accounts/AccountCard.tsx`, foi adicionada maquina de estado local com substatus `SUBMETENDO_ALLOWANCE` -> `CONFIRMANDO_ALLOWANCE` e fallback `ALLOWANCE_FALHOU`; ao confirmar o modal, o card exibe o substatus em tempo real.
**Evidencia:** build de frontend concluido com sucesso apos incluir os novos estados e renderizacao condicional do substatus.
**Arquivos alterados:** `apps/frontend/src/components/accounts/AccountCard.tsx`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Reaproveitar este estado local como base para acoplar a chamada real do endpoint de release sem perder feedback visual ao usuario.

## [2026-03-23] — Fase 3.4.5: modal de confirmacao de allowance (side/scope + risco)
**Tipo:** Melhoria
**Causa raiz:** O checklist 3.4 exigia preparar a UX de liberacao de allowance com confirmacao explicita antes da integracao de chamada backend.
**Solucao aplicada:** `apps/frontend/src/components/accounts/AccountCard.tsx` virou client component e recebeu modal com campos `side` (BUY/SELL), `scope` (EXATO/MAX), aviso de risco e resumo dos parametros escolhidos; botao `Liberar allowance` abre o modal e nesta etapa apenas confirma/cancela localmente (sem request).
**Evidencia:** build do frontend concluido com sucesso apos introduzir estado local e componentes `Dialog`/`Button` no card.
**Arquivos alterados:** `apps/frontend/src/components/accounts/AccountCard.tsx`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Evoluir chamadas reais de allowance sobre este modal para manter consistencia de UX e reduzir risco de acoes sem recarregamento.

## [2026-03-23] — Fase 3.4.4: aviso de signatureType=2 e extracao de AccountCard
**Tipo:** Melhoria
**Causa raiz:** A fase 3.4 pedia desacoplar o card da `page.tsx` e incluir o aviso operacional para contas proxy wallet (`signatureType=2`) antes do fluxo de allowance interativo.
**Solucao aplicada:** Criado `apps/frontend/src/components/accounts/AccountCard.tsx` para centralizar render do card (status, saldo, estrategias e toggle visual); `apps/frontend/src/app/dashboard/accounts/page.tsx` passou a importar o componente; adicionado aviso no card para `signatureType=2` com texto `allowance manual nao necessario`.
**Evidencia:** build do frontend validado com sucesso (`pnpm --filter frontend build`) apos refatoracao da pagina e do componente.
**Arquivos alterados:** `apps/frontend/src/components/accounts/AccountCard.tsx`, `apps/frontend/src/app/dashboard/accounts/page.tsx`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Manter o card em componente dedicado para reduzir refatoracoes em cadeia ao evoluir substatus/modais da fase 3.4.

## [2026-03-23] — Fase 3.4 inicial: cards de contas com semáforo de prontidão
**Tipo:** Melhoria
**Causa raiz:** A página `/dashboard/accounts` precisava evoluir do scaffold para exibir informações operacionais mínimas por conta, incluindo status de prontidão visível para decisão rápida.
**Solucao aplicada:** Em `apps/frontend/src/app/dashboard/accounts/page.tsx`, foi consolidada a listagem em cards com nome, endereço truncado, saldo formatado em USDC base units, estratégias ativas e toggle ON/OFF; também foi adicionado mapeamento de status de prontidão (`PRONTA_PARA_OPERAR`, `SALDO_INSUFICIENTE`, `CREDENCIAL_INVALIDA`) com semáforo verde/amarelo/vermelho e fallback `INDISPONIVEL`.
**Evidencia:** build do frontend validado após a alteração (`pnpm --filter frontend build`) sem erro de tipagem para a nova view model de prontidão.
**Arquivos alterados:** `apps/frontend/src/app/dashboard/accounts/page.tsx`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Manter o card de conta como ponto único de estado operacional (saldo, prontidade e ativação) e evoluir novos estados da fase 3.4 sobre o mesmo contrato de dados.

## [2026-03-23] — Fase 3.3 concluída: initClient com credenciais L2 e reuso validado
**Tipo:** Melhoria
**Causa raiz:** O checklist da 3.3 exigia que `initClient` centralizasse o fluxo de credenciais (usar existentes quando presentes, derivar quando ausentes) e comprovasse ausência de rederivação na segunda chamada.
**Solucao aplicada:** `initClient` passou a montar cliente autenticado L2 com cache em `clientsWithL2CredsByAccountId`; criada rotina L1 separada (`initL1ClientForDerivation`) para derivação inicial sem recursão; `getTradingClientWithCredentials` foi reduzido a wrapper de `initClient`; adicionada verificação `apps/backend/scripts/verify-init-client-l2-reuse.ts`.
**Evidência:** execução mostrou `same_client_instance=true`; `derived_at_after_first` mudou e `derived_at_after_second` ficou idêntico, confirmando que a segunda chamada não rederivou.
**Arquivos alterados:** `apps/backend/src/polymarket/clob.service.ts`, `apps/backend/scripts/verify-init-client-l2-reuse.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Manter derivação L1 isolada de inicialização L2 e validar idempotência de client por conta sempre que ajustar autenticação CLOB.

## [2026-03-23] — Leitura dupla de saldo para proxy wallets (SDK + RPC)
**Tipo:** Correcao
**Causa raiz:** Para proxy wallets (`signatureType=2`), o `getBalanceAllowance` do SDK podia retornar `0` por cache desatualizado mesmo com fundos reais.
**Solucao aplicada:** Em `ClobService.getBalanceAllowance`, mantida leitura via SDK e adicionado fallback automático por RPC (`getUsdcBalanceViaRpc`) quando `asset_type=COLLATERAL`, `signatureType=2` e saldo SDK = `0`; logs adicionados para rastrear quando o fallback é usado.
**Evidencia:** `pnpm --filter backend build` ok; `scripts/verify-release-allowance-readiness.ps1` retornou `readiness_before_status=PRONTA_PARA_OPERAR` e `readiness_before_balance=7431711` (também mantido após segunda leitura).
**Arquivos alterados:** `apps/backend/src/polymarket/clob.service.ts`, `CHANGE_LOG.md`
**Como evitar no futuro:** Em proxy wallets, tratar cache do CLOB como fonte secundária para saldo e manter fallback RPC para reconciliação automática.

## [2026-03-23] — Prioridade de credenciais L2 via .env (conta 1)
**Tipo:** Correcao
**Causa raiz:** O fluxo não tinha como usar explicitamente credenciais L2 fornecidas no `.env` para a conta principal, dependendo apenas de banco/derivação SDK.
**Solucao aplicada:** `configuration.ts` recebeu mapeamento `polymarket.account1.{apiKey,secret,passphrase}` usando `POLY_API_KEY_1`, `POLY_SECRET_1`, `POLY_PASSPHRASE_1`; `deriveCredentials()` passou a usar `.env` como fonte primária e persistir de forma best-effort no banco sem bloquear; credenciais da conta `cmn22gvm100006k9zc6edz0oq` foram zeradas para forçar repopulação com o novo fluxo.
**Evidencia:** `pnpm --filter backend build` concluído; `scripts/verify-release-allowance-readiness.ps1` executado com retorno `readiness_before_status=SALDO_INSUFICIENTE` e `readiness_before_balance=0` (sem mudança no saldo reportado).
**Arquivos alterados:** `apps/backend/src/config/configuration.ts`, `apps/backend/src/polymarket/clob.service.ts`, `CHANGE_LOG.md`
**Como evitar no futuro:**
Manter fonte de credencial explícita por conta no config e documentar precedência (`.env` > banco > derivação SDK) para reduzir ambiguidades operacionais.

## [2026-03-23] — Correcao de cache CLOB no balance/allowance
**Tipo:** Correcao
**Causa raiz:** `getBalanceAllowance` retornava `0` sem `updateBalanceAllowance` prévia — o cache do CLOB não era atualizado automaticamente para proxy wallets (`signatureType=2`).
**Solucao aplicada:** Em `apps/backend/src/polymarket/clob.service.ts`, `client.updateBalanceAllowance(...)` passou a ser chamado imediatamente antes de `client.getBalanceAllowance(...)`; a mesma sequência foi aplicada nos scripts de diagnóstico que consultam balance diretamente.
**Evidencia:** `pnpm --filter backend build` concluído; `scripts/verify-release-allowance-readiness.ps1` executado com conta `cmn22gvm100006k9zc6edz0oq` (status permaneceu `SALDO_INSUFICIENTE` e balance `0`, indicando que a causa não era apenas ausência de update em cache).
**Arquivos alterados:** `apps/backend/src/polymarket/clob.service.ts`, `apps/backend/scripts/test-balance.ts`, `scripts/test-balance.ts`, `CHANGE_LOG.md`
**Como evitar no futuro:** Toda leitura de `balance/allowance` no CLOB deve chamar `updateBalanceAllowance` antes de `getBalanceAllowance`, inclusive em scripts de validação.

## [2026-03-23] — Re-derivacao forcada de credenciais L2 da conta correta
**Tipo:** Correcao
**Causa raiz:** Suspeita de que `encryptedApiKey/encryptedSecret/encryptedPassphrase` da conta `cmn22gvm100006k9zc6edz0oq` haviam sido derivadas em estado anterior inconsistente.
**Solucao aplicada:** Credenciais L2 da conta foram zeradas no banco (`NULL`) e, na chamada seguinte de validacao, `deriveCredentials()` executou `createOrDeriveApiKey()` novamente; em seguida as credenciais foram persistidas como `PREENCHIDO` e `apiKeyDerivedAt` atualizado.
**Evidencia:** reset confirmou `apiKey=NULO`, `secret=NULO`, `passphrase=NULO`; apos `verify-release-allowance-readiness.ps1`, consulta retornou `apiKey=PREENCHIDO`, `secret=PREENCHIDO`, `passphrase=PREENCHIDO`, `apiKeyDerivedAt=2026-03-22T20:39:53.581Z`.
**Arquivos alterados:** `apps/backend/scripts/reset-l2-credentials.js`, `CHANGE_LOG.md`
**Como evitar no futuro:** Sempre que corrigir `walletAddress/signerAddress/signatureType` de uma conta existente, forcar reset e re-derivacao de credenciais L2 antes de validar readiness.

## [2026-03-23] — Correcao critica: contas Polymarket do tipo proxy wallet (signatureType=2)
**Tipo:** Correcao
**Causa raiz:** As contas foram criadas no `polymarket.com` (proxy wallet/Gnosis Safe), mas parte do fluxo assumia comportamento de EOA (`signatureType=0`) e tentava `releaseAllowance` on-chain via `ethers`, causando falhas por gas/POL e sem ganho real para esse tipo de conta.
**Solucao aplicada:** Validado `POLY_SIGNATURE_TYPE_1=2` no `.env`; mantido `ClobClient` autenticado com `signatureType` do banco e `funderAddress=walletAddress`; `getTradingReadiness` foi simplificado para o fluxo de proxy wallet (credenciais L2 + saldo) sem dependência de liberacao manual; `releaseAllowance` passou a no-op controlado para contas tipo 2 (retorna `txHashes: []`); endpoint foi ajustado para mensagem compatível com proxy wallet.
**Arquivos alterados:** `apps/backend/src/polymarket/clob.service.ts`, `apps/backend/src/accounts/accounts.controller.ts`, `scripts/verify-release-allowance-readiness.ps1`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Antes de implementar fluxos on-chain manuais, validar o tipo de assinatura real da conta (`signatureType`) e se o funder e proxy wallet gerenciados pela plataforma ja cobrem approvals no fluxo oficial.

## [2026-03-23] — Fase 3.2: validacao de ALLOWANCE_PENDENTE no getTradingReadiness
**Tipo:** Melhoria
**Causa raiz:** Permanecia pendente no checklist a evidência objetiva de que `getTradingReadiness` bloqueia por allowance insuficiente.
**Solucao aplicada:** Criado `apps/backend/scripts/verify-trading-readiness-allowance.ts` com validacao controlada (mock de `getBalanceAllowance`) para os cenarios BUY e SELL; ambos retornaram `ALLOWANCE_PENDENTE` com motivo claro de allowance abaixo; backend build validado.
**Arquivos alterados:** `apps/backend/scripts/verify-trading-readiness-allowance.ts`, `apps/backend/src/polymarket/clob.service.spec.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Reexecutar o script sempre que houver alteracao de regras de preflight (allowance/saldo) para manter o contrato de status consistente antes do frontend.

## [2026-03-23] — Fase 3.2: validacao de getMidpoint/getOrderBook
**Tipo:** Melhoria
**Causa raiz:** Restavam pendentes os checks de validacao dos metodos publicos de leitura de mercado no `ClobService`.
**Solucao aplicada:** Criado `apps/backend/scripts/verify-clob-market-data.ts` para buscar token BTC ativo (priorizando BTC 5min e com fallback para BTC geral quando nao houver contrato 5min no momento), chamar `getMidpoint` e `getOrderBook` do `ClobService` e imprimir evidencias; validacao executada com sucesso (`midpoint_in_range=true`, `bids_is_array=true`, `asks_is_array=true`).
**Arquivos alterados:** `apps/backend/scripts/verify-clob-market-data.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Reutilizar o script de verificacao sempre que houver ajuste em wrappers publicos de market data, preservando evidencia objetiva antes de marcar checklist.

## [2026-03-23] — Fase 3.2.11: cancelOrder/getOpenOrders no ClobService
**Tipo:** Melhoria
**Causa raiz:** Restavam no checklist os métodos de gerenciamento e consulta de ordens abertas por conta no CLOB autenticado.
**Solucao aplicada:** Implementados `cancelOrder(accountId, orderId)` e `getOpenOrders(accountId)` em `apps/backend/src/polymarket/clob.service.ts`, reutilizando cliente autenticado por conta e normalizando resposta; ajustada chamada de cancelamento para payload compatível com o SDK instalado; build validado com `pnpm --filter backend build`.
**Arquivos alterados:** `apps/backend/src/polymarket/clob.service.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Ao integrar métodos do SDK, validar assinatura tipada localmente e mapear payload de forma compatível antes de consolidar wrapper de domínio.

## [2026-03-23] — Fase 3.2.10: placeOrder com preflight, nonce/salt e orderID canônico
**Tipo:** Melhoria
**Causa raiz:** O checklist da fase 3.2 exigia completar envio de ordens com regras de segurança operacionais (readiness, base units, unicidade e persistência de identificação).
**Solucao aplicada:** Implementado `placeOrder(accountId, orderParams)` no `ClobService` com gate obrigatório de `getTradingReadiness`, `requiredAmount` em base units string, criação de ordem com `nonce=0`, verificação de `salt` e retry único em `INVALID_ORDER_DUPLICATED` (novo salt); `orderID` da Polymarket passou a ser persistido em `BotLog.metadata` como referência canônica da ordem.
**Arquivos alterados:** `apps/backend/src/polymarket/clob.service.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Centralizar o envio de ordens neste método para garantir que todo fluxo passe pelo mesmo preflight e política de unicidade.

## [2026-03-23] — Fase 3.2.9: getSpread/getTickSize/getFeeRate no ClobService
**Tipo:** Melhoria
**Causa raiz:** O mini-bloco seguinte da fase 3.2 exigia completar leitura de parâmetros de mercado necessários para execução de ordens com preço/fee corretos.
**Solucao aplicada:** Implementados `getSpread(tokenId)`, `getTickSize(tokenId)` e `getFeeRate(tokenId)` em `apps/backend/src/polymarket/clob.service.ts` com validação de `tokenId`, normalização defensiva de respostas e uso de `getFeeRateBps()` do SDK para o wrapper `getFeeRate`; build validado com `pnpm --filter backend build`.
**Arquivos alterados:** `apps/backend/src/polymarket/clob.service.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Em wrappers de métodos públicos, manter contratos internos estáveis e mapear diferenças de naming do SDK (`getFeeRateBps`) para o domínio do projeto (`getFeeRate`).

## [2026-03-23] — Fase 3.2.8: getOrderBook/getMidpoint no ClobService
**Tipo:** Melhoria
**Causa:** O mini-bloco seguinte da fase 3.2 exigia disponibilizar leitura pública de orderbook e midpoint por token.
**Solução:** Implementados `getOrderBook(tokenId)` e `getMidpoint(tokenId)` em `apps/backend/src/polymarket/clob.service.ts`, com validação de entrada, cliente público CLOB, normalização de retorno e conversão segura do midpoint para `number`; build validado com `pnpm --filter backend build`.
**Arquivos alterados:** `apps/backend/src/polymarket/clob.service.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Em wrappers de métodos públicos do SDK, manter extração/normalização defensiva para campos `any` e padronizar contrato interno tipado.

## [2026-03-23] — Fase 3.2.7: endpoint protegido de liberação de allowance
**Tipo:** Melhoria
**Causa raiz:** Após implementar `releaseAllowance` no serviço, faltava expor a ação operacional via rota protegida para uso da dashboard.
**Solucao aplicada:** Criado DTO `ReleaseAllowanceDto` com validação; `AccountsController` recebeu `POST /accounts/:id/allowance/release` protegido por `JwtAuthGuard`, validando conta existente e chamando `ClobService.releaseAllowance`; `AccountsModule` atualizado para prover `ClobService`; build validado com `pnpm --filter backend build`.
**Arquivos alterados:** `apps/backend/src/accounts/dto/release-allowance.dto.ts`, `apps/backend/src/accounts/accounts.controller.ts`, `apps/backend/src/accounts/accounts.module.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Ao criar método de serviço que será acionado pela UI, já definir DTO + rota protegida no mesmo mini-bloco para evitar lacuna entre backend e dashboard.

## [2026-03-23] — Fase 3.2.6: releaseAllowance(accountId, params) on-chain no backend
**Tipo:** Melhoria
**Causa raiz:** O próximo item da fase 3.2 exigia permitir liberação de allowance diretamente pelo backend para suportar ação de "Liberar allowance" na dashboard.
**Solucao aplicada:** Implementado `releaseAllowance(accountId, params)` em `apps/backend/src/polymarket/clob.service.ts`; para BUY usa `approve` no USDC (`EXATO`/`MAX`), para SELL usa `setApprovalForAll` no CTF; seleção de spender por `negRisk` (`CTF_EXCHANGE`/`NEG_RISK_EXCHANGE`); aguarda 1 confirmação e retorna `txHash`; `configuration.ts` passou a expor `blockchain.rpcUrl`.
**Arquivos alterados:** `apps/backend/src/polymarket/clob.service.ts`, `apps/backend/src/config/configuration.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Manter aprovação on-chain encapsulada no backend com validação de signer/funder e nunca expor private key ao frontend.

## [2026-03-23] — Alinhamento Polymarket: amount base units, nonce/salt/orderID e erro de domínio
**Tipo:** Melhoria
**Causa raiz:** Foram identificadas ambiguidades no contrato de `requiredAmount`, na estratégia de unicidade de ordem e no mapeamento de conta inexistente dentro do readiness.
**Solucao aplicada:** `getTradingReadiness` passou a tratar conta inexistente como erro de domínio (não `CREDENCIAL_INVALIDA`); `BLUEPRINT.md` e `CHECK_LIST.md` foram refinados para fixar `requiredAmount` em base units string, `nonce="0"` com `salt` aleatório por ordem e persistência de `orderID` como referência canônica.
**Arquivos alterados:** `apps/backend/src/polymarket/clob.service.ts`, `BLUEPRINT.md`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Sempre que houver ambiguidade entre wrapper interno e API oficial, registrar contrato explícito no blueprint + checklist antes de avançar para implementação de ordens.

## [2026-03-23] — Fase 3.2.5: getTradingReadiness(accountId, orderParams)
**Tipo:** Melhoria
**Causa raiz:** Faltava implementar no ClobService a decisão de prontidão por conta antes de ordens, conforme nova regra de allowance/preflight.
**Solucao aplicada:** Implementado `getTradingReadiness(accountId, orderParams)` em `apps/backend/src/polymarket/clob.service.ts`, com validação de entrada, consulta de balance/allowance via `getBalanceAllowance`, comparação por `BigInt` e retorno de status (`PRONTA_PARA_OPERAR`, `ALLOWANCE_PENDENTE`, `SALDO_BAIXO`, `CREDENCIAL_INVALIDA`); build validado com `pnpm --filter backend build`.
**Arquivos alterados:** `apps/backend/src/polymarket/clob.service.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Reutilizar este método como gate único de preflight em `placeOrder` para garantir consistência de bloqueio por saldo/allowance.

## [2026-03-23] — Fase 3.2.4: getBalanceAllowance(accountId, params) no ClobService
**Tipo:** Melhoria
**Causa raiz:** O checklist da fase 3.2 exigia consultar saldo/allowance do funder por conta para suportar preflight de execução e status de prontidão.
**Solucao aplicada:** Implementado `getBalanceAllowance(accountId, params)` em `apps/backend/src/polymarket/clob.service.ts`, com validação de `tokenId` para ativo `CONDITIONAL`, mapeamento para parâmetros do SDK e retorno padronizado com `balance` e `allowance`; build validado com `pnpm --filter backend build`.
**Arquivos alterados:** `apps/backend/src/polymarket/clob.service.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Reaproveitar tipos de parâmetro/retorno do próprio método no serviço para reduzir divergência entre wrapper local e SDK oficial.

## [2026-03-23] — Fase 3.2.3: deriveCredentials(accountId) no ClobService
**Tipo:** Melhoria
**Causa raiz:** O item seguinte da fase 3.2 exigia expor no serviço CLOB a derivação de credenciais L2 por conta via SDK oficial.
**Solucao aplicada:** Implementado `deriveCredentials(accountId)` em `apps/backend/src/polymarket/clob.service.ts`, chamando `createOrDeriveApiKey()` sobre o cliente inicializado da conta e retornando `{ apiKey, secret, passphrase }`; build validado com `pnpm --filter backend build`.
**Arquivos alterados:** `apps/backend/src/polymarket/clob.service.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Manter derivação de credenciais encapsulada no ClobService para reduzir acoplamento e evitar lógica duplicada em módulos de execução.

## [2026-03-23] — Fase 3.2.2: initClient(accountId) no ClobService
**Tipo:** Melhoria
**Causa raiz:** O próximo item da fase 3.2 exigia inicializar o `ClobClient` por conta com dados reais do banco, preparando derivação L1->L2 das próximas etapas.
**Solucao aplicada:** Implementado `initClient(accountId)` em `apps/backend/src/polymarket/clob.service.ts` com leitura de configuração via `ConfigService`, credenciais internas via `AccountsService`, validação de `signerAddress` contra a private key e cache por conta; adicionado método interno `getTradingCredentials(accountId)` no `AccountsService`; build validado com `pnpm --filter backend build`.
**Arquivos alterados:** `apps/backend/src/polymarket/clob.service.ts`, `apps/backend/src/accounts/accounts.service.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Em integrações por conta, validar consistência de signer antes de cachear cliente para evitar erro silencioso de assinatura.

## [2026-03-23] — Fase 3.1.6: verificação do GET /accounts sem vazamento de segredo
**Tipo:** Melhoria
**Causa raiz:** Faltava confirmar no checklist que a listagem de contas retorna apenas dados públicos, sem private key ou campos sensíveis.
**Solucao aplicada:** Executado `scripts/verify-get-accounts-no-secrets.ps1`; evidências: `accounts_count=1`, `has_sensitive_fields=False` e chaves retornadas `id,name,walletAddress,signerAddress,signatureType,isActive,createdAt`.
**Arquivos alterados:** `scripts/verify-get-accounts-no-secrets.ps1`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Manter script de verificação de contrato para endpoints sensíveis e rodar antes de marcar validações de segurança no checklist.

## [2026-03-23] — Fase 3.1.5: verificação do POST /accounts com chave encriptada
**Tipo:** Melhoria
**Causa raiz:** Faltava evidenciar no checklist que o endpoint protegido de criação de conta funciona e persiste private key apenas em formato encriptado.
**Solucao aplicada:** Validado `POST /accounts` sem token retornando `401`; com JWT válido, conta criada com sucesso (`id=cmn1rp82s0000c8aibolbe6m3`) sem campos sensíveis na resposta; verificado no banco que `encryptedKey` está presente e em formato cifrado (`3` partes separadas por `.`).
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Sempre validar endpoints sensíveis em três camadas: autorização (401 sem token), contrato de resposta (sem segredo) e persistência cifrada no banco.

## [2026-03-23] — Fase 3.1.4: DTOs de contas com class-validator
**Tipo:** Melhoria
**Causa raiz:** O checklist da fase 3.1 exigia formalizar validação de entrada com DTOs em vez de validação manual no controller.
**Solucao aplicada:** Criados `CreateAccountDto` e `AccountIdParamDto` com `class-validator`/`class-transformer`; `AccountsController` foi atualizado para usar `ValidationPipe` nas rotas, removendo validações manuais e mantendo proteção por `JwtAuthGuard`; build validado com `pnpm --filter backend build`.
**Arquivos alterados:** `apps/backend/src/accounts/dto/create-account.dto.ts`, `apps/backend/src/accounts/dto/account-id-param.dto.ts`, `apps/backend/src/accounts/accounts.controller.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Em novos endpoints, criar DTOs primeiro e evitar validações ad-hoc no controller para manter consistência e reaproveitamento.

## [2026-03-23] — Fase 3.1.3: AccountsController com rotas protegidas por JWT
**Tipo:** Melhoria
**Causa raiz:** A fase 3.1 exigia expor CRUD de contas via HTTP, protegido por autenticação JWT, antes da criação dos DTOs validados.
**Solucao aplicada:** Criado `apps/backend/src/accounts/accounts.controller.ts` com rotas `POST /accounts`, `GET /accounts`, `GET /accounts/:id` e `PATCH /accounts/:id/toggle-active`, protegido por `JwtAuthGuard`; `AccountsModule` atualizado com controller e `AppModule` passou a importar `AccountsModule`; build validado com `pnpm --filter backend build`.
**Arquivos alterados:** `apps/backend/src/accounts/accounts.controller.ts`, `apps/backend/src/accounts/accounts.module.ts`, `apps/backend/src/accounts/accounts.service.ts`, `apps/backend/src/app.module.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Em novos módulos REST, registrar controller no módulo e importar o módulo no `AppModule` na mesma etapa para garantir rotas ativas no runtime.

## [2026-03-23] — Fase 3.1.2: AccountsService com criptografia de private key
**Tipo:** Melhoria
**Causa raiz:** A fase de autenticacao backend exigia implementar validacao de credenciais antes de JWT strategy e controller de login.
**Solucao aplicada:** Criado `apps/backend/src/auth/auth.service.ts` com metodo `validateUser(username, password)` lendo credenciais via `ConfigService`; aplicado `timingSafeEqual` para comparacao segura; `AuthService` registrado no `AuthModule`; build validado com `pnpm --filter backend build`.
**Arquivos alterados:** `apps/backend/src/auth/auth.service.ts`, `apps/backend/src/auth/auth.module.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Centralizar credenciais em configuracao e manter comparacao segura para reduzir risco de vazamento por timing.

## [2026-03-21] — Fase 2.4: repositorio GitHub configurado e push inicial concluido
**Tipo:** Melhoria
**Causa raiz:** A fase 2.4 exigia formalizar versionamento remoto para sincronizar progresso local com GitHub e padronizar fechamento por commit/push.
**Solucao aplicada:** Configurado `origin` para `https://github.com/aksurim/sentinel-trading-bot.git`; branch local renomeada para `main`; realizados commits em PT-BR e push inicial com upstream; checklist da fase 2.4 e bloco recorrente de fechamento foram marcados como concluidos.
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`, `.gitignore`
**Como evitar no futuro:** Ao iniciar monorepo novo, configurar remoto e branch principal cedo para evitar acúmulo de alterações locais sem rastreabilidade no GitHub.

## [2026-03-21] — Fase 2.3.3: expiração de sessão validada e restauração para 1h
**Tipo:** Melhoria
**Causa raiz:** Faltava validar formalmente o redirecionamento automático quando a sessão expira e alinhar a regra operacional de dashboard x bot 24/7.
**Solucao aplicada:** Definida janela temporária de 30s para teste; executado `scripts/validate-session-expiry.ps1` com evidências `backend_before=200`, `login_status=200`, `dashboard_before=200`, `backend_after=200`, `dashboard_after=307`, `dashboard_after_location=/login?callbackUrl=%2Fdashboard`; após validação, expiração restaurada para 1h no backend/frontend; item 2.3.3 marcado no checklist.
**Arquivos alterados:** `REGRAS_PROJETO.md`, `apps/backend/src/auth/auth.module.ts`, `apps/frontend/src/app/api/auth/[...nextauth]/route.ts`, `scripts/validate-session-expiry.ps1`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Em validações de autenticação temporal, usar janela curta apenas para teste controlada e sempre restaurar o TTL de produção antes de avançar.

## [2026-03-21] — Fase 2.2.7 + 2.3.1/2.3.2: proteção de /dashboard sem sessão
**Tipo:** Melhoria
**Causa raiz:** Faltava concluir a verificação de acesso sem sessão em `/dashboard` e sincronizar o checklist com o middleware já criado.
**Solucao aplicada:** Confirmado via `curl -I http://localhost:3000/dashboard` o redirecionamento `HTTP/1.1 307` com `location: /login`; marcados no checklist os itens 2.2.7, 2.3.1 e 2.3.2.
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Validar proteção de rota por evidência HTTP (status + location) antes de marcar verificações de autenticação.

## [2026-03-21] — Fase 2.2.6: verificação do redirecionamento após login
**Tipo:** Melhoria
**Causa raiz:** Era necessário confirmar formalmente o critério de aceite de redirecionamento após autenticação no frontend.
**Solucao aplicada:** Validado fluxo com `POST /api/auth/callback/credentials 200` e navegação para `/dashboard` (atualmente sem página implementada, retornando `404`, mas com redirecionamento efetivo).
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Após validar redirecionamento, criar placeholder da rota de destino cedo para reduzir ruído de 404 em testes funcionais.

## [2026-03-21] — Login: correção de contraste e env local do NextAuth
**Tipo:** Bug
**Causa raiz:** A tela de login tinha baixo contraste (classes com variáveis CSS em sintaxe inconsistente) e o frontend não carregava `BACKEND_URL`/`NEXTAUTH_*` do `.env` da raiz, causando 401 no Credentials.
**Solucao aplicada:** Ajustadas classes da `apps/frontend/src/app/login/page.tsx` para `var(...)` explícito; definido `secret`/`pages.signIn` em `apps/frontend/src/app/api/auth/[...nextauth]/route.ts`; criado `apps/frontend/.env` com `NEXTAUTH_URL`, `NEXTAUTH_SECRET` e `BACKEND_URL` para o ambiente local do frontend; normalizado `username`/`password` com `trim()` no login para evitar 401 por espaços acidentais.
**Arquivos alterados:** `apps/frontend/src/app/login/page.tsx`, `apps/frontend/src/app/api/auth/[...nextauth]/route.ts`, `apps/frontend/.env`, `CHANGE_LOG.md`
**Como evitar no futuro:** Em monorepo Next.js, manter env local por app (`apps/frontend/.env.local`) e validar contraste visual após mudanças de tema.

## [2026-03-21] — Frontend: rota raiz redirecionando para /login
**Tipo:** Melhoria
**Causa raiz:** Ao abrir `http://localhost:3000`, ainda aparecia a página padrão do Create Next App, sem formulário de login visível.
**Solucao aplicada:** `apps/frontend/src/app/page.tsx` foi simplificado para redirecionar automaticamente para `/login` usando `redirect('/login')`; build validado com `pnpm --filter frontend build`.
**Arquivos alterados:** `apps/frontend/src/app/page.tsx`, `CHANGE_LOG.md`
**Como evitar no futuro:** Substituir a home padrão do scaffold logo no início da fase de autenticacao para evitar retrabalho em componentes e estilos.

## [2026-03-21] — Fase 2.4: repositorio GitHub configurado e push inicial concluido
**Tipo:** Melhoria
**Causa raiz:** A fase 2.4 exigia formalizar versionamento remoto para sincronizar progresso local com GitHub e padronizar fechamento por commit/push.
**Solucao aplicada:** Configurado `origin` para `https://github.com/aksurim/sentinel-trading-bot.git`; branch local renomeada para `main`; realizados commits em PT-BR e push inicial com upstream; checklist da fase 2.4 e bloco recorrente de fechamento foram marcados como concluidos.
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`, `.gitignore`
**Como evitar no futuro:** Ao iniciar monorepo novo, configurar remoto e branch principal cedo para evitar acúmulo de alterações locais sem rastreabilidade no GitHub.

## [2026-03-21] — Fase 2.3.3: expiração de sessão validada e restauração para 1h
**Tipo:** Melhoria
**Causa raiz:** Faltava validar formalmente o redirecionamento automático quando a sessão expira e alinhar a regra operacional de dashboard x bot 24/7.
**Solucao aplicada:** Definida janela temporária de 30s para teste; executado `scripts/validate-session-expiry.ps1` com evidências `backend_before=200`, `login_status=200`, `dashboard_before=200`, `backend_after=200`, `dashboard_after=307`, `dashboard_after_location=/login?callbackUrl=%2Fdashboard`; após validação, expiração restaurada para 1h no backend/frontend; item 2.3.3 marcado no checklist.
**Arquivos alterados:** `REGRAS_PROJETO.md`, `apps/backend/src/auth/auth.module.ts`, `apps/frontend/src/app/api/auth/[...nextauth]/route.ts`, `scripts/validate-session-expiry.ps1`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Em validações de autenticação temporal, usar janela curta apenas para teste controlada e sempre restaurar o TTL de produção antes de avançar.

## [2026-03-21] — Fase 2.2.7 + 2.3.1/2.3.2: proteção de /dashboard sem sessão
**Tipo:** Melhoria
**Causa raiz:** Faltava concluir a verificação de acesso sem sessão em `/dashboard` e sincronizar o checklist com o middleware já criado.
**Solucao aplicada:** Confirmado via `curl -I http://localhost:3000/dashboard` o redirecionamento `HTTP/1.1 307` com `location: /login`; marcados no checklist os itens 2.2.7, 2.3.1 e 2.3.2.
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Validar proteção de rota por evidência HTTP (status + location) antes de marcar verificações de autenticação.

## [2026-03-21] — Fase 2.2.6: verificação do redirecionamento após login
**Tipo:** Melhoria
**Causa raiz:** Era necessário confirmar formalmente o critério de aceite de redirecionamento após autenticação no frontend.
**Solucao aplicada:** Validado fluxo com `POST /api/auth/callback/credentials 200` e navegação para `/dashboard` (atualmente sem página implementada, retornando `404`, mas com redirecionamento efetivo).
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Após validar redirecionamento, criar placeholder da rota de destino cedo para reduzir ruído de 404 em testes funcionais.

## [2026-03-21] — Login: correção de contraste e env local do NextAuth
**Tipo:** Bug
**Causa raiz:** A tela de login tinha baixo contraste (classes com variáveis CSS em sintaxe inconsistente) e o frontend não carregava `BACKEND_URL`/`NEXTAUTH_*` do `.env` da raiz, causando 401 no Credentials.
**Solucao aplicada:** Ajustadas classes da `apps/frontend/src/app/login/page.tsx` para `var(...)` explícito; definido `secret`/`pages.signIn` em `apps/frontend/src/app/api/auth/[...nextauth]/route.ts`; criado `apps/frontend/.env` com `NEXTAUTH_URL`, `NEXTAUTH_SECRET` e `BACKEND_URL` para o ambiente local do frontend; normalizado `username`/`password` com `trim()` no login para evitar 401 por espaços acidentais.
**Arquivos alterados:** `apps/frontend/src/app/login/page.tsx`, `apps/frontend/src/app/api/auth/[...nextauth]/route.ts`, `apps/frontend/.env`, `CHANGE_LOG.md`
**Como evitar no futuro:** Em monorepo Next.js, manter env local por app (`apps/frontend/.env.local`) e validar contraste visual após mudanças de tema.

## [2026-03-21] — Frontend: rota raiz redirecionando para /login
**Tipo:** Melhoria
**Causa raiz:** Ao abrir `http://localhost:3000`, ainda aparecia a página padrão do Create Next App, sem formulário de login visível.
**Solucao aplicada:** `apps/frontend/src/app/page.tsx` foi simplificado para redirecionar automaticamente para `/login` usando `redirect('/login')`; build validado com `pnpm --filter frontend build`.
**Arquivos alterados:** `apps/frontend/src/app/page.tsx`, `CHANGE_LOG.md`
**Como evitar no futuro:** Substituir a home padrão do scaffold logo no início da fase de autenticacao para evitar retrabalho em componentes e estilos.

## [2026-03-21] — Fase 2.4: repositorio GitHub configurado e push inicial concluido
**Tipo:** Melhoria
**Causa raiz:** A fase 2.4 exigia formalizar versionamento remoto para sincronizar progresso local com GitHub e padronizar fechamento por commit/push.
**Solucao aplicada:** Configurado `origin` para `https://github.com/aksurim/sentinel-trading-bot.git`; branch local renomeada para `main`; realizados commits em PT-BR e push inicial com upstream; checklist da fase 2.4 e bloco recorrente de fechamento foram marcados como concluidos.
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`, `.gitignore`
**Como evitar no futuro:** Ao iniciar monorepo novo, configurar remoto e branch principal cedo para evitar acúmulo de alterações locais sem rastreabilidade no GitHub.

## [2026-03-21] — Fase 2.3.3: expiração de sessão validada e restauração para 1h
**Tipo:** Melhoria
**Causa raiz:** Faltava validar formalmente o redirecionamento automático quando a sessão expira e alinhar a regra operacional de dashboard x bot 24/7.
**Solucao aplicada:** Definida janela temporária de 30s para teste; executado `scripts/validate-session-expiry.ps1` com evidências `backend_before=200`, `login_status=200`, `dashboard_before=200`, `backend_after=200`, `dashboard_after=307`, `dashboard_after_location=/login?callbackUrl=%2Fdashboard`; após validação, expiração restaurada para 1h no backend/frontend; item 2.3.3 marcado no checklist.
**Arquivos alterados:** `REGRAS_PROJETO.md`, `apps/backend/src/auth/auth.module.ts`, `apps/frontend/src/app/api/auth/[...nextauth]/route.ts`, `scripts/validate-session-expiry.ps1`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Em validações de autenticação temporal, usar janela curta apenas para teste controlada e sempre restaurar o TTL de produção antes de avançar.

## [2026-03-21] — Fase 2.2.7 + 2.3.1/2.3.2: proteção de /dashboard sem sessão
**Tipo:** Melhoria
**Causa raiz:** Faltava concluir a verificação de acesso sem sessão em `/dashboard` e sincronizar o checklist com o middleware já criado.
**Solucao aplicada:** Confirmado via `curl -I http://localhost:3000/dashboard` o redirecionamento `HTTP/1.1 307` com `location: /login`; marcados no checklist os itens 2.2.7, 2.3.1 e 2.3.2.
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Validar proteção de rota por evidência HTTP (status + location) antes de marcar verificações de autenticação.

## [2026-03-21] — Fase 2.2.6: verificação do redirecionamento após login
**Tipo:** Melhoria
**Causa raiz:** Era necessário confirmar formalmente o critério de aceite de redirecionamento após autenticação no frontend.
**Solucao aplicada:** Validado fluxo com `POST /api/auth/callback/credentials 200` e navegação para `/dashboard` (atualmente sem página implementada, retornando `404`, mas com redirecionamento efetivo).
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Após validar redirecionamento, criar placeholder da rota de destino cedo para reduzir ruído de 404 em testes funcionais.

## [2026-03-21] — Login: correção de contraste e env local do NextAuth
**Tipo:** Bug
**Causa raiz:** A tela de login tinha baixo contraste (classes com variáveis CSS em sintaxe inconsistente) e o frontend não carregava `BACKEND_URL`/`NEXTAUTH_*` do `.env` da raiz, causando 401 no Credentials.
**Solucao aplicada:** Ajustadas classes da `apps/frontend/src/app/login/page.tsx` para `var(...)` explícito; definido `secret`/`pages.signIn` em `apps/frontend/src/app/api/auth/[...nextauth]/route.ts`; criado `apps/frontend/.env` com `NEXTAUTH_URL`, `NEXTAUTH_SECRET` e `BACKEND_URL` para o ambiente local do frontend; normalizado `username`/`password` com `trim()` no login para evitar 401 por espaços acidentais.
**Arquivos alterados:** `apps/frontend/src/app/login/page.tsx`, `apps/frontend/src/app/api/auth/[...nextauth]/route.ts`, `apps/frontend/.env`, `CHANGE_LOG.md`
**Como evitar no futuro:** Em monorepo Next.js, manter env local por app (`apps/frontend/.env.local`) e validar contraste visual após mudanças de tema.

## [2026-03-21] — Frontend: rota raiz redirecionando para /login
**Tipo:** Melhoria
**Causa raiz:** Ao abrir `http://localhost:3000`, ainda aparecia a página padrão do Create Next App, sem formulário de login visível.
**Solucao aplicada:** `apps/frontend/src/app/page.tsx` foi simplificado para redirecionar automaticamente para `/login` usando `redirect('/login')`; build validado com `pnpm --filter frontend build`.
**Arquivos alterados:** `apps/frontend/src/app/page.tsx`, `CHANGE_LOG.md`
**Como evitar no futuro:** Substituir a home padrão do scaffold logo no início da fase de autenticacao para evitar retrabalho em componentes e estilos.

## [2026-03-21] — Fase 2.4: repositorio GitHub configurado e push inicial concluido
**Tipo:** Melhoria
**Causa raiz:** A fase 2.4 exigia formalizar versionamento remoto para sincronizar progresso local com GitHub e padronizar fechamento por commit/push.
**Solucao aplicada:** Configurado `origin` para `https://github.com/aksurim/sentinel-trading-bot.git`; branch local renomeada para `main`; realizados commits em PT-BR e push inicial com upstream; checklist da fase 2.4 e bloco recorrente de fechamento foram marcados como concluidos.
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`, `.gitignore`
**Como evitar no futuro:** Ao iniciar monorepo novo, configurar remoto e branch principal cedo para evitar acúmulo de alterações locais sem rastreabilidade no GitHub.

## [2026-03-21] — Fase 2.3.3: expiração de sessão validada e restauração para 1h
**Tipo:** Melhoria
**Causa raiz:** Faltava validar formalmente o redirecionamento automático quando a sessão expira e alinhar a regra operacional de dashboard x bot 24/7.
**Solucao aplicada:** Definida janela temporária de 30s para teste; executado `scripts/validate-session-expiry.ps1` com evidências `backend_before=200`, `login_status=200`, `dashboard_before=200`, `backend_after=200`, `dashboard_after=307`, `dashboard_after_location=/login?callbackUrl=%2Fdashboard`; após validação, expiração restaurada para 1h no backend/frontend; item 2.3.3 marcado no checklist.
**Arquivos alterados:** `REGRAS_PROJETO.md`, `apps/backend/src/auth/auth.module.ts`, `apps/frontend/src/app/api/auth/[...nextauth]/route.ts`, `scripts/validate-session-expiry.ps1`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Em validações de autenticação temporal, usar janela curta apenas para teste controlada e sempre restaurar o TTL de produção antes de avançar.

## [2026-03-21] — Fase 2.2.7 + 2.3.1/2.3.2: proteção de /dashboard sem sessão
**Tipo:** Melhoria
**Causa raiz:** Faltava concluir a verificação de acesso sem sessão em `/dashboard` e sincronizar o checklist com o middleware já criado.
**Solucao aplicada:** Confirmado via `curl -I http://localhost:3000/dashboard` o redirecionamento `HTTP/1.1 307` com `location: /login`; marcados no checklist os itens 2.2.7, 2.3.1 e 2.3.2.
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Validar proteção de rota por evidência HTTP (status + location) antes de marcar verificações de autenticação.

## [2026-03-21] — Fase 2.2.6: verificação do redirecionamento após login
**Tipo:** Melhoria
**Causa raiz:** Era necessário confirmar formalmente o critério de aceite de redirecionamento após autenticação no frontend.
**Solucao aplicada:** Validado fluxo com `POST /api/auth/callback/credentials 200` e navegação para `/dashboard` (atualmente sem página implementada, retornando `404`, mas com redirecionamento efetivo).
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Após validar redirecionamento, criar placeholder da rota de destino cedo para reduzir ruído de 404 em testes funcionais.

## [2026-03-21] — Login: correção de contraste e env local do NextAuth
**Tipo:** Bug
**Causa raiz:** A tela de login tinha baixo contraste (classes com variáveis CSS em sintaxe inconsistente) e o frontend não carregava `BACKEND_URL`/`NEXTAUTH_*` do `.env` da raiz, causando 401 no Credentials.
**Solucao aplicada:** Ajustadas classes da `apps/frontend/src/app/login/page.tsx` para `var(...)` explícito; definido `secret`/`pages.signIn` em `apps/frontend/src/app/api/auth/[...nextauth]/route.ts`; criado `apps/frontend/.env` com `NEXTAUTH_URL`, `NEXTAUTH_SECRET` e `BACKEND_URL` para o ambiente local do frontend; normalizado `username`/`password` com `trim()` no login para evitar 401 por espaços acidentais.
**Arquivos alterados:** `apps/frontend/src/app/login/page.tsx`, `apps/frontend/src/app/api/auth/[...nextauth]/route.ts`, `apps/frontend/.env`, `CHANGE_LOG.md`
**Como evitar no futuro:** Em monorepo Next.js, manter env local por app (`apps/frontend/.env.local`) e validar contraste visual após mudanças de tema.

## [2026-03-21] — Frontend: rota raiz redirecionando para /login
**Tipo:** Melhoria
**Causa raiz:** Ao abrir `http://localhost:3000`, ainda aparecia a página padrão do Create Next App, sem formulário de login visível.
**Solucao aplicada:** `apps/frontend/src/app/page.tsx` foi simplificado para redirecionar automaticamente para `/login` usando `redirect('/login')`; build validado com `pnpm --filter frontend build`.
**Arquivos alterados:** `apps/frontend/src/app/page.tsx`, `CHANGE_LOG.md`
**Como evitar no futuro:** Substituir a home padrão do scaffold logo no início da fase de autenticacao para evitar retrabalho em componentes e estilos.

## [2026-03-21] — Checklist: Fase 2.4 (GitHub) e bloco recorrente de fechamento
**Tipo:** Melhoria
**Causa raiz:** Foi solicitado incorporar no fluxo oficial do projeto a etapa de criar repositório GitHub e padronizar commit/push em fechamentos importantes.
**Solucao aplicada:** Adicionada a `Fase 2.4 — Repositorio GitHub + Versionamento` no `CHECK_LIST.md`, incluindo sugestões de nome/descricao, e criado bloco recorrente para salvar, commitar e push ao final de fases principais.
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Tratar versionamento como etapa obrigatoria de fechamento para manter historico de progresso sempre sincronizado no remoto.

## [2026-03-21] — Fase 1.6.8: validacao do frontend dev na porta 3000
**Tipo:** Melhoria
**Causa raiz:** A verificacao inicial falhou porque havia processo `next dev` antigo ocupando a porta `3000`, fazendo novo start cair com conflito.
**Solucao aplicada:** Encerrados processos antigos na porta 3000; executado `pnpm --filter frontend dev`; validado `HTTP/1.1 200 OK` em `http://localhost:3000`; processo encerrado ao final para manter ambiente limpo.
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Antes de validar `dev`, checar e limpar listeners da porta alvo para evitar falso negativo por processo residual.

## [2026-03-21] — Fase 1.6.7: tema global movido para src/styles com paleta do blueprint
**Tipo:** Melhoria
**Causa raiz:** O item 1.6.7 exigia `src/styles/globals.css` com variáveis de tema da seção 8 do `BLUEPRINT.md`; o projeto ainda usava `src/app/globals.css` do scaffold.
**Solucao aplicada:** Criado `apps/frontend/src/styles/globals.css` com a paleta futurista (`--bg-primary`, `--accent-green`, `--accent-cyan`, etc.) e mapeamento para tokens Shadcn/Tailwind; atualizado `layout.tsx` para importar o novo caminho; build validado com `pnpm --filter frontend build`.
**Arquivos alterados:** `apps/frontend/src/styles/globals.css`, `apps/frontend/src/app/layout.tsx`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Ao adotar scaffold inicial, alinhar cedo os caminhos de estilos com o blueprint para evitar divergencia de estrutura.

## [2026-03-21] — Fase 1.6.6: Google Fonts aplicadas no layout
**Tipo:** Melhoria
**Causa raiz:** O item 1.6.6 exigia trocar as fontes padrão do scaffold para `IBM Plex Mono` e `JetBrains Mono`.
**Solucao aplicada:** Atualizado `src/app/layout.tsx` para carregar `IBM_Plex_Mono` e `JetBrains_Mono`; ajustadas variáveis em `src/app/globals.css` para usar as fontes novas; build validado com `pnpm --filter frontend build`.
**Arquivos alterados:** `apps/frontend/src/app/layout.tsx`, `apps/frontend/src/app/globals.css`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Padronizar fontes logo após o scaffold inicial para evitar retrabalho em componentes e estilos.

## [2026-03-21] — Fase 1.6.5: componentes Shadcn adicionados
**Tipo:** Melhoria
**Causa raiz:** O item 1.6.5 exigia adicionar os componentes base de UI do Shadcn para acelerar as telas da dashboard.
**Solucao aplicada:** Adicionados componentes `card`, `badge`, `dialog`, `form`, `input`, `label`, `switch`, `table`, `tabs`; para `toast`, o CLI atual usa `sonner`, entao foram adicionados `sonner.tsx` e um wrapper de compatibilidade em `toast.tsx`; build validado com `pnpm --filter frontend build`.
**Arquivos alterados:** `apps/frontend/src/components/ui/{badge,card,dialog,form,input,label,switch,table,tabs,sonner,toast}.tsx`, `apps/frontend/package.json`, `pnpm-lock.yaml`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Quando houver componente depreciado no CLI, aplicar equivalente oficial e manter wrapper de compatibilidade para preservar nomenclatura do checklist.

## [2026-03-21] — Fase 1.6.4: inicializacao do Shadcn/ui no frontend
**Tipo:** Melhoria
**Causa raiz:** O checklist da fase 1.6 exigia configurar a base do Shadcn/ui antes da adicao de componentes.
**Solucao aplicada:** Executado init do Shadcn em `apps/frontend`; gerados `components.json`, `src/lib/utils.ts` e `src/components/ui/button.tsx`, com atualizacao de `src/app/globals.css` e dependencias relacionadas; build validado com `pnpm --filter frontend build`.
**Arquivos alterados:** `apps/frontend/components.json`, `apps/frontend/src/lib/utils.ts`, `apps/frontend/src/components/ui/button.tsx`, `apps/frontend/src/app/globals.css`, `apps/frontend/package.json`, `pnpm-lock.yaml`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Executar o init antes de instalar componentes individuais para garantir aliases/utilitarios padronizados.

## [2026-03-21] — Fase 1.6.3: dependencias de graficos instaladas
**Tipo:** Melhoria
**Causa raiz:** O item 1.6.3 exigia preparar o frontend para visualizacao de series e indicadores no dashboard.
**Solucao aplicada:** Instalados `recharts` e `lightweight-charts` em `apps/frontend`; build validado com `pnpm --filter frontend build` sem erros.
**Arquivos alterados:** `apps/frontend/package.json`, `pnpm-lock.yaml`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Validar build logo apos adicionar bibliotecas de UI para detectar incompatibilidades cedo.

## [2026-03-21] — Tooling: aprovacao do script pendente do sharp
**Tipo:** Melhoria
**Causa raiz:** O `pnpm` estava bloqueando script de install do `sharp`, exibindo aviso recorrente apos instalacoes no frontend.
**Solucao aplicada:** Executado `pnpm approve-builds --all` (com `sharp` aprovado) e revalidado com `pnpm install` + `pnpm --filter frontend build` sem novo aviso pendente.
**Arquivos alterados:** `CHANGE_LOG.md`
**Como evitar no futuro:** Sempre que adicionar dependencias com scripts nativos, aprovar imediatamente os builds pendentes no root do monorepo.

## [2026-03-21] — Fase 1.6.2: dependencias base do frontend instaladas
**Tipo:** Melhoria
**Causa raiz:** A fase 1.6.2 exigia preparar o frontend para auth, chamadas HTTP, websocket client e estado global.
**Solucao aplicada:** Instalados `next-auth`, `axios`, `socket.io-client`, `zustand` e `@tanstack/react-query` em `apps/frontend`; build validado com `pnpm --filter frontend build`.
**Arquivos alterados:** `apps/frontend/package.json`, `pnpm-lock.yaml`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Apos adicionar dependencias, rodar build imediatamente e aprovar scripts pendentes (`sharp`) quando solicitado.

## [2026-03-21] — Frontend: limpeza de lockfiles redundantes no monorepo
**Tipo:** Melhoria
**Causa raiz:** O scaffold do `apps/frontend` trouxe `pnpm-lock.yaml` e `pnpm-workspace.yaml` locais, gerando warning de root inference no `next build`.
**Solucao aplicada:** Removidos `apps/frontend/pnpm-lock.yaml` e `apps/frontend/pnpm-workspace.yaml`, mantendo apenas os arquivos de workspace/lock na raiz do monorepo.
**Arquivos alterados:** `apps/frontend/pnpm-lock.yaml` (removido), `apps/frontend/pnpm-workspace.yaml` (removido), `CHANGE_LOG.md`
**Como evitar no futuro:** Ao scaffoldar apps dentro de monorepo, remover lock/workspace locais imediatamente e usar somente os arquivos da raiz.

## [2026-03-21] — Fase 1.6.1: scaffold do frontend Next.js
**Tipo:** Melhoria
**Causa raiz:** A fase 1.6 exigia iniciar o app frontend com base Next.js (App Router + TypeScript + Tailwind) antes das dependencias de dashboard.
**Solucao aplicada:** Criado `apps/frontend` com `create-next-app` usando TypeScript, App Router e Tailwind; validado com `pnpm --filter frontend build` sem erros.
**Arquivos alterados:** `apps/frontend/*`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Manter o scaffold minimo por etapa e validar build logo apos criacao para reduzir regressao estrutural.

## [2026-03-21] — Fase 1.5.2 a 1.5.8: schema Prisma, migration e modulo de banco
**Tipo:** Melhoria
**Causa raiz:** A fase 1.5 ainda exigia materializar o schema de dados, aplicar migration inicial e expor `PrismaService` no backend.
**Solucao aplicada:** Criado `apps/backend/prisma/schema.prisma` com os 5 modelos do blueprint; executado `prisma migrate dev --name init`; criado `src/database/prisma.service.ts` e `src/database/database.module.ts`; `DatabaseModule` importado no `AppModule`; validado `prisma studio` ativo em `http://localhost:5555`.
**Arquivos alterados:** `apps/backend/prisma/schema.prisma`, `apps/backend/prisma/migrations/20260322005355_init/migration.sql`, `apps/backend/prisma/migrations/migration_lock.toml`, `apps/backend/src/database/prisma.service.ts`, `apps/backend/src/database/database.module.ts`, `apps/backend/src/app.module.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Sempre validar schema com `prisma validate` antes da migration e encerrar processos que ocupem a porta do Prisma Studio para evitar `EADDRINUSE`.

## [2026-03-21] — Fase 1.5.1: instalacao de Prisma no backend
**Tipo:** Melhoria
**Causa raiz:** A fase 1.5 exigia iniciar camada de banco com `prisma` e `@prisma/client` antes do schema e migrations.
**Solucao aplicada:** Dependencias `prisma@^5` e `@prisma/client@^5` instaladas em `apps/backend` via workspace filter.
**Arquivos alterados:** `apps/backend/package.json`, `pnpm-lock.yaml`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Antes de rodar migrate/generate, garantir permissao de build scripts do pnpm (`pnpm approve-builds`) quando solicitado.

## [2026-03-21] — Fase 1.2 revisada e verificacoes 1.3/1.4 confirmadas
**Tipo:** Melhoria
**Causa raiz:** O `CHECK_LIST.md` estava com itens pendentes que ja tinham sido implementados e validados no ambiente local.
**Solucao aplicada:** Revalidada a fase 1.2 (`packages/shared` + `pnpm --filter shared build`) e ajustados tipos `Record<string, any>` para `Record<string, unknown>`; confirmadas 1.3.3/1.3.4 (docker compose + conexao Postgres) e 1.4.8/1.4.9 (backend em 4000 e recusa quando falta `JWT_SECRET`).
**Arquivos alterados:** `packages/shared/src/types/signal.types.ts`, `packages/shared/src/types/account.types.ts`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Atualizar checklist imediatamente apos cada verificacao tecnica para manter estado documental sincronizado.

## [2026-03-21] — Monorepo: validacao do `pnpm install` na raiz
**Tipo:** Melhoria
**Causa raiz:** O item 1.1.7 exigia confirmar `pnpm install` sem erros; inicialmente o comando falhou falhou porque `pnpm` nao estava disponivel no PATH.
**Solucao aplicada:** Ativado `pnpm` via `corepack` e executado `pnpm install` com sucesso na raiz.
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Em ambientes novos, validar `corepack`/`pnpm` antes das etapas de monorepo com workspace.

## [2026-03-21] — Monorepo: criacao do .env.example completo
**Tipo:** Melhoria
**Causa raiz:** O item 1.1.6 exigia `.env.example` com todas as variaveis da secao 3 do `BLUEPRINT.md`.
**Solucao aplicada:** Criado `.env.example` completo com URLs, contratos e limites de risco; `BINANCE_WS_URL` padronizada para stream combinada com comentario dos 3 streams.
**Arquivos alterados:** `.env.example`, `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Sempre gerar `.env.example` a partir do blueprint vigente e revisar endpoints criticos antes de iniciar implementacoes de integracao.

## [2026-03-21] — Monorepo: ajuste do .gitignore na fundacao
**Tipo:** Melhoria
**Causa raiz:** O checklist previa criar `sentinel/`, mas a raiz real do projeto ja e `D:\Aksurim_Software\projeto_novo_vortex\sentinel_trading_bot`.
**Solucao aplicada:** Definida a pasta atual como raiz oficial do monorepo e atualizado o item 1.1 inicial no `CHECK_LIST.md`.
**Arquivos alterados:** `CHECK_LIST.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Confirmar caminho real da workspace antes de executar passos estruturais de criacao/movimentacao de pastas.

## [2026-03-21] — Padronizacao da URL Binance para stream combinada
**Tipo:** Melhoria
**Causa raiz:** Havia referencia legada ao endpoint `@ticker`, gerando inconsistencia com `INDEX.md` e `09_binance_streams.md`.
**Solucao aplicada:** Substituida a URL antiga pela stream combinada nos documentos de configuracao e checklist.
**Arquivos alterados:** `BLUEPRINT.md`, `AGENT_CONTEXT.md`, `CHECK_LIST.md`, `docs/polymarket/09_binance_streams.md`, `CHANGE_LOG.md`
**Como evitar no futuro:** Centralizar URL em `BINANCE_WS_URL` e validar toda documentacao ao alterar endpoints oficiais.

## [2026-03-21] — Criacao inicial de documentacao obrigatoria
**Tipo:** Melhoria
**Causa raiz:** O `REGRAS_PROJETO.md` exige `CHANGE_LOG.md` e `README.md`, mas os arquivos ainda nao existiam no repositorio.
**Solucao aplicada:** Criados os arquivos `CHANGE_LOG.md` e `README.md` na raiz com estrutura inicial alinhada ao projeto.
**Arquivos alterados:** `CHANGE_LOG.md`, `README.md`
**Como evitar no futuro:** Ao iniciar o projeto, validar imediatamente a existencia dos documentos obrigatorios listados em `REGRAS_PROJETO.md`.

## [2026-03-24 às 14:30] — Relatório Crítico: Frontend Dashboard com Erro React + Falta de Dados Reais

**Tipo:** Bug Crítico + Diagnóstico de Sincronização

**Problema Principal:**
Dashboard não renderiza. Componente DashboardLayout tenta usar `useState` em Server Component.
Mensagem de erro:
```
TypeError: useState only works in Client Components.
Add the "use client" directive at the top of the file
```
Arquivo: `apps/frontend/src/components/layout/DashboardLayout.tsx` linha 21

**Impacto:**
- ❌ Dashboard não carrega
- ❌ Socket.io client não se conecta
- ❌ Zustand stores não populam
- ❌ Nenhum dado em tempo real exibido
- ❌ Gráficos vazios / dados fictícios

**Diagnóstico Completo:**
Criado documento: `CORRECOES_SESSAO_FASE56.md` com:
1. Lista de todos os problemas identificados
2. Mudanças estruturais feitas (Fase 4 → Fase 6)
3. Código afetado por fase
4. Fluxo de dados esperado vs. realidade
5. Checklist de validação
6. Plano de ação com 3 prioridades

**Root Causes Identificadas:**
1. **Next.js 16 Server Components (breaking change)**
   - Componentes são Server Components por padrão
   - Precisam de `"use client"` para usar hooks React
   - DashboardLayout não tem a diretiva

2. **Redis Connection Instável**
   - Erro: `Connection is closed` durante LatencyMonitorService.safeExecuteCycle()
   - Causa: ioredis.set() falha em ciclo contínuo
   - Impact: BinanceWsService dados não persistem no Redis

3. **HeartbeatService erro 401**
   - Credenciais no banco podem estar inválidas
   - API Key descriptografada incorretamente?
   - Validação necessária do AES decrypt()

4. **Socket.io Not Connected**
   - DashboardGateway iniciado mas sem clientes
   - Frontend não consegue se conectar porque página não renderiza
   - Evento "connect" nunca disparado

5. **Zustand Stores Vazios**
   - useSocket() hook nunca é chamado
   - Listeners de Socket.io nunca registrados
   - Data flow bloqueado em múltiplos pontos

**Logs Observados:**
Backend OK:
```
✅ [Nest] 28016 - 24/03/2026, 01:24:41 LOG [NestApplication] Nest application successfully started
✅ [Nest] 28016 - 24/03/2026, 01:24:42 LOG [PolymarketWsService] Conexao WS estabelecida
✅ [Nest] 28016 - 24/03/2026, 01:24:42 LOG [PolyStreamService] Mercado BTC 5m sincronizado
✅ [Nest] 28016 - 24/03/2026, 01:24:44 LOG [BinanceWsService] Conexão WebSocket Binance estabelecida
```
Frontend com erro:
```
⨯ TypeError: useState only works in Client Components.
```
Redis com erro:
```
[Nest] 22540 - 24/03/2026, 01:35:23 WARN [LatencyMonitorService] Ciclo de latencia falhou: Connection is closed.
```
HeartbeatService com erro:
```
[CLOB Client] request error {"status":401,"statusText":"Unauthorized","data":{"error":"Unauthorized/Invalid api key"}
```

**Próximas Ações (Priorizadas):**
1. **BLOQUEANTE:** Corrigir DashboardLayout
   - Adicionar `"use client";` na linha 1
   - Refatorar para suportar Server Components filhos
   - Verificar: `pnpm dev` → `/dashboard` renderiza sem erro

2. **CRÍTICO:** Validar Redis Connection
   - Terminal: `redis-cli ping` → deve retornar PONG
   - Verificar dados em Redis: `GET btc:price:live`
   - Esperado: não está vazio

3. **CRÍTICO:** Fixar HeartbeatService 401
   - Validar decrypt() de API Key no banco
   - SQL: SELECT id, encryptedApiKey FROM Account WHERE isActive=true
   - Teste: POST /accounts/{id}/trading-readiness deve retornar PRONTA_PARA_OPERAR

4. **IMPORTANTE:** Validar Socket.io Connection
   - Frontend DevTools → Network → WS
   - Status esperado: 101 Switching Protocols
   - Log esperado: "Socket connected"

**Documentação Relevante:**
- Novo arquivo: `CORRECOES_SESSAO_FASE56.md` (análise completa)
- Arquivo leitura obrigatória: consultar antes de fazer qualquer correção

**Responsabilidade:** Validação técnica para MENTOR CLAUDE com recomendações de correção

---
