# 08_erros_rate_limits.md
## Erros, Rate Limits e Tratamento

---

## RATE LIMITS — LIMITES CONSERVADORES PARA O BOT

| Endpoint | Limite real | Usar no bot |
|---|---|---|
| POST /order | 3.500/10s | máx 10/s |
| DELETE /order | 3.000/10s | máx 10/s |
| GET /book | 1.500/10s | máx 50/s |
| GET /midpoint | 1.500/10s | máx 50/s |
| Gamma /events | 500/10s | máx 5/s |
| Gamma /markets | 300/10s | máx 5/s |
| Relayer /submit | 25/min | máx 1/s |

Em caso de 429: backoff exponencial, começar com 1 segundo.

---

## ERROS HTTP

| Código | Significado | Ação |
|---|---|---|
| 400 | Payload inválido | Logar, NÃO tentar novamente |
| 401 | API key inválida | Re-derivar credenciais |
| 425 | Matching engine reiniciando | Aguardar 2s e tentar novamente |
| 429 | Rate limit | Backoff exponencial |
| 503 | Trading desativado | Pausar executor, alertar dashboard |

---

## ERROS DE ORDEM

| Mensagem | Ação |
|---|---|
| FOK_ORDER_NOT_FILLED_ERROR | Normal — tentar próximo ciclo |
| INVALID_ORDER_MIN_TICK_SIZE | Arredondar preço para tick correto |
| INVALID_ORDER_NOT_ENOUGH_BALANCE | Alertar, pausar conta |
| MARKET_NOT_READY | Aguardar 500ms e tentar |

---

## HEARTBEAT CRÍTICO

Se heartbeat não chegar em 10s (tolerância +5s):
TODAS as ordens GTC abertas são CANCELADAS automaticamente.
HeartbeatService deve enviar a cada 5s por conta ativa.

---

Referência original: docs/polymarket/Documentation/Resources/Error Codes.md

*08_erros_rate_limits.md — Sentinel — 2026-03-21*
