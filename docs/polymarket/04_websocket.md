# 04_websocket.md
## WebSocket Polymarket — Dados em Tempo Real

---

## CONEXÃO

```
URL:     wss://ws-subscriptions-clob.polymarket.com/ws/market
Canal:   /ws/market (dados de mercado públicos)
         /ws/user   (dados do usuário — requer auth)
Keepalive: enviar string "PING" a cada 10 segundos — receber "PONG"
```

---

## SUBSCRIÇÃO INICIAL

Enviar logo após conectar:

```typescript
const msg = {
  type: "market",
  assets_ids: ["TOKEN_YES_ID", "TOKEN_NO_ID"],  // ambos os tokens do mercado
  custom_feature_enabled: true,   // habilita: best_bid_ask, new_market, market_resolved
  initial_dump: true,             // recebe snapshot do orderbook imediatamente
  level: 2,                       // nível de detalhe (padrão: 2)
};
ws.send(JSON.stringify(msg));
```

## EVENTOS RECEBIDOS

### `book` — snapshot do orderbook
```json
{
  "event_type": "book",
  "asset_id": "TOKEN_ID",
  "market": "0x...conditionId...",
  "bids": [{"price": "0.48", "size": "30"}, ...],
  "asks": [{"price": "0.52", "size": "25"}, ...],
  "timestamp": "1757908892351"
}
```

### `price_change` — atualização incremental
```json
{
  "event_type": "price_change",
  "market": "0x...",
  "price_changes": [{
    "asset_id": "TOKEN_ID",
    "price": "0.5",
    "size": "200",       // "0" = nível removido do book
    "side": "BUY",
    "best_bid": "0.5",
    "best_ask": "0.52"
  }],
  "timestamp": "1757908892351"
}
```

### `market_resolved` — resolução do contrato (requer custom_feature_enabled)
```json
{
  "event_type": "market_resolved",
  "market": "0x...conditionId...",
  "winning_asset_id": "TOKEN_ID_VENCEDOR",
  "winning_outcome": "Yes",
  "timestamp": "1766790415550"
}
```

### `best_bid_ask` — melhor bid e ask (requer custom_feature_enabled)
```json
{
  "event_type": "best_bid_ask",
  "asset_id": "TOKEN_ID",
  "best_bid": "0.51",
  "best_ask": "0.53",
  "spread": "0.02",
  "timestamp": "1766789469958"
}
```

---

## RECONEXÃO AUTOMÁTICA

```typescript
// Backoff exponencial: 1s, 2s, 4s, 8s, 16s, max 30s
let tentativas = 0;
const conectar = () => {
  const delay = Math.min(1000 * Math.pow(2, tentativas), 30000);
  setTimeout(() => {
    // reconectar e re-subscrever nos mesmos tokenIds
    tentativas++;
  }, delay);
};
ws.on('close', conectar);
ws.on('error', conectar);
ws.on('open', () => { tentativas = 0; }); // resetar contador
```

---

## REFERÊNCIAS ORIGINAIS
- `docs/polymarket/API Reference/WebSocket/Market Channel.md`
- `docs/polymarket/Documentation/Trading/WebSocket/WebSocket Overview.md`

---

*04_websocket.md — Sentinel Trading Bot — 2026-03-21*
