# 06_posicoes_resolucao.md
## Posições, Resolução e Redeem

---

## BUSCAR POSIÇÕES ABERTAS

```typescript
// Data API — sem autenticação
const resp = await fetch(
  `https://data-api.polymarket.com/positions?user=${walletAddress.toLowerCase()}`
);
// ATENÇÃO: usar endereço em minúsculo — evita inconsistências de filtro
```

### Campos importantes da posição
```json
{
  "conditionId": "0x...",
  "tokenId": "7132104...",
  "outcome": "Yes",
  "size": "100",           // quantidade de shares
  "avgPrice": "0.52",      // preço médio de entrada
  "currentPrice": "0.67",  // preço atual de mercado
  "unrealizedPnl": "15.0"  // PnL não realizado
}
```

---

## MONITORAR RESOLUÇÃO VIA WEBSOCKET

Quando `custom_feature_enabled: true`, o evento `market_resolved` chega:

```typescript
ws.on('message', (data) => {
  const msg = JSON.parse(data.toString());
  if (msg.event_type === 'market_resolved') {
    const ganhou = msg.winning_asset_id === posicao.tokenId;
    const pnl = ganhou
      ? posicao.size * (1.00 - posicao.avgPrice)   // ganhou $1 por share
      : -(posicao.size * posicao.avgPrice);          // perdeu tudo
    // Atualizar Position no banco: status=RESOLVED, pnl=pnl
  }
});
```

---

## REDEEM DE TOKENS VENCEDORES

Após resolução, resgatar USDC.e usando o contrato CTF:

```typescript
import { ethers } from "ethers"; // v5.8.0

const CTF_ADDRESS = "0x4D97DCd97eC945f40cF65F87097ACe5EA0476045";
const USDC_ADDRESS = "0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174";

const ctfAbi = ["function redeemPositions(address,bytes32,bytes32,uint256[]) external"];
const ctfContract = new ethers.Contract(CTF_ADDRESS, ctfAbi, signer);

await ctfContract.redeemPositions(
  USDC_ADDRESS,        // collateralToken
  ethers.constants.HashZero, // parentCollectionId (0x0 para mercados raiz)
  conditionId,         // conditionId do mercado
  [1, 2],             // indexSets: [1]=YES, [2]=NO, [3]=ambos
);
// Queima os tokens vencedores e retorna USDC.e para a wallet
```

---

## REFERÊNCIAS ORIGINAIS
- `docs/polymarket/API Reference/Profile/Get current positions for a user.md`
- `docs/polymarket/Documentation/Trading/CTF Tokens/CTF Tokens Redeem Tokens.md`
- `docs/polymarket/Documentation/Core Concepts/Resolution.md`

---

*06_posicoes_resolucao.md — Sentinel Trading Bot — 2026-03-21*
