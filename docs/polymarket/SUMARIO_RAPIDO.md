# Sumario Rapido - Polymarket 2026

Indice de navegacao para consulta rapida da base local.

## Cobertura da pasta

- Total mapeado: `156` arquivos em `docs/polymarket-2026`.
- Blocos principais:
  - `API Reference/` (`101` arquivos)
  - `Documentation/` (`52` arquivos)
  - `README.md`, `modelo_env.md`, `SUMARIO_RAPIDO.md`

## Onde buscar cada assunto

### 1) Fundamentos e arquitetura da Polymarket
- `Documentation/Getting Started/Overview.md`
- `Documentation/Getting Started/Polymarket 101.md`
- `Documentation/Core Concepts/Markets & Events.md`
- `Documentation/Core Concepts/Prices & Orderbook.md`
- `Documentation/Core Concepts/Positions & Tokens.md`
- `Documentation/Core Concepts/Order Lifecycle.md`
- `Documentation/Core Concepts/Resolution.md`

### 2) Descoberta de mercado e dados publicos
- `Documentation/Market Data/Overview.md`
- `Documentation/Market Data/Fetching Markets.md`
- `Documentation/Market Data/Subgraph.md`
- `API Reference/Events/*.md`
- `API Reference/Markets/*.md`
- `API Reference/Search/*.md`
- `API Reference/Tags/*.md`
- `API Reference/Sports/*.md`

### 3) Trading (CLOB)
- `Documentation/Trading/Overview.md`
- `Documentation/Trading/Quickstart.md`
- `Documentation/Trading/Fees.md`
- `Documentation/Trading/Orderbook.md`
- `Documentation/Trading/Orders/*.md`
- `API Reference/Orders/*.md`
- `API Reference/Orderbook & Pricing/*.md`
- `API Reference/WebSocket/*.md`

### 4) Gasless / Relayer / Builder
- `Documentation/Trading/Gasless Transactions.md`
- `Documentation/Builder Program/Builder Program.md`
- `Documentation/Builder Program/API Keys.md`
- `Documentation/Builder Program/Tiers.md`
- `API Reference/Relayer/*.md`
- `API Reference/Builders/*.md`

### 5) Posicoes, PnL e perfil
- `API Reference/Profile/Get current positions for a user.md`
- `API Reference/Profile/Get closed positions for a user.md`
- `API Reference/Profile/Get positions for a market.md`
- `API Reference/Profile/Get total value of a user's positions.md`
- `API Reference/Trades/*.md`

### 6) Operacao e suporte
- `Documentation/Resources/Error Codes.md`
- `Documentation/Resources/Contract Addresses.md`
- `Documentation/Resources/Blockchain Data Resources.md`
- `API Reference/Overview/Rate Limits.md`

## Endpoints chave para o Sentinel

- Gamma (descoberta): `https://gamma-api.polymarket.com/events`, `https://gamma-api.polymarket.com/markets`
- Data API (posicoes): `https://data-api.polymarket.com/positions?user={address}`
- CLOB (book/preco): `https://clob.polymarket.com/book`, `.../price`, `.../midpoint`, `.../spread`
- Relayer (quando aplicavel): `https://relayer-v2.polymarket.com`

## Variaveis de ambiente usadas pelo backend atual

Conforme `backend/src/market-data/trade.service.ts`:
- `POLY_API_KEY`
- `POLY_PRIVATE_KEY`
- `POLY_WALLET_ADDRESS`
- `POLY_SIGNER_ADDRESS` (validacao opcional)
- `RPC_URL`
- `USDC_CONTRACT_ADDRESS`

Observacoes:
- `POLY_SECRET` e `POLY_PASSPHRASE` nao sao usados no `TradeService` atual.
- Se usar Relayer API direta, entram `RELAYER_API_KEY` e `RELAYER_API_KEY_ADDRESS`.
- Para consultas de usuario na Data API, endereco em minusculo evita inconsistencias de filtro.
