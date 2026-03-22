# 09_binance_streams.md
## Binance WebSocket Streams — Leitura Antecipada do Mercado BTC

> Este arquivo é CRÍTICO para a estratégia BTC 5min.
> A vantagem competitiva do Sentinel depende de receber dados do BTC
> na Binance ANTES que a Polymarket ajuste seus preços.
> Use exatamente os streams documentados aqui — não invente URLs.

---

## 1. POR QUE A BINANCE É A FONTE PRIMÁRIA

A Polymarket tem um lag de **2 a 8 segundos** em relação às grandes exchanges.
Quando o BTC se move $100 na Binance, a Polymarket demora esse tempo para
refletir no preço dos contratos. Essa janela é onde o bot opera.

Para capturar essa janela, o bot precisa de dados da Binance que sejam:
- **Mais rápidos que REST** — WebSocket, não polling
- **Granulares o suficiente** — ver cada tick, não apenas o preço a cada segundo
- **Múltiplas fontes combinadas** — preço atual + volume + candles + book

---

## 2. STREAMS DISPONÍVEIS — DO MAIS RÁPIDO AO MAIS COMPLETO

### 2.1 Trade Stream — O MAIS RÁPIDO (recomendado para lag arb)

Dispara a cada trade executado na Binance. Latência < 10ms.
**Use este para detectar movimentos instantâneos.**

```
URL: wss://stream.binance.com:9443/ws/btcusdt@trade
```

Resposta de cada evento:
```json
{
  "e": "trade",           // tipo do evento
  "E": 1674210000123,     // timestamp do evento (ms)
  "s": "BTCUSDT",         // par
  "p": "84523.45",        // preço do trade — CAMPO PRINCIPAL
  "q": "0.00231",         // quantidade negociada
  "T": 1674210000120,     // timestamp do trade (ms)
  "m": false              // true = o vendedor foi o market maker
}
```

**Por que usar:** cada trade individual é reportado instantaneamente.
É o stream mais rápido da Binance. Ideal para calcular o delta em tempo real.

---

### 2.2 Book Ticker Stream — SEGUNDO MAIS RÁPIDO

Dispara sempre que o melhor bid ou melhor ask mudam.
**Use este para detectar pressão direcional imediata.**

```
URL: wss://stream.binance.com:9443/ws/btcusdt@bookTicker
```

Resposta:
```json
{
  "u": 400900217,     // update ID do orderbook
  "s": "BTCUSDT",
  "b": "84522.00",    // melhor bid (maior comprador)
  "B": "1.23400000",  // quantidade no melhor bid
  "a": "84523.00",    // melhor ask (menor vendedor)
  "A": "0.54300000"   // quantidade no melhor ask
}
```

**Por que usar:** mostra pressão compradora vs vendedora em tempo real.
Se o bid sobe rápido → pressão de compra → BTC provavelmente vai subir.

---

### 2.3 Kline/Candle Stream — PARA MOMENTUM TÉCNICO

Dispara ao abrir, fechar e atualizar cada candle.
**Use este para calcular RSI, EMA e detectar momentum.**

```
URL: wss://stream.binance.com:9443/ws/btcusdt@kline_1m
```

Resposta:
```json
{
  "e": "kline",
  "E": 1674210000123,
  "s": "BTCUSDT",
  "k": {
    "t": 1674210000000,   // abertura do candle (ms)
    "T": 1674210059999,   // fechamento do candle (ms)
    "s": "BTCUSDT",
    "i": "1m",            // intervalo
    "o": "84500.00",      // abertura
    "c": "84523.45",      // fechamento atual (atualiza em tempo real)
    "h": "84530.00",      // máxima
    "l": "84490.00",      // mínima
    "v": "12.34500000",   // volume em BTC
    "n": 342,             // número de trades no candle
    "x": false,           // true = candle fechado definitivamente
    "q": "1043284.50"     // volume em USDC
  }
}
```

**Por que usar:** campo `k.c` (close) atualiza a cada trade dentro do candle.
Campo `k.x = true` indica que o candle fechou — use para calcular RSI/EMA
sobre dados confirmados.

---

### 2.4 Mini Ticker Stream — RESUMO RÁPIDO (24h)

Dispara a cada segundo com estatísticas das últimas 24h.

```
URL: wss://stream.binance.com:9443/ws/btcusdt@miniTicker
```

Resposta:
```json
{
  "e": "24hrMiniTicker",
  "E": 1674210000123,
  "s": "BTCUSDT",
  "c": "84523.45",      // preço atual
  "o": "83100.00",      // preço de abertura 24h atrás
  "h": "85200.00",      // máxima das últimas 24h
  "l": "82900.00",      // mínima das últimas 24h
  "v": "15234.56",      // volume BTC 24h
  "q": "1284739284.00"  // volume USDC 24h
}
```

**Por que usar:** fácil de calcular variação percentual 24h para contexto.
Menos granular que trade stream, mas útil como dado secundário.

---

### 2.5 Ticker Stream Completo — CONTEXTO AMPLO

Semelhante ao miniTicker mas com mais campos. Dispara a cada segundo.
No Sentinel, o padrao operacional continua sendo a stream combinada:

```
URL padrao no projeto: wss://stream.binance.com:9443/stream?streams=btcusdt@trade/btcusdt@kline_1m/btcusdt@bookTicker
```

Adiciona em relação ao miniTicker:
```json
{
  "c": "84523.45",   // preço atual
  "P": "1.72",       // variação percentual 24h — útil para contexto
  "p": "1423.45",    // variação absoluta 24h
  "w": "83950.22",   // preço médio ponderado 24h
  "Q": "0.00123"     // quantidade do último trade
}
```

---

## 3. COMBINAÇÃO IDEAL PARA O SENTINEL

Para máxima eficiência, conectar **dois streams em paralelo**:

### Stream 1 — Detecção de movimento (lag arb)
```
wss://stream.binance.com:9443/ws/btcusdt@trade
```
Usar para: detectar o preço atual do BTC em tempo real (campo `p`).
Calcular delta vs preço de referência do contrato Polymarket.

### Stream 2 — Momentum técnico
```
wss://stream.binance.com:9443/ws/btcusdt@kline_1m
```
Usar para: manter os últimos 10 candles em memória.
Calcular RSI(7), EMA(3), EMA(8) e volume relativo.

### Stream 3 — Pressão direcional (opcional, melhora precisão)
```
wss://stream.binance.com:9443/ws/btcusdt@bookTicker
```
Usar para: confirmar a direção antes de entrar.
Se bid subindo rapidamente → confirmação adicional de alta.

---

## 4. COMO COMBINAR MÚLTIPLOS STREAMS EM UMA CONEXÃO SÓ

A Binance suporta múltiplos streams numa única conexão WebSocket.
**Mais eficiente que abrir 3 conexões separadas.**

```
URL combinada:
wss://stream.binance.com:9443/stream?streams=btcusdt@trade/btcusdt@kline_1m/btcusdt@bookTicker
```

Resposta tem um campo `stream` indicando a origem:
```json
{
  "stream": "btcusdt@trade",
  "data": {
    "e": "trade",
    "p": "84523.45",
    ...
  }
}
```

```typescript
// BinanceWsService — conectar em streams combinados
const STREAMS = [
  'btcusdt@trade',        // preço em tempo real
  'btcusdt@kline_1m',     // candles 1 minuto
  'btcusdt@bookTicker',   // melhor bid/ask
].join('/');

const WS_URL = `wss://stream.binance.com:9443/stream?streams=${STREAMS}`;

ws.on('message', (data) => {
  const msg = JSON.parse(data.toString());
  const stream = msg.stream;
  const payload = msg.data;

  switch (stream) {
    case 'btcusdt@trade':
      // Atualizar preço atual no Redis
      // Calcular delta vs preço de referência Polymarket
      break;

    case 'btcusdt@kline_1m':
      // Atualizar buffer de candles
      // Se payload.k.x === true: candle fechou, recalcular RSI/EMA
      break;

    case 'btcusdt@bookTicker':
      // Atualizar melhor bid/ask
      // Calcular pressão direcional: bid > ask em volume → bullish
      break;
  }
});
```

---

## 5. ONDE GUARDAR OS DADOS (REDIS)

Dados do Binance são voláteis — guardar no Redis com TTL curto:

```
btc:price:live          → preço atual (do @trade)    TTL: 5s
btc:bid:live            → melhor bid (do @bookTicker) TTL: 5s
btc:ask:live            → melhor ask (do @bookTicker) TTL: 5s
btc:candles:1m          → últimos 10 candles (JSON)   TTL: 120s
btc:rsi:7               → RSI calculado               TTL: 90s
btc:ema:3               → EMA de 3 períodos           TTL: 90s
btc:ema:8               → EMA de 8 períodos           TTL: 90s
```

Se o dado não existir no Redis (TTL expirou ou WS desconectado):
**não entrar no trade** — dados stale são piores que ausência de dados.

---

## 6. FALLBACK: REST API PARA CANDLES HISTÓRICOS

Ao inicializar o `BinanceWsService`, buscar os candles históricos via REST
para popular o buffer antes de começar a operar:

```typescript
// Buscar últimos 10 candles de 1min via REST (ao inicializar)
const resp = await fetch(
  'https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=1m&limit=10'
);
const candles = await resp.json();
// Cada candle: [openTime, open, high, low, close, volume, ...]

// Popular no Redis antes de ligar o WebSocket
// A partir daí, o stream @kline_1m mantém o buffer atualizado
```

**Endpoint REST (sem autenticação):**
```
https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=1m&limit=10
```

---

## 7. CÁLCULO DO DELTA (LAG ARB) — IMPLEMENTAÇÃO EXATA

```typescript
// No Btc5minAnalyzer — Sinal 1: Lag Arbitrage
async function calcularDelta(
  precoReferencia: number  // preço de abertura do contrato Polymarket
): Promise<{ direcao: 'UP' | 'DOWN' | 'NEUTRO'; forca: number }> {

  // Buscar preço atual do Redis (do stream @trade)
  const priceBinance = await redis.get('btc:price:live');
  if (!priceBinance) return { direcao: 'NEUTRO', forca: 0 };

  const delta = (parseFloat(priceBinance) - precoReferencia) / precoReferencia * 100;

  // Threshold mínimo de 0.15% para considerar movimento relevante
  if (delta > 0.15) {
    // BTC subiu em relação ao preço de referência do contrato
    // → Polymarket ainda não ajustou → comprar YES
    const forca = Math.min(delta / 0.5, 1.0); // normalizar: 0.5% = força máxima
    return { direcao: 'UP', forca };
  }

  if (delta < -0.15) {
    const forca = Math.min(Math.abs(delta) / 0.5, 1.0);
    return { direcao: 'DOWN', forca };
  }

  return { direcao: 'NEUTRO', forca: 0 };
}
```

---

## 8. LIMITES E BOAS PRÁTICAS DA BINANCE

| Item | Limite | Ação |
|---|---|---|
| Conexões WebSocket simultâneas | 300 por IP | Usar streams combinados (1 conexão) |
| Mensagens por segundo recebidas | Sem limite documentado | Processar de forma assíncrona |
| Peso de requisição REST | 1.200 por minuto | Usar apenas na inicialização |
| Timeout do WebSocket | 24 horas | Reconectar após 23h preventivamente |
| Ping automático do servidor | A cada 3 minutos | Responder com Pong |

### Reconexão recomendada
```typescript
// Reconectar preventivamente a cada 23 horas
// (Binance fecha conexões após 24h)
setTimeout(() => reconectar(), 23 * 60 * 60 * 1000);

// Reconectar em caso de fechamento inesperado
ws.on('close', () => setTimeout(reconectar, 1000));
```

---

## 9. RESUMO — O QUE O AGENTE DEVE IMPLEMENTAR

```
BinanceWsService deve:
  1. Conectar em URL combinada com 3 streams (@trade + @kline_1m + @bookTicker)
  2. Ao conectar: buscar 10 candles históricos via REST e popular Redis
  3. @trade     → atualizar btc:price:live no Redis (TTL 5s)
  4. @bookTicker→ atualizar btc:bid:live e btc:ask:live (TTL 5s)
  5. @kline_1m  → manter buffer dos últimos 10 candles no Redis
               → quando k.x=true: recalcular RSI(7), EMA(3), EMA(8)
  6. Reconectar automaticamente com backoff exponencial
  7. Reconectar preventivamente após 23h

BtcAnalyzer consome do Redis:
  - btc:price:live    → Sinal 1 (lag arb)
  - btc:rsi:7         → Sinal 2 (momentum)
  - btc:ema:3 / ema:8 → Sinal 2 (momentum)
  - btc:bid:live      → Sinal 3 (orderbook imbalance — confirmação)
```

---

*09_binance_streams.md — Sentinel Trading Bot*
*Última atualização: 2026-03-21*
