# BTC5M_CONTRATO_PRICE_BEAT
## Contrato de dados e regra operacional (trilha paralela)

> Fonte da verdade desta fase: `apps/backend/scripts/verify-btc5m-chainlink-threshold.ts`.
> Objetivo: padronizar captura e exibicao de `Current Price`, `Price to Beat` e `Delta` em Polymarket e Binance.

---

## 1) Regra funcional da janela BTC 5m

- Janela ativa: mercado BTC 5m identificado por `marketId` + `startDate` + `endDate`.
- `priceToBeatPolymarket`: **primeiro tick Chainlink** com `timestamp >= startDate`.
- Se o bot iniciar no meio da janela atual: **nao opera** nessa janela.
- Liberacao de operacao somente na proxima janela com metas capturadas.

### Marco visual "4:56"

- O valor de referencia para captura e `startDate` (timestamp UTC da janela).
- O countdown `4:56` e um marco operacional visual esperado na UI apos abertura.
- Em caso de diferenca pequena de renderizacao/latencia, prevalece o timestamp de captura registrado no backend.

---

## 2) Regras de captura

### Polymarket

- `currentPricePolymarket`: ultimo tick Chainlink BTC/USD recebido.
- `priceToBeatPolymarket`: capturado uma unica vez por janela (primeiro tick >= `startDate`).
- `capturedAtPolymarket`: timestamp do tick usado como beat.

### Binance

- `currentPriceBinance`: ultimo tick da stream ao vivo da Binance.
- `priceToBeatBinance`: snapshot unico por janela, capturado no mesmo evento de inicio operacional da janela.
- `capturedAtBinance`: timestamp do tick Binance usado como beat.
- Regra de sincronismo: usar a mesma chave de janela (`marketId`) e validar proximidade temporal ao `capturedAtPolymarket`.

---

## 3) Formula oficial de delta

- `deltaPolymarket = currentPricePolymarket - priceToBeatPolymarket`
- `deltaBinance = currentPriceBinance - priceToBeatBinance`

Observacao de exibicao:
- Frontend mostra sinal visual (+/-) e valor absoluto.
- Se beat ainda nao capturado, delta fica indisponivel com estado `pendente`.

---

## 4) Contrato unico de payload (backend -> frontend)

```ts
interface Btc5mWindowLivePayload {
  marketId: string;
  slug: string;
  startDate: string; // ISO
  endDate: string; // ISO

  currentPricePolymarket: number | null;
  priceToBeatPolymarket: number | null;
  deltaPolymarket: number | null;
  capturedAtPolymarket: number | null; // epoch ms

  currentPriceBinance: number | null;
  priceToBeatBinance: number | null;
  deltaBinance: number | null;
  capturedAtBinance: number | null; // epoch ms

  isWindowReady: boolean;
  blockedReason:
    | 'AGUARDANDO_NOVA_JANELA'
    | 'AGUARDANDO_CAPTURA_BEAT'
    | null;

  sources: {
    polymarket: 'chainlink';
    binance: 'trade' | 'bookTicker' | 'kline_1m';
  };

  timestamp: number; // epoch ms emissao do payload
}
```

---

## 5) Estados operacionais

- `isWindowReady=false` + `blockedReason='AGUARDANDO_NOVA_JANELA'`
  - Bot iniciou no meio da janela e aguarda rollover.
- `isWindowReady=false` + `blockedReason='AGUARDANDO_CAPTURA_BEAT'`
  - Nova janela detectada, mas beat ainda nao confirmado.
- `isWindowReady=true`
  - Metas Polymarket/Binance capturadas para a janela ativa.

---

## 6) Criterios de aceite desta fase

- Mercado exibido no backend coincide com mercado ativo na Polymarket.
- `priceToBeatPolymarket` e capturado uma vez por janela (sem overwrite).
- `priceToBeatBinance` e capturado uma vez por janela e vinculado ao mesmo `marketId`.
- Deltas de Polymarket e Binance atualizam em tempo real apos captura.
- Inicio no meio da janela bloqueia operacao ate a proxima janela.

---

## 7) Ponte para estrategia de execucao

- A estrategia inicial calibrada para esta base esta em:
  - `docs/estrategias/BTC5M_ESTRATEGIA1_V1.md`
- Principio de saida adotado no v1:
  - sair por **momento favoravel** e enfraquecimento de microestrutura;
  - evitar alvo percentual fixo como gatilho principal de lucro.

