# PROMPT DEFINITIVO — LIGAR OS FIOS DO SENTINEL
## Documento de Norteamento Técnico para o Agente IA

**Preparado por:** Claude (Mentor Principal)
**Data:** 2026-03-25
**Objetivo:** Fazer o sistema funcionar ponta-a-ponta com dados reais no frontend

---

## LEITURA OBRIGATÓRIA ANTES DE QUALQUER AÇÃO

Ler nesta ordem:
1. `REGRAS_PROJETO.md`
2. `BLUEPRINT.md`
3. `CHECK_LIST.md`
4. `CHANGE_LOG.md`
5. `CORRECAO_ARQUITETURAL.md`
6. `LATENCY_MONITOR_SPEC.md`

---

## DIAGNÓSTICO COMPLETO — TOP 5 CAUSAS RAIZ

Analisei todos os arquivos. Os problemas são específicos e corrigíveis.

### CAUSA 1 — CRÍTICA: RedisService não tem cliente separado para subscribe

O `OracleTrackerService` chama `this.redisService.setex(...)` e funciona.
Mas o `DashboardGateway` não tem como subscrever em canais Redis porque
`RedisService` usa o mesmo cliente para publish e subscribe — e o ioredis
**não permite** usar o mesmo cliente para os dois modos.

**Evidência:** `redis.service.ts` tem `publish()` mas não tem `subscribe()`.
O `ExitManagerService` foi corrigido para publicar no Redis, mas o
`DashboardGateway` nunca recebe esses eventos.

**Impacto:** `position:early_exit` nunca chega ao frontend.

---

### CAUSA 2 — ALTA: LatencyPanel mostra 0ms porque lag:current não acumula amostras suficientes

O `LatencyMonitorService` precisa de pelo menos 2 ciclos para calcular lag:
- Ciclo 1: salva `lastSample` com preço BTC e midpoint → lag:current = 0
- Ciclo 2: compara com novo preço → calcula lag real

Se o mercado BTC 5min não está ativo, `getActiveMarket()` retorna null e
o ciclo retorna cedo sem publicar lag:current.

**Evidência:** Logs mostram `lag:viable = false` constantemente.
O `LatencyPanel` lê `lagViable: false` do store → mostra "AGUARDANDO".

**Impacto:** LatencyPanel sempre em 0ms / AGUARDANDO.

---

### CAUSA 3 — ALTA: OracleTracker usa `setex` mas `RedisService.setex` pode não existir em todos os contextos

O `OracleTrackerService` chama `this.redisService.setex(...)`.
O `redis.service.ts` tem esse método. Mas o `dashboard.gateway.ts`
lê `oracle:estimated_price` e espera o formato:
```json
{ "price": 84523, "sources": { "binance": 84523, "bitstamp": 84521, "coinbase": 84522 } }
```

O Gateway lê `oracleData?.sources` mas o campo é `sources` dentro do JSON.
O parsing está correto. O problema é que Bitstamp e Coinbase frequentemente
não conectam na primeira tentativa — deixando `fontes=1`.

**Impacto:** bitstampPrice e coinbasePrice chegam como 0 no frontend.

---

### CAUSA 4 — MÉDIA: Socket.io conecta em namespace `/dashboard` mas frontend pode passar accountId errado

O `socket.ts` do frontend conecta em:
```typescript
io(`${normalizedBackendUrl}/dashboard`, {
  auth: { token: `Bearer ${params.token}`, accountId: params.accountId }
})
```

O `DashboardGateway.handleConnection` verifica:
```typescript
const account = await this.prismaService.account.findUnique({
  where: { id: accountId }
})
if (!account || !account.isActive) { client.disconnect(true); }
```

Se o `accountId` passado pelo frontend for inválido ou a conta estiver
inativa, o socket é desconectado silenciosamente — e o frontend nunca
recebe dados.

**Evidência:** `dashboard.gateway.ts` exige `accountId` válido e ativo.
O frontend precisa passar o `accountId` correto da conta principal.

**Impacto:** Socket desconecta silenciosamente → frontend sem dados.

---

### CAUSA 5 — MÉDIA: broadcastLatencyUpdate emite para todos mas o frontend espera dados estruturados específicos

O `DashboardGateway.broadcastLatencyUpdate` lê do Redis:
- `lag:current` → número simples (ex: `"2340"`)
- `oracle:estimated_price` → JSON com `{ price, sources }`
- `oracle:update_probability` → JSON com `{ probability }`

O parsing usa `parseNumberLike` que tenta `JSON.parse` primeiro.
Se `lag:current` estiver salvo como `"2340"` (string de número sem JSON),
o `JSON.parse("2340")` retorna `2340` (número válido) — isso funciona.

Mas se o `LatencyMonitorService` salvar como `JSON.stringify(2340)` = `"2340"`,
o parsing retorna `2340`. Se salvar como `2340` direto, o parsing também
retorna `2340`. Isso está **funcionando corretamente**.

O problema real é que `lag:current` simplesmente não está sendo populado
quando não há mercado ativo (Causa 2).

---

## PLANO DE AÇÃO — EXECUTAR EM ORDEM

**REGRA ABSOLUTA:** Um passo por vez. Mostrar resultado. Aguardar OK.

---

### ETAPA 1 — Adicionar `subscribe` ao RedisService (30 minutos)

**Arquivo:** `apps/backend/src/redis/redis.service.ts`

O ioredis requer um cliente separado para subscrições. Adicionar:

```typescript
import Redis from 'ioredis';
import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis;
  private subscriberClient: Redis;  // ← NOVO: cliente separado

  constructor(private readonly configService: ConfigService) {
    const redisUrl = this.configService.get<string>('redis.url');
    if (!redisUrl) throw new Error('REDIS_URL não configurada.');

    this.client = new Redis(redisUrl, { lazyConnect: true });
    this.subscriberClient = new Redis(redisUrl, { lazyConnect: true }); // ← NOVO
  }

  async onModuleInit(): Promise<void> {
    await this.client.connect();
    await this.subscriberClient.connect(); // ← NOVO
    this.logger.log('Conexao com Redis estabelecida.');
  }

  async onModuleDestroy(): Promise<void> {
    await this.subscriberClient.quit(); // ← NOVO
    await this.client.quit();
    this.logger.log('Conexao com Redis encerrada.');
  }

  // Métodos existentes mantidos: get, set, del, publish, setex

  // ← NOVO método:
  async subscribe(
    channel: string,
    handler: (message: string, channel: string) => void
  ): Promise<void> {
    await this.subscriberClient.subscribe(channel);
    this.subscriberClient.on('message', (ch: string, msg: string) => {
      if (ch === channel) handler(msg, ch);
    });
  }

  // ← NOVO método:
  async unsubscribe(channel: string): Promise<void> {
    await this.subscriberClient.unsubscribe(channel);
  }
}
```

**Verificação:** `pnpm --filter backend build` → sem erros.

---

### ETAPA 2 — DashboardGateway subscrever no Redis (20 minutos)

**Arquivo:** `apps/backend/src/dashboard/dashboard.gateway.ts`

No método `afterInit()`, após os `setInterval`, adicionar subscrição:

```typescript
afterInit(): void {
  this.logger.log('DashboardGateway inicializado.');

  // Listeners de eventos existentes (BTC price, heartbeat, logs, etc.)
  this.removePriceUpdateListener = this.binanceWsService.onPriceUpdate((event) => {
    this.emitBtcPrice(event);
  });

  // ← NOVO: subscrever em canais Redis para eventos assíncronos
  void this.subscribeToRedisChannels();

  // setIntervals existentes...
  this.heartbeatInterval = setInterval(...);
  this.logInterval = setInterval(...);
  // etc.
}

// ← NOVO método:
private async subscribeToRedisChannels(): Promise<void> {
  try {
    await this.redisService.subscribe(
      'position:early_exit',
      (message: string) => {
        try {
          const payload = JSON.parse(message) as PositionEarlyExitPayload;
          this.emitPositionEarlyExit(payload);
          this.logger.log(
            `[DashboardGateway] position:early_exit emitido: ${payload.positionId}`
          );
        } catch (err) {
          this.logger.warn(`Falha ao parsear position:early_exit: ${String(err)}`);
        }
      }
    );

    this.logger.log('[DashboardGateway] Subscrito em canais Redis.');
  } catch (err) {
    this.logger.error(
      `Falha ao subscrever em canais Redis: ${String(err)}`
    );
  }
}
```

**Verificação:** `pnpm --filter backend dev` → log mostra "Subscrito em canais Redis."

---

### ETAPA 3 — Verificar que o frontend passa accountId correto (15 minutos)

**Problema:** O Socket.io desconecta se `accountId` for inválido ou conta inativa.

**Verificar no frontend onde `useSocket` é chamado:**

Buscar no código onde `useSocket({ backendUrl, token, accountId })` é chamado.
O `accountId` deve ser o ID da conta principal do banco.

**Verificar:**
```sql
SELECT id, name, "isActive" FROM "Account" WHERE "isActive" = true;
```

Confirmar que o `accountId` sendo passado bate com o resultado acima.

Se o frontend estiver passando `accountId` hardcoded ou errado, mostrar
o arquivo onde `useSocket` é chamado e o valor atual de `accountId`.

---

### ETAPA 4 — Verificar que LatencyMonitor encontra mercado ativo (15 minutos)

O `LatencyMonitorService` precisa de mercado BTC 5min ativo para calcular lag.

**Verificar no Redis:**
```bash
docker exec -it sentinel_redis redis-cli
GET lag:current
GET lag:viable
GET btc:price:live
```

**Se `lag:current` = nil ou 0:**
O mercado BTC 5min não foi encontrado. Verificar:
```bash
GET lag:current
# Se nil: LatencyMonitor não está calculando
```

**Verificar nos logs do backend:**
```
grep "LatencyMonitor" logs
# Procurar: "Mercado encontrado" ou "Nenhum mercado ativo"
```

Se o problema for que não há mercado ativo BTC 5min no momento,
o `lag:viable` ficará `false` e o LatencyPanel mostrará "AGUARDANDO" — isso é **comportamento correto**.
O panel começa a mostrar dados reais quando um mercado BTC 5min está ativo.

---

### ETAPA 5 — Verificar conexão Bitstamp e Coinbase (10 minutos)

**Verificar no Redis:**
```bash
GET oracle:estimated_price
# Esperado: JSON com price e sources
```

**Se Bitstamp/Coinbase aparecem como 0:**

Verificar nos logs do backend se OracleTrackerService conectou:
```
LOG [OracleTrackerService] Bitstamp conectado
LOG [OracleTrackerService] Coinbase conectado
```

Bitstamp usa WebSocket padrão com mensagem de subscrição específica.
Se o log mostra `fontes conectadas=1`, apenas Binance está funcionando.

Isso pode ser bloqueio de firewall na rede local ou o Coinbase WS
rejeitando a conexão sem handshake correto.

**Verificação diagnóstica** — adicionar no `OracleTrackerService.start()`:
```typescript
this.logger.log(
  `OracleTracker fontes: Binance=${this.binancePrice.isConnected} ` +
  `Bitstamp=${this.bitstampPrice.isConnected} ` +
  `Coinbase=${this.coinbasePrice.isConnected}`
);
```

Isso já existe? Se não, adicionar e verificar o log após 30 segundos de execução.

---

### ETAPA 6 — Testar fluxo ponta-a-ponta (20 minutos)

Com backend e frontend rodando:

**Checklist do DevTools do navegador:**

1. Abrir `http://localhost:3000/dashboard`
2. Abrir DevTools → Network → WS
3. Verificar se aparece conexão WebSocket para `localhost:4000/dashboard`
4. Verificar se status é `101 Switching Protocols` (conectado)
5. Clicar na conexão → Messages → verificar se chegam eventos

**Eventos esperados nos primeiros 10 segundos:**
```
← btc:price {"price": 84523, "eventTime": ...}
← heartbeat:status {"accountId": "...", "isRunning": true}
← latency:update {"lagCurrentMs": X, "lagViable": ...}
← bot:log {"level": "INFO", "message": "..."}
```

Se nenhum evento chegar: o Socket.io não está conectando.
Verificar console do navegador por erros de conexão.

---

## CONTRATOS DE DADOS — FORMATO EXATO

### Chaves Redis (backend → Redis → dashboard gateway)

```
btc:price:live        → JSON.stringify(número)  ex: "84523.45"
                        TTL: 5 segundos
                        Quem escreve: BinanceWsService.persistTradePrice()

lag:current           → JSON.stringify(número)  ex: "2340"
                        TTL: 60 segundos
                        Quem escreve: LatencyMonitorService.executeCycle()

lag:viable            → string literal "true" ou "false"
                        TTL: 10 segundos
                        Quem escreve: LatencyMonitorService.executeCycle()

lag:history           → JSON.stringify(array de {lagMs, ...})
                        TTL: 300 segundos
                        Quem escreve: LatencyMonitorService.executeCycle()

oracle:estimated_price → JSON.stringify({price, timestamp, sources:{binance,bitstamp,coinbase}})
                        TTL: 30 segundos
                        Quem escreve: OracleTrackerService.updateOracleData()

oracle:update_probability → JSON.stringify({probability})
                        TTL: 30 segundos
                        Quem escreve: OracleTrackerService.updateOracleData()

btc:candles:1m        → JSON.stringify(array de BinanceKlinePayload[])
                        TTL: 120 segundos
                        Quem escreve: BinanceWsService.persistKlineData()

btc:rsi:7             → JSON.stringify(número)
btc:ema:3             → JSON.stringify(número)
btc:ema:8             → JSON.stringify(número)
                        TTL: 90 segundos
                        Quem escreve: BinanceWsService.calculateAndPersistIndicators()
```

### Canais Redis PubSub (ExitManager → DashboardGateway)

```
position:early_exit   → JSON.stringify(PositionEarlyExitPayload)
  Payload:
  {
    accountId: string,
    positionId: string,
    exitReason: 'STOP_GAIN' | 'STOP_LOSS' | 'BTC_REVERSAL',
    entryPrice: number,
    exitPrice: number,
    pnl: number,
    updatedAt: number
  }
```

### Eventos Socket.io (backend → frontend)

```
btc:price → { price: number, eventTime: number, tradeTime: number, source: string }

latency:update → {
  lagCurrentMs: number,
  lagViable: boolean,
  executionBudgetMs: number,
  estimatedOraclePrice: number,
  oracleProbabilityUpdate: number,
  lagHistory: number[],
  binancePrice: number,
  bitstampPrice: number,
  coinbasePrice: number,
  timestamp: number
}

heartbeat:status → { accountId: string, isRunning: boolean, lastSentAt?: number }

bot:log → { id, accountId, level, message, metadata, createdAt }

signal:new → { accountId, signal, timestamp }
signal:executed → { accountId, orderId, positionId, strategyId, status, signal, executedAt }

position:update → {
  accountId, positionId, marketId, tokenId, side,
  entryPrice, size, status, pnl, openedAt, closedAt
}

position:early_exit → {
  accountId, positionId, exitReason, entryPrice, exitPrice, pnl, updatedAt
}
```

---

## CRITÉRIOS DE ACEITE — FASE 6 "FIOS LIGADOS"

O sistema está funcionando quando **todos** estes itens forem verdadeiros:

### Backend
```
✅ pnpm --filter backend dev → sobe sem erros
✅ redis-cli GET btc:price:live → retorna número (ex: "84523.45")
✅ redis-cli GET lag:viable → "true" ou "false" (não nil)
✅ redis-cli GET oracle:estimated_price → JSON com campo "price"
✅ Logs mostram heartbeat enviado a cada 5s
✅ Logs mostram BinanceWsService conectado
```

### Frontend
```
✅ DevTools → Network → WS → conexão /dashboard com status 101
✅ DevTools → WS Messages → eventos btc:price chegando
✅ DevTools → WS Messages → eventos latency:update chegando a cada 2s
✅ Dashboard mostra preço BTC em tempo real (não 0)
✅ LogTerminal mostra logs do backend
```

### Widgets críticos
```
✅ BtcPriceChart: gráfico de linha atualizando com preço real
✅ LatencyPanel: lag em ms (pode ser AGUARDANDO se não há mercado ativo — isso é correto)
✅ LogTerminal: logs INFO/WARN/ERROR chegando
✅ SignalFeed: vazio é aceitável (sem trades ainda)
✅ ActivePositions: vazio é aceitável (sem posições abertas)
```

### Teste de 30 minutos
```
✅ Após 30 minutos rodando, nenhum erro de "Connection is closed" repetitivo
✅ Memória do frontend não cresce sem parar (verificar DevTools → Memory)
✅ Backend não tem crash ou restart automático
```

---

## O QUE NÃO FAZER (ANTI-PATTERNS)

```
❌ Não usar forwardRef() para resolver imports — indica arquitetura errada
❌ Não injetar DashboardGateway em StrategiesModule
❌ Não injetar StrategiesModule em ExecutorModule
❌ Não usar process.env diretamente — sempre ConfigService
❌ Não adicionar dados mock/hardcoded nos componentes para "parecer funcionar"
❌ Não criar novos componentes de frontend antes do backend estar estável
❌ Não marcar itens do CHECK_LIST sem evidência real do terminal/DevTools
```

---

## SEQUÊNCIA DE EXECUÇÃO DESTA SESSÃO

```
1. Executar ETAPA 1 (RedisService com subscribe) → build → OK
2. Executar ETAPA 2 (DashboardGateway subscrever Redis) → dev → OK
3. Executar ETAPA 3 (verificar accountId no frontend) → mostrar código
4. Executar ETAPA 4 (verificar lag no Redis) → mostrar valores reais
5. Executar ETAPA 5 (verificar oracle no Redis) → mostrar valores reais
6. Executar ETAPA 6 (teste ponta-a-ponta com DevTools) → mostrar evidências
7. Commit: "fix(integration): conectar pipeline Redis→Socket→Frontend"
8. Atualizar CHANGE_LOG.md com evidências reais
```

**Após cada etapa: mostrar resultado real (terminal ou DevTools) antes de avançar.**

---

## NOTA IMPORTANTE SOBRE MERCADO ATIVO

O `LatencyPanel` vai mostrar "AGUARDANDO" quando não há mercado BTC 5min
ativo na Polymarket. Isso é **comportamento correto** — não é bug.

Os mercados BTC 5min abrem a cada 5 minutos. Para verificar se há um ativo:
```bash
curl "https://gamma-api.polymarket.com/events?active=true&closed=false" | \
  python -m json.tool | grep "btc-updown-5m"
```

Se nenhum mercado aparecer, o lag ficará em 0 / AGUARDANDO.
Quando um mercado abrir, o lag começará a ser calculado automaticamente.

---

*Documento de norteamento — Sentinel Trading Bot*
*Preparado pelo Mentor Claude — 2026-03-25*
*Versão 1.0 — Integração ponta-a-ponta*
