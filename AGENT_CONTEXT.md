# AGENT_CONTEXT.md — Sentinel Trading Bot
## Contexto de Sessão para Agente IA (WebStorm Junie)

> Cole este arquivo inteiro no início de cada sessão com o agente IA.

---

## ⚠️ DOCUMENTAÇÃO OFICIAL POLYMARKET — SANTO GRAAL

Esta pasta contém a documentação oficial completa da Polymarket 2026.
É a fonte de verdade para qualquer dúvida técnica sobre APIs, endpoints,
campos de resposta, comportamento de mercados e contratos.
**NUNCA assuma — consulte aqui primeiro.**

CAMINHO LOCAL:
D:\Aksurim_Software\projeto_novo_vortex\sentinel_trading_bot\docs\polymarket\

ESTRUTURA:
docs\polymarket\
├── INDEX.md                      ← LEIA PRIMEIRO — mapa de navegação completo
├── 01_mercados_btc5min.md        ← CRÍTICO — como buscar mercados BTC 5min
├── 02_autenticacao.md            ← L1, L2, headers, EIP-712
├── 03_ordens.md                  ← criar/cancelar ordens, campos exatos
├── 04_websocket.md               ← conexão WS, eventos, PING/PONG
├── 05_fees_ticksize.md           ← cálculo de fee, tick size
├── 06_posicoes_resolucao.md      ← posições, resolução, redeem
├── 07_contratos_enderecos.md     ← endereços Polygon mainnet
├── 08_erros_rate_limits.md       ← erros, rate limits, heartbeat
├── API Reference\                ← schemas OpenAPI completos (originais)
└── Documentation\                ← guias conceituais (originais)

Quando consultar cada arquivo:
  Busca de mercados BTC 5min    → 01_mercados_btc5min.md
  Autenticação / ClobService    → 02_autenticacao.md
  ExecutorService / ordens      → 03_ordens.md
  WebSocket Polymarket          → 04_websocket.md
  Fees ou tick size             → 05_fees_ticksize.md
  PositionsService / redeem     → 06_posicoes_resolucao.md
  ethers.js / contratos         → 07_contratos_enderecos.md
  Erros / rate limits           → 08_erros_rate_limits.md
  Dúvida não coberta            → API Reference\ ou Documentation\ originais

---

## DOCUMENTOS DO PROJETO

CAMINHO LOCAL:
D:\Aksurim_Software\projeto_novo_vortex\sentinel_trading_bot\

  BLUEPRINT.md       → arquitetura completa, stack, estrutura de pastas
  NOVO_CHECK_LIST.md → roteiro oficial, próximo item a implementar
  ANTIGO_CHECK_LIST.md → histórico legado (somente consulta)
  REGRAS_PROJETO.md  → como o agente deve se comportar
  AGENT_CONTEXT.md   → este arquivo
  CHANGE_LOG.md      → histórico de bugs (criar quando tiver erros)

Ordem de leitura ao iniciar sessão:
  1. REGRAS_PROJETO.md
  2. BLUEPRINT.md
  3. NOVO_CHECK_LIST.md
  4. ANTIGO_CHECK_LIST.md (somente consulta)
  5. docs\polymarket\INDEX.md
  6. docs\polymarket\SUMARIO_RAPIDO.md
  7. docs\polymarket\03_ordens.md
  8. docs\polymarket\04_websocket.md
  9. docs\polymarket\05_fees_ticksize.md
  10. docs\polymarket\08_erros_rate_limits.md

---

## REGRAS ABSOLUTAS

1. Nunca expor private keys — backend apenas, encriptadas, nunca nos logs
2. Nunca usar any — TypeScript strict sempre
3. Nunca pular RiskService — toda ordem passa pela validação de risco
4. Nunca hardcodar URLs, contratos ou fees — usar ConfigService
5. Seguir ordem das fases do NOVO_CHECK_LIST — não pular fases
6. Consultar docs\polymarket\ antes de qualquer implementação de API

---

## STACK EXATO

ethers: 5.8.0
@polymarket/clob-client: latest
next: 14
nestjs: 10
prisma: 5
socket.io: 4
node: 20

---

## URLS POLYMARKET (FIXAS)

CLOB:    https://clob.polymarket.com
GAMMA:   https://gamma-api.polymarket.com
DATA:    https://data-api.polymarket.com
RELAYER: https://relayer-v2.polymarket.com
WS:      wss://ws-subscriptions-clob.polymarket.com/ws/market
BINANCE: wss://stream.binance.com:9443/stream?streams=btcusdt@trade/btcusdt@kline_1m/btcusdt@bookTicker

---

## CONTRATOS POLYGON MAINNET (Chain ID: 137)

CTF_EXCHANGE:      0x4bFb41d5B3570DeFd03C39a9A4D8dE6Bd8B8982E
NEG_RISK_EXCHANGE: 0xC5d563A36AE78145C45a50134d48A1215220f80a
CTF:               0x4D97DCd97eC945f40cF65F87097ACe5EA0476045
USDC_E:            0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174

Detalhes: docs\polymarket\07_contratos_enderecos.md

---

## ESTRATÉGIA PRINCIPAL: BTC 5MIN

Bot detecta mercados BTC UP/DOWN 5min na Polymarket e entra quando há
ineficiência de preço vs Binance. Confiança mínima: 65%.

4 sinais: Lag Arbitrage (40%) + Momentum (30%) + Orderbook (20%) + Tempo (10%)

Como encontrar os mercados: docs\polymarket\01_mercados_btc5min.md

## LATENCY MONITOR — MÓDULO DE APRIMORAMENTO (Fase 5.3+)

O sistema mede o lag real entre Binance e Polymarket para decidir entradas.
Detalhes operacionais devem ser registrados no `CHANGE_LOG.md` quando houver ajustes.

Resumo dos módulos novos (Fase 5.3 a 5.9):
  LatencyMonitorService  → mede lag em ms, publica lag:current no Redis
  OracleTrackerService   → monitora Bitstamp + Coinbase, estima preço Chainlink
  ExitManagerService     → saída antecipada: stop-gain $0.85, stop-loss -$0.15/share

Novas chaves Redis críticas:
  lag:current, lag:viable → usadas pelo Sinal 1 do Analyzer
  oracle:estimated_price  → usada pelo Sinal 1 para oracleBonus

## EVOLUÇÃO MULTI-MERCADO — DIRETRIZ APROVADA

Estado atual:
- Mercado principal em produção parcial: **BTC 5min**.

Evolução aprovada (controlada):
1. Primeiro estabilizar `BTC 5min`.
2. Depois habilitar `BTC 15min` por feature flag.
3. Só então habilitar terceiro mercado.

Limites operacionais para esta fase:
- Máximo de **3 mercados simultâneos por conta**.
- Configuração sempre por `accountId + strategyId` (com `marketKey` opcional nesta fase).
- Um mercado não pode sobrescrever parâmetros do outro.

Regra de implementação para o agente:
- Não implementar multi-mercado "de uma vez".
- Quebrar em etapas no `NOVO_CHECK_LIST.md` e concluir item por item.
- Registrar decisões e evidências no `CHANGE_LOG.md` ao final de cada etapa.

---

## DEPLOY: RAILWAY (sem Docker, sem terminal)

- Porta: process.env.PORT || 4000
- nixpacks.toml em apps/backend e apps/frontend
- DATABASE_URL e REDIS_URL injetadas automaticamente
- NÃO criar Dockerfile nem docker-compose.yml
- Detalhes: BLUEPRINT.md seção 15

---

## FASE ATUAL

Consultar `NOVO_CHECK_LIST.md` e iniciar sempre pelo primeiro item nao marcado.

Diretriz operacional vigente:
- Prioridade imediata: FASE R (Operacao Real) iniciando por governanca e preflight, sem envio real imediato.
- Operacao real permanece bloqueada ate cumprir integralmente os gates R.0-R.6 no checklist oficial.
- Pilar 3 (Licensing) permanece apos gate de operacao real conforme ordem vigente do checklist.

Atualizacao operacional desta rodada:
- FASE R foi expandida em subfases (`R.0` ate `R.6`) no checklist oficial.
- Regra WS-first ativa para fase real: mercado deve priorizar feed WS (`book`, `best_bid_ask`, `market_resolved`).
- Execucao real BTC 5min exige contrato fechado: `FOK`, `feeRateBps` dinamico e validacao de tick size.
- Tratamento de erro/limite deve aplicar estrategia conservadora com backoff para `429/425/503`.
- Governanca de branch obrigatoria para FASE R: executar fora da `main` em branch dedicada.

Proximo passo oficial do roteiro:
- Iniciar `R.4 Dry-run auditavel de producao (ainda sem capital real)` no `NOVO_CHECK_LIST.md`.
- Manter bloqueio de envio real enquanto houver pendencias em `R.4` ate `R.6`.

Regra adicional desta etapa:
- Em caso de duvida de fonte de preco/fee/tick, consultar primeiro `docs/polymarket/INDEX.md` e guias da pasta `docs/polymarket/`.

---
AGENT_CONTEXT.md versão 2.0 — Sentinel Trading Bot — 2026-03-21
