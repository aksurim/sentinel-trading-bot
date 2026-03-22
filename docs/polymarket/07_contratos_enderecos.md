# 07_contratos_enderecos.md
## Endereços de Contratos — Polygon Mainnet (Chain ID: 137)

---

## CONTRATOS DE TRADING

| Contrato | Endereço | Uso |
|---|---|---|
| CTF Exchange (padrão) | `0x4bFb41d5B3570DeFd03C39a9A4D8dE6Bd8B8982E` | Mercados binários normais |
| Neg Risk CTF Exchange | `0xC5d563A36AE78145C45a50134d48A1215220f80a` | Mercados multi-outcome |
| Neg Risk Adapter | `0xd91E80cF2E7be2e162c6513ceD06f1dD0dA35296` | Conversão tokens neg risk |
| CTF (token storage) | `0x4D97DCd97eC945f40cF65F87097ACe5EA0476045` | Split/merge/redeem |

## TOKENS

| Token | Endereço | Decimais |
|---|---|---|
| USDC.e (colateral) | `0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174` | 6 |

## WALLETS

| Contrato | Endereço |
|---|---|
| Polymarket Proxy Factory | `0xaB45c5A4B0c941a2F231C04C3f49182e1A254052` |
| Gnosis Safe Factory | `0xaacfeea03eb1561c4e67d661e40682bd20e3541b` |

## RESOLUÇÃO

| Contrato | Endereço |
|---|---|
| UmaCtfAdapter v3.0 | `0x157Ce2d672854c848c9b79C49a8Cc6cc89176a49` |
| UmaCtfAdapter v2.0 | `0x6A9D222616C90FcA5754cd1333cFD9b7fb6a4F74` |

---

## USO NO CÓDIGO

\`\`\`typescript
export const CONTRATOS = {
  CTF_EXCHANGE:      "0x4bFb41d5B3570DeFd03C39a9A4D8dE6Bd8B8982E",
  NEG_RISK_EXCHANGE: "0xC5d563A36AE78145C45a50134d48A1215220f80a",
  CTF:               "0x4D97DCd97eC945f40cF65F87097ACe5EA0476045",
  USDC_E:            "0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174",
} as const;

export const CHAIN_ID = 137;
\`\`\`

Referência original: docs/polymarket/Documentation/Resources/Contract Addresses.md

*07_contratos_enderecos.md — Sentinel — 2026-03-21*
