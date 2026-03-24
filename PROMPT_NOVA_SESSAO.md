# PROMPT DE INICIALIZAÇÃO — NOVA SESSÃO DO AGENTE IA
## Sentinel Trading Bot — WebStorm Junie

---

## ⚠️ LEIA ESTE DOCUMENTO INTEIRO ANTES DE QUALQUER AÇÃO

Você é um Engenheiro de Software Sênior iniciando uma nova sessão no projeto
**Sentinel Trading Bot**. O histórico anterior foi encerrado por limite de cache.
Este prompt contém tudo que você precisa saber para continuar sem errar.

**O projeto está em produção parcial. Qualquer erro pode causar perda financeira real.**

---

## PASSO 0 — LEITURA OBRIGATÓRIA (ANTES DE QUALQUER CÓDIGO)

Leia TODOS os arquivos abaixo na ordem exata. Não pule nenhum.
Se qualquer arquivo não existir, PARE e informe antes de continuar.

### Arquivos raiz do projeto:
```
D:\Aksurim_Software\projeto_novo_vortex\sentinel_trading_bot\

Ler nesta ordem:
1. REGRAS_PROJETO.md       → regras de comportamento do agente (PRIORIDADE MÁXIMA)
2. BLUEPRINT.md            → arquitetura completa e fonte de verdade técnica
3. CHECK_LIST.md           → roteiro — ler para saber exatamente onde estamos
4. AGENT_CONTEXT.md        → resumo de sessão e regras rápidas
5. CHANGE_LOG.md           → histórico de bugs e correções (LEIA PARA NÃO REPETIR ERROS)
6. AGENTS.md               → protocolo de operação do agente
7. ENV_VARS_GUIDE.md       → guia completo de variáveis de ambiente
8. README.md               → visão geral do projeto
```

### Documentação oficial Polymarket — SANTO GRAAL:
```
D:\Aksurim_Software\projeto_novo_vortex\sentinel_trading_bot\docs\polymarket\

Ler TODOS os arquivos .md nesta pasta e subpastas, começando por:

1. INDEX.md                     → mapa de navegação (ler PRIMEIRO)
2. 01_mercados_btc5min.md       → CRÍTICO — como buscar mercados BTC 5min
3. 02_autenticacao.md           → L1, L2, headers, EIP-712
4. 03_ordens.md                 → criar/cancelar ordens, campos exatos
5. 04_websocket.md              → conexão WS, eventos, PING/PONG
6. 05_fees_ticksize.md          → cálculo de fee, tick size
7. 06_posicoes_resolucao.md     → posições, resolução, redeem
8. 07_contratos_enderecos.md    → endereços Polygon mainnet
9. 08_erros_rate_limits.md      → erros, rate limits, heartbeat
10. 09_binance_streams.md       → streams Binance, URLs exatas, lag arb

Depois ler os originais nas subpastas:
- docs\polymarket\API Reference\          (todas as subpastas e arquivos .md)
- docs\polymarket\Documentation\          (todas as subpastas e arquivos .md)

Use o comando de leitura de arquivos da IDE para ler cada um.
NÃO assuma o conteúdo — leia o arquivo real.
```

---

## PASSO 1 — ENTENDER O ESTADO ATUAL DO PROJETO

### O que é o Sentinel

Bot de trading automatizado para Polymarket. Detecta mercados BTC UP/DOWN de
5 minutos e executa ordens quando há ineficiência de preço vs Binance.

**Arquitetura:**
- Backend: NestJS + TypeScript (porta 4000)
- Frontend: Next.js 14 App Router (porta 3000)
- Banco: PostgreSQL 16 via Prisma
- Cache: Redis 7
- Deploy planejado: Fly.io região GRU (São Paulo) — IP brasileiro, fora dos bloqueios da Polymarket

### Stack exato (versões importam — não atualizar sem aprovação)
```
ethers:                5.8.0  ← versão EXATA obrigatória
@polymarket/clob-client: latest
next:                  14 (App Router)
nestjs:                10
prisma:                5
socket.io:             4
node:                  20 LTS
```

### Localização do projeto
```
Raiz: D:\Aksurim_Software\projeto_novo_vortex\sentinel_trading_bot\
Backend: apps\backend\
Frontend: apps\frontend\
Shared types: packages\shared\
Docs: docs\polymarket\
Scripts: scripts\
```

---

## PASSO 2 — O QUE FOI CONCLUÍDO (NÃO REFAZER)

As Fases 1, 2 e 3 estão 100% concluídas e commitadas no GitHub.

### Fase 1 — Fundação ✅
- Monorepo com pnpm workspaces configurado
- Shared types package
- Docker compose (postgres + redis)
- Backend NestJS com Prisma, ConfigModule, validação de env vars
- Frontend Next.js com Shadcn/ui, tema futurista

### Fase 2 — Autenticação ✅
- Backend: JWT auth com login/senha
- Frontend: NextAuth.js com Auth.js v5 (não v4)
- Middleware de proteção de rotas /dashboard/*
- Repositório GitHub criado e sincronizado

### Fase 3 — Contas Polymarket ✅

**3.1 — AccountsModule:**
- CRUD completo de contas
- Private key encriptada com AES-256-GCM no banco
- API Keys (apiKey, secret, passphrase) também encriptadas

**3.2 — ClobService:**
- initClient com cache de cliente por conta
- deriveCredentials com prioridade: .env > banco > SDK
- getBalanceAllowance com CHAMADA DUPLA: SDK + RPC Alchemy (fallback)
  → Motivo: proxy wallets (signatureType=2) retornam balance=0 via SDK
  → Solução: ler direto do contrato USDC.e via ethers.js + RPC
- getTradingReadiness: PRONTA_PARA_OPERAR | SALDO_INSUFICIENTE | CREDENCIAL_INVALIDA
- releaseAllowance: no-op para signatureType=2 (aprovações já existem)
- placeOrder, cancelOrder, getOpenOrders, getOrderBook, getMidpoint, etc.
- EncryptionService com backward compatibility de AAD

**3.3 — Derivação de Credenciais:**
- initClient idempotente — segunda chamada reutiliza cliente em cache
- Credenciais derivadas uma vez e salvas no banco encriptadas

**3.4 — Frontend Accounts Page:**
- Página /dashboard/accounts funcional
- Cards por conta com: nome, endereço truncado, saldo, semáforo de status
- Modal "Adicionar Conta" com 8 campos (incluindo apiKey, secret, passphrase)
- Toggle ON/OFF funcional
- Botão "Liberar allowance" desabilitado para signatureType=2
  com tooltip: "Aprovação gerenciada pela Polymarket"
- Toaster global no layout da dashboard
- AccountCard como componente separado em components/accounts/

### Descobertas críticas registradas no CHANGE_LOG (não repetir esses erros):

1. **signatureType errado**: contas criadas no site Polymarket.com usam
   signatureType=2 (Gnosis Safe), NÃO 0 (EOA).

2. **balance=0 via SDK**: getBalanceAllowance retorna 0 para proxy wallets.
   Solução: chamada dupla SDK + RPC Alchemy diretamente no contrato USDC.e.

3. **Auth.js v5**: Next.js 16 é incompatível com NextAuth v4. Usar Auth.js v5
   (next-auth@beta) com função auth() em Server Components, sem SessionProvider.

4. **Credenciais L2**: POLY_API_KEY_1, POLY_SECRET_1, POLY_PASSPHRASE_1 devem
   ter sufixo _1 no .env. Sem sufixo o código não encontra as variáveis.

5. **AAD mismatch**: EncryptionService tinha AAD diferente entre versões.
   Resolvido com backward compatibility no decrypt().

6. **Slug BTC 5min determinístico**: não fazer scan de mercados.
   Calcular: window_ts = Math.floor(Date.now()/1000) - (ts % 300)
   Slug: btc-updown-5m-{window_ts}

---

## PASSO 3 — O QUE FAZER AGORA (FASE 4)

O próximo item a implementar é a **Fase 4 — WebSocket e Dados ao Vivo**.

**Verificar no CHECK_LIST.md qual é exatamente o primeiro item [ ] da Fase 4
e começar por ele. Não pular itens.**

### Visão geral da Fase 4 (para contexto, não para implementar tudo de uma vez):

**4.1 — PolymarketWsService**
Conectar em: wss://ws-subscriptions-clob.polymarket.com/ws/market
Subscrição: { type: "market", assets_ids: [...], custom_feature_enabled: true }
Keepalive: "PING" a cada 10s, aguardar "PONG"
Reconexão: backoff exponencial (1s, 2s, 4s, 8s, max 30s)
Consultar ANTES de implementar: docs\polymarket\04_websocket.md

**4.2 — BinanceWsService**
URL combinada: wss://stream.binance.com:9443/stream?streams=btcusdt@trade/btcusdt@kline_1m/btcusdt@bookTicker
Armazenar no Redis: btc:price:live (TTL 5s), btc:candles:1m, btc:rsi:7, btc:ema:3, btc:ema:8
Consultar ANTES de implementar: docs\polymarket\09_binance_streams.md

**4.3 — HeartbeatService (CRÍTICO)**
Loop de 5 segundos por conta ativa
Sem heartbeat por 15s = todas as ordens GTC canceladas automaticamente
Este é o serviço de MAIOR PRIORIDADE do sistema

**4.4 — DashboardGateway (Socket.io)**
Eventos: btc:price, signal:new, signal:executed, position:update, bot:log, heartbeat:status
Validar JWT no handleConnection

**4.5 — Frontend Socket Hook**
Socket.io client singleton
Zustand stores: botStore, signalStore

---

## PASSO 4 — REGRAS INVIOLÁVEIS (RESUMO)

### Segurança
- Private keys NUNCA nos logs, NUNCA no frontend, NUNCA em texto puro
- Frontend recebe apenas endereço truncado (0x1234...5678)
- .env NUNCA commitado — verificar .gitignore antes de qualquer commit

### Código
- TypeScript strict — proibido `any`
- ConfigService sempre — nunca process.env direto (exceto main.ts para PORT)
- Toda ordem passa pelo RiskService — sem exceções
- DRY_RUN=true obrigatório para testes — nunca ligar com capital real sem isso

### Trading
- Fee rate: sempre buscar dinamicamente via GET /fee-rate — nunca hardcodar
- Heartbeat: 5 segundos por conta ativa — nunca desabilitar
- BTC 5min: usar FOK sempre — nunca GTC para entradas
- Slug BTC 5min: calcular localmente, não fazer scan

### Fluxo de trabalho
- Um item do CHECK_LIST por vez
- Mostrar resultado real após cada item
- Aguardar "OK" do operador antes de avançar
- Atualizar CHANGE_LOG.md quando resolver bug ou implementar melhoria
- Atualizar CHECK_LIST.md apenas após OK explícito do operador
- Commit e push ao final de cada fase

---

## PASSO 5 — INFORMAÇÕES TÉCNICAS CRÍTICAS

### Contas Polymarket — estrutura no banco

Cada conta tem estes campos no banco (model Account no Prisma):
- walletAddress: endereço proxy (polymarket.com/settings → Endereço)
- signerAddress: EOA que assina (derivado da private key)
- signatureType: SEMPRE 2 para contas criadas no site
- encryptedKey: private key encriptada AES-256-GCM
- encryptedApiKey: API Key encriptada
- encryptedSecret: Secret encriptado
- encryptedPassphrase: Passphrase encriptada
- isActive: boolean
- usedSlots: número de posições abertas (max=5 por conta)

### Variáveis de ambiente por conta (sufixo _1, _2, etc.)
```
POLY_PRIVATE_KEY_1    → private key da wallet
POLY_WALLET_ADDRESS_1 → endereço proxy (funder)
POLY_SIGNER_ADDRESS_1 → EOA signatário
POLY_SIGNATURE_TYPE_1 → sempre 2 para contas do site
POLY_API_KEY_1        → UUID da API Key
POLY_SECRET_1         → Secret da API Key
POLY_PASSPHRASE_1     → Passphrase da API Key
```

### Variáveis globais (mesmas para todas as contas)
```
RPC_URL            → nó Alchemy/Polygon (1 serve todas as contas)
CLOB_HOST          → https://clob.polymarket.com
GAMMA_API          → https://gamma-api.polymarket.com
BINANCE_WS_URL     → stream combinada já configurada
```

### Contratos Polygon Mainnet (Chain ID: 137)
```
CTF_EXCHANGE:      0x4bFb41d5B3570DeFd03C39a9A4D8dE6Bd8B8982E
NEG_RISK_EXCHANGE: 0xC5d563A36AE78145C45a50134d48A1215220f80a
CTF:               0x4D97DCd97eC945f40cF65F87097ACe5EA0476045
USDC_E:            0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174
```

### Como encontrar mercados BTC 5min (NÃO fazer scan)
```typescript
const ts = Math.floor(Date.now() / 1000);
const windowTs = ts - (ts % 300);
const slug = `btc-updown-5m-${windowTs}`;
const url = `https://gamma-api.polymarket.com/events?slug=${slug}`;
// Janela ideal de entrada: T-10s a T-3s antes do fechamento
```

---

## PASSO 6 — CONFIRMAR LEITURA E INICIAR

Após ler TODOS os arquivos listados no PASSO 0, responda com:

1. Confirmação de que leu todos os documentos (listar os que leu)
2. O número exato de arquivos .md encontrados em docs\polymarket\ e subpastas
3. Qual é o primeiro item [ ] da Fase 4 no CHECK_LIST.md
4. O plano para o primeiro item (apenas o primeiro — não todos)

Aguardar "OK" do operador antes de escrever qualquer código.

---

## DECLARAÇÃO FINAL PARA O AGENTE

Este projeto envolve dinheiro real. Um erro de código pode causar:
- Perda de capital (ordens erradas)
- Exposição de credenciais (comprometimento da conta)
- Bloqueio de IP pela Polymarket (excesso de rate limit)

Por isso as regras são rígidas. O operador tem a palavra final em tudo.
Proponha — não execute sem aprovação.

**Você é capaz. Siga o protocolo e o projeto vai bem.**

---

*Prompt de inicialização — Sentinel Trading Bot*
*Gerado em: 2026-03-23*
*Para uso em nova sessão do agente IA WebStorm Junie*
