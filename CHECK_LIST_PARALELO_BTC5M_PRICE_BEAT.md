# CHECK_LIST_PARALELO_BTC5M_PRICE_BEAT
## Trilha paralela (prioridade temporaria antes do CHECK_LIST oficial)

> Objetivo: validar e integrar, com evidencia real, os campos de **Current Price** e **Price to Beat** para BTC 5m (Polymarket + Binance), incluindo regra de gate operacional.
>
> Regra desta trilha: **nao avancar para o `CHECK_LIST.md` oficial enquanto este documento tiver itens pendentes**.
>
> Escopo: observabilidade, captura de meta, exibicao em dashboard e simulacao (sem ordem real).

---

## P0 - Alinhamento de regra e contrato de dados

- [x] Confirmar regra funcional da janela BTC 5m:
  - [x] `priceToBeatPolymarket` = primeiro tick Chainlink com `timestamp >= startDate` do mercado ativo
  - [x] Marco visual de captura esperado no countdown da UI: `4:56`
  - [x] Se o bot iniciar no meio do mercado, **nao operar** ate virar o proximo mercado e recapturar metas
- [x] Definir contrato unico de payload (backend -> frontend):
  - [x] `marketId`, `slug`, `startDate`, `endDate`
  - [x] `currentPricePolymarket`, `priceToBeatPolymarket`, `deltaPolymarket`
  - [x] `currentPriceBinance`, `priceToBeatBinance`, `deltaBinance`
  - [x] `capturedAtPolymarket`, `capturedAtBinance`, `sources`, `isWindowReady`
- [x] Definir formula oficial de delta (padrao unico):
  - [x] `deltaPolymarket = currentPricePolymarket - priceToBeatPolymarket`
  - [x] `deltaBinance = currentPriceBinance - priceToBeatBinance`

Referencia formal do P0: `docs/estrategias/BTC5M_CONTRATO_PRICE_BEAT.md`

**Verificar:** contrato aprovado e documentado antes de codar integracoes.

---

## P1 - Backend: captura confiavel de mercado e meta Polymarket

- [x] Revisar e consolidar logica do script `apps/backend/scripts/verify-btc5m-chainlink-threshold.ts` para uso produtivo
- [x] Criar/ajustar servico backend para manter estado atual da janela BTC 5m:
  - [x] mercado ativo (id/slug/start/end)
  - [x] current price chainlink ao vivo
  - [x] beat capturado no primeiro tick `>= startDate`
- [x] Persistir estado em cache (Redis) com chave versionada por mercado
- [x] Garantir rollover limpo:
  - [x] ao trocar mercado, resetar beat anterior
  - [x] impedir reutilizacao de metrica da janela antiga

**Verificar:**
- [x] mercado do backend bate com mercado mostrado na Polymarket
- [x] current price acompanha em tempo real
- [x] beat capturado uma unica vez por janela

---

## P2 - Backend: captura de meta Binance sincronizada com janela Polymarket

- [x] Definir gatilho de captura Binance no inicio efetivo da mesma janela Polymarket (marco visual 4:56)
- [x] No gatilho, registrar `priceToBeatBinance` (snapshot unico por janela)
- [x] Continuar stream Binance para `currentPriceBinance` em tempo real
- [x] Calcular `deltaBinance` continuamente com base na meta capturada
- [x] Tratar cenarios de atraso/queda de WS com fallback e log claro

**Verificar:**
- [x] `priceToBeatBinance` capturado uma unica vez por mercado
- [x] sem drift de mercado (meta Binance da janela A nunca aparece na janela B)

---

## P3 - Backend -> Frontend: publicacao em tempo real

- [x] Expandir evento de dashboard/socket com novos campos do contrato P0
- [x] Garantir que payload sempre carregue `marketId` e timestamps de origem
- [x] Expor indicador de prontidao da janela: `isWindowReady`
- [x] Incluir motivo de bloqueio quando nao pronto (ex.: `AGUARDANDO_NOVA_JANELA`, `AGUARDANDO_CAPTURA_BEAT`)

**Verificar:**
- [x] frontend recebe payload completo sem `undefined` critico
- [x] mudanca de mercado atualiza os cards sem reload

---

## P4 - Frontend: cards com Current, Beat e Deltas

- [x] Card Estrategia/Orderbook Polymarket:
  - [x] exibir `Current Price` ao vivo
  - [x] exibir `Price to Beat` da janela
  - [x] exibir `Delta Polymarket` com sinal (+/-)
  - [x] exibir status visual de captura (`capturado`/`pendente`)
- [x] Card BTC/Binance (grafico/velas):
  - [x] exibir `Current Price` ao vivo
  - [x] exibir `Price to Beat Binance` da mesma janela
  - [x] exibir `Delta Binance` com sinal (+/-)
  - [x] exibir referencia de horario de captura
- [x] UX de seguranca:
  - [x] quando janela nao pronta, mostrar aviso claro: "Aguardando proxima janela para operar"

**Verificar:**
- [x] valores visiveis em ambos os cards, coerentes com backend
- [x] ao virar mercado, metas antigas somem e novos campos reiniciam

---

## P4.5 - Coletor analitico (2-3 mercados) para calibracao da Estrategia 1

- [x] Criar script de coleta com recorte de janela `4:00 -> 1:15` (sem ordens)
- [x] Registrar por amostra: deltas Polymarket/Binance, gap e status de prontidao
- [x] Registrar movimento de orderbook (spread, midpoint, depth top5, imbalance e variacoes)
- [x] Gerar saida em dois artefatos: `summary` + `raw` em `apps/backend/tmp/`
- [x] Executar coleta real em 2-3 mercados consecutivos
- [x] Revisar resultado e definir limiares iniciais da Estrategia 1

**Verificar:**
- [x] arquivos de saida foram gerados sem falhas
- [x] cada mercado coletado contem amostras no recorte `4:00 -> 1:15`
- [x] gaps e movimento de book possuem massa de dados suficiente para decisao GO/NO-GO da estrategia

Referencia formal da estrategia calibrada: `docs/estrategias/BTC5M_ESTRATEGIA1_V1.md`

Decisao desta etapa: **GO para implementar cerebro simples v1 em DRY_RUN**.

## P5 - Gate operacional (sem operar no meio da janela)

- [x] Implementar regra de bloqueio no motor de estrategia:
  - [x] se iniciou no meio do mercado, bloquear novas entradas
  - [x] liberar somente quando `isWindowReady=true` na nova janela
- [x] Registrar logs de decisao do gate (motivo + mercado)
- [x] Garantir que comportamento vale para DRY_RUN e futuro modo real

**Verificar:**
- [x] teste de inicio no meio da janela -> sem operacao
- [x] teste apos virada + capturas validas -> operacao permitida

---

## P6 - Simulacao controlada (DRY_RUN)

- [x] Executar bateria de simulacao com evidencias:
  - [x] cenario A: start antes da janela
  - [x] cenario B: start no meio da janela
  - [x] cenario C: rollover com recaptura correta de metas
- [x] Validar consistencia Polymarket vs Binance (current/beat/delta)
- [x] Coletar logs e snapshots para aprovacao
- [x] Documentar resultado final em `CHANGE_LOG.md`

**Verificar (GO/NO-GO):**
- [x] GO se todos os criterios passarem sem inconsistencias de janela
- [x] NO-GO se houver drift de mercado, beat incorreto ou gate furado

---

## Encerramento desta trilha paralela

- [x] Atualizar `CHANGE_LOG.md` com causa raiz, correcao e evidencia
- [x] Marcar itens concluidos deste checklist paralelo
- [x] Somente apos 100% concluido, retomar proximo item pendente do `CHECK_LIST.md` oficial

