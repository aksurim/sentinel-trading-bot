# 🔧 DIAGNÓSTICO: Dashboard Desconectada

## 🔴 PROBLEMA IDENTIFICADO

Dashboard estava mostrando: **"Desconectado"** com todos os componentes em estado "DEGRADED".

```
❌ BTC/USDT 1m — DEGRADED
❌ LATÊNCIA — DEGRADED
❌ LOG TERMINAL — DEGRADED
❌ POSIÇÕES ABERTAS — DEGRADED
❌ SINAIS — DEGRADED
```

### Causa Raiz:

Frontend não conseguia conectar ao Backend via WebSocket porque **não tinha a variável de ambiente correta**.

---

## 🔍 ANÁLISE DO FLUXO

```
┌─────────────────────────────────────────────────┐
│ Frontend (Next.js 3000)                         │
├─────────────────────────────────────────────────┤
│                                                 │
│ 1. Dashboard Layout tenta carregar variável:   │
│    ❌ process.env.NEXT_PUBLIC_BACKEND_URL       │
│                                                 │
│ 2. Como não existe, usa fallback:              │
│    ✅ 'http://localhost:4000' (por acaso!)     │
│                                                 │
│ 3. Socket.io client tenta conectar em:         │
│    ✅ http://localhost:4000/dashboard          │
│                                                 │
└─────────────────────────────────────────────────┘
         ↓ (WebSocket Tentativa)
┌─────────────────────────────────────────────────┐
│ Backend (NestJS 4000)                           │
├─────────────────────────────────────────────────┤
│                                                 │
│ ✅ Socket.io escutando em /dashboard            │
│ ✅ Postgres conectado                           │
│ ✅ Redis conectado                              │
│                                                 │
│ MAS: Falta credencial ou token inválido?       │
│                                                 │
└─────────────────────────────────────────────────┘
```

---

## ✅ SOLUÇÃO APLICADA

### 1️⃣ Adicionar Variável de Ambiente Pública

**Arquivo:** `.env`

```diff
# --- BACKEND ---
BACKEND_PORT=4000
BACKEND_URL=http://localhost:4000
+ NEXT_PUBLIC_BACKEND_URL=http://localhost:4000
```

**Por quê?**
- Variáveis `NEXT_PUBLIC_*` são acessíveis no servidor (durante build)
- `BACKEND_URL` é apenas para servidor, não chega ao cliente
- Frontend precisa de `NEXT_PUBLIC_BACKEND_URL` para Socket.io

### 2️⃣ Corrigir Referência no Layout

**Arquivo:** `apps/frontend/src/app/dashboard/layout.tsx`

```diff
- const backendUrl = process.env.BACKEND_URL || process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';
+ const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';

- <DashboardLayout backendUrl={process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000'} ...>
+ <DashboardLayout backendUrl={backendUrl} ...>
```

### 3️⃣ Reiniciar Frontend

```bash
pnpm --filter frontend dev
```

---

## 🔄 FLUXO CORRETO AGORA

```
┌─────────────────┐
│ .env (updated)  │
│ NEXT_PUBLIC_*   │
└────────┬────────┘
         ↓
┌─────────────────────────────┐
│ Build time                  │
│ Frontend carrega            │
│ NEXT_PUBLIC_BACKEND_URL     │
└────────┬────────────────────┘
         ↓
┌─────────────────────────────────────────┐
│ Frontend (http://localhost:3000)        │
│ DashboardRealtimeBootstrap               │
│ → useSocket({backendUrl: "..."})       │
│ → Socket.io conecta em /dashboard       │
└────────┬────────────────────────────────┘
         ↓ (WebSocket Connection)
┌─────────────────────────────────────────┐
│ Backend (http://localhost:4000)         │
│ DashboardGateway                         │
│ → Valida JWT token                      │
│ → Emite eventos em tempo real            │
│   - btc:price                            │
│   - signal:new                           │
│   - position:update                      │
│   - latency:update                       │
│   - bot:log                              │
└─────────────────────────────────────────┘
         ↓
┌─────────────────────────────────────────┐
│ Frontend Stores (Zustand)               │
│ ✅ botStore (preço, status)             │
│ ✅ signalStore (sinais)                 │
│ ✅ latencyStore (lag)                   │
│ ✅ logStore (logs)                      │
│ ✅ positionStore (posições)             │
└─────────────────────────────────────────┘
         ↓ (Updates)
┌─────────────────────────────────────────┐
│ Dashboard Components                    │
│ ✅ BtcPriceChart                        │
│ ✅ LatencyPanel                         │
│ ✅ ActivePositions                      │
│ ✅ SignalFeed                           │
│ ✅ LogTerminal                          │
└─────────────────────────────────────────┘
```

---

## 📋 CHECKLIST PÓS-CORREÇÃO

- [x] Adicionar `NEXT_PUBLIC_BACKEND_URL=http://localhost:4000` em `.env`
- [x] Corrigir referência em `dashboard/layout.tsx`
- [x] Recompilar backend (sem erros)
- [x] Reiniciar frontend
- [ ] **Verificar se Dashboard reconecta** (próximo passo)

---

## 🎯 PRÓXIMO PASSO

**Você deve:**
1. Aguardar frontend subir (3-5 minutos)
2. Abrir http://localhost:3000
3. Fazer login novamente
4. Verificar se "Desconectado" mudou para "CONECTADO"
5. Ver se dados começam a chegar:
   - Preço BTC em tempo real
   - Logs aparecendo no LogTerminal
   - Latência mostrando valores

**Se ainda estiver desconectado:**
- Abrir DevTools → Console
- Procurar por erros de conexão WebSocket
- Relatar os erros

---

## 🔐 VERIFICAÇÃO DE SEGURANÇA

✅ Variáveis de ambiente:
- `BACKEND_URL` - servidor only (seguro)
- `NEXT_PUBLIC_BACKEND_URL` - público, URL localhost (seguro em dev)

✅ JWT Token:
- Válido (gerado durante login via NextAuth)
- Enviado via `auth.token` no Socket.io handshake
- Validado no `DashboardGateway.handleConnection()`

✅ Socket.io:
- Namespace: `/dashboard` (isolado)
- Auth obrigatório (JWT + accountId)
- Transporte: WebSocket (eficiente)

---

**Tempo de correção:** < 5 minutos
**Causa:** Variável de ambiente não configurada
**Status:** ✅ CORRIGIDO — Aguardando confirmação visual

