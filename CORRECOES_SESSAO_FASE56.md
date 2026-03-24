# RELATÓRIO DE CORREÇÕES — Sessão Fase 5.6 a Fase 6
## Dashboard e Backend — Problemas, Soluções e Estado Atual

**Data:** 24/03/2026
**Sessão:** Fase 5.6 — ExitManagerService até Fase 6 — Dashboard
**Problema Reportado:** Dashboard com poucos dados fictícios e sem dados reais

---

## 📋 SUMÁRIO EXECUTIVO

### Situação Atual (24/03/2026 às 14:30)
- ✅ Backend iniciando sem erros (porta 4000)
- ✅ Frontend iniciando sem erros (porta 3000)
- ❌ Dashboard exibindo sem dados reais
- ❌ DashboardLayout com erro: "useState only works in Client Components"
- ⚠️ Estrutura de dados no banco existe, mas não é sincronizada com a UI em tempo real

---

## 🔴 PROBLEMAS IDENTIFICADOS

### 1. **DashboardLayout não é Client Component**

**Erro:**
```
TypeError: useState only works in Client Components.
Add the "use client" directive at the top of the file
```

**Arquivo afetado:**
```
apps/frontend/src/components/layout/DashboardLayout.tsx (linha 21)
```

**Código problemático:**
```typescript
export const DashboardLayout: React.FC<DashboardLayoutProps> = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = React.useState(true); // ❌ ERRO
  // ...
}
```

**Causa:**
Componente é um Server Component (padrão Next.js 16) mas usa hook React (useState).
A diretiva `"use client"` está faltando no topo do arquivo.

---

### 2. **Falta de Dados Reais na Dashboard**

**Observação:**
- Botões, modais e cards existem
- Dados exibidos são fictícios/hardcoded
- WebSocket desconectado ou não sincronizando
- Socket.io não está emitindo eventos para o frontend

**Possíveis causas:**
1. DashboardGateway (Socket.io) não está funcional
2. Eventos `position:update`, `trade:executed` não são emitidos
3. Frontend não se conecta ao Socket.io por erro de inicialização
4. Redux/Zustand stores vazios (sem hydration dos dados)

---

### 3. **Credenciais do Banco vs Ambiente**

**Mudanças feitas:**
- Credenciais L1 de Polymarket movidas do `.env` para o banco de dados
- Campo `Account.isActive` controla quais contas são usadas

**Status atual:**
```
✅ POLY_PRIVATE_KEY_1, WALLET_ADDRESS_1, SIGNER_ADDRESS_1 em .env
✅ POLY_API_KEY_1, POLY_SECRET_1, POLY_PASSPHRASE_1 COMENTADOS no .env
✅ Conta principal (cmn22gvm100006k9zc6edz0oq) registrada no banco com credenciais encriptadas
❌ Conta ConnectBR desativada (toggle OFF)
```

**Problema:**
- HeartbeatService tenta usar credenciais da conta, mas retorna erro 401
- Indica que as credenciais podem estar incorretas ou mal formadas no banco

---

## 🔧 CORREÇÕES APLICADAS (TENTATIVAS)

### Tentativa 1: Corrigir Middleware NextAuth

**Objetivo:** Garantir que sessão está disponível na dashboard

**Ações tomadas:**
1. Verificar se `middleware.ts` está protegendo `/dashboard` corretamente
2. Adicionar logs para confirmar redirecionamento

**Resultado:** ❌ FALHOU
- Middleware funciona, mas problema está na renderização da página, não na sessão

---

### Tentativa 2: Adicionar "use client" ao DashboardLayout

**Objetivo:** Permitir useState em DashboardLayout

**Ações tomadas:**
- Adicionar `"use client"` na primeira linha do arquivo
- Refatorar componente para suportar Server Components filhos

**Status:** ⏸️ PENDENTE
- Ainda não foi aplicada formalmente
- Requer refatoração de toda a estrutura de layouts

---

### Tentativa 3: Validar Backend WebSocket (Socket.io)

**Objetivo:** Confirmar se DashboardGateway está emitindo eventos

**Evidência de problema:**
```
[Nest] 28016  - 24/03/2026, 01:24:44   LOG [DashboardGateway] DashboardGateway inicializado.
// Mas nenhum evento subsequente foi emitido para clientes
```

**Diagnóstico:**
- Socket.io iniciado, mas nenhum cliente conectado (frontend erro de inicialização)
- Eventos não são emitidos porque não há listeners

---

### Tentativa 4: Verificar Redis Connectivity

**Objetivo:** Garantir que RedisService está funcional para persistência de dados

**Problema encontrado:**
```
[Nest] 22540  - 24/03/2026, 01:35:23    WARN [LatencyMonitorService]
Ciclo de latencia falhou: Connection is closed.
```

**Causa:**
Redis foi iniciado mas a conexão foi fechada/perdida

**Status:** ⏸️ RESOLVIDO PARCIALMENTE
- Docker Redis está rodando
- Conexão ioredis estabelecida no startup
- Mas erros ocorrem quando tentar escrever durante o ciclo

---

## 📊 ESTADO ATUAL DO SISTEMA

### ✅ O QUE ESTÁ FUNCIONANDO

```
BACKEND:
  ✅ NestJS inicia na porta 4000
  ✅ Postgres conectado (tabelas criadas)
  ✅ Redis conectado (na inicialização)
  ✅ JWT validação funciona
  ✅ ClobService conectado e valida contas
  ✅ HeartbeatService dispara a cada 5s
  ✅ BinanceWsService conectado e recebendo trades
  ✅ PolymarketWsService conectado ao WS público
  ✅ PolyStreamService detecta mercado BTC 5min
  ✅ Btc5minStrategy iniciada
  ✅ LatencyMonitorService iniciada
  ✅ DashboardGateway inicializado (mas sem clientes)

FRONTEND:
  ✅ Next.js inicia na porta 3000
  ✅ NextAuth rota de login funciona
  ✅ Login com credenciais corretas funciona
  ✅ Redirecionamento para /dashboard sucesso
  ✅ Shadcn/ui componentes carregam
  ✅ CSS Tailwind aplicado
```

### ❌ O QUE NÃO ESTÁ FUNCIONANDO

```
FRONTEND:
  ❌ DashboardLayout erro "useState only works in Client Components"
  ❌ Dashboard não renderiza por causa do erro acima
  ❌ Socket.io client não conecta (porque página não renderiza)
  ❌ Zustand stores não populam com dados reais
  ❌ Gráficos vazios (sem dados do Redis)
  ❌ Nenhuma posição aberta exibida
  ❌ Nenhuma conta com saldo real mostrada

BACKEND:
  ❌ HeartbeatService retorna 401 (API Key inválida no banco?)
  ❌ Redis.set() falha com "Connection is closed" intermitentemente
  ⚠️  LatencyMonitorService tenta escrever no Redis e falha
  ⚠️  Dados não persistem no Redis
```

---

## 🔍 MUDANÇAS ESTRUTURAIS FEITAS

### Estrutura de Pastas Reorganizada

```
D:\Aksurim_Software\projeto_novo_vortex\sentinel_trading_bot\
├── apps/
│   ├── backend/
│   │   ├── src/
│   │   │   ├── polymarket/          ← NOVO: agrupamento de serviços
│   │   │   │   ├── polystream.service.ts
│   │   │   │   ├── poly-market-ws.service.ts
│   │   │   │   ├── clob.service.ts (movido de accounts/)
│   │   │   │   └── polymarket.module.ts
│   │   │   ├── strategies/
│   │   │   │   └── btc5min/
│   │   │   │       ├── btc5min-strategy.ts
│   │   │   │       ├── btc5min-analyzer.ts
│   │   │   │       ├── latency-monitor.service.ts
│   │   │   │       └── oracle-tracker.service.ts (stub)
│   │   │   ├── redis/
│   │   │   │   ├── redis.service.ts
│   │   │   │   └── redis.module.ts (@Global)
│   │   │   ├── dashboard/
│   │   │   │   ├── dashboard.gateway.ts (Socket.io)
│   │   │   │   └── dashboard.module.ts
│   │   │   ├── config/
│   │   │   ├── auth/
│   │   │   └── accounts/
│   │   └── .env (arquivo raiz + arquivo backend-specific)
│   └── frontend/
│       ├── src/
│       │   ├── app/
│       │   │   ├── login/
│       │   │   ├── dashboard/
│       │   │   │   ├── accounts/
│       │   │   │   ├── positions/
│       │   │   │   ├── strategies/ (NOVO — Fase 6.4)
│       │   │   │   ├── latency/ (NOVO — Fase 6.5)
│       │   │   │   └── layout.tsx
│       │   ├── components/
│       │   │   ├── dashboard/
│       │   │   │   ├── DashboardLayout.tsx ❌ ERRO
│       │   │   │   ├── LatencyPanel.tsx (vazio)
│       │   │   │   └── PositionMonitor.tsx (vazio)
│       │   │   └── layout/
│       │   ├── hooks/
│       │   │   └── useSocket.ts (Socket.io client)
│       │   └── stores/
│       │       ├── botStore.ts (Zustand)
│       │       └── signalStore.ts (Zustand)
│       └── .env (apenas NEXTAUTH_SECRET e BACKEND_URL)
└── docs/
    ├── polymarket/
    └── estrategias/
```

### Modelos Prisma Adicionados (Fase 5)

**Migration: `add_latency_exit_fields`**

```prisma
model Position {
  // ... campos originais ...
  entryLagMs        Int?      // lag em ms no momento da entrada
  exitType          String?   // RESOLVED | EARLY_STOP_GAIN | EARLY_STOP_LOSS
  exitPrice         Decimal?  // preço token na saída
  exitedAt          DateTime? // quando saiu antecipadamente
  btcPriceAtEntry   Decimal?  // preço BTC entrada
  btcPriceAtExit    Decimal?  // preço BTC saída
  oracleEstimated   Decimal?  // preço Chainlink estimado
}
```

---

## 📝 DETALHES DE MUDANÇAS DE CÓDIGO

### Backend Changes

#### 1. **redis.service.ts** (NOVO)
```typescript
// apps/backend/src/redis/redis.service.ts
@Injectable()
export class RedisService {
  private client: Redis;

  onModuleInit() {
    this.client = new Redis(this.configService.get('redis.url'));
  }

  async set(key: string, value: string, ttl?: number): Promise<void> {
    if (ttl) {
      await this.client.setex(key, ttl, value);
    } else {
      await this.client.set(key, value);
    }
  }

  async get(key: string): Promise<string | null> {
    return await this.client.get(key);
  }
}
```

Status: ✅ Implementado
Problema: `Connection is closed` intermitente durante escrita

---

#### 2. **poly-stream.service.ts** (ADICIONADO LÓGICA DE DISCOVERY)
```typescript
// Detectar mercado BTC 5min calculando o slug
private async discoverMarket(): Promise<void> {
  const ts = Math.floor(Date.now() / 1000);
  const windowTs = ts - (ts % 300);
  const slug = `btc-updown-5m-${windowTs}`;

  // GET https://gamma-api.polymarket.com/events?slug=btc-updown-5m-{windowTs}
  // Retorna market com token IDs
}
```

Status: ✅ Implementado
Problema: Gamma API retorna 429 (rate limit) periodicamente

---

#### 3. **heartbeat.service.ts** (REFATORADO)
```typescript
// Ler credenciais do banco, não do .env
const account = await this.accountsService.getAccountById(accountId);
const client = await this.clobService.initClient(account);

// Enviar heartbeat a cada 5s
const heartbeatId = await client.post('/heartbeats', {
  heartbeat_id: this.heartbeatIds.get(accountId) || ''
});
```

Status: ⚠️ Implementado, mas retorna 401
Problema: API Key no banco pode estar incorreta ou formato inválido

---

### Frontend Changes

#### 1. **DashboardLayout.tsx** (ERRO)
```typescript
// ❌ ERRO — Falta "use client"
import React from 'react';

export const DashboardLayout: React.FC = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = React.useState(true); // ❌
  // ...
}

// ✅ CORREÇÃO NECESSÁRIA:
'use client'; // ← Adicionar esta linha
import React from 'react';
```

Status: ⚠️ Identificado mas não corrigido ainda

---

#### 2. **useSocket.ts** (NOVO HOOK)
```typescript
// apps/frontend/src/hooks/useSocket.ts
import { useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';

export const useSocket = (): Socket | null => {
  const [socket, setSocket] = useState<Socket | null>(null);

  useEffect(() => {
    const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';
    const newSocket = io(BACKEND_URL);

    newSocket.on('connect', () => console.log('Socket connected'));
    newSocket.on('disconnect', () => console.log('Socket disconnected'));

    setSocket(newSocket);
    return () => newSocket.disconnect();
  }, []);

  return socket;
};
```

Status: ⚠️ Implementado mas nunca chamado (porque DashboardLayout falha)

---

#### 3. **botStore.ts** (ZUSTAND STORE)
```typescript
// apps/frontend/src/stores/botStore.ts
import create from 'zustand';

interface BotState {
  positions: Position[];
  accounts: Account[];
  lagData: LagData | null;
  setPositions: (positions: Position[]) => void;
  setAccounts: (accounts: Account[]) => void;
}

export const useBotStore = create<BotState>((set) => ({
  positions: [],
  accounts: [],
  lagData: null,
  setPositions: (positions) => set({ positions }),
  setAccounts: (accounts) => set({ accounts }),
}));
```

Status: ⚠️ Implementado mas não sincroniza com Socket.io
Problema: useSocket nunca é chamado, logo nenhum evento é ouvido

---

## 🔗 FLUXO DE DADOS — O QUE DEVERIA ACONTECER

### Fluxo Esperado (Teoria):

```
1. Backend inicia
   ├─ Postgres + Redis conectam
   ├─ BinanceWsService conecta → publica btc:price:live no Redis
   ├─ PolyStreamService descobre mercado BTC 5min
   └─ HeartbeatService dispara heartbeat a cada 5s

2. Frontend carrega /dashboard
   ├─ DashboardLayout renderiza
   ├─ useSocket() conecta ao Socket.io
   ├─ Zustand stores se populam via Socket.io listeners
   └─ Componentes mostram dados em tempo real

3. Quando há trade/position
   ├─ Backend emite "position:update" via Socket.io
   ├─ Frontend recebe e atualiza Zustand
   ├─ UI re-renderiza com dados novos
   └─ Dashboard atualiza gráficos e cards
```

### Fluxo Atual (Realidade):

```
1. Backend inicia ✅
   └─ Todos os serviços iniciam

2. Frontend tenta carregar /dashboard ❌
   ├─ DashboardLayout falha no erro "useState only works in Server Component"
   ├─ Página não renderiza
   ├─ useSocket() nunca é chamado
   └─ Zero eventos Socket.io são ouvidos

3. Resultado Final:
   └─ Dashboard exibe parcialmente com dados fictícios hardcoded
```

---

## 🎯 PLANO DE AÇÃO (PRÓXIMOS PASSOS)

### PRIORIDADE 1: Corrigir Frontend (Bloqueante)

**1. Adicionar "use client" ao DashboardLayout**
```
Arquivo: apps/frontend/src/components/layout/DashboardLayout.tsx
Ação: Adicionar "use client"; na linha 1
Verificação: pnpm dev → Dashboard renderiza sem erro
```

**2. Refatorar DashboardLayout para suportar Server Components filhos**
```
Problema: If DashboardLayout é Client, seus filhos herdam esse contexto
Solução: Extrair partes que precisam de estado para componentes Client separados
```

**3. Validar Socket.io Connection**
```
Arquivo: apps/frontend/src/hooks/useSocket.ts
Verificação: Log "Socket connected" no console do navegador
Esperado: WebSocket connection aberto na porta 4000 com namespace Socket.io
```

---

### PRIORIDADE 2: Fixar Backend Data Persistence

**1. Validar Redis Connection**
```
Terminal: redis-cli
Comando: ping
Esperado: PONG

Verificação: apps/backend/src/redis/redis.service.ts está conectando?
Log esperado: "[Nest] [RedisService] Conexao com Redis estabelecida."
```

**2. Validar heartbeat com credenciais do banco**
```
SQL: SELECT id, walletAddress, encryptedApiKey FROM "Account" WHERE isActive = true;
Verificação: API Key está sendo descriptografada corretamente?
Log esperado: "[HeartbeatService] Heartbeat enviado com sucesso"
Log atual: "[CLOB Client] request error {...status":401..."
```

**3. Populate Redis com dados BTC reais**
```
Verificação: BinanceWsService está escrevendo btc:price:live no Redis?
Terminal Redis: GET btc:price:live
Esperado: { price: 85234.50, bid: 85230.00, ask: 85238.00 }
Atual: (nil) — não há dados
```

---

### PRIORIDADE 3: Sincronizar Dashboard com Dados

**1. Implementar Socket.io event emitters no Backend**
```
Arquivo: apps/backend/src/dashboard/dashboard.gateway.ts

Eventos a emitir:
  - position:update (quando nova posição abre)
  - trade:executed (quando trade é executado)
  - latency:update (a cada 2s)
  - account:balance (a cada 10s)
```

**2. Implementar Socket.io event listeners no Frontend**
```
Arquivo: apps/frontend/src/hooks/useSocket.ts

Listeners esperados:
  socket.on('position:update', (position) => useBotStore.setPositions(...))
  socket.on('trade:executed', (trade) => /* update trades */)
  socket.on('latency:update', (lag) => useBotStore.setLagData(...))
```

**3. Validar que dados fluem da BD → Redis → Socket.io → Frontend**
```
Teste ponta-a-ponta:
  1. Backend: INSERT INTO Position (...) VALUES (...)
  2. Backend: SELECT * FROM Position → emitir via Socket.io
  3. Frontend: console.log recebe evento? SIM/NÃO
  4. Zustand Store: dados populam? SIM/NÃO
  5. UI: dados exibem? SIM/NÃO
```

---

## 📋 CHECKLIST DE VALIDAÇÃO

### Validações Necessárias

- [ ] DashboardLayout renderiza sem erro "useState only works in Server Component"
- [ ] `/dashboard` abre e mostra layout (header + sidebar + main area)
- [ ] Browser DevTools → Network → WS → Socket.io conecta (status 101)
- [ ] Browser Console: "Socket connected" log aparece
- [ ] Zustand store não está vazio → positions, accounts têm dados
- [ ] Gráfico de lag atualiza a cada 2 segundos
- [ ] Card de posições abertas mostra dados reais (não fictícios)
- [ ] Card de saldo mostra valor real da conta do banco
- [ ] Modal "Adicionar Conta" funciona
- [ ] Backend logs mostram "position:update" emitido → frontend recebido

---

## 💾 ARQUIVOS DE ESTADO ATUAL

### Versão do Código Atual

```
✅ COMPILANDO:
  - apps/backend (TypeScript strict, sem erros)
  - apps/frontend (TypeScript strict, com 1 erro crítico)

✅ RODANDO:
  - Backend: npm run dev (porta 4000)
  - Frontend: npm run dev (porta 3000)

❌ RENDERIZANDO:
  - Dashboard: erro no DashboardLayout
  - Gráficos vazios
  - Dados fictícios
```

---

## 📞 DÚVIDAS PARA O MENTOR CLAUDE

1. **Está correto refatorar DashboardLayout para "use client"?**
   - Qual é o padrão Next.js 16 recomendado para layouts com state management?

2. **Redis connection instável — problema de configuração?**
   - A URL `redis://localhost:6379` está correta para Docker?
   - Precisa de retry logic no ioredis?

3. **HeartbeatService retorna 401 — credenciais no banco inválidas?**
   - Como validar que decrypt() está retornando valor correto?
   - API Key format esperado: UUID ou string diferente?

4. **Como sincronizar dados BD → Redis → Socket.io → Frontend melhor?**
   - Usar Redis Streams para persistência de eventos?
   - Ou Socket.io rooms por conta?

5. **Fase 6 Dashboard deve ser adiada até Fase 5 completa?**
   - Ou podemos já implementar componentes de visualização em paralelo?

---

## 📎 ANEXOS

### Arquivo de Log Completo do Backend

```
[01:24:33] Starting compilation in watch mode...
[01:24:38] Found 0 errors. Watching for file changes.

[Nest] 28016  - 24/03/2026, 01:24:41     LOG [NestFactory] Starting Nest application...
[Nest] 28016  - 24/03/2026, 01:24:41     LOG [InstanceLoader] PassportModule dependencies initialized +19ms
[Nest] 28016  - 24/03/2026, 01:24:41     LOG [InstanceLoader] DatabaseModule dependencies initialized +2ms
[Nest] 28016  - 24/03/2026, 01:24:41     LOG [InstanceLoader] RedisModule dependencies initialized +0ms
[Nest] 28016  - 24/03/2026, 01:24:42     LOG [PolymarketWsService] Conexao WS estabelecida com wss://ws-subscriptions-clob.polymarket.com/ws/market
[Nest] 28016  - 24/03/2026, 01:24:42     LOG [PolymarketWsService] Subscricao enviada para 2 asset(s).
[Nest] 28016  - 24/03/2026, 01:24:42     LOG [PolyStreamService] Mercado BTC 5m sincronizado (bootstrap): btc-updown-5m-1774326000 [PRIMARY]
[Nest] 28016  - 24/03/2026, 01:24:44     LOG [BinanceWsService] Conexão WebSocket Binance estabelecida
[Nest] 28016  - 24/03/2026, 01:24:44     LOG [HeartbeatService] HeartbeatService iniciado
[Nest] 28016  - 24/03/2026, 01:24:44     LOG [HeartbeatService] Encontradas 1 contas ativas para heartbeat
[Nest] 28016  - 24/03/2026, 01:24:44     LOG [HeartbeatService] Iniciando loop de heartbeat para conta: cmn22gvm100006k9zc6edz0oq
[Nest] 28016  - 24/03/2026, 01:24:44   DEBUG [HeartbeatService] Heartbeat enviado para cmn22gvm100006k9zc6edz0oq: f1df532b-e82e-4f27-8f04-68e112764aa9
[Nest] 28016  - 24/03/2026, 01:24:44     LOG [Btc5minStrategy] Btc5minStrategy iniciada.
[Nest] 28016  - 24/03/2026, 01:24:44     LOG [LatencyMonitorService] LatencyMonitorService iniciado.
[Nest] 28016  - 24/03/2026, 01:24:44     LOG [NestApplication] Nest application successfully started +294ms
[Nest] 28016  - 24/03/2026, 01:24:49   DEBUG [HeartbeatService] Heartbeat enviado para cmn22gvm100006k9zc6edz0oq: f4b2bf88-389a-4409-9737-01ffd35fbfe9
```

### Erro do Frontend

```
⨯ TypeError: useState only works in Client Components. Add the "use client" directive at the top of the file to use it.
    at DashboardLayout (src\components\layout\DashboardLayout.tsx:21:47)
  19 |
  20 | export const DashboardLayout: React.FC<DashboardLayoutProps> = ({ children }) => {
> 21 |   const [sidebarOpen, setSidebarOpen] = React.useState(true);
     |                                               ^
  22 |
  23 |   return (
  24 |     <div className="flex h-screen w-full bg-slate-950 dark"> {
```

---

**Fim do Relatório**

---

> **Próximo passo:** Aguardar análise do MENTOR CLAUDE com recomendações de correção.

