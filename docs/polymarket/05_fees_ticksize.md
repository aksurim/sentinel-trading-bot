# 05_fees_ticksize.md
## Fees e Tick Size

---

## MERCADOS COM FEE

Apenas estes mercados cobram fee de taker:
- **Todos os mercados crypto** (inclui BTC 5min)
- NCAAB (basquete universitário)
- Serie A (futebol italiano)

**Todos os outros mercados: fee zero.**

---

## FEE CRYPTO — FÓRMULA

```
fee = C × p × 0.25 × (p × (1 - p))²
```
Onde `C` = shares negociadas, `p` = preço do share.

**Fee máxima: 1,56% quando p = 0,50 (probabilidade 50/50)**
Fee cai para quase zero nos extremos (p próximo de 0 ou 1).

### Tabela resumida (mercados crypto)
| Preço | Fee efetiva |
|---|---|
| $0.10 | 0.20% |
| $0.25 | 0.88% |
| $0.40 | 1.44% |
| $0.50 | **1.56% (máximo)** |
| $0.60 | 1.44% |
| $0.75 | 0.88% |
| $0.90 | 0.20% |

---

## COMO BUSCAR FEE DINAMICAMENTE

**OBRIGATÓRIO antes de criar qualquer ordem em mercado com fee.**
O SDK faz isso automaticamente, mas se usar REST direto:

```typescript
// Buscar fee rate para o token
const resp = await fetch(
  `https://clob.polymarket.com/fee-rate?token_id=${tokenId}`
);
const { rate } = await resp.json();
// rate é o feeRateBps a incluir no objeto da ordem

// Incluir no objeto order ANTES de assinar:
order.feeRateBps = rate.toString();
```

**Nunca hardcodar o feeRateBps.** A fee pode mudar — buscar sempre.

---

## TICK SIZE

O preço da ordem deve ser múltiplo do tick size do mercado.
Ordem com preço fora do tick é **rejeitada** com `INVALID_ORDER_MIN_TICK_SIZE`.

| Tick | Precisão | Exemplos válidos |
|---|---|---|
| `0.1` | 1 decimal | 0.1, 0.2, 0.5, 0.9 |
| `0.01` | 2 decimais | 0.01, 0.48, 0.50, 0.99 |
| `0.001` | 3 decimais | 0.001, 0.500, 0.999 |
| `0.0001` | 4 decimais | 0.0001, 0.5000, 0.9999 |

**BTC 5min usa tick de 0.01** (confirmado no campo `orderPriceMinTickSize`).

### Arredondar preço para tick correto
```typescript
function arredondarParaTick(preco: number, tickSize: number): number {
  return Math.round(preco / tickSize) * tickSize;
}

// Exemplo: arredondarParaTick(0.4823, 0.01) → 0.48
```

---

## REFERÊNCIAS ORIGINAIS
- `docs/polymarket/Documentation/Trading/Fees.md`
- `docs/polymarket/Documentation/Market Makers/Maker Rebates Program.md`

---

*05_fees_ticksize.md — Sentinel Trading Bot — 2026-03-21*
