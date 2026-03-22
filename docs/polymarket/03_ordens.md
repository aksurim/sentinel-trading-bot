# 03_ordens.md
## Criar, Enviar e Cancelar Ordens

---

## 1. TIPOS DE ORDEM — QUAL USAR NO SENTINEL

| Tipo | Comportamento | Uso no Sentinel |
|---|---|---|
| **FOK** | Fill or Kill — preenche 100% ou cancela | BTC 5min, YES+NO Arb — entradas |
| **FAK** | Fill and Kill — preenche o que tiver, cancela o resto | Saídas parciais |
| **GTC** | Good Till Cancelled — fica no book até cancelar | Market Making |
| **GTD** | Good Till Date — expira em timestamp definido | Ordens com janela de tempo |

**Regra para BTC 5min:** sempre **FOK**. Se não preencher 100%, o sinal expirou.

---

## 2. CRIAR E ENVIAR ORDEM (SDK — recomendado)

### Ordem de mercado FOK (BTC 5min)
```typescript
import { ClobClient, Side, OrderType } from "@polymarket/clob-client";

// BUY YES (BTC vai subir)
const order = await client.createMarketOrder(
  {
    tokenID: yesTokenId,           // token ID do YES do mercado ativo
    side: Side.BUY,
    amount: 50,                    // $50 USDC a gastar
    price: 0.70,                   // preço máximo — slippage protection
  },
  {
    tickSize: "0.01",              // buscar de market.orderPriceMinTickSize
    negRisk: false,                // BTC 5min é sempre false
  },
);
const resposta = await client.postOrder(order, OrderType.FOK);

// BUY NO (BTC vai cair)
const orderNo = await client.createMarketOrder(
  {
    tokenID: noTokenId,
    side: Side.BUY,
    amount: 50,
    price: 0.70,
  },
  { tickSize: "0.01", negRisk: false },
);
await client.postOrder(orderNo, OrderType.FOK);
```

### Em um passo só (createAndPostMarketOrder)
```typescript
const resposta = await client.createAndPostMarketOrder(
  { tokenID: yesTokenId, side: Side.BUY, amount: 50, price: 0.70 },
  { tickSize: "0.01", negRisk: false },
  OrderType.FOK,
);
```

---

## 3. OBJETO ORDER — CAMPOS EXATOS (para REST direto)

Se não usar o SDK, o body do `POST /order` deve ser:

```json
{
  "order": {
    "maker": "0x...",           // proxy wallet address (funder)
    "signer": "0x...",          // endereço que assina (pode ser igual ao maker)
    "taker": "0x0000000000000000000000000000000000000000",
    "tokenId": "71321045...",   // token ID do YES ou NO
    "makerAmount": "50000000",  // USDC com 6 decimais: $50 = 50000000
    "takerAmount": "96153846",  // calculado: makerAmount / price
    "side": "BUY",
    "expiration": "0",          // 0 = sem expiração (para FOK não importa)
    "nonce": "0",               // pode ser "0" — salt garante unicidade
    "feeRateBps": "156",        // buscar SEMPRE de GET /fee-rate?token_id={tokenId}
    "signature": "0x...",       // assinatura EIP-712
    "salt": 1234567890,         // número aleatório para unicidade da ordem
    "signatureType": 0          // 0=EOA
  },
  "owner": "uuid-do-api-key",   // o apiKey (UUID) — não o secret
  "orderType": "FOK",
  "deferExec": false
}
```

### Cálculo de makerAmount e takerAmount
```typescript
// USDC tem 6 decimais
const USDC_DECIMALS = 1_000_000;

// Para BUY: você dá USDC, recebe tokens
// makerAmount = valor em USDC que você quer gastar
// takerAmount = quantos tokens você espera receber
const makerAmount = Math.floor(usdcAmount * USDC_DECIMALS).toString();
const takerAmount = Math.floor((usdcAmount / price) * USDC_DECIMALS).toString();
```

---

## 4. RESPOSTA DA ORDEM

```json
{
  "success": true,
  "orderID": "0xabcdef...",   // ID da ordem (hash) — guardar no banco
  "status": "matched",         // "matched" | "live" | "delayed" | "unmatched"
  "makingAmount": "50000000",
  "takingAmount": "96153846",
  "transactionsHashes": ["0x..."],  // presente quando status = "matched"
  "tradeIDs": ["trade-123"],
  "errorMsg": ""
}
```

### Status importantes para o bot

| Status | Significado | Ação no bot |
|---|---|---|
| `matched` | Ordem executada imediatamente | Registrar Trade no banco, criar Position |
| `live` | Ordem no book aguardando | Monitorar via WebSocket User Channel |
| `delayed` | Mercado de sports com delay de 3s | Aguardar |
| `unmatched` | FOK não conseguiu preencher | Log de aviso, não é erro do bot |

---

## 5. HEARTBEAT — OBRIGATÓRIO PARA ORDENS ABERTAS

Se ordens GTC estiverem abertas (market making), heartbeat é **crítico**.
Sem heartbeat a cada 10s (tolerância +5s), todas as ordens são canceladas.

```typescript
// HeartbeatService — loop que roda em background
let heartbeatId = "";
const INTERVALO_MS = 5000; // 5 segundos

setInterval(async () => {
  try {
    const resp = await client.postHeartbeat(heartbeatId);
    heartbeatId = resp.heartbeat_id;
  } catch (err) {
    // Em erro 400: o servidor retorna o heartbeat_id correto
    // Extrair e usar na próxima chamada
  }
}, INTERVALO_MS);
```

**Para estratégia BTC 5min com FOK:** heartbeat ainda recomendado para
manter a sessão ativa e evitar problemas de autenticação.

---

## 6. CANCELAR ORDENS

```typescript
// Cancelar uma ordem específica
await client.cancelOrder(orderId);

// Cancelar múltiplas ordens
await client.cancelOrders([orderId1, orderId2]);

// Cancelar todas as ordens
await client.cancelAll();

// Cancelar ordens de um mercado específico
await client.cancelMarketOrders({ asset_id: tokenId });
```

---

## 7. ERROS COMUNS DE ORDENS

| Erro | Causa | Solução |
|---|---|---|
| `FOK_ORDER_NOT_FILLED_ERROR` | Não havia liquidez suficiente | Normal — tentar próximo ciclo |
| `INVALID_ORDER_MIN_TICK_SIZE` | Preço fora do tick permitido | Arredondar para o tick correto |
| `INVALID_ORDER_NOT_ENOUGH_BALANCE` | USDC insuficiente ou sem allowance | Verificar saldo e aprovações |
| `INVALID_ORDER_DUPLICATED` | Mesma ordem enviada duas vezes | Verificar salt aleatório |
| `MARKET_NOT_READY` | Mercado ainda não aceita ordens | Aguardar e tentar novamente |

---

## 8. BATCH DE ORDENS (até 15 por request)

```typescript
// Para YES+NO Arb — enviar as duas ordens simultaneamente
const [respostaYes, respostaNo] = await Promise.all([
  client.postOrder(ordemYes, OrderType.FOK),
  client.postOrder(ordemNo, OrderType.FOK),
]);

// OU usar batch endpoint (mais eficiente):
const respostas = await client.postOrders([
  { order: ordemYes, orderType: OrderType.FOK },
  { order: ordemNo,  orderType: OrderType.FOK },
]);
```

---

## 9. REFERÊNCIAS ORIGINAIS

- `docs/polymarket/Documentation/Trading/Orders/Orders Create Order.md`
- `docs/polymarket/Documentation/Trading/Orders/Orders Overview.md`
- `docs/polymarket/API Reference/Orders/Post a new order.md`
- `docs/polymarket/API Reference/Orders/Send heartbeat.md`

---

*03_ordens.md — Sentinel Trading Bot*
*Última atualização: 2026-03-21*
