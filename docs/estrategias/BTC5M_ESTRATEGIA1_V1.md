# BTC5M_ESTRATEGIA1_V1
## Regra inicial do cerebro simples (analise + acao)

> Baseado na coleta real da trilha paralela (2 mercados) e no comportamento cotidiano observado pelo operador.
> Objetivo: operar por momento (microestrutura), sem depender de alvo percentual fixo.

---

## 1) Escopo da estrategia 1

- Mercado: BTC 5m (Polymarket)
- Janela de entrada: countdown `4:00` ate `1:15`
- Modo: iniciar em `DRY_RUN`
- Premissa: `gapAbs >= 20` e raro; gatilho principal deve usar limiares mais realistas.

---

## 2) Condicoes de habilitacao (gate)

Entrada so pode ser avaliada quando:

- `isWindowReady = true`
- `blockedReason = null`
- countdown dentro de `4:00 -> 1:15`
- feed sem staleness critica

Se bot iniciou no meio da janela:

- bloquear operacao ate proxima janela
- liberar apenas apos nova captura valida de beats

---

## 3) Regras de entrada (v1)

### 3.1 Gatilho por gap de delta

- `gapAbs = abs(deltaBinance - deltaPolymarket)`
- Entrada candidata: `gapAbs >= 8`
- Entrada forte: `gapAbs >= 12`

### 3.2 Filtro de orderbook (obrigatorio)

- `spreadAvg <= 0.02`
- `|imbalancePct| >= 8`
- Direcao do imbalance deve estar alinhada com a direcao esperada do trade

### 3.3 Filtro de consistencia curta

- Condicao de entrada deve persistir por `2-3` ticks consecutivos
- Evita entrada em pico isolado

---

## 4) Regras de saida (sem alvo percentual)

### 4.1 Saida principal: ganho rapido por momento

- Sair assim que houver lucro liquido minimo (fee + spread + margem de 1-3 ticks)
- Confirmar com `2-3` ticks de sustentacao no lado de saida

### 4.2 Saida por enfraquecimento

- Se trade ficou positivo e o momento perdeu forca, encerrar:
  - `gapAbs` reduz rapido
  - imbalance vira contra por alguns segundos
  - book mostra absorcao/reversao

### 4.3 Saida de protecao

- Se deltas virarem contra e sustentarem contra por janela curta, encerrar
- Nao ficar preso em tese invalidada esperando retorno

---

## 5) Parametros iniciais (ajustaveis)

- `ENTRY_GAP_CANDIDATE = 8`
- `ENTRY_GAP_STRONG = 12`
- `ENTRY_SPREAD_MAX = 0.02`
- `ENTRY_IMBALANCE_MIN_ABS = 8`
- `ENTRY_CONFIRM_TICKS = 2`
- `EXIT_PROFIT_CONFIRM_TICKS = 2`
- `EXIT_MIN_TICKS_NET = 1` (apos custos)

---

## 6) Criterio GO inicial para simulacao

A estrategia 1 pode seguir para simulacao controlada quando:

- entradas respeitam gate de janela
- saidas acontecem por momento (nao por alvo % fixo)
- logs mostram motivo claro de cada entrada/saida
- sem violacoes de risco

---

## 7) Fora de escopo desta versao

- Estrategia de fechamento no ultimo minuto (`countdown 1:00`) fica para fase posterior
- Otimizacao automatica de parametros fica para fase posterior

