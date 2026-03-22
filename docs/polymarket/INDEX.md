# INDEX.md — Documentação Polymarket
## Mapa de Navegação para o Agente IA

> **Para o Agente IA:** Este arquivo é o ponto de entrada da pasta `docs/`.
> Antes de implementar qualquer funcionalidade que envolva a API Polymarket,
> localize aqui o arquivo correto e leia-o completamente.
> **Nunca assuma** — a resposta correta está em algum destes arquivos.

---

## REGRA DE USO

```
Antes de escrever QUALQUER código que:
  - Busque mercados          → leia 01_mercados_btc5min.md
  - Faça autenticação        → leia 02_autenticacao.md
  - Coloque ordens           → leia 03_ordens.md
  - Use WebSocket            → leia 04_websocket.md
  - Calcule fees             → leia 05_fees_ticksize.md
  - Monitore posições        → leia 06_posicoes_resolucao.md
  - Use contratos on-chain   → leia 07_contratos_enderecos.md
  - Trate erros/limites      → leia 08_erros_rate_limits.md
  - Implemente dados Binance → leia 09_binance_streams.md

E consulte também os originais em:
  docs/polymarket/API Reference/
  docs/polymarket/Documentation/
```

---

## ARQUIVOS DESTA PASTA

### Guias Práticos (criados para o projeto Sentinel)

| Arquivo | O que contém | Quando usar |
|---|---|---|
| `01_mercados_btc5min.md` | **CRÍTICO** — Como encontrar mercados BTC 5min, campos exatos, tokenIds YES/NO | Estratégia principal — sempre |
| `02_autenticacao.md` | L1, L2, headers obrigatórios, EIP-712, tipos de assinatura | Ao implementar ClobService |
| `03_ordens.md` | Criar, cancelar, tipos (FOK/GTC/GTD/FAK), campos exatos do objeto Order | Ao implementar ExecutorService |
| `04_websocket.md` | Conexão, subscrição, eventos, PING/PONG, reconexão | Ao implementar WsService |
| `05_fees_ticksize.md` | Cálculo de fee por tipo de mercado, tick sizes, como buscar dinamicamente | Antes de qualquer ordem |
| `06_posicoes_resolucao.md` | Posições abertas, resolução de mercado, redeem de tokens | Ao implementar PositionsService |
| `07_contratos_enderecos.md` | Endereços Polygon mainnet, USDC.e, CTF Exchange, Neg Risk | Ao usar ethers.js |
| `08_erros_rate_limits.md` | Todos os códigos de erro, rate limits por endpoint, heartbeat | Ao implementar tratamento de erros |
| `09_binance_streams.md` | **CRÍTICO** — Streams Binance, URLs exatas, lag arb, Redis, cálculo delta | Ao implementar BinanceWsService |

### Estratégias (lógica de trading)

| Arquivo | Estratégia |
|---|---|
| `../estrategias/btc5min.md` | BTC UP/DOWN 5min — estratégia principal |
| `../estrategias/yesno_arb.md` | YES+NO Arbitrage |
| `../estrategias/market_maker.md` | Market Making |
| `../estrategias/news_sentiment.md` | News Sentiment |

### Documentação Original Polymarket 2026

```
docs/polymarket/
├── API Reference/
│   ├── Bridge/
│   ├── Builders/
│   ├── CLOB Markets/
│   ├── Comments/
│   ├── Events/                  ← como buscar eventos/mercados
│   ├── Leaderboard/
│   ├── Markets/                 ← campos completos do objeto Market
│   ├── Orderbook & Pricing/     ← book, midpoint, spread, price history
│   ├── Orders/                  ← POST order, cancel, heartbeat
│   ├── Overview/                ← autenticação, rate limits, SDKs
│   ├── Profile/                 ← posições do usuário
│   ├── Rebates/
│   ├── Relayer/                 ← gasless transactions
│   ├── Rewards/
│   ├── Search/
│   ├── Series/
│   ├── Sports/
│   ├── Tags/
│   ├── Trades/
│   └── WebSocket/
└── Documentation/
    ├── Builder Program/
    ├── Core Concepts/
    │   ├── Markets & Events.md   ← conceitos fundamentais
    │   ├── Order Lifecycle.md    ← estados das ordens
    │   ├── Positions & Tokens.md ← tokens YES/NO, split/merge/redeem
    │   ├── Prices & Orderbook.md ← como funciona o CLOB
    │   └── Resolution.md         ← como mercados são resolvidos
    ├── Getting Started/
    ├── Market Data/              ← como buscar mercados
    ├── Market Makers/            ← liquidity rewards, rebates
    ├── Resources/
    │   ├── Contract Addresses.md ← TODOS os endereços Polygon
    │   └── Error Codes.md        ← todos os erros possíveis
    └── Trading/
        ├── Fees.md               ← tabela completa de fees
        ├── Orders/               ← criar, cancelar, heartbeat
        ├── Orderbook.md
        └── WebSocket/
```

---

## CAMPOS CRÍTICOS — REFERÊNCIA RÁPIDA

### Para encontrar mercados BTC 5min
```
API: GET https://gamma-api.polymarket.com/events
Filtro obrigatório: active=true&closed=false
Campo para filtrar: slug (contém "bitcoin" + "5" ou "5-min")
Campo que tem os tokens: markets[].clobTokenIds (JSON string com array de 2 IDs)
Campo que tem os outcomes: markets[].outcomes (JSON string: '["Yes","No"]')
Campo de tempo: markets[].endDate (ISO 8601)
Campo tick size: markets[].orderPriceMinTickSize
```

### Para colocar uma ordem
```
Endpoint: POST https://clob.polymarket.com/order
Headers obrigatórios: POLY_ADDRESS, POLY_SIGNATURE, POLY_TIMESTAMP, POLY_API_KEY, POLY_PASSPHRASE
Campos obrigatórios do objeto order: maker, signer, taker, tokenId, makerAmount,
  takerAmount, side, expiration, nonce, feeRateBps, signature, salt, signatureType
Valores em USDC com 6 decimais: $1.00 = "1000000"
```

### Binance — streams para leitura antecipada
```
URL combinada (3 streams numa conexão só — RECOMENDADO):
wss://stream.binance.com:9443/stream?streams=btcusdt@trade/btcusdt@kline_1m/btcusdt@bookTicker

Streams individuais:
  @trade      → preço a cada trade (<10ms latência) — para lag arb
  @kline_1m   → candles 1min atualizados em tempo real — para RSI/EMA
  @bookTicker → melhor bid/ask em tempo real — para pressão direcional

REST (inicialização, busca candles históricos):
  https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=1m&limit=10

Detalhes completos: 09_binance_streams.md
```

### WebSocket Polymarket para dados ao vivo
```
URL: wss://ws-subscriptions-clob.polymarket.com/ws/market
Subscrição: { "type": "market", "assets_ids": [...tokenIds], "custom_feature_enabled": true }
Keepalive: enviar "PING" a cada 10s, receber "PONG"
Eventos: book, price_change, last_trade_price, market_resolved, best_bid_ask
```

---

*INDEX.md — Sentinel Trading Bot*
*Última atualização: 2026-03-21*
