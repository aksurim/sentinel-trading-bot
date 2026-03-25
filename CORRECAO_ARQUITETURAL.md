# DOCUMENTO DE CORREÇÃO ARQUITETURAL — Sentinel Trading Bot
## Orientação Completa para o Agente IA

**Data:** 2026-03-24
**Preparado por:** Claude (Mentor)
**Prioridade:** CRÍTICA — backend não inicia

---

## 1. DIAGNÓSTICO DEFINITIVO

### Causa Raiz Real

O `ExitManagerService` foi implementado com `DashboardGateway` injetado
diretamente no construtor via `@InjectableDecorator`. Isso criou uma
dependência de módulo que não pode ser resolvida pela arquitetura atual.

O erro confirma:
```
Nest can't resolve dependencies of the ExitManagerService
(..., ?, ...). Please make sure that the argument DashboardGateway
at index [3] is available in the StrategiesModule context.
```

O `?` no índice [3] = `DashboardGateway` não está disponível no
contexto do `StrategiesModule`.

### Por que isso é arquitetura errada

A regra do projeto (BLUEPRINT seção 6) é clara:
```
Estratégia → publica no Redis → SignalBus → Executor → executa
```

O `ExitManagerService` é uma estratégia. Ele não deve chamar o
`DashboardGateway` diretamente. A comunicação com o frontend é
responsabilidade do `ExecutorModule` — não das estratégias.

### Hierarquia correta de módulos

```
AppModule
  ├── RedisModule (@Global — disponível em todos)
  ├── DatabaseModule
  ├── CommonModule
  ├── AuthModule
  ├── AccountsModule
  ├── PolymarketModule
  │     └── usa: AccountsModule, DatabaseModule
  ├── StrategiesModule
  │     └── usa: PolymarketModule, RedisModule, DatabaseModule
  │     └── NÃO USA: ExecutorModule, DashboardModule
  ├── ExecutorModule
  │     └── usa: PolymarketModule, DatabaseModule, AccountsModule
  │     └── usa: DashboardModule (para emitir eventos)
  │     └── NÃO USA: StrategiesModule
  └── DashboardModule
        └── usa: DatabaseModule, PolymarketModule, JwtModule
        └── NÃO USA: ExecutorModule, StrategiesModule
```

A comunicação entre camadas é SEMPRE via Redis — nunca via injeção direta.

---

## 2. PLANO DE CORREÇÃO — 5 PASSOS CIRÚRGICOS

**REGRA:** Executar um passo por vez. Mostrar resultado antes de avançar.

---

### PASSO 1 — Mostrar arquivos antes de qualquer alteração

Mostrar o conteúdo COMPLETO de:

1. `apps/backend/src/strategies/btc5min/exit-manager.service.ts`
   — especificamente o construtor e os imports

2. `apps/backend/src/strategies/strategies.module.ts`
   — completo

3. `apps/backend/src/executor/executor.module.ts`
   — completo

4. `apps/backend/src/dashboard/dashboard.module.ts`
   — completo

NÃO alterar nada. Apenas mostrar.

---

### PASSO 2 — Remover DashboardGateway do ExitManagerService

O `ExitManagerService` não deve injetar `DashboardGateway` diretamente.
Em vez disso, deve publicar eventos no Redis e o `ExecutorModule` fica
responsável por emitir via Socket.io.

**Alteração em `exit-manager.service.ts`:**

ANTES (errado):
```typescript
constructor(
  private readonly prisma: PrismaService,
  private readonly exitConfig: ExitConfigService,
  private readonly redis: RedisService,
  private readonly dashboard: DashboardGateway,  // ← REMOVER
  private readonly clob: ClobService,
  private readonly risk: RiskService,
  private readonly config: ConfigService,
  private readonly polyWs: PolymarketWsService,
) {}
```

DEPOIS (correto):
```typescript
constructor(
  private readonly prisma: PrismaService,
  private readonly exitConfig: ExitConfigService,
  private readonly redis: RedisService,
  private readonly clob: ClobService,
  private readonly risk: RiskService,
  private readonly config: ConfigService,
  private readonly polyWs: PolymarketWsService,
) {}
```

**Onde o ExitManagerService emitia eventos via DashboardGateway,**
substituir por publicação no Redis:

```typescript
// ANTES (errado):
this.dashboard.emitEarlyExit({ positionId, exitReason, ... });

// DEPOIS (correto):
await this.redis.publish(
  'position:early_exit',
  JSON.stringify({ positionId, exitReason, entryPrice, exitPrice, pnl, secondsBeforeResolution })
);
```

O `DashboardGateway` no `ExecutorModule` vai subscrever nesse canal
Redis e emitir para o frontend via Socket.io.

---

### PASSO 3 — Limpar imports circulares dos módulos

**Alterar `strategies.module.ts`:**

Remover da lista `imports`:
- `ExecutorModule` — não é necessário
- `DashboardModule` — não é necessário

Manter apenas:
```typescript
@Module({
  imports: [
    ConfigModule,
    PolymarketModule,
    RedisModule,
    DatabaseModule,
    // SÓ ISSO — nada mais
  ],
  providers: [
    SignalBusService,
    Btc5minAnalyzer,
    Btc5minStrategy,
    LatencyMonitorService,
    OracleTrackerService,
    ExitConfigService,
    ExitManagerService,
  ],
  controllers: [ExitConfigController],
  exports: [
    SignalBusService,
    Btc5minAnalyzer,
    Btc5minStrategy,
    LatencyMonitorService,
    OracleTrackerService,
    ExitConfigService,
    ExitManagerService,
  ],
})
export class StrategiesModule {}
```

**Alterar `executor.module.ts`:**

Remover da lista `imports`:
- `StrategiesModule` — não é necessário

Manter:
```typescript
@Module({
  imports: [
    ConfigModule,
    PolymarketModule,
    DatabaseModule,
    AccountsModule,
    DashboardModule,  // ← executorModule PODE usar Dashboard (é ele que emite)
  ],
  providers: [HeartbeatService, RiskService, ExecutorService],
  exports: [HeartbeatService, RiskService, ExecutorService],
})
export class ExecutorModule {}
```

---

### PASSO 4 — Adicionar subscriber Redis no DashboardGateway

O `DashboardGateway` precisa escutar o canal Redis `position:early_exit`
e emitir via Socket.io para o frontend.

**Alterar `dashboard.gateway.ts`:**

```typescript
// No onModuleInit() ou onApplicationBootstrap():
async subscribeToRedisEvents(): Promise<void> {
  // Subscrever no canal de early exits
  await this.redis.subscribe(
    'position:early_exit',
    (message: string) => {
      const data = JSON.parse(message) as EarlyExitEvent;
      this.server.emit('position:early_exit', data);
      this.logger.log(`[DashboardGateway] Early exit emitido: ${data.positionId}`);
    }
  );

  // Subscrever no canal de latência (do LatencyMonitorService)
  await this.redis.subscribe(
    'latency:update',
    (message: string) => {
      const data = JSON.parse(message) as LatencyUpdateEvent;
      this.server.emit('latency:update', data);
    }
  );
}
```

**IMPORTANTE:** Para isso funcionar, o `RedisService` precisa ter
um método `subscribe` que usa um cliente separado do publish
(ioredis não permite usar o mesmo cliente para pub e sub).

Verificar se `redis.service.ts` tem método `subscribe`.
Se não tiver, adicionar:

```typescript
// Em redis.service.ts — adicionar cliente subscriber separado
private subscriberClient: Redis;

async onModuleInit(): Promise<void> {
  await this.client.connect();
  // Cliente separado para subscriptions
  this.subscriberClient = new Redis(redisUrl, { lazyConnect: true });
  await this.subscriberClient.connect();
  this.logger.log('Conexao com Redis estabelecida.');
}

async subscribe(channel: string, handler: (message: string) => void): Promise<void> {
  await this.subscriberClient.subscribe(channel);
  this.subscriberClient.on('message', (ch: string, msg: string) => {
    if (ch === channel) handler(msg);
  });
}
```

---

### PASSO 5 — Verificar e subir o backend

```powershell
pnpm --filter backend dev
```

**Resultado esperado:**
```
[NestFactory] Starting Nest application...
[InstanceLoader] StrategiesModule dependencies initialized
[InstanceLoader] ExecutorModule dependencies initialized
[InstanceLoader] DashboardModule dependencies initialized
[NestApplication] Nest application successfully started
```

**Se aparecer erro diferente:** mostrar o erro completo e aguardar
orientação antes de qualquer alteração.

---

## 3. APÓS O BACKEND SUBIR — Problema do Frontend

O `DashboardLayout.tsx` tem erro `useState only works in Client Components`.

**Correção simples:**

Adicionar `'use client';` na PRIMEIRA linha do arquivo:
```
apps/frontend/src/components/layout/DashboardLayout.tsx
```

Linha 1 deve ser:
```typescript
'use client';
```

Isso resolve o erro de renderização do frontend.

---

## 4. VERIFICAÇÃO DE SANIDADE — O que deve funcionar

Após as correções, verificar em sequência:

### Backend
```
✅ pnpm --filter backend dev → sobe sem erros
✅ LOG [NestApplication] Nest application successfully started
✅ LOG [BinanceWsService] Conexão WebSocket Binance estabelecida
✅ LOG [HeartbeatService] HeartbeatService iniciado
✅ LOG [Btc5minStrategy] Btc5minStrategy iniciada
✅ LOG [DashboardGateway] DashboardGateway inicializado
```

### Redis
```powershell
docker exec -it sentinel_redis redis-cli GET btc:price:live
# Deve retornar um número (ex: "84523.45")
```

### Frontend
```
✅ pnpm --filter frontend dev → sobe sem erros
✅ http://localhost:3000/dashboard → carrega sem erro useState
✅ Browser DevTools → Network → WS → conexão Socket.io aparece
```

---

## 5. RESPOSTA ÀS 5 PERGUNTAS DO RELATÓRIO

**1. Como deve ser a arquitetura correta?**

StrategiesModule e ExecutorModule NÃO se comunicam via injeção.
Comunicação é 100% via Redis:
- Estratégia publica sinal → Redis canal `signals:{accountId}`
- Executor subscreve → lê e executa
- ExitManager publica evento → Redis canal `position:early_exit`
- DashboardGateway subscreve → emite via Socket.io

**2. DashboardModule deve ser importado onde?**

Apenas no `ExecutorModule`. É o Executor que tem responsabilidade
de comunicar com o frontend. Estratégias não se comunicam com o
frontend diretamente — nunca.

**3. ExitManagerService precisa de DashboardGateway?**

NÃO. ExitManagerService publica no Redis.
DashboardGateway escuta o Redis e emite via Socket.io.
São responsabilidades separadas — não devem ser acopladas.

**4. Como resolver injeção em serviços compartilhados?**

Via Redis PubSub. Não há exceção válida para injeção direta
entre StrategiesModule e DashboardModule.

**5. Qual é a regra de ouro?**

```
StrategiesModule → Redis → ExecutorModule → DashboardModule → Frontend
```

Cada seta é uma publicação no Redis, nunca uma injeção de módulo.
A única exceção: ExecutorModule pode importar DashboardModule
porque é responsabilidade do Executor emitir eventos ao frontend.

---

## 6. SOBRE A FASE 6 (DASHBOARD VISUAL)

O trabalho feito na Fase 6 está correto conceitualmente.
Os componentes criados (LogTerminal, SignalFeed, FreshnessIndicator)
são válidos e serão usados.

O que falta implementar (após o backend estabilizar):
1. `BtcPriceChart.tsx` — gráfico de preço BTC
2. `LatencyPanel.tsx` — painel de latência
3. `ActivePositions.tsx` — posições abertas com countdown
4. Integração no Grid 3 colunas em `/dashboard/page.tsx`

**Não iniciar nenhum novo componente de frontend até o backend
estar subindo limpo e o Socket.io conectando.**

---

## 7. ORDEM DE EXECUÇÃO (ESTA SESSÃO)

```
1. PASSO 1: mostrar os 4 arquivos → aguardar OK
2. PASSO 2: remover DashboardGateway do ExitManagerService → build → OK
3. PASSO 3: limpar imports dos módulos → build → OK
4. PASSO 4: adicionar subscribe Redis no DashboardGateway → build → OK
5. PASSO 5: subir backend → confirmar logs → OK
6. Frontend: adicionar 'use client' no DashboardLayout → OK
7. Commit: "fix(arch): remover dependência circular StrategiesModule/DashboardGateway"
8. SÓ ENTÃO: continuar com componentes visuais da Fase 6
```

---

## 8. REGRAS PARA ESTA SESSÃO

- Executar UM passo por vez
- Mostrar resultado real do terminal após cada passo
- Aguardar OK antes de avançar
- Se aparecer erro novo: mostrar completo e aguardar orientação
- NÃO criar novos arquivos até o backend estar estável
- NÃO alterar lógica de negócio — apenas arquitetura de módulos
- Registrar no CHANGE_LOG.md ao concluir

---

*Documento preparado pelo Mentor Claude — 2026-03-24*
*Para uso exclusivo nesta sessão de correção arquitetural*
