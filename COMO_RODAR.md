# 🚀 GUIA DE EXECUÇÃO — SENTINEL TRADING BOT

## Arquitetura do Projeto

```
sentinel_trading_bot (monorepo)
├── apps/backend      → NestJS (API + WebSocket)
├── apps/frontend     → Next.js (Dashboard React)
├── packages/shared   → Tipos TypeScript compartilhados
└── docker-compose.yml → PostgreSQL + Redis
```

---

## ⚙️ PASSO 1: CONFIGURAR AMBIENTE

### 1.1 — Copiar e configurar arquivo .env

```bash
# Na raiz do projeto
cp .env.example .env
```

**Editar `.env` com suas variáveis:**

```env
# DATABASE
DATABASE_URL="postgresql://user:password@localhost:5432/sentinel"

# REDIS
REDIS_URL="redis://localhost:6379"

# POLYMARKET (obrigatório)
POLY_PRIVATE_KEY_1=your_private_key
POLY_WALLET_ADDRESS_1=0x...
POLY_API_KEY_1=your_api_key
POLY_SECRET_1=your_secret
POLY_PASSPHRASE_1=your_passphrase

# NEXTAUTH (frontend)
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=generate_with_openssl_rand_hex_32

# BACKEND
BACKEND_URL=http://localhost:4000
DRY_RUN=true  # Alterar para false em produção
```

### 1.2 — Instalar dependências

```bash
# Na raiz do projeto (instala todos os workspaces)
pnpm install
```

---

## 🐘 PASSO 2: RODAR BANCO DE DADOS

### 2.1 — Subir PostgreSQL + Redis (Docker)

```bash
# Na raiz do projeto
docker-compose up -d postgres redis
```

**Verificar status:**

```bash
docker-compose ps
```

**Parar serviços:**

```bash
docker-compose down
```

### 2.2 — Criar/Atualizar banco (Prisma)

```bash
# Na pasta apps/backend
cd apps/backend

# Criar banco e executar migrations
pnpm prisma migrate dev

# (Opcional) Abrir UI do Prisma
pnpm prisma studio
```

---

## 🖥️ PASSO 3: RODAR BACKEND

### 3.1 — Desenvolvimento (com hot reload)

```bash
# Na pasta apps/backend
cd apps/backend

# Iniciar em modo desenvolvimento
pnpm start:dev
```

**Esperado:**
```
[NestJS] Server listening on http://localhost:4000
WebSocket Gateway ready on ws://localhost:4000
```

### 3.2 — Produção

```bash
# Na pasta apps/backend
cd apps/backend

# Build
pnpm build

# Rodar versão compilada
pnpm start:prod
```

---

## 🎨 PASSO 4: RODAR FRONTEND

### 4.1 — Desenvolvimento (com hot reload)

```bash
# Na pasta apps/frontend
cd apps/frontend

# Iniciar em modo desenvolvimento
pnpm dev
```

**Esperado:**
```
> next dev
▲ Next.js 16.2
◼  Local:        http://localhost:3000
```

### 4.2 — Produção

```bash
# Na pasta apps/frontend
cd apps/frontend

# Build
pnpm build

# Rodar versão compilada
pnpm start
```

---

## 🔄 FLUXO COMPLETO (RECOMENDADO)

### Terminal 1: Banco de Dados

```bash
docker-compose up -d postgres redis
```

### Terminal 2: Backend

```bash
cd apps/backend
pnpm install
pnpm prisma migrate dev
pnpm start:dev
```

### Terminal 3: Frontend

```bash
cd apps/frontend
pnpm install
pnpm dev
```

**Resultado:**
- ✅ Banco rodando em localhost
- ✅ Backend em http://localhost:4000
- ✅ Frontend em http://localhost:3000
- ✅ WebSocket conectado

---

## 📋 COMANDOS RÁPIDOS (RESUMO)

| Componente | Comando | Porta | Descrição |
|-----------|---------|-------|-----------|
| **Banco** | `docker-compose up -d postgres redis` | 5432/6379 | PostgreSQL + Redis |
| **Backend** | `cd apps/backend && pnpm start:dev` | 4000 | API + WebSocket |
| **Frontend** | `cd apps/frontend && pnpm dev` | 3000 | Dashboard React |
| **Prisma UI** | `cd apps/backend && pnpm prisma studio` | 5555 | Gerenciar banco |

---

## 🧪 TESTES

### Backend
```bash
cd apps/backend
pnpm test           # Testes unitários
pnpm test:watch     # Modo watch
pnpm test:cov       # Cobertura
pnpm test:e2e       # Testes end-to-end
```

### Frontend
```bash
cd apps/frontend
pnpm lint           # ESLint
```

---

## 📚 BUILD PARA PRODUÇÃO

### Backend
```bash
cd apps/backend
pnpm build
# Saída em: dist/
```

### Frontend
```bash
cd apps/frontend
pnpm build
# Saída em: .next/
```

---

## 🔗 URLS IMPORTANTES

| Serviço | URL |
|---------|-----|
| Frontend | http://localhost:3000 |
| Backend API | http://localhost:4000 |
| Backend WebSocket | ws://localhost:4000 |
| Prisma Studio | http://localhost:5555 |
| PostgreSQL | localhost:5432 |
| Redis | localhost:6379 |

---

## ❌ TROUBLESHOOTING

### Porta já em uso
```bash
# Matar processo na porta 3000 (frontend)
lsof -i :3000
kill -9 <PID>

# Matar processo na porta 4000 (backend)
lsof -i :4000
kill -9 <PID>
```

### Erro ao conectar no banco
```bash
# Verificar se Docker está rodando
docker ps

# Reiniciar serviços
docker-compose restart postgres redis
```

### Erro de migração Prisma
```bash
cd apps/backend
pnpm prisma migrate reset  # ⚠️ Apaga e recriar banco
```

### Módulos não encontrados
```bash
# Limpar cache e reinstalar
rm -rf node_modules pnpm-lock.yaml
pnpm install
```

---

## ✨ AGORA PRONTO!

Abra o navegador em **http://localhost:3000** e comece a usar a dashboard! 🚀

**Login padrão:**
```
Usuário: seu_usuario
Senha: sua_senha
(Configurar em .env ou banco de dados)
```

---

**Última atualização:** 2026-03-24
**Status:** ✅ Pronto para uso

