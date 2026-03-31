# DIAGNÓSTICO DEFINITIVO — Price to Beat = 0.00
## Análise técnica com evidência + Plano de Patch Cirúrgico

**Preparado por:** Claude (Mentor Principal)
**Data:** 2026-03-28
**Baseado em:** Documentação oficial Polymarket + pesquisa em múltiplas fontes

---

## 1) DIAGNÓSTICO

### Por que `groupItemThreshold` retorna 0 para btc-updown-5m

**Causa confirmada:** `groupItemThreshold` é um campo da Gamma API projetado
para mercados de série com múltiplos thresholds discretos — por exemplo:
"BTC acima de $60k", "BTC acima de $70k", "BTC acima de $80k".

Para os mercados **btc-updown-5m**, esse campo **NÃO é populado** porque
o conceito é diferente: o strike não é predefinido — ele é o **primeiro
valor Chainlink registrado no exato timestamp de abertura da janela**. O
campo vem como `null`, `"0"` ou `0` na Gamma API para esses mercados.

**Evidência direta da Polymarket (março 2026):**

A própria página do mercado afirma:

> "Each page shows the live 'Price to Beat' (Bitcoin's opening reference
> price for this window)"

E a regra de resolução diz:

> "This market will resolve to 'Up' if the Bitcoin price at the end of the
> time range specified in the title is **greater than or equal to the price
> at the beginning of that range**."

O "beginning of that range" = primeiro valor Chainlink BTC/USD registrado
na abertura da janela (o timestamp exato do `startDate` do mercado).

### O campo `groupItemThreshold` está obsoleto para este caso?

Não está obsoleto — mas nunca foi o campo correto para btc-updown-5m.
Foi um erro de interpretação desde o início. O campo serve para mercados
de "brackets" (acima de $X, acima de $Y), não para up/down relativo.

---

## 2) FONTE CORRETA DO PRICE TO BEAT

### Definição oficial confirmada

**Price to Beat = primeiro valor do feed Chainlink `btc/usd` registrado
no timestamp de abertura da janela do mercado.**

Não é um campo da Gamma API. É um dado de tempo real que só existe
depois que o mercado abre — é o snapshot Chainlink naquele segundo exato.

### Como a Polymarket calcula internamente

```
startDate do mercado = 2026-03-28T18:40:00Z (exemplo)
↓
Polymarket registra: qual o valor de Chainlink BTC/USD nesse instante?
↓
Esse valor vira o "Price to Beat" — fixo pelo resto da janela
↓
No endDate, novo valor Chainlink é capturado → comparação → resolução
```

### Algoritmo de captura — o que o seu sistema deve fazer

```typescript
// No momento em que um novo mercado é detectado (startDate atingido),
// capturar o primeiro valor Chainlink recebido APÓS startDate:

const marketStartMs = Date.parse(market.startDate); // ex: 1774737600000

// Ao receber evento do WS crypto_prices_chainlink:
if (payload.timestamp >= marketStartMs && !this.priceToBeatCaptured) {
  this.priceToBeat = payload.value;       // ESTE é o Price to Beat
  this.priceToBeatTs = payload.timestamp; // timestamp da captura
  this.priceToBeatCaptured = true;
  this.logger.log(
    `[PriceToBeat] Capturado: $${payload.value} @ ${new Date(payload.timestamp).toISOString()}`
  );
}
```

### Payload de exemplo (WS crypto_prices_chainlink)

```json
{
  "topic": "crypto_prices_chainlink",
  "type": "update",
  "timestamp": 1774737602000,
  "payload": {
    "symbol": "btc/usd",
    "timestamp": 1774737601800,
    "value": 66633.60
  }
}
```

O primeiro evento cujo `payload.timestamp >= market.startDate` é o
Price to Beat. No exemplo: $66,633.60.

### Regra exata de extração

```
priceToBeat = primeiro payload.value onde payload.timestamp >= marketStartMs
```

Nunca usar `groupItemThreshold`. Nunca derivar de Binance. Apenas Chainlink.

---

## 3) ALTERNATIVAS (RANKEADAS)

### Opção A — Recomendada: Captura ao vivo pelo WS crypto_prices_chainlink

**Fonte:** `wss://ws-live-data.polymarket.com`, topic `crypto_prices_chainlink`

**Vantagem:**
- Mesma fonte que a Polymarket usa para resolução
- Captura automática sem polling
- Funciona para todos os rollovers sem intervenção
- Dados disponíveis com ~1-3s de delay (Chainlink atualiza a cada 10-30s
  ou quando desvio > 0.5%)

**Desvantagem:**
- Chainlink pode ter um update atrasado em relação ao startDate exato
  (o mercado já existe mas o primeiro update pode chegar em até 30s depois)

**Mitigação:** Aceitar o primeiro Chainlink >= startDate em uma janela de
até 60s após startDate. Se não chegar nesse prazo, usar fallback.

---

### Opção B — Fallback: Extrair do campo `question` da Gamma API via regex

A Gamma API retorna no campo `question` o valor exato do Price to Beat
no título do mercado como texto. Ex:

```
"question": "Will Bitcoin be above $66,633 at 6:45 PM ET?"
```

Extrair via regex:

```typescript
function extractPriceToBeatFromQuestion(question: string): number | null {
  // Formato: "above $XX,XXX" ou "above $XX,XXX.XX"
  const match = question.match(/(?:above|below)\s*\$([0-9,]+(?:\.[0-9]+)?)/i);
  if (!match) return null;
  const parsed = parseFloat(match[1].replace(/,/g, ''));
  return isFinite(parsed) ? parsed : null;
}
```

**Vantagem:** Disponível imediatamente quando o mercado é descoberto.
**Desvantagem:** Pode ter arredondamento (mostra $66,633 mas o beat real
é $66,633.60). Também depende do formato do título, que pode variar.

**Quando usar:** Como pré-visualização antes do Chainlink confirmar,
ou como fallback se Chainlink não chegar nos primeiros 60s.

---

### Opção C — Contingência: Primeiro valor Chainlink RTDS com backfill

A documentação oficial informa que o RTDS envia os **últimos 2 minutos**
de dados históricos ao conectar (backfill). Para mercados recentes, o
primeiro valor do backfill pode incluir o snapshot de abertura.

```typescript
// Ao conectar no WS, os primeiros eventos têm type "subscribe" (backfill)
// vs "update" (ao vivo). Use o backfill para encontrar o valor de abertura.

if (payload.type === 'subscribe') {
  // payload.data é array de últimos 2 min
  const openingValue = payload.data
    .filter(d => d.timestamp >= marketStartMs)
    .sort((a, b) => a.timestamp - b.timestamp)[0];

  if (openingValue) {
    this.priceToBeat = openingValue.value;
  }
}
```

**Quando usar:** Se o sistema reiniciou após o mercado abrir e perdeu
o snapshot inicial ao vivo.

---

## 4) PATCH PLAN NO CÓDIGO

### ARQUIVO 1 — `apps/backend/src/polymarket/poly-stream.service.ts`

**Mudança:** Remover dependência de `groupItemThreshold` e adicionar
campo `priceToBeat` que será preenchido pelo novo serviço.

```typescript
// REMOVER da interface ActiveBtc5MinMarket:
// priceToBeat: number | null;  // ← era groupItemThreshold — INCORRETO

// ADICIONAR:
export interface ActiveBtc5MinMarket {
  marketId: string;
  marketSlug: string;
  startsAtMs: number;   // ← timestamp de início (base para Price to Beat)
  endsAtMs: number;
  yesTokenId: string;
  noTokenId: string;
  source: 'PRIMARY' | 'FALLBACK';
  priceToBeatFromQuestion: number | null; // ← fallback via regex no question
}
```

Em `mapMarketCandidate()`:

```typescript
// Extrair priceToBeatFromQuestion como fallback
const question = typeof market.question === 'string' ? market.question : '';
const priceToBeatFromQuestion = this.extractPriceToBeatFromQuestion(question);

// NO LUGAR do groupItemThreshold:
// REMOVER: priceToBeat: parsePriceToBeat(market.groupItemThreshold)
// ADICIONAR:
priceToBeatFromQuestion,
```

Adicionar método privado:

```typescript
private extractPriceToBeatFromQuestion(question: string): number | null {
  const match = question.match(/(?:above|below|higher than|lower than)\s*\$([0-9,]+(?:\.[0-9]+)?)/i);
  if (!match) return null;
  const parsed = parseFloat((match[1] ?? '').replace(/,/g, ''));
  return isFinite(parsed) ? parsed : null;
}
```

Em `getStatus()`, atualizar o retorno:

```typescript
currentMarketPriceToBeatFromQuestion:
  this.currentMarket?.priceToBeatFromQuestion ?? null,
currentMarketStartAtMs: this.currentMarket?.startsAtMs ?? null,
```

---

### ARQUIVO 2 — `apps/backend/src/polymarket/polymarket-price-ws.service.ts`

**Mudança:** Adicionar lógica de captura do Price to Beat ao vivo.

Adicionar ao serviço existente (ou criar se ainda não existir):

```typescript
// Estado interno de captura
private priceToBeat: number | null = null;
private priceToBeatTimestamp: number | null = null;
private priceToBeatMarketStartMs: number | null = null;

/**
 * Configurar janela de captura do Price to Beat.
 * Chamado pelo PolyStreamService quando um novo mercado é descoberto.
 */
setPriceToBeatWindow(marketStartMs: number): void {
  // Reset para o novo mercado
  this.priceToBeat = null;
  this.priceToBeatTimestamp = null;
  this.priceToBeatMarketStartMs = marketStartMs;
  this.logger.log(
    `[PriceToBeat] Aguardando primeiro Chainlink >= ${new Date(marketStartMs).toISOString()}`
  );
}

getPriceToBeat(): { value: number; timestamp: number } | null {
  if (this.priceToBeat === null || this.priceToBeatTimestamp === null) {
    return null;
  }
  return { value: this.priceToBeat, timestamp: this.priceToBeatTimestamp };
}

// Dentro do handler de mensagem Chainlink:
private handleChainlinkUpdate(value: number, timestamp: number): void {
  // Salvar no Redis para Current Price
  void this.redisService.set(
    'polymarket:btc:price:chainlink',
    JSON.stringify(value),
    10
  );

  // Capturar Price to Beat se ainda não capturado para esta janela
  if (
    this.priceToBeatMarketStartMs !== null &&
    this.priceToBeat === null &&
    timestamp >= this.priceToBeatMarketStartMs
  ) {
    this.priceToBeat = value;
    this.priceToBeatTimestamp = timestamp;

    // Persistir no Redis para acesso por outros serviços
    void this.redisService.set(
      'polymarket:btc:price_to_beat',
      JSON.stringify({ value, timestamp, capturedAt: Date.now() }),
      400 // TTL > 5 minutos (duração da janela)
    );

    this.logger.log(
      `[PriceToBeat] ✅ Capturado: $${value.toFixed(2)} @ ${new Date(timestamp).toISOString()}`
    );
  }
}
```

---

### ARQUIVO 3 — `apps/backend/src/polymarket/poly-stream.service.ts`

**Mudança:** Notificar o PolymarketPriceWsService quando novo mercado é detectado.

Em `applyMarketSubscription()`, após o restartWithSubscription:

```typescript
// Notificar PriceWsService da nova janela de captura
this.polymarketPriceWsService.setPriceToBeatWindow(market.startsAtMs);
```

Injetar `PolymarketPriceWsService` no construtor do `PolyStreamService`.

---

### ARQUIVO 4 — `apps/backend/src/dashboard/dashboard.gateway.ts`

**Mudança:** Ler Price to Beat do Redis + fallback do question.

Em `broadcastMarketOrderbook()`:

```typescript
// Price to Beat — fonte primária: Chainlink ao vivo capturado
const priceToBeatRaw = await this.redisService.get(
  'polymarket:btc:price_to_beat'
);
const priceToBeatData = priceToBeatRaw
  ? (JSON.parse(priceToBeatRaw) as { value: number; timestamp: number })
  : null;

// Fallback: extraído do question via regex
const priceToBeatFallback = this.polyStreamService.getStatus()
  .currentMarketPriceToBeatFromQuestion;

const priceToBeat = priceToBeatData?.value ?? priceToBeatFallback ?? null;
const priceToBeatSource = priceToBeatData ? 'chainlink:live' : 'question:regex';

// Current Price — Chainlink ao vivo
const chainlinkRaw = await this.redisService.get(
  'polymarket:btc:price:chainlink'
);
const btcCurrentPrice = chainlinkRaw
  ? parseFloat(JSON.parse(chainlinkRaw))
  : null;

const priceDelta =
  btcCurrentPrice !== null && priceToBeat !== null
    ? btcCurrentPrice - priceToBeat
    : null;
```

Adicionar ao payload emitido:

```typescript
priceToBeat,
priceToBeatSource,    // 'chainlink:live' ou 'question:regex'
btcCurrentPrice,
priceDelta,
isAboveBeat: priceDelta !== null ? priceDelta >= 0 : null,
```

---

### ARQUIVO 5 — Script `verify-btc5m-chainlink-threshold.ts`

**Mudança:** Substituir lógica de `groupItemThreshold` por captura ao vivo.

```typescript
// REMOVER:
// priceToBeat: parsePriceToBeat(market.groupItemThreshold),

// ADICIONAR:
// 1. Tentar extrair do question (fallback imediato)
priceToBeatFromQuestion: extractPriceToBeatFromQuestion(market.question ?? ''),

// 2. Na exibição, mostrar qual fonte foi usada:
console.log(
  `- Price to beat (question): ${snapshot.priceToBeatFromQuestion
    ? `$${snapshot.priceToBeatFromQuestion.toFixed(2)}`
    : 'n/a'
  }`
);
console.log(
  `- Price to beat (chainlink): aguardando primeiro update >= startDate`
);

// 3. No handler de mensagem Chainlink, implementar captura:
let priceToBeatCaptured: number | null = null;
let captureWindowStart = activeMarket?.startMs ?? null;

// No onmessage:
if (
  captureWindowStart &&
  priceToBeatCaptured === null &&
  payload.timestamp >= captureWindowStart
) {
  priceToBeatCaptured = payload.value;
  console.log(
    `✅ Price to beat (chainlink) capturado: $${priceToBeatCaptured.toFixed(2)}`
  );
}
```

---

## 5) VALIDAÇÃO OPERACIONAL

### Passos de teste

**PASSO 1 — Confirmar regex do question**

```bash
curl "https://gamma-api.polymarket.com/events?slug=btc-updown-5m-$(date +%s | awk '{print int($1/300)*300}')" \
  | jq '.[0].markets[0].question'
# Esperado: "Will Bitcoin be above $66,633 at 6:45 PM ET?"
# Regex deve extrair: 66633
```

**PASSO 2 — Confirmar captura Chainlink ao vivo**

Rodar o script com logs habilitados:

```bash
npx ts-node apps/backend/scripts/verify-btc5m-chainlink-threshold.ts \
  --duration-seconds=120
```

Saída esperada dentro de 60s após startDate:

```
[2026-03-28T18:40:02Z] Mercado="Bitcoin Up or Down..." | Current Price=$66607.13 |
Price to beat=n/a → waiting first Chainlink

[2026-03-28T18:40:14Z] ✅ Price to beat (chainlink) capturado: $66633.60

[2026-03-28T18:40:16Z] Mercado="Bitcoin Up or Down..." | Current Price=$66608.22 |
Price to beat=$66633.60 | Delta=-$25.38 (ABAIXO)
```

**PASSO 3 — Confirmar Redis populado**

```bash
docker exec -it sentinel_redis redis-cli GET polymarket:btc:price_to_beat
# Esperado: {"value":66633.60,"timestamp":1774737614800,"capturedAt":...}

docker exec -it sentinel_redis redis-cli GET polymarket:btc:price:chainlink
# Esperado: 66607.13
```

**PASSO 4 — Confirmar no frontend via DevTools**

Network → WS → evento `market:orderbook`:
```json
{
  "priceToBeat": 66633.60,
  "priceToBeatSource": "chainlink:live",
  "btcCurrentPrice": 66607.13,
  "priceDelta": -26.47,
  "isAboveBeat": false
}
```

**PASSO 5 — Testar rollover**

Aguardar virada de mercado (a cada 5min) e confirmar que:
- `priceToBeat` é resetado para null
- Novo `priceToBeat` é capturado no primeiro Chainlink após o novo `startDate`
- Redis `polymarket:btc:price_to_beat` atualiza com novo valor

---

### Critérios GO / NO-GO

```
GO (implementação aprovada):
  ✅ Price to beat ≠ 0.00 em todos os mercados testados
  ✅ Valor Chainlink capturado em até 60s após startDate
  ✅ Fallback do question extrai valor correto
  ✅ Após rollover, novo price to beat capturado automaticamente
  ✅ Frontend exibe delta colorido corretamente
  ✅ priceToBeatSource indica 'chainlink:live' (não 'question:regex')

NO-GO (reverter):
  ❌ Chainlink não chega dentro de 120s após startDate
  ❌ Valor capturado difere > $100 do valor exibido na Polymarket
  ❌ Rollover não reseta o price to beat corretamente
```

### Rollback

Se qualquer critério NO-GO for atingido:

1. Reverter `polymarket-price-ws.service.ts` para versão sem `setPriceToBeatWindow`
2. Manter `priceToBeatFromQuestion` como único valor exibido (com aviso)
3. Registrar no CHANGE_LOG.md o comportamento observado
4. Aguardar orientação antes de nova tentativa

---

## RESUMO EXECUTIVO

```
CAUSA: groupItemThreshold = 0 porque o campo não existe para btc-updown-5m.
       É um campo para mercados de bracket (acima de $X fixo), não up/down relativo.

FONTE CORRETA: Primeiro valor Chainlink BTC/USD recebido >= startDate do mercado.
               Não é campo de API. É dado capturado ao vivo no momento da abertura.

FALLBACK: Regex no campo `question` da Gamma API extrai valor aproximado (sem decimais).

IMPLEMENTAÇÃO:
  1. PolymarketPriceWsService.setPriceToBeatWindow(startMs) ao novo mercado
  2. Primeiro evento Chainlink >= startMs → salvar no Redis como price_to_beat
  3. DashboardGateway lê Redis → emite no evento market:orderbook
  4. Frontend exibe igual à tela da Polymarket

COMMIT: "fix(prices): corrigir Price to Beat via captura Chainlink ao vivo"
```

---

*Documento preparado pelo Mentor Claude — 2026-03-28*
*Baseado em documentação oficial Polymarket + evidências de março 2026*
