# 01_mercados_btc5min.md
## Como Encontrar e Usar Mercados BTC UP/DOWN 5min

> **Arquivo mais crítico do projeto.**
> O agente IA DEVE ler este arquivo antes de implementar qualquer
> parte da estratégia BTC 5min. Não adivinhe slugs ou campos — use exatamente
> o que está documentado aqui.

---

## 1. O QUE É O MERCADO BTC 5MIN

A Polymarket oferece mercados de curta duração que perguntam:
**"Will Bitcoin be higher/lower in X minutes?"**

Características:
- Novo contrato abre a cada 5 minutos
- Duração: exatamente 5 minutos por contrato
- Dois tokens: **YES** (BTC sobe) e **NO** (BTC cai)
- Resolve em **$1.00** para o lado vencedor, **$0.00** para o perdedor
- Preço de referência: preço BTC spot no momento de abertura do contrato
- Fee ativada: sim — mercado crypto (ver `05_fees_ticksize.md`)
- `feesEnabled: true` neste tipo de mercado
- `negRisk: false` — é mercado binário padrão

---

## 2. COMO ENCONTRAR OS MERCADOS ATIVOS

### Endpoint
```
GET https://gamma-api.polymarket.com/events
```

### Parâmetros obrigatórios
```
active=true
closed=false
order=end_date
ascending=true
limit=20
```

### Query completa para buscar BTC 5min ativos
```typescript
const url = `https://gamma-api.polymarket.com/events?active=true&closed=false&order=end_date&ascending=true&limit=20`;
```

### Como filtrar na resposta

A resposta é um array de objetos `Event`. Para encontrar mercados BTC 5min,
filtre pelos campos do objeto `markets[]` dentro de cada evento:

```typescript
// Pseudocódigo de filtragem — implementar no Btc5minStrategy
events.filter(event => {
  const market = event.markets?.[0];
  if (!market) return false;

  const slug = (event.slug || '').toLowerCase();
  const question = (market.question || '').toLowerCase();

  // Critério 1: slug ou question contém "bitcoin" ou "btc"
  const isBtc = slug.includes('bitcoin') || slug.includes('btc')
             || question.includes('bitcoin') || question.includes('btc');

  // Critério 2: é de curta duração (end_date - start_date <= 6 minutos)
  const endDate = new Date(market.endDate);
  const startDate = new Date(market.startDate || event.startDate);
  const durationMinutes = (endDate.getTime() - startDate.getTime()) / 60000;
  const isShortDuration = durationMinutes <= 6;

  // Critério 3: está aceitando ordens
  const isAccepting = market.acceptingOrders === true;

  // Critério 4: tem order book habilitado
  const hasOrderBook = market.enableOrderBook === true;

  return isBtc && isShortDuration && isAccepting && hasOrderBook;
});
```

---

## 3. CAMPOS DO OBJETO MARKET — REFERÊNCIA COMPLETA

Após filtrar, extrair estes campos de cada `market` para uso no bot:

```typescript
interface Btc5minMarket {
  // Identificadores
  conditionId: string;       // market.conditionId — ID único do mercado no CTF
  slug: string;              // market.slug — identificador legível

  // Tokens para trading (CRÍTICO)
  // clobTokenIds é uma STRING JSON, não array — precisa fazer JSON.parse()
  // Formato: '["TOKEN_YES_ID","TOKEN_NO_ID"]'
  // SEMPRE: primeiro token = YES, segundo token = NO
  yesTokenId: string;        // JSON.parse(market.clobTokenIds)[0]
  noTokenId: string;         // JSON.parse(market.clobTokenIds)[1]

  // Outcomes (confirma a ordem YES/NO)
  // outcomes é uma STRING JSON: '["Yes","No"]'
  outcomes: string[];        // JSON.parse(market.outcomes) → ["Yes", "No"]

  // Preços atuais (para análise de orderbook imbalance)
  bestBid: number;           // market.bestBid — melhor oferta de compra
  bestAsk: number;           // market.bestAsk — melhor oferta de venda
  lastTradePrice: number;    // market.lastTradePrice — último preço negociado

  // Tempo
  endDate: string;           // market.endDate — quando o contrato resolve (ISO 8601)
  startDate: string;         // market.startDate — quando abriu

  // Configuração
  orderPriceMinTickSize: number; // market.orderPriceMinTickSize — tick size (ex: 0.01)
  feesEnabled: boolean;          // market.feesEnabled — se tem fee (BTC 5min = true)
  negRisk: boolean;              // false para BTC 5min binário
  acceptingOrders: boolean;      // deve ser true para entrar

  // Liquidez (para filtrar mercados com liquidez suficiente)
  liquidityClob: number;     // market.liquidityClob — liquidez no CLOB
  volume24hrClob: number;    // market.volume24hrClob — volume nas últimas 24h
}
```

### Exemplo de código TypeScript para extração
```typescript
function extrairDadosMercado(market: any): Btc5minMarket | null {
  try {
    // clobTokenIds e outcomes são strings JSON — SEMPRE fazer parse
    const tokenIds: string[] = JSON.parse(market.clobTokenIds);
    const outcomes: string[] = JSON.parse(market.outcomes);

    // Validação: deve ter exatamente 2 tokens e 2 outcomes
    if (tokenIds.length !== 2 || outcomes.length !== 2) return null;

    // Validação: primeiro outcome deve ser "Yes"
    if (outcomes[0] !== 'Yes' || outcomes[1] !== 'No') {
      // Se a ordem for diferente, ajustar conforme o índice correto
      const yesIndex = outcomes.indexOf('Yes');
      const noIndex = outcomes.indexOf('No');
      return {
        conditionId: market.conditionId,
        slug: market.slug,
        yesTokenId: tokenIds[yesIndex],
        noTokenId: tokenIds[noIndex],
        outcomes,
        bestBid: market.bestBid ?? 0,
        bestAsk: market.bestAsk ?? 0,
        lastTradePrice: market.lastTradePrice ?? 0,
        endDate: market.endDate,
        startDate: market.startDate,
        orderPriceMinTickSize: market.orderPriceMinTickSize ?? 0.01,
        feesEnabled: market.feesEnabled ?? false,
        negRisk: market.negRisk ?? false,
        acceptingOrders: market.acceptingOrders ?? false,
        liquidityClob: market.liquidityClob ?? 0,
        volume24hrClob: market.volume24hrClob ?? 0,
      };
    }

    return {
      conditionId: market.conditionId,
      slug: market.slug,
      yesTokenId: tokenIds[0],  // YES é sempre o índice 0
      noTokenId: tokenIds[1],   // NO é sempre o índice 1
      outcomes,
      bestBid: market.bestBid ?? 0,
      bestAsk: market.bestAsk ?? 0,
      lastTradePrice: market.lastTradePrice ?? 0,
      endDate: market.endDate,
      startDate: market.startDate,
      orderPriceMinTickSize: market.orderPriceMinTickSize ?? 0.01,
      feesEnabled: market.feesEnabled ?? false,
      negRisk: market.negRisk ?? false,
      acceptingOrders: market.acceptingOrders ?? false,
      liquidityClob: market.liquidityClob ?? 0,
      volume24hrClob: market.volume24hrClob ?? 0,
    };
  } catch (e) {
    return null; // clobTokenIds ou outcomes inválidos
  }
}
```

---

## 4. PREÇO DE REFERÊNCIA DO CONTRATO

O preço de referência (strike price) é o preço BTC no momento em que o contrato foi criado. Este dado **não vem diretamente da Gamma API** no objeto do mercado de forma explícita.

### Como obter o preço de referência

**Opção 1 — Do título/question do mercado (mais confiável):**
O `question` do mercado costuma ter o formato:
`"Will Bitcoin be above $84,500 at 3:05 PM ET?"`

Extrair o valor via regex:
```typescript
function extrairPrecoReferencia(question: string): number | null {
  // Formato: "above $XX,XXX" ou "above $XX,XXX.XX"
  const match = question.match(/\$([0-9,]+(?:\.[0-9]+)?)/);
  if (!match) return null;
  return parseFloat(match[1].replace(/,/g, ''));
}
```

**Opção 2 — Do campo `groupItemThreshold`:**
Alguns mercados preenchem `market.groupItemThreshold` com o preço de referência.
Verificar se está preenchido antes de usar.

**Opção 3 — Do preço Binance no momento de abertura (fallback):**
Se não encontrar nas opções acima, usar o preço BTC no Binance no momento
em que o `startDate` do mercado foi criado.

---

## 5. CALCULAR TEMPO RESTANTE DO CONTRATO

```typescript
function calcularSegundosRestantes(endDate: string): number {
  const fim = new Date(endDate).getTime();
  const agora = Date.now();
  return Math.max(0, Math.floor((fim - agora) / 1000));
}

// Regras de uso no analisador:
// < 60s restantes  → NÃO entrar (risco alto)
// 60–180s          → Confiança reduzida 20%
// 180–270s         → Janela ideal de entrada
// > 270s           → Confiança máxima (início do contrato)
```

---

## 6. SUBSCRIÇÃO WEBSOCKET PARA MERCADOS BTC 5MIN

Para receber atualizações em tempo real do orderbook e resolução:

```typescript
// Após identificar os tokenIds YES e NO do mercado ativo:
const subscriptionMsg = {
  type: "market",
  assets_ids: [yesTokenId, noTokenId],  // array com ambos os tokens
  custom_feature_enabled: true,          // OBRIGATÓRIO para receber market_resolved
  initial_dump: true,                    // receber snapshot do orderbook ao conectar
};

// Enviar como JSON stringificado:
ws.send(JSON.stringify(subscriptionMsg));
```

### Evento de resolução
Quando `custom_feature_enabled: true`, o servidor envia:
```json
{
  "event_type": "market_resolved",
  "market": "0x...",
  "winning_asset_id": "TOKEN_ID_DO_VENCEDOR",
  "winning_outcome": "Yes",
  "timestamp": "1766790415550"
}
```

Comparar `winning_asset_id` com `yesTokenId` ou `noTokenId` para saber
qual lado ganhou e calcular PnL da posição.

---

## 7. FILTROS DE QUALIDADE MÍNIMA

Antes de entrar num mercado BTC 5min, verificar:

```typescript
const FILTROS_MINIMOS = {
  liquidezMinima: 1000,      // $1.000 de liquidez no CLOB
  volume24hMinimo: 500,      // $500 de volume nas últimas 24h
  spreadMaximo: 0.06,        // spread máximo de 6 centavos (bestAsk - bestBid)
  tempoMinimoRestante: 60,   // pelo menos 60 segundos restantes
};

function mercadoPassaNaQualidade(market: Btc5minMarket): boolean {
  const spread = market.bestAsk - market.bestBid;
  const segundosRestantes = calcularSegundosRestantes(market.endDate);

  return (
    market.liquidityClob >= FILTROS_MINIMOS.liquidezMinima &&
    market.volume24hrClob >= FILTROS_MINIMOS.volume24hMinimo &&
    spread <= FILTROS_MINIMOS.spreadMaximo &&
    segundosRestantes >= FILTROS_MINIMOS.tempoMinimoRestante &&
    market.acceptingOrders === true &&
    market.negRisk === false  // segurança: não entrar em neg risk por engano
  );
}
```

---

## 8. EXEMPLO DE RESPOSTA COMPLETA DA GAMMA API

Para referência, estrutura simplificada de um evento BTC 5min na resposta:

```json
{
  "id": "1031769",
  "slug": "btc-above-84500-at-3pm-et-march-21",
  "title": "BTC UP/DOWN in 5 Minutes",
  "active": true,
  "closed": false,
  "markets": [
    {
      "id": "999888",
      "conditionId": "0x311d0c4b...",
      "question": "Will Bitcoin be above $84,500 at 3:05 PM ET?",
      "slug": "btc-above-84500-305pm",
      "startDate": "2026-03-21T20:00:00.000Z",
      "endDate": "2026-03-21T20:05:00.000Z",
      "active": true,
      "closed": false,
      "acceptingOrders": true,
      "enableOrderBook": true,
      "feesEnabled": true,
      "negRisk": false,
      "clobTokenIds": "[\"71321045679252212594626385532706912750332728571942532289631379312455583992563\",\"52114319501245915516055106046884209969926127482827954674443846427813813222426\"]",
      "outcomes": "[\"Yes\",\"No\"]",
      "outcomePrices": "[\"0.52\",\"0.48\"]",
      "bestBid": 0.51,
      "bestAsk": 0.53,
      "lastTradePrice": 0.52,
      "orderPriceMinTickSize": 0.01,
      "liquidityClob": 4500.00,
      "volume24hrClob": 12000.00,
      "groupItemThreshold": "84500"
    }
  ]
}
```

**ATENÇÃO:** `clobTokenIds` e `outcomes` são **strings JSON**, não arrays.
Sempre usar `JSON.parse()` antes de usar os valores.

---

## 9. DOCUMENTOS DE REFERÊNCIA ORIGINAL

Para detalhes adicionais, consultar os originais:
- `docs/polymarket/API Reference/Events/List events.md` — schema completo do evento
- `docs/polymarket/API Reference/Markets/List markets.md` — schema completo do mercado
- `docs/polymarket/Documentation/Core Concepts/Markets & Events.md` — conceitos
- `docs/polymarket/Documentation/Market Data/Fetching Markets.md` — estratégias de busca

---

*01_mercados_btc5min.md — Sentinel Trading Bot*
*Última atualização: 2026-03-21*
