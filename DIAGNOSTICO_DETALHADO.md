# 🔍 DIAGNÓSTICO CRÍTICO - FRONTEND DESCONECTADO

## Status Verificado

### ✅ Backend
- Puerto 4000 → **LISTENING**
- PolymarketWsService → **OPERACIONAL**
- Binance WS → **RECEBENDO DADOS**
- SimulatorService → **ATIVO**
- Heartbeat → **FUNCIONANDO**

### ⚠️ Frontend
- Porta 3000 → **LISTENING**
- Socket.io → **NÃO CONECTANDO**
- Contas → **NÃO CARREGANDO**
- Dashboard → **DEGRADADO**

## Possíveis Causas

### 1️⃣ Erro de Sessão/Token
```
dashboard/layout.tsx linha 19-22:
  const session = await auth();
  if (!session || !session.backendToken) {
    redirect('/login');
  }
```

Se o `backendToken` não estiver na sessão, redirecionará.

### 2️⃣ Fetch de Contas Falha
```
dashboard/layout.tsx linha 29-35:
  const response = await fetch(`${backendUrl}/accounts`, {
    headers: {
      Authorization: `Bearer ${session.backendToken}`,
      ...
    }
  });
```

Se isso falhar (401, 500, etc), `accounts = []` (silencioso).

### 3️⃣ Socket.io não Conecta
```
useSocket.ts linha 179-183:
  const socket = getDashboardSocket({
    backendUrl: params.backendUrl,
    token: params.token,
    accountId: params.accountId,
  });
```

Se `token` ou `accountId` forem undefined, socket não conecta.

## O Que Testar Agora

1. **Abrir DevTools (F12)** na página da dashboard
2. **Console tab**:
   ```
   // Verificar se há erros de JavaScript
   // Procurar por "Failed to connect", "401", "404"
   ```
3. **Network tab**:
   ```
   // Procurar por requisições a http://localhost:4000
   // Ver se retorna 200, 401, ou falha de conexão
   ```
4. **Application → Cookies**:
   ```
   // Procurar por: auth.callback-url, __Secure-next-auth.session-token
   // Se vazio → Sessão não foi criada
   ```

## Próxima Ação

Abra http://localhost:3000 e tira **print do DevTools Console** (F12 → Console) mostrando qualquer erro.

