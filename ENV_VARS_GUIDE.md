# ENV_VARS_GUIDE.md — Sentinel Trading Bot
## Guia Completo de Variáveis de Ambiente

> Última atualização: 2026-03-22
> Este arquivo documenta TODAS as variáveis do `.env` raiz do projeto.
> O `.env` da pasta `apps/frontend/` contém apenas NEXTAUTH_URL, NEXTAUTH_SECRET e BACKEND_URL.

---

## Legenda

| Badge | Significado |
|---|---|
| `VOCÊ GERA` | Gerar valor aleatório conforme instrução |
| `POLYMARKET` | Copiar do site polymarket.com |
| `FIXO` | Não alterar — valor já está correto |
| `RAILWAY` | Preenchido automaticamente no deploy |
| `VOCÊ DECIDE` | Você escolhe o valor conforme sua estratégia |

---

## DASHBOARD AUTH

| Variável | Badge | Como obter |
|---|---|---|
| `NEXTAUTH_SECRET` | `VOCÊ GERA` | PowerShell: `[Convert]::ToBase64String((1..32|%{[byte](Get-Random -Max 256)}))` |
| `NEXTAUTH_URL` | `FIXO local` | Manter `http://localhost:3000` em dev. No Fly.io: URL pública do frontend |
| `DASHBOARD_USERNAME` | `VOCÊ DECIDE` | Login da dashboard. Ex: `admin` |
| `DASHBOARD_PASSWORD` | `VOCÊ DECIDE` | Senha forte — protege acesso ao bot |

---

## DATABASE E REDIS

| Variável | Badge | Como obter |
|---|---|---|
| `DATABASE_URL` | `RAILWAY` | Dev local: `postgresql://sentinel:password@localhost:5432/sentinel_db`. Fly.io: valor gerado pelo painel |
| `DB_PASSWORD` | `VOCÊ DECIDE` | Senha do PostgreSQL local. Ex: `password` |
| `REDIS_URL` | `RAILWAY` | Dev local: `redis://localhost:6379`. Fly.io: valor gerado pelo Upstash |

---

## BACKEND

| Variável | Badge | Como obter |
|---|---|---|
| `BACKEND_PORT` | `FIXO` | Manter `4000`. Fly.io sobrescreve automaticamente via `PORT` |
| `BACKEND_URL` | `FIXO local` | Dev: `http://localhost:4000`. Fly.io: URL pública do backend |
| `JWT_SECRET` | `VOCÊ GERA` | Valor diferente do NEXTAUTH_SECRET — mesmo comando PowerShell |

---

## POLYMARKET — CONTA 1 (principal)

> ⚠️ Conta criada diretamente no site polymarket.com → `POLY_SIGNATURE_TYPE_1=2` obrigatório

| Variável | Badge | Como obter |
|---|---|---|
| `POLY_PRIVATE_KEY_1` | `POLYMARKET` | Chave privada exportada da conta. Em polymarket.com → Settings → Chave privada. Começa com `0x`. **NUNCA compartilhar.** |
| `POLY_WALLET_ADDRESS_1` | `POLYMARKET` | Endereço proxy (funder). Em polymarket.com → Settings → Perfil → campo Endereço. Ex: `0x09b1...7b60` |
| `POLY_SIGNER_ADDRESS_1` | `POLYMARKET` | Endereço do signatário EOA (quem assina as ordens). Diferente do WALLET_ADDRESS para contas do site |
| `POLY_SIGNATURE_TYPE_1` | `FIXO = 2` | **Sempre 2** para contas criadas no polymarket.com (Gnosis Safe proxy). Usar 0 apenas para wallets EOA puras criadas no MetaMask |

### Credenciais L2 da Conta 1 — OBRIGATÓRIAS

> ⚠️ Estas variáveis são **críticas** — sem elas o bot não consegue verificar saldo nem executar ordens.
> Obtidas em polymarket.com → Settings → Chaves API do Relayer (ou Códigos do Construtor).

| Variável | Badge | Como obter |
|---|---|---|
| `POLY_API_KEY_1` | `POLYMARKET` | UUID da API Key. Em polymarket.com → Settings → Códigos do Construtor → copiar o valor da Chave API ativa |
| `POLY_SECRET_1` | `POLYMARKET` | Secret da API Key. Exibido apenas no momento da criação da chave. Se não tiver mais, criar nova chave |
| `POLY_PASSPHRASE_1` | `POLYMARKET` | Passphrase da API Key. Exibido apenas no momento da criação da chave |

> **Importante:** Se não tiver o secret e passphrase salvos, acesse polymarket.com → Settings → Códigos do Construtor → clique em **"Criar novo"** para gerar novas credenciais e copie os 3 valores imediatamente.

---

## POLYMARKET — CONTA 2 (opcional)

> Descomentar e preencher apenas quando adicionar uma segunda conta.

| Variável | Badge | Como obter |
|---|---|---|
| `POLY_PRIVATE_KEY_2` | `POLYMARKET` | Igual à Conta 1, para a segunda conta |
| `POLY_WALLET_ADDRESS_2` | `POLYMARKET` | Endereço proxy da segunda conta |
| `POLY_SIGNER_ADDRESS_2` | `POLYMARKET` | Endereço signatário da segunda conta |
| `POLY_SIGNATURE_TYPE_2` | `FIXO = 2` | Sempre 2 para contas do site |
| `POLY_API_KEY_2` | `POLYMARKET` | API Key da segunda conta |
| `POLY_SECRET_2` | `POLYMARKET` | Secret da segunda conta |
| `POLY_PASSPHRASE_2` | `POLYMARKET` | Passphrase da segunda conta |

---

## POLYMARKET — URLs e APIs (não alterar)

| Variável | Valor fixo |
|---|---|
| `CLOB_HOST` | `https://clob.polymarket.com` |
| `GAMMA_API` | `https://gamma-api.polymarket.com` |
| `DATA_API` | `https://data-api.polymarket.com` |
| `RELAYER_URL` | `https://relayer-v2.polymarket.com` |
| `WS_URL` | `wss://ws-subscriptions-clob.polymarket.com/ws/market` |
| `POLYGON_CHAIN_ID` | `137` |

---

## CONTRATOS POLYGON MAINNET (não alterar)

| Variável | Endereço |
|---|---|
| `USDC_CONTRACT` | `0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174` |
| `CTF_CONTRACT` | `0x4D97DCd97eC945f40cF65F87097ACe5EA0476045` |
| `CTF_EXCHANGE` | `0x4bFb41d5B3570DeFd03C39a9A4D8dE6Bd8B8982E` |
| `NEG_RISK_EXCHANGE` | `0xC5d563A36AE78145C45a50134d48A1215220f80a` |

---

## RPC POLYGON

| Variável | Badge | Como obter |
|---|---|---|
| `RPC_URL` | `FIXO` | Nó RPC da Polygon. Usar Alchemy ou QuickNode em produção para melhor performance. Ex: `https://polygon-mainnet.g.alchemy.com/v2/SUA_KEY` |

---

## BINANCE (análise de preço BTC)

| Variável | Badge | Valor |
|---|---|---|
| `BINANCE_WS_URL` | `FIXO` | `wss://stream.binance.com:9443/stream?streams=btcusdt@trade/btcusdt@kline_1m/btcusdt@bookTicker` |

> Não alterar — stream combinada com os 3 feeds necessários para a estratégia BTC 5min.

## LATENCY MONITOR E ORACLE TRACKER

| Variável | Badge | Descrição |
|---|---|---|
| `LATENCY_EXECUTION_MS` | `FIXO = 200` | Tempo estimado de execução bot→Polymarket em ms |
| `LATENCY_MIN_VIABLE_MS` | `FIXO = 800` | Lag mínimo para considerar entrada viável |
| `LATENCY_THRESHOLD_PCT` | `FIXO = 0.10` | Desvio mínimo BTC para registrar medição |
| `EXIT_STOP_GAIN_PRICE` | `VOCÊ DECIDE` | Vender token se atingir este preço (padrão: 0.85) |
| `EXIT_STOP_GAIN_DELTA` | `VOCÊ DECIDE` | Ou se ganhou N cents/share (padrão: 0.30) |
| `EXIT_STOP_LOSS_DELTA` | `VOCÊ DECIDE` | Vender se perdeu N cents/share (padrão: 0.15) |
| `EXIT_BTC_REVERSAL_PCT` | `VOCÊ DECIDE` | Vender se BTC reverteu N% (padrão: 0.20) |
| `EXIT_MIN_SECONDS_REMAINING` | `FIXO = 60` | Não sair se menos de 60s restantes |
| `BITSTAMP_WS_URL` | `FIXO` | wss://ws.bitstamp.net |
| `COINBASE_WS_URL` | `FIXO` | wss://advanced-trade-ws.coinbase.com |
| `ORACLE_UPDATE_INTERVAL_MAX_S` | `FIXO = 30` | Chainlink atualiza no máximo a cada 30s |
| `ORACLE_UPDATE_DEVIATION_PCT` | `FIXO = 0.5` | Chainlink atualiza se desvio > 0.5% |

---

## ESTRATÉGIAS — Limites de risco

| Variável | Badge | Recomendação inicial | Descrição |
|---|---|---|---|
| `MAX_POSITION_USDC` | `VOCÊ DECIDE` | `10` | Valor máximo por trade em USDC. Aumentar gradualmente após validar |
| `MAX_DAILY_LOSS_USDC` | `VOCÊ DECIDE` | `50` | Se o bot perder esse valor no dia, para automaticamente |
| `MAX_OPEN_POSITIONS` | `VOCÊ DECIDE` | `3` | Máximo de posições abertas simultaneamente por conta |
| `BTC5MIN_MIN_CONFIDENCE` | `FIXO` | `0.65` | Confiança mínima de 65% para entrar num trade. Não baixar abaixo de 0.60 |
| `ARB_MIN_PROFIT_PCT` | `FIXO` | `0.03` | Lucro mínimo de 3% para YES+NO arb (cobre fees). Não baixar |

---

## Template completo do .env raiz

```env
# =============================================
# SENTINEL - ENVIRONMENT VARIABLES
# =============================================

# --- DASHBOARD AUTH ---
NEXTAUTH_SECRET=<gerar com PowerShell>
NEXTAUTH_URL=http://localhost:3000
DASHBOARD_USERNAME=admin
DASHBOARD_PASSWORD=<senha forte>

# --- DATABASE ---
DATABASE_URL=postgresql://sentinel:password@localhost:5432/sentinel_db
DB_PASSWORD=password

# --- REDIS ---
REDIS_URL=redis://localhost:6379

# --- BACKEND ---
BACKEND_PORT=4000
BACKEND_URL=http://localhost:4000
JWT_SECRET=<gerar com PowerShell — valor diferente do NEXTAUTH_SECRET>

# --- POLYMARKET CONTA 1 (principal) ---
POLY_PRIVATE_KEY_1=0x...
POLY_WALLET_ADDRESS_1=0x...
POLY_SIGNER_ADDRESS_1=0x...
POLY_SIGNATURE_TYPE_1=2
POLY_API_KEY_1=<uuid da chave API — polymarket.com/settings>
POLY_SECRET_1=<secret da chave API>
POLY_PASSPHRASE_1=<passphrase da chave API>

# --- POLYMARKET CONTA 2 (opcional — descomentar quando usar) ---
#POLY_PRIVATE_KEY_2=0x...
#POLY_WALLET_ADDRESS_2=0x...
#POLY_SIGNER_ADDRESS_2=0x...
#POLY_SIGNATURE_TYPE_2=2
#POLY_API_KEY_2=
#POLY_SECRET_2=
#POLY_PASSPHRASE_2=

# --- POLYMARKET API URLS (FIXAS - nao alterar) ---
CLOB_HOST=https://clob.polymarket.com
GAMMA_API=https://gamma-api.polymarket.com
DATA_API=https://data-api.polymarket.com
RELAYER_URL=https://relayer-v2.polymarket.com
WS_URL=wss://ws-subscriptions-clob.polymarket.com/ws/market
POLYGON_CHAIN_ID=137

# --- CONTRATOS POLYGON MAINNET (FIXOS - nao alterar) ---
USDC_CONTRACT=0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174
CTF_CONTRACT=0x4D97DCd97eC945f40cF65F87097ACe5EA0476045
CTF_EXCHANGE=0x4bFb41d5B3570DeFd03C39a9A4D8dE6Bd8B8982E
NEG_RISK_EXCHANGE=0xC5d563A36AE78145C45a50134d48A1215220f80a

# --- RPC POLYGON ---
RPC_URL=https://polygon-mainnet.g.alchemy.com/v2/<SUA_KEY>

# --- BINANCE ---
BINANCE_WS_URL=wss://stream.binance.com:9443/stream?streams=btcusdt@trade/btcusdt@kline_1m/btcusdt@bookTicker

# --- LATENCY MONITOR ---
LATENCY_EXECUTION_MS=200
LATENCY_MIN_VIABLE_MS=800
LATENCY_THRESHOLD_PCT=0.10

# --- EXIT MANAGER ---
EXIT_STOP_GAIN_PRICE=0.85
EXIT_STOP_GAIN_DELTA=0.30
EXIT_STOP_LOSS_DELTA=0.15
EXIT_BTC_REVERSAL_PCT=0.20
EXIT_MIN_SECONDS_REMAINING=60

# --- ORACLE TRACKER ---
BITSTAMP_WS_URL=wss://ws.bitstamp.net
COINBASE_WS_URL=wss://advanced-trade-ws.coinbase.com
ORACLE_UPDATE_INTERVAL_MAX_S=30
ORACLE_UPDATE_DEVIATION_PCT=0.5

# --- ESTRATEGIAS - LIMITES DE RISCO ---
MAX_POSITION_USDC=10
MAX_DAILY_LOSS_USDC=50
MAX_OPEN_POSITIONS=3
BTC5MIN_MIN_CONFIDENCE=0.65
ARB_MIN_PROFIT_PCT=0.03
```

---

## Erros comuns e soluções

| Erro | Causa provável | Solução |
|---|---|---|
| `balance=0` no readiness | `POLY_API_KEY_1` ausente ou nome errado no .env | Verificar que as variáveis usam sufixo `_1` |
| `CREDENCIAL_INVALIDA` | API Key expirada ou derivada com dados errados | Limpar banco e re-derivar com dados corretos |
| `Saldo POL insuficiente` | `POLY_SIGNATURE_TYPE_1=0` em conta do site | Corrigir para `POLY_SIGNATURE_TYPE_1=2` |
| `Could not create api key` | Private key não corresponde ao endereço | Verificar que POLY_PRIVATE_KEY_1 pertence ao POLY_SIGNER_ADDRESS_1 |
| `balance=0` após tudo correto | `updateBalanceAllowance` não chamado antes de `getBalanceAllowance` | Corrigido no código — cache CLOB precisa de refresh explícito |

---

*ENV_VARS_GUIDE.md — Sentinel Trading Bot*
*Versão 2.0 — 2026-03-22*
