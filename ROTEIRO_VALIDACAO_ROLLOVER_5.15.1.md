# ROTEIRO_VALIDACAO_ROLLOVER_5.15.1

## Objetivo
Executar a correcao do rollover de forma controlada, com evidencia real de logs antes de cada patch.

## Fontes de verdade
- `CORRECAO_ROLLOVER_BUG.md`
- `CHECK_LIST.md` (itens 5.15.2 e 5.15.3)
- `REGRAS_PROJETO.md`

## Regra de ouro
Nao avancar para o proximo patch sem apresentar os logs reais da etapa atual.

## Sequencia obrigatoria
1. Aplicar instrumentacao (BLOCO 2) nos arquivos definidos.
2. Subir backend e observar 1 virada real BTC 5min.
3. Coletar logs e confirmar diagnostico.
4. Aplicar PATCH 1 (`waitForSnapshot`).
5. Verificar `apps/frontend/src/store/marketOrderbookStore.ts` e aplicar PATCH 2 se necessario.
6. Aplicar PATCH 3 apenas se STALE persistir.
7. Validar 3 viradas consecutivas sem STALE persistente.
8. Commit somente apos 3 viradas limpas.

## Evidencias obrigatorias por etapa

### Etapa A - Instrumentacao
- Backend: logs `[WS:book]`, `[WS:bba]`, `[ROLLOVER:check]`, `[GW:orderbook] SKIP`.
- Frontend: `console.debug('[Socket:orderbook]', ...)` recebendo payload.

### Etapa B - Diagnostico sem patch
- Log de reconexao/subscricao na virada.
- Confirmacao se snapshot chega ou nao em ate 15s.

### Etapa C - PATCH 1
- Log esperado: `[ROLLOVER] Snapshot status: YES=true NO=true`.
- Se `false` apos 15s, manter bloqueio e investigar.

### Etapa D - PATCH 2 (condicional)
- Confirmar ausencia de TypeError no navegador.
- Confirmar funcoes usadas pelo `useSocket.ts` no store real.

### Etapa E - PATCH 3 (condicional)
- Aplicar apenas se STALE persistir apos PATCH 1/2.
- Validar que frontend fica em transicao e nao congela em STALE persistente.

## Protocolo de virada (resumo)
- `t-30s`: card ativo e atualizando.
- `t=0`: reconexao + nova subscricao.
- `t+5s`: snapshot chegou.
- `t+10s`: novo marketId com bid/ask vivos.
- `t+30s`: sem SKIP persistente no backend.
- `t+60s`: 3 ciclos de 2s com atualizacao continua.

## Criterio de aceite
- 3 viradas reais consecutivas limpas.
- Sem restart manual.
- Sem STALE persistente.
- Sem erro de runtime frontend ligado a store/socket.

## Criterio de bloqueio
Se qualquer item acima falhar, `5.2.15` permanece bloqueado.

