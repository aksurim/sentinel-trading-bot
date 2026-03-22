# 02_autenticacao.md
## Autenticação na API Polymarket (CLOB)

---

## RESUMO RÁPIDO

```
APIs públicas (sem auth): Gamma API, Data API, CLOB read endpoints
APIs autenticadas:         CLOB trading endpoints (ordens, cancelamentos, heartbeat)

Dois níveis:
  L1 → usa private key para derivar credenciais (feito UMA vez)
  L2 → usa as credenciais para assinar cada requisição (feito em TODA chamada)
```

---

## 1. DERIVAR CREDENCIAIS L1 → L2

Feito uma única vez por conta. Usar o SDK oficial:

```typescript
import { ClobClient } from "@polymarket/clob-client";
import { Wallet } from "ethers"; // v5.8.0 obrigatório

const HOST = "https://clob.polymarket.com";
const CHAIN_ID = 137; // Polygon mainnet — fixo

const signer = new Wallet(process.env.POLY_PRIVATE_KEY_1);
const tempClient = new ClobClient(HOST, CHAIN_ID, signer);

// Cria novas credenciais OU deriva as existentes (idempotente)
const apiCreds = await tempClient.createOrDeriveApiKey();

// Retorna:
// {
//   apiKey: "550e8400-e29b-41d4-a716-446655440000",  ← UUID
//   secret: "base64EncodedSecretString",
//   passphrase: "randomPassphraseString"
// }
```

**Salvar no banco encriptado.** Na próxima inicialização, usar `createOrDeriveApiKey()` novamente — retorna as mesmas credenciais se o nonce for 0.

---

## 2. INICIALIZAR CLIENT COM L2

```typescript
const client = new ClobClient(
  HOST,
  CHAIN_ID,
  signer,
  apiCreds,          // credenciais derivadas no passo anterior
  0,                 // signatureType: 0=EOA, 1=POLY_PROXY, 2=GNOSIS_SAFE
  signer.address,    // funder: endereço que tem o USDC.e
);
```

### Tipos de assinatura (signatureType)

| Valor | Nome | Quando usar |
|---|---|---|
| `0` | EOA | Wallet MetaMask/nova — você paga gas em POL |
| `1` | POLY_PROXY | Usuários Magic Link que exportaram PK do polymarket.com |
| `2` | GNOSIS_SAFE | Proxy wallet de usuários que logaram no polymarket.com |

**Para o Sentinel:** usar `0` (EOA) em wallets novas criadas pelo usuário.

---

## 3. HEADERS L2 (enviados automaticamente pelo SDK)

Toda requisição autenticada inclui estes 5 headers:

| Header | Conteúdo |
|---|---|
| `POLY_ADDRESS` | Endereço do signatário (signer address) |
| `POLY_SIGNATURE` | HMAC-SHA256 do request usando o `secret` |
| `POLY_TIMESTAMP` | Timestamp UNIX atual (segundos) |
| `POLY_API_KEY` | O `apiKey` derivado |
| `POLY_PASSPHRASE` | O `passphrase` derivado |

O SDK gera esses headers automaticamente. Se usar REST direto, implementar HMAC conforme:
- TypeScript: `github.com/Polymarket/clob-client/blob/main/src/signing/hmac.ts`
- Python: `github.com/Polymarket/py-clob-client/blob/main/py_clob_client/signing/hmac.py`

---

## 4. ASSINATURA EIP-712 DAS ORDENS

Cada ordem requer assinatura EIP-712 além dos headers L2:

```typescript
const domain = {
  name: "ClobAuthDomain",
  version: "1",
  chainId: 137,  // Polygon — fixo
};

const types = {
  ClobAuth: [
    { name: "address",   type: "address" },
    { name: "timestamp", type: "string" },
    { name: "nonce",     type: "uint256" },
    { name: "message",   type: "string" },
  ],
};

const value = {
  address: signerAddress,
  timestamp: ts,
  nonce: nonce,
  message: "This message attests that I control the given wallet",
};
```

**O SDK faz isso automaticamente ao criar ordens.** Só necessário se implementar REST diretamente.

---

## 5. ERROS COMUNS DE AUTENTICAÇÃO

| Erro | Causa | Solução |
|---|---|---|
| `INVALID_SIGNATURE` | Private key errada ou mal formatada | Verificar que começa com "0x" |
| `NONCE_ALREADY_USED` | Nonce já usado para criar API key | Usar `deriveApiKey()` com o mesmo nonce |
| `Invalid Funder Address` | Endereço funder incorreto | Verificar em polymarket.com/settings |
| `Unauthorized/Invalid api key` | API key expirada ou inválida | Re-derivar com `createOrDeriveApiKey()` |

---

## 6. REFERÊNCIAS ORIGINAIS

- `docs/polymarket/API Reference/Overview/Authentication.md` — documentação completa
- `docs/polymarket/API Reference/Overview/Clients & SDKs.md` — SDKs oficiais

---

*02_autenticacao.md — Sentinel Trading Bot*
*Última atualização: 2026-03-21*
