# 🧪 TESTE PRÁTICO — INICIAR BACK + FRONT

## ⚠️ PROBLEMA IDENTIFICADO

**Frontend:** ✅ Respondendo corretamente (Status 200)
**Backend:** ❌ Não está rodando na porta 4000

---

## 🔧 SOLUÇÃO: INICIAR BACKEND

### Passo 1: Abrir novo terminal

```bash
# Abra um terminal PowerShell novo
cd D:\Aksurim_Software\projeto_novo_vortex\sentinel_trading_bot\apps\backend
```

### Passo 2: Verificar variáveis de ambiente

```bash
# Verificar se .env está configurado
dir .env
cat ..\..\..env  # Na raiz do projeto
```

**Esperado:** Arquivo `.env` deve existir com:
```
DATABASE_URL=postgresql://...
REDIS_URL=redis://...
POLY_PRIVATE_KEY_1=...
NEXTAUTH_SECRET=...
```

### Passo 3: Rodar migrations do Prisma (PRIMEIRA VEZ)

```bash
cd D:\Aksurim_Software\projeto_novo_vortex\sentinel_trading_bot\apps\backend
pnpm prisma migrate dev
```

**Esperado:**
```
✅ Created migration: 20260324_init
✅ Generated Prisma Client
✅ Migrations applied successfully
```

### Passo 4: Iniciar Backend em modo desenvolvimento

```bash
pnpm start:dev
```

**Esperado (após 10-15 segundos):**
```
[NestJS] 12 Mar 12:34:56 UTC [NestFactory]
✅ Nest application successfully started
✅ Server listening on port 4000
✅ WebSocket Gateway ready
```

---

## 🖥️ VERIFICAÇÃO: 3 TERMINAIS RODANDO

### Terminal 1: Banco (já deve estar rodando)
```bash
docker-compose ps
```
**Esperado:**
```
NAME      STATUS
postgres  Up (healthy)
redis     Up (healthy)
```

### Terminal 2: Backend (NOVO - iniciar agora)
```bash
cd apps/backend && pnpm start:dev
```
**Esperado:**
```
✅ Server listening on http://localhost:4000
```

### Terminal 3: Frontend (já deve estar rodando)
**URL:** http://localhost:3000

---

## 🌐 ACESSAR DASHBOARD

Abra o navegador: **http://localhost:3000**

**Esperado:**
- ✅ Página carrega (Status 200 ✓)
- ✅ Logo SENTINEL visível
- ✅ Redirecionado para `/login`
- ✅ Formulário de login aparece

---

## ❌ SE AINDA NÃO FUNCIONAR

### 1. Verificar erros do backend
```bash
cd apps/backend
pnpm start:dev 2>&1 | Tee-Object -FilePath backend-logs.txt
```

### 2. Verificar conexão com banco
```bash
cd apps/backend
pnpm prisma db push
```

### 3. Limpar cache e reinstalar
```bash
cd apps/backend
rm -r node_modules .next dist
pnpm install
pnpm start:dev
```

### 4. Matar processos travados
```powershell
Get-Process node | Stop-Process -Force
```

---

## 📋 CHECKLIST

- [ ] `.env` configurado na raiz
- [ ] PostgreSQL rodando (`docker-compose up -d postgres redis`)
- [ ] Prisma migrations rodadas (`pnpm prisma migrate dev`)
- [ ] Backend iniciado (`pnpm start:dev` na pasta backend)
- [ ] Frontend respondendo em http://localhost:3000
- [ ] Página de login carrega
- [ ] Console do navegador sem erros graves

---

**Status:** ⏳ Aguardando você executar o backend
**Próximo passo:** Execute o backend conforme instruções acima

