# 🚨 PROTOCOLO DE VALIDAÇÃO 5.2.15 — PRIMEIRA ORDEM REAL

## ⚠️ LEIA COMPLETAMENTE ANTES DE INICIAR

Este protocolo valida a execução de uma ordem REAL na Polymarket com capital verdadeiro.
**Risco financeiro real: até $1 USDC (valor mínimo de operação)**

---

## 📌 DECISAO OPERACIONAL (ATUALIZADA 2026-03-28)

**Esta validacao sera executada apos fechamento da trilha canonica C0..C4 do CHECK_LIST.**

**Nao depende de "Fase 6 completa" como macro-etapa.**
Depende de evidencias objetivas de:
1. C0: governanca alinhada
2. C1: cerebro BTC5M com entradas robustas
3. C2: telemetria auditavel
4. C3: simulacao validada (T1-T5, 2h, 24h, 48h)
5. C4: checklist final de seguranca para 1 ordem real

**Beneficio:**
- libera producao com criterio tecnico verificavel;
- reduz risco de regressao por dependencia de fase historica ampla;
- preserva backlog de UX/performance sem travar validacao operacional.

---

## PASSO 1: PRE-REQUISITOS (VERIFICAR ANTES)

- [ ] C0..C3 concluidos e registrados no `CHANGE_LOG.md`
- [ ] DRY_RUN está **DESATIVADO** no .env (DRY_RUN=false)
- [ ] MAX_POSITION_USDC = 1 (confirmado em .env)
- [ ] MAX_DAILY_LOSS_USDC = 5 (confirmado em .env)
- [ ] Conta principal está **ATIVA** no banco de dados
- [ ] Saldo USDC.e na wallet ≥ $5 (para margem de segurança)
- [ ] HeartbeatService está rodando (verificar logs)
- [ ] BinanceWsService conectado (preço BTC ao vivo)
- [ ] PolymarketWsService conectado (recebendo price_change)
- [ ] RiskService e ExecutorService estão iniciados
- [ ] Nenhum log contem segredos/headers sensiveis CLOB
- [ ] Operador disponivel para monitorar as primeiras 2 horas

**Comando para verificar pré-requisitos:**
```bash
# Terminal backend
# Procure por estas linhas nos logs:
# [HeartbeatService] Encontradas 1 contas ativas para heartbeat
# [BinanceWsService] Conex├úo WebSocket Binance estabelecida
# [PolymarketWsService] Conex├úo WS estabelecida
# [ExecutorService] ExecutorService inicializado (DRY_RUN=false)
```

---

## PASSO 2: MONITORAMENTO ATIVO

Você deve monitorar CONTINUAMENTE durante toda a validação.

**Abrir 3 terminais em paralelo:**

### Terminal 1: Backend
```bash
cd apps/backend
pnpm dev
```
✅ Procure por: "[Btc5minStrategy] Btc5minStrategy iniciada."

### Terminal 2: Frontend (Dashboard)
```bash
cd apps/frontend
pnpm dev
```
✅ Procure por: "▲ Next.js ready"

### Terminal 3: Monitoramento do banco
```bash
# Query as posições abertas a cada 30 segundos
psql $DATABASE_URL -c "SELECT id, accountId, marketId, side, entryPrice, size, status, openedAt FROM \"Position\" WHERE status='OPEN' ORDER BY openedAt DESC;"
```

---

## PASSO 3: DASHBOARD PRONTO PARA MONITORAMENTO

**Verificar que a Dashboard exibe:**
- [ ] Seção de Posições Abertas (ActivePositions)
- [ ] Feed de Sinais em tempo real (SignalFeed)
- [ ] Painel de Latência (LatencyPanel)
- [ ] LogTerminal com logs backend
- [ ] Status de conexão WebSocket

---

## PASSO 4: AGUARDAR SINAL COM CONFIANCA >= 0.8

**Tempo estimado: 5–30 minutos** (depende de quando um mercado BTC 5min fica ativo com sinal forte)

**O que procurar nos logs:**
```
[Btc5minStrategy] Sinal gerado:
  marketId: ...
  direction: UP ou DOWN
  confidence: ≥ 0.80
  signal1_strength: ...
  signal2_strength: ...
```

**Na Dashboard:**
- SignalFeed mostra novo sinal com barra de confiança ≥ 80%
- Status do sinal deve ser EXECUTADO (verde)

Se confiança < 0.65: Nenhum sinal será executado. Aguarde outro ciclo.

Antes de aceitar a execucao, confirmar no runtime:
- `priceSource='polymarket:midpoint'`
- `midpointAtDecision` preenchido
- `feeRateBps` dinamico preenchido

---

## PASSO 5: ACOMPANHAR EXECUÇÃO EM TEMPO REAL

**Visualmente na Dashboard:**

### No LogTerminal:
```
[ExecutorService] [CONTA_ID] Processando sinal
[RiskService] Validação aprovada
[ExecutorService] Executando ordem
[ClobClient] request success
```

### No painel de Posições Abertas:
```
Novo card aparece com:
- Mercado: BTC 5m UP/DOWN
- Entry price: [preço]
- P&L: atualiza em tempo real
- Countdown: tempo até resolução
```

### No LatencyPanel:
```
- Lag atual em ms
- Badge "VIÁVEL" em verde
- Oracle price estimado
```

---

## PASSO 6: VALIDAR EM BANCO DE DADOS

Execute esta query **IMEDIATAMENTE após** ver a ordem executada:

```sql
-- Trade mais recente
SELECT id, orderId, accountId, entryPrice, size, status, executedAt FROM "Trade"
ORDER BY executedAt DESC LIMIT 1;

-- Position mais recente
SELECT id, accountId, marketId, side, entryPrice, size, status, openedAt FROM "Position"
ORDER BY openedAt DESC LIMIT 1;
```

**Resultado esperado:**
- Trade.status = "EXECUTED"
- Position.status = "OPEN"
- Timestamps recentes (< 10 segundos atrás)
- Metadata de trade com `priceSource='polymarket:midpoint'`

---

## PASSO 7: REATIVAR DRY_RUN IMEDIATAMENTE

**APÓS confirmar que a ordem foi criada:**

```bash
# No .env
DRY_RUN=true

# Salvar e reiniciar backend
pnpm dev
```

Procure no log: `[ExecutorService] ExecutorService inicializado (DRY_RUN=true)`

---

## PASSO 8: ATUALIZAR CHECK_LIST

Se tudo passou:

```markdown
- [x] **Verificar:** sem DRY_RUN, um sinal com confiança 0.8 gera uma ordem real
  ✅ CONFIRMADO: Ordem criada com sucesso em [TIMESTAMP]
  Trade ID: [ID]
  Position ID: [ID]
  Market: [MARKET]
  P&L atual: [PNL]
  Dashboard: [funcionava corretamente sim/não]
```

---

## ⚠️ CRITÉRIOS DE ABORT IMEDIATO

**PARE E REATIVE DRY_RUN=true se qualquer uma dessas acontecer:**

1. ❌ Mais de 1 Trade criado em 30 minutos → possível loop infinito
2. ❌ Posição aberta com SIZE > $1 → bug na validação
3. ❌ Erro de RiskService rejeitando → falha na validação
4. ❌ HeartbeatService com erros 401 → credenciais inválidas
5. ❌ WebSocket desconectado por > 30 segundos → sem dados em tempo real
6. ❌ Dashboard não atualiza em tempo real → problema Socket.io
7. ❌ Daily loss > $3 em janela de 24h
8. ❌ 3 erros 401 consecutivos
9. ❌ Qualquer trade/paper trade com `priceSource != polymarket:midpoint`
10. ❌ Redis desconectado por > 30s durante operacao

**Se qualquer um desses ocorrer:**
```bash
# IMEDIATAMENTE
DRY_RUN=true
# Reiniciar backend
```

---

## 📋 CHECKLIST FINAL (GO/NO-GO)

- [ ] C0..C3 concluídos com evidência no CHANGE_LOG
- [ ] Pré-requisitos verificados (todos os terminais)
- [ ] BinanceWsService + PolymarketWsService + HeartbeatService rodando
- [ ] DRY_RUN=false confirmado no .env
- [ ] Dashboard carregando corretamente
- [ ] Sinal com confiança ≥ 0.8 gerado
- [ ] Sinal aparece no SignalFeed da Dashboard
- [ ] Fluxo de execução visível nos logs
- [ ] Novo card aparece em ActivePositions
- [ ] Trade criado no banco
- [ ] Position criada no banco
- [ ] LatencyPanel mostra dados corretos
- [ ] DRY_RUN=true reativado
- [ ] CHECK_LIST.md atualizado com resultado
- [ ] Git commit e push
- [ ] Registro de GO/NO-GO anexado no CHANGE_LOG com IDs de Trade/Position/BotLog

---

## DURAÇÃO ESPERADA

- Preparação: 5 minutos
- Aguardar sinal: 5–30 minutos
- Acompanhar execução: 1 minuto
- Validação em banco: 1 minuto
- Reativar DRY_RUN: 2 minutos
- **Total: 14–40 minutos**

---

**Status:** ⏸️ AGUARDANDO fechamento da trilha C0..C4

**Próximo passo:** concluir C1/C2/C3 e coletar evidências operacionais

---

*Roteiro versão 2.0 — 2026-03-28*
*Decisao: Validacao 5.2.15 apos trilha canonica C0..C4 (Norte Cerebro BTC5M)*

