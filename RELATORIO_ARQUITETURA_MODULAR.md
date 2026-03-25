# 📋 RELATÓRIO CRÍTICO — ARQUITETURA DE MÓDULOS

**Data:** 2026-03-24 19:40 UTC
**Fase:** 5.6-6 (Resolução de erros de dependência circular)
**Status:** ⚠️ BLOQUEADO — Necessária análise de arquitetura

---

## ⚠️ PROBLEMA FUNDAMENTAL

Estou tentando remover dependências circulares entre módulos, MAS:
- Remover as dependências causa erro "provider not found"
- Manter as dependências causa erro "undefined at index [X]"
- Resultado: Sistema fica funcional (sem rodar) ou quebrado (rodando)

**Necessária visão arquitetural para resolver isto corretamente.**

---

## 📊 ESTADO ATUAL — ESTRUTURA COMPLETA DOS MÓDULOS

### 1. AppModule (Raiz)

```typescript
// apps/backend/src/app.module.ts

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../../.env', '.env'],
      load: [configuration],
      validationSchema,
      cache: true,
    }),
    ScheduleModule.forRoot(),
    CommonModule,          // idx 2
    AuthModule,            // idx 3
    AccountsModule,        // idx 4
    ExecutorModule,        // idx 5
    DashboardModule,       // idx 6
    PolymarketModule,      // idx 7
    DatabaseModule,        // idx 8
    RedisModule,           // idx 9
    StrategiesModule,      // idx 10
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
```

**Dependências de AppModule:**
- Importa TUDO (10+ módulos)
- Problema: Cascata de dependências

---

### 2. ExecutorModule

```typescript
// apps/backend/src/executor/executor.module.ts

@Module({
  imports: [
    ConfigModule,
    PolymarketModule,
    DatabaseModule,
    AccountsModule,
    DashboardModule,  // ← PROBLEMA: Depende de Dashboard
  ],
  providers: [HeartbeatService, RiskService, ExecutorService],
  exports: [HeartbeatService, RiskService, ExecutorService],
})
export class ExecutorModule {}
```

**O que ExecutorModule fornece:**
- HeartbeatService (verifica heartbeat a cada 5s)
- RiskService (valida risco antes de executar ordens)
- ExecutorService (executa ordens)

**Por que precisa de DashboardModule?**
- Para emitir eventos em tempo real? ❓ (Revisar)

---

### 3. StrategiesModule

```typescript
// apps/backend/src/strategies/strategies.module.ts

@Module({
  imports: [
    ConfigModule,
    PolymarketModule,
    RedisModule,
    DatabaseModule,
    DashboardModule,  // ← PROBLEMA: Depende de Dashboard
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

**O que StrategiesModule fornece:**
- SignalBusService (publica sinais no Redis)
- Btc5minAnalyzer (analisa mercados BTC 5min)
- Btc5minStrategy (estratégia principal)
- LatencyMonitorService (mede lag)
- OracleTrackerService (monitora oracles)
- ExitManagerService (saídas antecipadas)
- ExitConfigService (configurações de saída)

**Por que precisa de DashboardModule?**
- ExitManagerService precisa emitir eventos ao Dashboard
- Btc5minStrategy precisa emitir sinais ao Dashboard? ❓ (Revisar)

---

### 4. DashboardModule

```typescript
// apps/backend/src/dashboard/dashboard.module.ts

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    PolymarketModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('auth.jwtSecret') ?? '',
      }),
    }),
  ],
  providers: [DashboardGateway],
  exports: [DashboardGateway],
})
export class DashboardModule {}
```

**O que DashboardModule fornece:**
- DashboardGateway (Socket.io gateway para WebSocket)

**Anteriormente importava:**
- ~~ExecutorModule~~ (removido)
- Motivo: ExecutorModule não estava sendo usado diretamente

**Atualmente importa:**
- PolymarketModule (por quê? ❓)

---

### 5. PolymarketModule

```typescript
// apps/backend/src/polymarket/polymarket.module.ts

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    CommonModule,
    AccountsModule,  // ← Depende de contas (legítimo)
  ],
  providers: [
    ClobService,
    PolymarketWsService,
    BinanceWsService,
    PolyStreamService,
  ],
  exports: [
    ClobService,
    PolymarketWsService,
    BinanceWsService,
    PolyStreamService,
  ],
})
export class PolymarketModule {}
```

**O que PolymarketModule fornece:**
- ClobService (API Polymarket)
- PolymarketWsService (WebSocket Polymarket)
- BinanceWsService (WebSocket Binance)
- PolyStreamService (Sincronização de mercados)

**Anteriormente tinha forwardRef com AccountsModule:**
- ✅ Removido (AccountsModule não precisa voltar)

---

### 6. AccountsModule

```typescript
// apps/backend/src/accounts/accounts.module.ts

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    CommonModule,
  ],
  controllers: [AccountsController],
  providers: [AccountsService],
  exports: [AccountsService],
})
export class AccountsModule {}
```

**O que AccountsModule fornece:**
- AccountsService (gerencia contas Polymarket)

**Anteriormente tinha forwardRef com PolymarketModule:**
- ✅ Removido (AccountsModule não precisa chamar Polymarket)

---

## 🔴 DEPENDÊNCIAS CIRCULARES ATUAIS

### Circular 1: ExecutorModule ↔ DashboardModule

```
ExecutorModule
    ↓
  imports DashboardModule
    ↓
DashboardModule
    ↓
  imports PolymarketModule
    ↓
PolymarketModule
    ↓
  imports AccountsModule
    ↓
AppModule importa ExecutorModule ✅ (não circular aqui)
```

**Não é circular direto, MAS:**
- ExitManagerService tenta injetar DashboardGateway
- DashboardModule não é importado em StrategiesModule
- Erro: "DashboardGateway not found in StrategiesModule context"

---

### Circular 2: StrategiesModule ↔ DashboardModule (criada por mim)

```
StrategiesModule
    ↓
  imports DashboardModule
    ↓
DashboardModule
    ↓
  imports PolymarketModule
    ↓
PolymarketModule
    ↓
  importa AccountsModule
    ↓
(volta para AppModule)
```

**Não é circular com StrategiesModule, MAS:**
- Cria dependência desnecessária (Dashboard não importa Strategies)

---

## 🎯 FLUXO DE DADOS ESPERADO

```
┌─────────────────────────────────┐
│      PolymarketWsService        │
│  (WebSocket Polymarket + Binance)
│  Publica raw price data → Redis │
└────────────────┬────────────────┘
                 │
                 ↓
┌─────────────────────────────────┐
│    Btc5minAnalyzer              │
│  (Lê do Redis, calcula sinais)  │
│  Publica sinais → Redis         │
└────────────────┬────────────────┘
                 │
                 ↓
┌─────────────────────────────────┐
│    SignalBusService (Redis)     │
│  (PubSub canal de sinais)       │
└────────────────┬────────────────┘
                 │
                 ↓
┌─────────────────────────────────┐
│    ExecutorService              │
│  (Lê sinais do Redis)           │
│  Executa ordens via ClobService │
└────────────────┬────────────────┘
                 │
                 ↓
┌─────────────────────────────────┐
│    ExitManagerService           │
│  (Monitora posições abertas)    │
│  Emite eventos ao Dashboard     │
│  Executa saídas antecipadas     │
└────────────────┬────────────────┘
                 │
                 ↓
┌─────────────────────────────────┐
│    DashboardGateway (Socket.io) │
│  (Envia eventos em tempo real)  │
└─────────────────────────────────┘
```

**Observação:** Todo o fluxo deveria ser **desacoplado via Redis**, não via injeção de módulos!

---

## ❌ O QUE TENTEI (E DEU ERRADO)

### Tentativa 1: Remover ExecutorModule de StrategiesModule
- **Resultado:** Error "undefined at index [4]" no StrategiesModule

### Tentativa 2: Remover StrategiesModule de ExecutorModule
- **Resultado:** Mesma coisa

### Tentativa 3: Remover forwardRef de Accounts/Polymarket
- **Resultado:** Avançou, mas criou novo erro

### Tentativa 4: Adicionar DashboardModule ao StrategiesModule
- **Resultado:** Erro "DashboardGateway at index [3] not available in StrategiesModule context"
- **Motivo:** Não consegue resolver a transitividade das importações

---

## 📌 PERGUNTAS PARA O CLAUDE (MENTOR)

1. **Como deve ser a arquitetura correta?**
   - ExecutorModule e StrategiesModule devem se comunicar?
   - Ou tudo via Redis (SignalBus)?

2. **DashboardModule deve ser importado onde?**
   - Em ExecutorModule?
   - Em StrategiesModule?
   - Em ambos?
   - Em nenhum (injetar em nível de serviço)?

3. **ExitManagerService precisa de DashboardGateway?**
   - Para emitir eventos (position:early_exit)?
   - Ou isso deveria ser feito via Redis/SignalBus?

4. **Como resolver a injeção de dependências em serviços compartilhados?**
   - Se ExitManagerService está em StrategiesModule, como acessa DashboardGateway de outro módulo?

5. **Qual é a regra de ouro?**
   - Módulos nunca se importam (comunicação 100% via Redis)?
   - Ou há exceções legítimas?

---

## 📁 ARQUIVOS AFETADOS (Estado Atual)

| Arquivo | Imports | Exports | Status |
|---------|---------|---------|--------|
| AppModule | 10+ módulos | - | 🟢 OK |
| ExecutorModule | ConfigModule, PolymarketModule, DatabaseModule, AccountsModule, DashboardModule | HeartbeatService, RiskService, ExecutorService | 🔴 Errado (tira Dashboard?) |
| StrategiesModule | ConfigModule, PolymarketModule, RedisModule, DatabaseModule, DashboardModule | 7 serviços | 🔴 Errado (adicionar Dashboard?) |
| DashboardModule | ConfigModule, DatabaseModule, PolymarketModule, JwtModule | DashboardGateway | 🟢 OK |
| PolymarketModule | ConfigModule, DatabaseModule, CommonModule, AccountsModule | 4 serviços | 🟢 OK |
| AccountsModule | ConfigModule, DatabaseModule, CommonModule | AccountsService | 🟢 OK |

---

## 🎬 PRÓXIMO PASSO

**AGUARDANDO ANÁLISE DO CLAUDE**

Por favor, analise:
1. O fluxo de dados esperado (diagrama acima)
2. A estrutura de módulos (6 módulos principais)
3. As tentativas que fiz
4. Responda as 5 perguntas

**NÃO faço alterações até receber orientação arquitetural clara.**

---

**Arquivo criado em:** 2026-03-24 19:40 UTC
**Para análise por:** Claude (MENTOR IA)
**Aguardando:** Recomendação de arquitetura

