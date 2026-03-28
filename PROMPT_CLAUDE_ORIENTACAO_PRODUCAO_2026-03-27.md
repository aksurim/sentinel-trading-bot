# PROMPT PARA IA MENTORA (CLAUDE) - ORIENTACAO DE PRODUCAO

## Contexto geral
Projeto: Sentinel Trading Bot
Objetivo atual: estabilizar operacao de 1 mercado (BTC Up/Down 5m) com qualidade de execucao, telemetria clara e seguranca.

Repositorio local:
`D:\Aksurim_Software\projeto_novo_vortex\sentinel_trading_bot`

Importante:
- Temos documentacao oficial da Polymarket em `docs/polymarket/`.
- Voce (Claude) tambem tem como referencia o anexo historico `polymarket-2026.zip`, com documentos oficiais em varias pastas/subpastas.
- Precisamos orientacao com foco em precisao e risco operacional minimo.

---

## Estado atual da producao (resumo objetivo)

### Fases concluidas
- Fase 1, 2, 3 e 4: concluidas.
- Fase 5: avancada, com gates criticos de pre-ordem real ja tratados (5.14 e 5.15 em grande parte).
- Fase 6: dashboard funcional em boa parte (overview, sinais, latencia, log terminal, estrategias), ainda com verificacoes finais de performance e seguranca.

### O que ja esta funcionando
- WebSocket Binance com atualizacao de preco e cache Redis.
- WebSocket Polymarket com reconexao e rollover de mercado BTC 5m sem restart manual.
- Heartbeat por conta ativa.
- Orderbook no frontend com janela ET, countdown, deteccao de stale e estado de transicao "Atualizando mercado...".
- Configuracao de estrategia persistida em banco (por conta + strategyId + marketKey quando aplicavel).
- DRY_RUN com trilha de auditoria para analise operacional.

### Decisao operacional atual
- Foco total em mercado unico (BTC 5m).
- Upgrade para multi-mercado foi adiado para fase futura (6.7) apos estabilizacao completa.
- Gate de producao segue trilha canonica do CHECK_LIST (`C0 -> C1 -> C2 -> C3 -> C4`).
- `5.2.15` so pode ser liberado com evidencias de simulacao (2h, 24h, 48h) e auditoria de `priceSource='polymarket:midpoint'`.

---

## Arquivos-chave para sua analise

### Governanca e plano
1. `REGRAS_PROJETO.md`
2. `BLUEPRINT.md`
3. `CHECK_LIST.md`
4. `AGENT_CONTEXT.md`
5. `CHANGE_LOG.md`
6. `NORTE_ARQUITETURAL.md`
7. `ROTEIRO_VALIDACAO_5.2.15.md`

### Backend principal
- `apps/backend/src/polymarket/poly-stream.service.ts`
- `apps/backend/src/polymarket/websocket.service.ts`
- `apps/backend/src/polymarket/binance-ws.service.ts`
- `apps/backend/src/dashboard/dashboard.gateway.ts`
- `apps/backend/src/executor/executor.service.ts`
- `apps/backend/src/executor/risk.service.ts`
- `apps/backend/src/executor/heartbeat.service.ts`
- `apps/backend/src/strategies/btc5min/btc5min.strategy.ts`
- `apps/backend/src/strategies/btc5min/btc5min.analyzer.ts`
- `apps/backend/src/strategies/btc5min/latency-monitor.service.ts`
- `apps/backend/src/strategies/btc5min/oracle-tracker.service.ts`
- `apps/backend/src/strategies/btc5min/exit-manager.service.ts`
- `apps/backend/src/strategies/strategy-config.service.ts`

### Frontend principal
- `apps/frontend/src/hooks/useSocket.ts`
- `apps/frontend/src/components/dashboard/MarketOrderbookCard.tsx`
- `apps/frontend/src/components/dashboard/LatencyPanel.tsx`
- `apps/frontend/src/components/dashboard/SignalFeed.tsx`
- `apps/frontend/src/components/terminal/LogTerminal.tsx`
- `apps/frontend/src/app/dashboard/strategies/page.tsx`

### Scripts operacionais
- `scripts/start-dev-all-safe.ps1`
- `scripts/start-backend-dev-safe.ps1`
- `scripts/start-frontend-dev-safe.ps1`
- `scripts/verify-release-allowance-readiness.ps1`
- `scripts/verify-get-accounts-no-secrets.ps1`
- `scripts/validate-session-expiry.ps1`
- `scripts/collect-claude-context.ps1` (novo, para gerar log tecnico consolidado)

---

## Log tecnico para anexar na sua analise
Geramos (ou vamos gerar) um arquivo temporario de diagnostico com logs e valores:
- `tmp/claude-context-YYYYMMDD-HHMMSS.log`

Esse log inclui:
- status git/branch/commit
- status Docker/ports
- valores de chaves Redis criticas (preco, lag, oracle)
- resumo de logs backend/frontend
- eventos-chave extraidos (heartbeat, sincronizacao de mercado, warnings/errors)

Comando para gerar:
```powershell
Set-Location "D:\Aksurim_Software\projeto_novo_vortex\sentinel_trading_bot"
powershell -ExecutionPolicy Bypass -File scripts/collect-claude-context.ps1
```

---

## Duvidas criticas (responder com prioridade)

### 1) Nonce/ID sequencial em requisicoes de ordem (Polymarket)
Pergunta objetiva:
- Ao executar acoes de requerimento dentro da Polymarket (ordens/cancelamentos/fluxo de execucao), precisamos de um ID sequencial exato?

Contexto importante:
- Nossas contas sao criadas diretamente na Polymarket (proxy/safe), nao por wallet externa como Metamask para o fluxo principal.
- No historico do projeto, ja usamos `nonce="0"` no payload de ordem com `salt` aleatorio por ordem (seguindo entendimento anterior).

Precisamos de confirmacao oficial com base na documentacao 2026:
- Onde sequencialidade e obrigatoria?
- Onde basta unicidade por salt?
- Existe diferenca de comportamento para contas proxy/safe (signatureType=2)?

### 2) Gate final para validar 5.2.15 sem ambiguidade
Queremos um checklist objetivo (go/no-go) para liberar 1 ordem real com risco minimo.
Solicitamos:
- precondicoes exatas
- metricas de aceite
- metricas de abort
- evidencias minimas que devemos salvar no log

### 3) Melhorias de taxa de acerto (rate) sem aumentar risco
Com base no estado atual (lag monitor + oracle tracker + orderbook + filtro de preco), quais 3 melhorias de maior impacto e menor risco tecnico voce recomenda para curto prazo?

---

## Proximos passos sugeridos (validar se concorda)
1. Fechar C1 (correcoes do cerebro) e C2 (telemetria minima obrigatoria).
2. Executar C3 em camadas: T1-T5, janela 2h, depois 24h e 48h.
3. Com evidencias consolidadas, executar C4 (`5.2.15`) com stake de $1 e operador presente.
4. So depois disso, discutir C5 / evolucao multi-mercado (6.7).

Se voce discordar da ordem, proponha uma sequencia melhor com justificativa tecnica.

---

## Pedido final
Quero sua orientacao como arquiteto mentor:
- validar o que esta correto,
- apontar onde ainda ha risco real,
- e passar um plano curto, objetivo e executavel para chegarmos em operacao confiavel.

Se precisar de mais arquivos, logs, saidas de comando, queries de banco ou capturas de tela, liste exatamente o que devo enviar.

