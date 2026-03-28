CEREBRO BTC 5m Polymarket — Arquitetura Definitiva
BLOCO A — DIAGNÓSTICO FACTUAL
O que já está bom
O motor atual tem uma base sólida. O LatencyMonitorService está bem arquitetado — coleta lag real via comparação de preços, grava lag:viable/lag:current/lag:stats/lag:diagnostic no Redis com TTL, tem hold window para DRY_RUN, e log de viabilidade com throttle de 60s. O BinanceWsService já grava btc:price:live, btc:bid:live, btc:ask:live, btc:rsi:7, btc:ema:3, btc:ema:8 no Redis — todas as chaves que o analisador precisa existem. O ExecutorService foi corrigido (5.14): preço vem de signal.suggestedPrice, fee é dinâmica, DRY_RUN é auditável. O RiskService tem as 7 validações corretas e não pode ser bypassado.
Fragilidades que impedem assertividade
Fragilidade 1 — Signal2 ignora Redis (gasta latência desnecessária).
O calculateSignal2() faz fetch() para api.binance.com/api/v3/klines a cada ciclo de análise (15s em produção, 5s em DRY_RUN). O BinanceWsService JÁ calcula e salva btc:rsi:7, btc:ema:3, btc:ema:8 no Redis. A chamada REST é redundante, adiciona 150-300ms de latência HTTP e pode falhar. O analisador deveria ler do Redis em vez de fazer fetch.
Fragilidade 2 — Signal3 faz chamada REST ao CLOB por ciclo.
calculateSignal3() chama clobService.getOrderBook(yesTokenId) — que é uma chamada REST — a cada ciclo. O PolymarketWsService já tem getOrderBookSnapshot(assetId) em memória (atualizado em tempo real via WS). Usar REST aqui é latência desnecessária e consome rate limit.
Fragilidade 3 — applyTokenPriceFilter também faz REST.
Mais uma chamada clobService.getOrderBook() no mesmo ciclo de análise. Em ciclos rápidos (5s DRY_RUN), isso soma 3 chamadas REST por ciclo: Signal3 + TokenPriceFilter + Signal1 eventual.
Fragilidade 4 — Sem mecanismo de saída antecipada no analisador.
O motor atual só entra. Não há nenhum sinal ou critério no executeCycle() para saída antecipada de posição aberta (take-profit, stop-loss, time-stop). O ExitManagerService existe (5.6 no checklist está marcado ✅) mas não está sendo chamado pela strategy.
Fragilidade 5 — Signal1 aceita lag:viable=null como SKIP.
A versão mais recente do analyzer (arquivo atual) bloqueia quando lag:viable=null com lagViableStr === 'true'. Se o LatencyMonitor ainda está em warm-up (primeira amostra), o lag estará como null ou "false" por 2-4 ciclos antes de estabilizar. O bot fica cego por 4-8 segundos após start.
Fragilidade 6 — marketContextCache usa TTL de 30s mas o referencePrice só é resolvido uma vez.
Se fetchMarketContextFromGamma() não retorna reference_price na primeira chamada (campo ausente na resposta), o contexto fica em cache sem referencePrice por 30s. Cada ciclo nesse período chama resolveReferencePrice() que faz mais um fetch à Gamma API.
Riscos de regressão se mexer errado
Os maiores riscos são: (1) mexer no fluxo RiskService.validate() — nunca bypassar; (2) alterar como suggestedPrice é resolvido no resolveSuggestedPrice() do ExecutorService — já está correto, não tocar; (3) alterar a lógica de lag:viable sem entender o hold window — em DRY_RUN o hold é 8s, o que é essencial para não SKIP em mercados calmos.

BLOCO B — FÓRMULA PROPOSTA
Arquitetura de decisão em 3 camadas
CAMADA 1: GATES HARD (binário — se um falha, SKIP imediato)
CAMADA 2: SCORE DIRECIONAL (ponderado 0..1 com direção ±)
CAMADA 3: GATE DE EXECUÇÃO (microestrutura e custo)

CAMADA 1 — Gates Hard (ordem de verificação)
G1: lag:viable = true              → senão SKIP (latência insuficiente)
G2: secondsRemaining >= MIN_ENTRY  → senão SKIP (muito perto da expiração)
G3: spread <= MAX_SPREAD           → senão SKIP (custo de entrada alto)
G4: liquidityTop5 >= MIN_LIQUIDITY → senão SKIP (sem profundidade)
G5: btc:price:live presente        → senão SKIP (fonte primária ausente)

Thresholds:
GateSimulaçãoRealMIN_ENTRY (s)560MAX_SPREAD0.120.08MIN_LIQUIDITY ($)200500
CAMADA 2 — Score Direcional
S1 — Lag Arbitrage (peso 0.40)
delta_pct = (btc_live - reference_price) / reference_price * 100
threshold = DRY_RUN ? 0.01 : 0.15
se |delta_pct| < threshold → strength=0, direction=SKIP
senão:
  direction = delta_pct > 0 ? UP : DOWN
  strength = clamp01(|delta_pct| / 0.5)
  strength *= lag_multiplier  (0.8..1.0 baseado em lag:stats)
  strength += oracle_bonus    (+0.2 se oracle:update_probability > 0.5)

  S2 — Momentum Técnico (peso 0.30) — REFORMULADO
  // Ler do Redis em vez de fetch REST
  rsi7  = redisService.get('btc:rsi:7')
  ema3  = redisService.get('btc:ema:3')
  ema8  = redisService.get('btc:ema:8')
  bid   = redisService.get('btc:bid:live')
  ask   = redisService.get('btc:ask:live')

  score = 0
  se rsi7 >= 65 → score += 0.3 (momentum de alta)
  se rsi7 <= 35 → score -= 0.3 (momentum de baixa)
  se ema3 > ema8 → score += 0.3 (tendência de alta)
  se ema3 < ema8 → score -= 0.3 (tendência de baixa)
  // pressão bid/ask do Binance como confirmação
  bid_ask_pressure = (bid - ask) / (bid + ask) * 100
  se bid_ask_pressure > 0.05 → score += 0.15
  se bid_ask_pressure < -0.05 → score -= 0.15

  direction = |score| < 0.20 ? SKIP : score > 0 ? UP : DOWN
  strength = clamp01(|score|)

  S3 — Orderbook Imbalance Polymarket (peso 0.20) — REFORMULADO
  // Ler do WS cache em vez de fetch REST
  snapshot = polymarketWsService.getOrderBookSnapshot(yesTokenId)
    OU polymarketWsService.getBestBidAskSnapshot(yesTokenId)

  // Imbalance via best_bid_ask (mais rápido e sempre disponível)
  bid = snapshot.bestBid
  ask = snapshot.bestAsk
  midpoint = (bid + ask) / 2

  // Imbalance via book depth se disponível
  bidDepth5 = sum(book.bids[:5].size)
  askDepth5 = sum(book.asks[:5].size)
  total = bidDepth5 + askDepth5
  bidRatio = bidDepth5 / total

  se bidRatio >= 0.60 → direction=UP, strength=(bidRatio-0.5)/0.5
  se bidRatio <= 0.40 → direction=DOWN, strength=(0.5-bidRatio)/0.5
  senão → SKIP
  S4 — Tempo Restante (multiplicador — não direcional)
  se remainingSeconds < MIN_ENTRY   → shouldSkip=true
  se remainingSeconds < 180         → confidenceMultiplier = 0.80
  se remainingSeconds < 270         → confidenceMultiplier = 1.00
  senão (início do contrato)        → confidenceMultiplier = 1.10
  Composição final:
  signedScore = S1.dir*0.40*S1.str + S2.dir*0.30*S2.str + S3.dir*0.20*S3.str
    onde dir = +1 para UP, -1 para DOWN, 0 para SKIP

  activeWeight = soma dos pesos dos sinais não-SKIP
  normalizedScore = signedScore / activeWeight  (se activeWeight = 0 → SKIP)

  direction = |normalizedScore| < 0.05 ? SKIP : normalizedScore>0 ? UP : DOWN
  baseConfidence = |normalizedScore| * tokenPriceMultiplier * S4.confidenceMultiplier
  confidence = clamp01(baseConfidence)

  Token Price Filter (multiplicador sobre baseConfidence):
  tokenMidpoint = (bestBid + bestAsk) / 2  // WS cache, não REST

  se direction=UP  e tokenMidpoint > 0.80 → × 1.15  (confirmação)
  se direction=DOWN e tokenMidpoint < 0.20 → × 1.15  (confirmação)
  se tokenMidpoint ∈ [0.40, 0.60]         → × 0.90  (incerteza)
  senão                                    → × 1.00
  Thresholds de entrada:
  ParâmetroSimulaçãoReal (semana 1)MIN_CONFIDENCE0.400.65MIN_ENTRY_USDC1 USDC1 USDCS1 delta threshold0.01%0.15%MAX_OPEN_POSITIONS31
  CAMADA 3 — Gate de Execução (microestrutura)
  Executar antes de publicar o sinal:
  breakeven_pct = feeRateBps / 10000 * 100  // taxa dinâmica CLOB

  // Para BUY_YES: ganho esperado = (1 - midpoint) / midpoint * 100
  // Para BUY_NO:  ganho esperado = midpoint / (1 - midpoint) * 100
  potentialGainPct = direction=UP ? (1-mid)/mid*100 : mid/(1-mid)*100

  se potentialGainPct <= breakeven_pct * 1.5 → SKIP (margem insuficiente)
  Este gate evita entrar em posições onde o breakeven exige um movimento maior do que a oportunidade atual suporta.

  Política de Saída
  SAÍDA POR TAKE-PROFIT:
    tokenPrice >= entryPrice * (1 + TP_PCT)
    TP_PCT = DRY_RUN ? 0.06 : 0.08  (6%/8% sobre o preço de entrada)

  SAÍDA POR STOP-LOSS:
    tokenPrice <= entryPrice * (1 - SL_PCT)
    SL_PCT = DRY_RUN ? 0.04 : 0.05

  SAÍDA POR TIME-STOP:
    secondsRemaining < 30  (independente de PnL)
    → FAK ou cancelar posição

  SAÍDA POR REVERSÃO DE SINAL:
    se direction original era UP e novo S1 retorna DOWN forte (strength > 0.6)
    → emitir sinal de saída antecipada


    BLOCO C — PLANO DE IMPLEMENTAÇÃO POR ARQUIVO
    Arquivo 1: btc5min.analyzer.ts — 3 mudanças cirúrgicas
    Objetivo: Eliminar 2 chamadas REST desnecessárias por ciclo e melhorar Signal2.
    Mudança 1.1 — calculateSignal2(): ler Redis em vez de fetch
    typescript// ANTES: faz fetch REST à Binance
    private async calculateSignal2(): Promise<SignalResult> {
      const candles = await this.fetchBinanceKlines(10);
      // ... calcula rsi/ema internamente
    }

    // DEPOIS: ler chaves já calculadas pelo BinanceWsService
    private async calculateSignal2(): Promise<SignalResult> {
      const [rsi7Raw, ema3Raw, ema8Raw, bidRaw, askRaw] = await Promise.all([
        this.redisService.get('btc:rsi:7'),
        this.redisService.get('btc:ema:3'),
        this.redisService.get('btc:ema:8'),
        this.redisService.get('btc:bid:live'),
        this.redisService.get('btc:ask:live'),
      ]);

      const rsi7 = this.parseRedisJsonNumber(rsi7Raw);
      const ema3 = this.parseRedisJsonNumber(ema3Raw);
      const ema8 = this.parseRedisJsonNumber(ema8Raw);

      if (!Number.isFinite(rsi7) || !Number.isFinite(ema3) || !Number.isFinite(ema8)) {
        return this.emptySignal('Indicadores RSI/EMA indisponiveis no Redis.');
      }

      let score = 0;
      if (rsi7 >= 65) score += 0.3;
      else if (rsi7 <= 35) score -= 0.3;

      if (ema3 > ema8) score += 0.3;
      else if (ema3 < ema8) score -= 0.3;

      // Pressão bid/ask Binance como confirmação direcional
      const bid = this.parseRedisJsonNumber(bidRaw);
      const ask = this.parseRedisJsonNumber(askRaw);
      if (Number.isFinite(bid) && Number.isFinite(ask) && bid + ask > 0) {
        const pressure = (bid - ask) / (bid + ask) * 100;
        if (pressure > 0.05) score += 0.15;
        else if (pressure < -0.05) score -= 0.15;
      }

      const direction: SignalDirection = Math.abs(score) < 0.20 ? 'SKIP' : score > 0 ? 'UP' : 'DOWN';
      return {
        direction,
        strength: direction === 'SKIP' ? 0 : this.clamp01(Math.abs(score)),
        reason: 'Momentum via Redis: RSI(7)+EMA(3/8)+BidAsk Binance.',
        metadata: { rsi7, ema3, ema8 },
      };
    }
    Mudança 1.2 — calculateSignal3(): usar WS cache
    typescriptprivate async calculateSignal3(yesTokenId: string): Promise<SignalResult> {
      if (!yesTokenId.trim()) return this.emptySignal('Token YES ausente.');

      // Tentar book snapshot do WS (zero latência, zero REST)
      const bookSnapshot = this.polymarketWsService.getOrderBookSnapshot(yesTokenId);
      const bbaSnapshot  = this.polymarketWsService.getBestBidAskSnapshot(yesTokenId);

      let bidDepth = 0;
      let askDepth = 0;
      let hasDepth = false;

      if (bookSnapshot) {
        bidDepth = this.sumTopLevels(bookSnapshot.bids, 5);
        askDepth = this.sumTopLevels(bookSnapshot.asks, 5);
        hasDepth = bidDepth + askDepth > 0;
      }

      if (!hasDepth && bbaSnapshot) {
        // Fallback: usar best_bid_ask como proxy de imbalance
        const bid = parseFloat(bbaSnapshot.bestBid);
        const ask = parseFloat(bbaSnapshot.bestAsk);
        if (Number.isFinite(bid) && Number.isFinite(ask)) {
          const spread = ask - bid;
          const midpoint = (bid + ask) / 2;
          if (midpoint > 0.55) return { direction: 'UP', strength: 0.4, reason: 'BBA: midpoint acima de 0.55.', metadata: { bid, ask } };
          if (midpoint < 0.45) return { direction: 'DOWN', strength: 0.4, reason: 'BBA: midpoint abaixo de 0.45.', metadata: { bid, ask } };
        }
        return this.emptySignal('BBA neutro.');
      }

      if (!hasDepth) return this.emptySignal('Sem snapshot WS para imbalance.');

      const total = bidDepth + askDepth;
      const bidRatio = bidDepth / total;

      if (bidRatio >= 0.60) return { direction: 'UP', strength: this.clamp01((bidRatio-0.5)/0.5), reason: 'Imbalance comprador WS.', metadata: { bidDepth, askDepth, bidRatio } };
      if (bidRatio <= 0.40) return { direction: 'DOWN', strength: this.clamp01((0.5-bidRatio)/0.5), reason: 'Imbalance vendedor WS.', metadata: { bidDepth, askDepth, bidRatio } };
      return { direction: 'SKIP', strength: 0, reason: 'Imbalance neutro WS.', metadata: { bidDepth, askDepth, bidRatio } };
    }
    Mudança 1.3 — applyTokenPriceFilter(): usar WS cache
    typescriptprivate async applyTokenPriceFilter(direction: SignalDirection, yesTokenId: string) {
      // Usar WS cache em vez de REST
      const bba = this.polymarketWsService.getBestBidAskSnapshot(yesTokenId);
      if (!bba) return { multiplier: 1.0, shouldSkip: false };

      const bid = parseFloat(bba.bestBid);
      const ask = parseFloat(bba.bestAsk);
      if (!Number.isFinite(bid) || !Number.isFinite(ask)) return { multiplier: 1.0, shouldSkip: false };

      const tokenMidpoint = (bid + ask) / 2;

      if (tokenMidpoint > 0.80 && direction === 'UP')   return { multiplier: 1.15, shouldSkip: false, reason: `Mid ${tokenMidpoint.toFixed(2)} + UP`, tokenPrice: tokenMidpoint };
      if (tokenMidpoint < 0.20 && direction === 'DOWN')  return { multiplier: 1.15, shouldSkip: false, reason: `Mid ${tokenMidpoint.toFixed(2)} + DOWN`, tokenPrice: tokenMidpoint };
      if (tokenMidpoint >= 0.40 && tokenMidpoint <= 0.60) return { multiplier: 0.90, shouldSkip: false, reason: `Mid ${tokenMidpoint.toFixed(2)} zona neutra`, tokenPrice: tokenMidpoint };

      return { multiplier: 1.0, shouldSkip: false, tokenPrice: tokenMidpoint };
    }
    Mudança 1.4 — Injetar PolymarketWsService no construtor do Analyzer:
    typescriptconstructor(
      private readonly configService: ConfigService,
      private readonly redisService: RedisService,
      private readonly clobService: ClobService,
      private readonly polymarketWsService: PolymarketWsService, // NOVO
    ) { ... }

    O módulo de estratégias já importa PolymarketModule — verificar que PolymarketWsService está exportado lá (provavelmente já está).

    Arquivo 2: btc5min.strategy.ts — Gate de execução + saída + instrumentação
    Objetivo: Adicionar gate de microestrutura antes de publicar sinal, chamar ExitManager, e adicionar logs correlacionáveis.
    Mudança 2.1 — Gate de execução antes de publishSignal():
    typescript// Adicionar método privado
    private async passesExecutionGate(
      market: ActiveBtc5minMarket,
      analysis: AnalyzeResult,
    ): Promise<{ passes: boolean; reason?: string }> {
      // Gate: spread
      const bba = this.polymarketWsService.getBestBidAskSnapshot(
        analysis.direction === 'UP' ? market.yesTokenId : market.noTokenId
      );
      if (bba) {
        const bid = parseFloat(bba.bestBid);
        const ask = parseFloat(bba.bestAsk);
        const spread = ask - bid;
        const maxSpread = this.configService.get<number>('btc5min.maxSpread') ?? 0.08;
        if (Number.isFinite(spread) && spread > maxSpread) {
          return { passes: false, reason: `spread=${spread.toFixed(3)} > maxSpread=${maxSpread}` };
        }

        // Gate: margem de breakeven
        const mid = (bid + ask) / 2;
        const feeRateBps = await this.safeGetFeeRate(
          analysis.direction === 'UP' ? market.yesTokenId : market.noTokenId
        );
        const breakeven = (feeRateBps / 10000) * 100;
        const potentialGain = analysis.direction === 'UP'
          ? (1 - mid) / mid * 100
          : mid / (1 - mid) * 100;
        if (potentialGain <= breakeven * 1.5) {
          return { passes: false, reason: `potentialGain=${potentialGain.toFixed(2)}% <= breakeven*1.5=${(breakeven*1.5).toFixed(2)}%` };
        }
      }

      return { passes: true };
    }
    Mudança 2.2 — Chamar o gate no executeCycle():
    typescript// ANTES:
    const signal = await this.buildSignal(accountId, market, analysis);
    if (!signal) continue;
    await this.publishSignal(signal);

    // DEPOIS:
    const gate = await this.passesExecutionGate(market, analysis);
    if (!gate.passes) {
      this.logger.debug(`[CEREBRO:gate_block] marketId=${market.marketId} reason=${gate.reason}`);
      continue;
    }
    const signal = await this.buildSignal(accountId, market, analysis);
    if (!signal) continue;
    await this.publishSignal(signal);
    Mudança 2.3 — Adicionar safeGetFeeRate():
    typescriptprivate async safeGetFeeRate(tokenId: string): Promise<number> {
      try {
        return await this.clobService.getFeeRate(tokenId);
      } catch {
        return 156; // fallback: 1.56% máx
      }
    }
    Mudança 2.4 — Injetar PolymarketWsService na strategy (para o gate):
    typescriptconstructor(
      // ... existentes
      private readonly polymarketWsService: PolymarketWsService, // NOVO
    ) { ... }

    Arquivo 3: configuration.ts — Novos parâmetros do Cerebro
    Adicionar dentro do bloco btc5min:
    typescriptbtc5min: {
      // existentes...
      maxSpread: Number(process.env.BTC5MIN_MAX_SPREAD ?? 0.08),
      maxSpreadDryRun: Number(process.env.BTC5MIN_MAX_SPREAD_DRYRUN ?? 0.12),
      minLiquidityUsdc: Number(process.env.BTC5MIN_MIN_LIQUIDITY_USDC ?? 500),
      minLiquidityUsdcDryRun: Number(process.env.BTC5MIN_MIN_LIQUIDITY_USDC_DRYRUN ?? 200),
      takeProfitPct: Number(process.env.BTC5MIN_TAKE_PROFIT_PCT ?? 0.08),
      stopLossPct: Number(process.env.BTC5MIN_STOP_LOSS_PCT ?? 0.05),
      timeStopSeconds: Number(process.env.BTC5MIN_TIME_STOP_SECONDS ?? 30),
    },

    Arquivo 4: validation.schema.ts — Validar novos parâmetros
    typescriptBTC5MIN_MAX_SPREAD: Joi.number().positive().max(0.3).default(0.08),
    BTC5MIN_MAX_SPREAD_DRYRUN: Joi.number().positive().max(0.5).default(0.12),
    BTC5MIN_MIN_LIQUIDITY_USDC: Joi.number().positive().default(500),
    BTC5MIN_MIN_LIQUIDITY_USDC_DRYRUN: Joi.number().positive().default(200),
    BTC5MIN_TAKE_PROFIT_PCT: Joi.number().positive().max(0.5).default(0.08),
    BTC5MIN_STOP_LOSS_PCT: Joi.number().positive().max(0.5).default(0.05),
    BTC5MIN_TIME_STOP_SECONDS: Joi.number().integer().positive().default(30),


Arquivo 5: .env — Novos parâmetros
env# --- CEREBRO BTC5MIN ---
BTC5MIN_MAX_SPREAD=0.08
BTC5MIN_MAX_SPREAD_DRYRUN=0.12
BTC5MIN_MIN_LIQUIDITY_USDC=500
BTC5MIN_MIN_LIQUIDITY_USDC_DRYRUN=200
BTC5MIN_TAKE_PROFIT_PCT=0.08
BTC5MIN_STOP_LOSS_PCT=0.05
BTC5MIN_TIME_STOP_SECONDS=30

Nenhum arquivo novo necessário
O ExitManagerService já existe (5.6 ✅). A integração de saída antecipada deve ser feita chamando-o dentro da strategy.executeCycle() quando há posição aberta — mas isso é escopo posterior ao cerebro de entrada. O foco desta fase é o fluxo de entrada robusto.

BLOCO D — TELEMETRIA E AUDITORIA MÍNIMA
Campos obrigatórios por decisão/trade (no BotLog)
typescript// Nível INFO — toda análise (independente de SKIP)
{
  cycleId: string,        // UUID curto (8 chars) — correlação
  marketId: string,
  direction: 'UP'|'DOWN'|'SKIP',
  confidence: number,     // 0..1
  s1_direction: string,   s1_strength: number,  s1_reason: string,
  s2_direction: string,   s2_strength: number,
  s3_direction: string,   s3_strength: number,
  s4_skip: boolean,       s4_remainingSeconds: number,
  tokenPriceMultiplier: number,
  gateBlock?: string,     // se bloqueado pelo gate de microestrutura
  skipReason?: string,    // reason do signal que bloqueou
}

// Nível TRADE — toda ordem simulada/real
{
  cycleId: string,
  signalId: string,
  priceSource: 'polymarket:midpoint',  // NUNCA 'binance' ou 'hardcode'
  midpointAtDecision: number,
  feeRateBps: number,
  suggestedSize: number,
  direction: string,
  tokenId: string,        // últimos 8 chars — nunca o token completo
  marketId: string,
  paperBalance?: number,  // DRY_RUN only
}


Logs a manter e a remover
Manter:

[CEREBRO:cycle] — prova de vida do ciclo
[CEREBRO:redis] — estado lag:viable a cada mudança de viabilidade
[CEREBRO:analysis_done] — resultado de cada análise
[CEREBRO:gate_block] — quando gate de microestrutura bloqueia
[DRY_RUN] — cada paper trade simulado
[BOT_OFF] — sinal ignorado por bot desligado
[ROLLOVER] — troca de mercado

Remover/sanitizar:

CRÍTICO: qualquer log que contenha POLY_API_KEY, POLY_SIGNATURE, POLY_PASSPHRASE, privateKey, encryptedKey. O log do CLOB client ([CLOB Client] request error) pode expor esses headers — adicionar sanitização no logger do NestJS ou configurar o ClobClient para não logar headers sensíveis.
Logs de WS:bba e WS:book no nível DEBUG estão corretos — não produzem em produção com LOG_LEVEL=log.

Como provar que preço veio da Polymarket
Todo BotLog nível TRADE deve conter o campo priceSource: 'polymarket:midpoint'. A auditoria é feita com:
sqlSELECT metadata->>'priceSource', COUNT(*), AVG((metadata->>'midpointAtDecision')::float)
FROM "BotLog"
WHERE level = 'TRADE'
GROUP BY metadata->>'priceSource';
```

Se aparecer qualquer resultado que não seja `polymarket:midpoint`, há regressão.

---

## BLOCO E — PLANO DE VALIDAÇÃO GO/NO-GO

### Testes rápidos (dev, < 30 minutos)
```
T1 — Redis population:
  Subir backend + verificar no redis-cli:
    GET btc:price:live  → deve ter valor numérico
    GET btc:rsi:7       → deve ter valor numérico
    GET lag:viable      → deve ter "true" em até 10s
    GET lag:diagnostic  → deve ter JSON com isViable=true
  Critério: todas as 4 chaves presentes em 30s após start

T2 — Primeiro ciclo de análise:
  Ligar bot em BOT_ON_SIMULACAO
  Aguardar 20s
  Verificar no log: [CEREBRO:analysis_done] com direction e confidence
  Critério: análise aparece em menos de 20s

T3 — Signal2 sem REST:
  Derrubar acesso à api.binance.com (firewall ou mock)
  Verificar que ciclos continuam normais (rsi/ema vêm do Redis)
  Critério: zero erros de fetch, Signal2 ainda retorna valor

T4 — Gate de spread:
  Definir BTC5MIN_MAX_SPREAD_DRYRUN=0.001
  Verificar que [CEREBRO:gate_block] aparece com reason=spread
  Critério: nenhum sinal publicado enquanto gate está ativo

T5 — Prova de fonte:
  Verificar BotLog TRADE: metadata.priceSource = 'polymarket:midpoint'
  Verificar BotLog TRADE: metadata.midpointAtDecision não é 0.5
```

### Testes de simulação contínua

**2h de simulação:**
```
☐ ≥ 24 ciclos de análise (1 a cada 5min de mercado novo)
☐ Pelo menos 5 análises com direction ≠ SKIP
☐ Pelo menos 1 paper trade publicado
☐ Zero crashes de backend
☐ Zero logs com secrets/headers CLOB
```

**24h de simulação:**
```
☐ ≥ 288 ciclos de análise sem restart
☐ ≥ 40 paper trades simulados
☐ Rate de paper trades por hora ≥ 1 (bot não está parado)
☐ lag:viable permaneceu true ≥ 70% do tempo
☐ Zero DUPLICATE_POSITION rejections
☐ PnL simulado calculado (pode ser negativo — importante é estar calculado)
```

**48h de simulação:**
```
☐ ≥ 80 paper trades auditáveis com todos os campos obrigatórios
☐ Taxa de acerto ≥ 52% (acima do random 50%)
☐ PnL líquido simulado ≥ -$5 (preservação de capital dentro do esperado)
☐ Drawdown máximo < 30% do paper balance
☐ Zero mercados sem rollover (verificar logs de [ROLLOVER] a cada 5min)
```

### Critérios para liberar 5.2.15 (ordem real com $1 USDC)
```
✅ 48h de simulação contínua concluída (critérios acima)
✅ BotLog TRADE: 100% dos registros com priceSource='polymarket:midpoint'
✅ Conta operacional com credenciais válidas (zero 401 no log)
✅ USDC confirmado: saldo lido via SDK ≥ $5 (5x o stake mínimo)
✅ MAX_POSITION_USDC=1 configurado no .env
✅ MAX_DAILY_LOSS_USDC=5 configurado no .env
✅ RiskService.validate() nunca bypassado (grep no código confirma)
✅ DRY_RUN=false verificado no .env de produção
✅ Teste manual pré-live: 1 ordem de $1 executada manualmente via API
   (não pelo bot — apenas para confirmar que credenciais funcionam)
✅ Operador presente durante primeiras 2 horas de operação real
```

### Critérios de rollback imediato
```
ROLLBACK automático se qualquer um destes ocorrer:
- Daily loss > $3 em qualquer janela de 24h
- Mais de 3 erros 401 em sequência (credencial comprometida)
- Log com headers CLOB visíveis (security breach)
- 3 ou mais paper trades com priceSource != 'polymarket:midpoint'
- Redis desconectado por mais de 30s durante operação
- Backend restart não solicitado durante operação real
```

---

## RESUMO EXECUTIVO PARA O COPILOT
```
MUDANÇAS PRIORITÁRIAS (em ordem de execução):

1. btc5min.analyzer.ts
   - calculateSignal2(): substituir fetch REST por Redis (btc:rsi:7, btc:ema:3, btc:ema:8)
   - calculateSignal3(): substituir clobService.getOrderBook() por polymarketWsService.getOrderBookSnapshot()
   - applyTokenPriceFilter(): substituir clobService.getOrderBook() por polymarketWsService.getBestBidAskSnapshot()
   - Injetar PolymarketWsService no construtor

2. btc5min.strategy.ts
   - Adicionar método passesExecutionGate() com check de spread e breakeven
   - Injetar PolymarketWsService no construtor
   - Chamar o gate antes de publishSignal()
   - Adicionar safeGetFeeRate() como helper

3. configuration.ts + validation.schema.ts + .env
   - Adicionar: BTC5MIN_MAX_SPREAD, BTC5MIN_MIN_LIQUIDITY_USDC, BTC5MIN_TAKE_PROFIT_PCT, BTC5MIN_STOP_LOSS_PCT

NÃO ALTERAR:
- RiskService.validate() — intocável
- ExecutorService.resolveSuggestedPrice() — já correto
- executor.dryRunMode — já correto
- LatencyMonitorService — já funcional

VERIFICAR ANTES DE QUALQUER MUDANÇA:
  Mostrar o módulo de estratégias (strategies.module.ts) para confirmar
  que PolymarketWsService já está disponível via importação do PolymarketModule.
  Não alterar nada antes dessa confirmação.



