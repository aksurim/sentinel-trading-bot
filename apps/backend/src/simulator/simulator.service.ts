import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';
import {
  SimulatorExitReason,
  SimulatorMatchedPosition,
  SimulatorPosition,
  SimulatorState,
  SimulatorSummary,
  SimulatorTrade,
} from './simulator.types';

// ─────────────────────────────────────────────────────────────────────────────
// CONFIGURAÇÕES OPERACIONAIS — altere aqui sem tocar na lógica
// ─────────────────────────────────────────────────────────────────────────────

/** Saldo inicial em USDC */
const INITIAL_BALANCE_USDC = 50;

/** Aposta máxima por operação em USDC */
const MAX_STAKE_USDC = 3;

/** Simulação V1: fee/slippage opcionais e desligados por padrão */
const SIMULATION_ENABLE_FEES = false;
const SIMULATION_FEE_RATE_PCT = 0.0156;
const SIMULATION_ENABLE_SLIPPAGE = false;
const SIMULATION_SLIPPAGE_PCT = 0.001;

/**
 * Gap mínimo da Binance (em dólares BTC) para disparar entrada.
 *
 * LÓGICA CORRETA — ESTRATÉGIA DO OPERADOR:
 *
 * A cada tick, o sistema salva o deltaBinance atual como "referência" (delta_bnc_1).
 * No tick seguinte, calcula:
 *   gap = deltaBinance_atual - delta_bnc_1
 *
 * Se |gap| < BINANCE_TRIGGER_DELTA_USD:
 *   → Descarta delta_bnc_1 antigo e salva o atual como nova referência.
 *   → Continua aguardando.
 *
 * Se |gap| >= BINANCE_TRIGGER_DELTA_USD:
 *   → COMPRA IMEDIATA na direção do gap (UP se gap > 0, DOWN se gap < 0).
 *   → Salva deltaPolymarket atual como referência de saída (delta_poly_1).
 *   → Salva |gap| como "gapAlvo" para calcular % de acompanhamento da Poly.
 *   → A partir daqui, só analisa Polymarket. Binance não é mais consultada.
 *   → Só volta a analisar Binance após vender.
 *
 * CORREÇÃO DO BUG "gatilho já estava ativo":
 * O sistema antigo comparava tick atual com tick anterior usando |deltaBinance|
 * absoluto. Quando o delta ficava alto (ex: $40) por vários minutos, o bot
 * bloqueava todas as compras porque "já estava na zona". A nova lógica usa
 * sempre a DIFERENÇA entre dois ticks consecutivos (gap), capturando cada
 * novo impulso independente do patamar atual do delta.
 */
const BINANCE_TRIGGER_DELTA_USD = 6;

/**
 * Percentual mínimo que a Polymarket deve acompanhar o gap da Binance
 * para acionar saída com lucro (saída segura).
 *
 * Calculado como: alignedPolyMove / gapAlvo >= SAIDA_SAFETY_PCT
 *
 * Exemplo: gapAlvo = $8, SAIDA_SAFETY_PCT = 0.70
 * Saída quando Polymarket moveu >= 70% de $8 = $5.60 na direção correta.
 */
const SAIDA_SAFETY_PCT = 0.50;

/**
 * Saída bônus: Polymarket acompanhou 100% ou mais do gap da Binance.
 */
const SAIDA_BONUS_PCT = 1.0;

/**
 * Janela operacional: só ENTRA quando secondsRemaining está entre esses valores.
 * De 4m30s (270s) até 1m (60s) restantes.
 *
 * IMPORTANTE: posições abertas continuam ativas após JANELA_FIM_SEGUNDOS
 * até suas próprias condições de saída. O limite é apenas para NOVA ENTRADA.
 */
const JANELA_INICIO_SEGUNDOS = 270; // 4:30 restantes
const JANELA_FIM_SEGUNDOS = 60;     // 1:00 restante — barreira de nova entrada apenas

/**
 * Timeout máximo de posição aberta em ms.
 * Se nenhuma condição de saída for atingida, fecha forçado neste tempo.
 */
const MAX_POSITION_HOLD_MS = 30_000;

/**
 * Tempo mínimo de manutenção após abertura antes de avaliar saída por lucro.
 * Evita fechar no mesmo tick por micro-oscilação logo após a compra.
 */
const SAIDA_MIN_HOLD_MS = 2_000;

/**
 * Stop-loss: fecha posição se Polymarket moveu CONTRA a direção apostada
 * por mais de este valor desde a entrada (medido em movimento alinhado).
 */
const STOP_LOSS_POLY_DELTA = 0.05;

/**
 * Stop-loss com confirmação: evita venda por oscilação curta contrária.
 * Só fecha quando houver persistência por N ticks e reversão mínima na Binance.
 */
const STOP_LOSS_CONFIRM_TICKS = 2;
const STOP_LOSS_BINANCE_REVERSAL_DELTA_USD = 1.5;

/**
 * Liquidação precoce de mercado: MID extremo (0.98/0.02) trava operações
 * até o próximo marketId.
 *
 * Exige confirmação por ticks consecutivos para reduzir falso positivo
 * em micro-spikes de book.
 */
const SETTLEMENT_HIGH_MID = 0.98;
const SETTLEMENT_LOW_MID = 0.02;
const SETTLEMENT_CONFIRM_TICKS = 3;

/**
 * Cooldown em ms após fechar posição antes de abrir outra.
 * Evita compra dupla imediatamente após uma venda.
 */
const POST_CLOSE_COOLDOWN_MS = 3_000;

// ─────────────────────────────────────────────────────────────────────────────
// CONSTANTES DE ARMAZENAMENTO
// ─────────────────────────────────────────────────────────────────────────────

const STATE_KEY_PREFIX = 'simulator:state:';
const TRADES_KEY_PREFIX = 'simulator:trades:';
const ACTIVE_ACCOUNTS_KEY = 'simulator:active_accounts';
const MAX_TRADES_STORED = 500;

// ─────────────────────────────────────────────────────────────────────────────
// INTERFACES INTERNAS
// ─────────────────────────────────────────────────────────────────────────────

interface OrderbookLiveEntry {
  tokenId: string;
  outcomeSide: 'UP' | 'DOWN';
  bestBid: number;
  bestAsk: number;
  bidDepthTop5: number;
  askDepthTop5: number;
  midpoint: number;
}

interface OrderbookLivePayload {
  marketId: string;
  entries: OrderbookLiveEntry[];
}

interface WindowLivePayload {
  marketId: string;
  slug: string;
  marketStartTs: number;
  marketEndTs: number;
  /** Preço atual do token YES/NO na Polymarket (midpoint do orderbook) */
  currentPricePolymarket: number | null;
  /** Preço de referência capturado no início da janela (Polymarket) */
  priceToBeatPolymarket: number | null;
  /** Delta acumulado desde o início da janela: currentPricePolymarket - priceToBeatPolymarket */
  deltaPolymarket: number | null;
  /** Preço atual do BTC na Binance */
  currentPriceBinance: number | null;
  /** Preço de referência capturado no início da janela (Binance) */
  priceToBeatBinance: number | null;
  /** Delta acumulado desde o início da janela: currentPriceBinance - priceToBeatBinance */
  deltaBinance: number | null;
  /** true quando beat de ambas as fontes já foi capturado */
  isWindowReady: boolean;
  blockedReason: 'AGUARDANDO_NOVA_JANELA' | 'AGUARDANDO_CAPTURA_BEAT' | null;
}

interface ActivationGateResult {
  allowed: boolean;
  reason: string | null;
}

/**
 * Estado interno do simulador POR CONTA — em memória, não persiste no Redis.
 *
 * Equivalências com a nomenclatura da estratégia do operador:
 *   refDeltaBinance     = delta_bnc_1  (referência Binance do tick anterior)
 *   refDeltaPolyAtEntry = delta_poly_1 (referência Polymarket no momento da compra)
 *   gapAlvo             = |gap| que disparou a compra (alvo de acompanhamento)
 *   gapDirecao          = direção do gap ('UP' ou 'DOWN')
 */
interface AccountRuntimeState {
  /**
   * deltaBinance salvo do tick anterior — serve como "delta_bnc_1".
   * O gap = deltaBinance_atual - refDeltaBinance.
   * Zerado ao: trocar de mercado, sair da janela sem posição, fechar posição.
   */
  refDeltaBinance: number | null;

  /**
   * deltaPolymarket no momento em que a posição foi aberta — "delta_poly_1".
   * Base para calcular o quanto a Polymarket se moveu desde a entrada.
   * Zerado ao fechar posição.
   */
  refDeltaPolyAtEntry: number | null;

  /**
   * Valor absoluto do gap Binance que disparou a compra.
   * Usado como denominador no cálculo de % de acompanhamento da Polymarket.
   * Zerado ao fechar posição.
   */
  gapAlvo: number | null;

  /**
   * Direção do gap que disparou a compra.
   * Usado para alinhar o movimento da Polymarket na avaliação de saída.
   * Zerado ao fechar posição.
   */
  gapDirecao: 'UP' | 'DOWN' | null;

  /** Delta Binance no momento da compra (base para confirmar reversão real). */
  refDeltaBinanceAtEntry: number | null;

  /** Contador de ticks consecutivos em condição de stop-loss. */
  stopLossConfirmTicks: number;

  /** Trava de mercado liquidado para não reentrar até o próximo marketId. */
  settlementLockedMarketId: string | null;

  /** Confirmação de liquidação precoce por persistência de ticks extremos. */
  settlementConfirmTicks: number;
  settlementConfirmSide: 'UP' | 'DOWN' | null;

  /** MarketId do último tick processado dentro da janela — detecta troca de mercado */
  lastMarketId: string | null;

  /** Timestamp do último fechamento de posição — controle de cooldown */
  lastCloseAtMs: number | null;

  /** Saldo inicial da sessão atual (desde que o bot foi ligado). */
  sessionStartBalanceUsdc: number | null;

  /** Maior saldo acumulado desde o início da sessão atual (high-water mark). */
  peakBalanceUsdc: number | null;

  /** Evita logs repetidos após travar por drawdown. */
  drawdownLocked: boolean;
}

interface PnlComputationInput {
  stakeUsdc: number;
  entryPrice: number;
  exitPrice: number;
}

interface PnlComputationResult {
  shares: number;
  exitValueUsdc: number;
  grossPnlUsdc: number;
  feesUsdc: number;
  netPnlUsdc: number;
}

interface EarlySettlementState {
  winningSide: 'UP' | 'DOWN';
  upMid: number;
  downMid: number;
}

interface SimulatorExecutionConfig {
  initialBalanceUsdc: number;
  maxStakeUsdc: number;
  binanceTriggerDeltaUsd: number;
  saidaSafetyPct: number;
  saidaBonusPct: number;
  janelaInicioSegundos: number;
  janelaFimSegundos: number;
  maxPositionHoldMs: number;
  saidaMinHoldMs: number;
  stopLossPolyDelta: number;
  stopLossConfirmTicks: number;
  stopLossBinanceReversalDeltaUsd: number;
  settlementHighMid: number;
  settlementLowMid: number;
  settlementConfirmTicks: number;
  postCloseCooldownMs: number;
  simulationEnableFees: boolean;
  simulationFeeRatePct: number;
  simulationEnableSlippage: boolean;
  simulationSlippagePct: number;
  maxDrawdownPct: number;
}

interface CachedSimulatorConfig {
  config: SimulatorExecutionConfig;
  cachedAt: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// SERVIÇO
// ─────────────────────────────────────────────────────────────────────────────

@Injectable()
export class SimulatorService {
  private readonly logger = new Logger(SimulatorService.name);

  private readonly runtimeByAccount = new Map<string, AccountRuntimeState>();
  private readonly configByAccount = new Map<string, CachedSimulatorConfig>();

  private static readonly CONFIG_CACHE_TTL_MS = 10_000;

  constructor(
    private readonly redisService: RedisService,
    private readonly configService: ConfigService,
    private readonly prismaService: PrismaService,
  ) {}

  // ───────────────────────────── API pública ────────────────────────────────

  async getSummary(accountId: string, limit = 50): Promise<SimulatorSummary> {
    const config = await this.getExecutionConfig(accountId);
    const state = await this.getOrCreateState(accountId);
    const allTrades = await this.getTrades(accountId, MAX_TRADES_STORED);
    const normalizedLimit = Math.max(1, Math.min(limit, MAX_TRADES_STORED));
    const trades = allTrades.slice(0, normalizedLimit);
    const orderedTrades = [...allTrades].sort((a, b) => a.createdAt - b.createdAt);

    let buyCountFromTrades = 0;
    let sellCountFromTrades = 0;

    for (const trade of allTrades) {
      if (trade.side === 'BUY') buyCountFromTrades += 1;
      if (trade.side === 'SELL') sellCountFromTrades += 1;
    }

    const hasStateCounters =
      state.totalTradesCount > 0 || state.buyTradesCount > 0 || state.sellTradesCount > 0;
    const buyCount = hasStateCounters ? state.buyTradesCount : buyCountFromTrades;
    const sellCount = hasStateCounters ? state.sellTradesCount : sellCountFromTrades;
    const totalTradesCount = hasStateCounters ? state.totalTradesCount : allTrades.length;

    const matchedPositions = this.matchClosedPositions(orderedTrades);
    const grossPnlUsdc = matchedPositions.reduce((sum, position) => sum + position.grossPnlUsdc, 0);
    const feesUsdc = matchedPositions.reduce((sum, position) => sum + position.feesUsdc, 0);
    const netPnlUsdc = matchedPositions.reduce((sum, position) => sum + position.netPnlUsdc, 0);
    const winningPositions = matchedPositions.filter((position) => position.netPnlUsdc > 0).length;
    const losingPositions = matchedPositions.filter((position) => position.netPnlUsdc <= 0).length;
    const totalClosedPositions = matchedPositions.length;
    const winRatePct = totalClosedPositions > 0
      ? Number(((winningPositions / totalClosedPositions) * 100).toFixed(2))
      : 0;

    return {
      accountId,
      enabled: state.enabled,
      initialBalanceUsdc: state.initialBalanceUsdc,
      maxStakeUsdc: config.maxStakeUsdc,
      balanceUsdc: state.balanceUsdc,
      openPosition: state.openPosition,
      totalTrades: totalTradesCount,
      displayedTrades: trades.length,
      buyCount,
      sellCount,
      totalClosedPositions,
      winningPositions,
      losingPositions,
      winRatePct,
      grossPnlUsdc: Number(grossPnlUsdc.toFixed(6)),
      feesUsdc: Number(feesUsdc.toFixed(6)),
      netPnlUsdc: Number(netPnlUsdc.toFixed(6)),
      realizedPnlUsdc: Number(netPnlUsdc.toFixed(6)),
      matchedPositions: [...matchedPositions].sort((a, b) => b.sellAt - a.sellAt),
      trades,
    };
  }

  async setEnabled(accountId: string, enabled: boolean): Promise<SimulatorState> {
    const state = await this.getOrCreateState(accountId);

    if (enabled) {
      const gate = await this.validateActivationGate();
      if (!gate.allowed) {
        this.logger.warn(`[Simulator] ativacao bloqueada para conta ${accountId}: ${gate.reason ?? 'gate nao atendido'}.`);
        return state;
      }
    }

    const nextState: SimulatorState = { ...state, enabled, updatedAt: Date.now() };
    await this.saveState(nextState);

    if (enabled) {
      await this.addActiveAccount(accountId);
      const runtime = this.buildCleanRuntime();
      runtime.sessionStartBalanceUsdc = state.balanceUsdc;
      runtime.peakBalanceUsdc = state.balanceUsdc;
      this.runtimeByAccount.set(accountId, runtime);
      this.logger.log(`[Simulator] ativado para conta ${accountId}.`);
    } else {
      await this.removeActiveAccount(accountId);
      this.runtimeByAccount.delete(accountId);
      this.logger.log(`[Simulator] pausado para conta ${accountId}.`);
    }

    return nextState;
  }

  async validateActivationGate(): Promise<ActivationGateResult> {
    const windowRaw = await this.redisService.get('btc5m:window:live');
    const window = this.parseWindowLive(windowRaw);

    if (!window) {
      return {
        allowed: false,
        reason: 'Janela BTC5m indisponivel. Aguarde sincronizacao do mercado.',
      };
    }

    if (!window.isWindowReady) {
      return {
        allowed: false,
        reason: 'Delta ainda nao calculado. Aguarde captura de beat da janela atual.',
      };
    }

    if (window.blockedReason === 'AGUARDANDO_NOVA_JANELA') {
      return {
        allowed: false,
        reason: 'Aguardando abertura da proxima janela BTC5m.',
      };
    }

    if (window.blockedReason === 'AGUARDANDO_CAPTURA_BEAT') {
      return {
        allowed: false,
        reason: 'Aguardando captura de beat para iniciar calculo de delta.',
      };
    }

    if (window.deltaBinance === null) {
      return {
        allowed: false,
        reason: 'Delta Binance indisponivel. Aguarde sincronizacao.',
      };
    }

    if (window.deltaPolymarket === null) {
      return {
        allowed: false,
        reason: 'Delta Polymarket indisponivel. Aguarde sincronizacao.',
      };
    }

    return { allowed: true, reason: null };
  }

  async reset(accountId: string): Promise<SimulatorState> {
    const nextState = await this.buildDefaultState(accountId);
    await this.saveState(nextState);
    await this.redisService.set(this.tradesKey(accountId), JSON.stringify([]), 24 * 60 * 60);
    await this.removeActiveAccount(accountId);
    this.runtimeByAccount.delete(accountId);
    this.logger.log(`[Simulator] reset da conta ${accountId}.`);
    return nextState;
  }

  // ─────────────────────────── Loop principal ───────────────────────────────

  /**
   * Tick a cada 1 segundo.
   * A Binance atualiza a ~10–100ms. 1s é suficiente para detectar o gap
   * acumulado sem sobrecarregar o Redis.
   */
  @Interval(1000)
  async simulationTick(): Promise<void> {
    const accountIds = await this.getActiveAccounts();
    if (accountIds.length === 0) return;

    for (const accountId of accountIds) {
      await this.processTick(accountId);
    }
  }

  private async processTick(accountId: string): Promise<void> {
    const config = await this.getExecutionConfig(accountId);
    const state = await this.getOrCreateState(accountId);
    if (!state.enabled) return;

    const [windowRaw, bookRaw] = await Promise.all([
      this.redisService.get('btc5m:window:live'),
      this.redisService.get('btc5m:orderbook:live'),
    ]);

    const window = this.parseWindowLive(windowRaw);
    const orderbook = this.parseOrderbookLive(bookRaw);

    // ── Validações básicas ───────────────────────────────────────────────────
    if (!window || !orderbook) {
      this.logger.debug(`[Simulator:${accountId}] Dados insuficientes no Redis.`);
      return;
    }

    if (!window.isWindowReady || window.blockedReason !== null) {
      this.logger.debug(
        `[Simulator:${accountId}] Janela não pronta: ${window.blockedReason ?? 'isWindowReady=false'}.`,
      );
      // Mercado encerrou com posição aberta — fechar imediatamente
      if (state.openPosition !== null && window.blockedReason === 'AGUARDANDO_NOVA_JANELA') {
        this.logger.warn(`[Simulator:${accountId}] Mercado encerrou com posição aberta — fechando posição órfã.`);
        await this.closePosition(state, orderbook, 'MERCADO_ENCERRADO', config);
      }
      return;
    }

    const now = Date.now();
    const secondsRemaining = Math.max(0, Math.floor((window.marketEndTs - now) / 1000));

    // Janela de ENTRADA — posições abertas continuam ativas fora dela
    const inEntryWindow =
      secondsRemaining <= config.janelaInicioSegundos &&
      secondsRemaining >= config.janelaFimSegundos;

    const runtime = this.getOrCreateRuntime(accountId);

    const effectiveBalanceUsdc = this.computeEffectiveBalanceUsdc(state, orderbook);
    this.updateRuntimeBalanceTrackers(runtime, effectiveBalanceUsdc);
    if (await this.enforceMaxDrawdownStop(state, orderbook, accountId, config, runtime, effectiveBalanceUsdc)) {
      return;
    }

    // ── Detectar troca de mercado ────────────────────────────────────────────
    if (runtime.lastMarketId !== null && runtime.lastMarketId !== window.marketId) {
      this.logger.log(
        `[Simulator:${accountId}] 🔄 Novo mercado: ${runtime.lastMarketId} → ${window.marketId}. Resetando runtime.`,
      );
      if (state.openPosition !== null) {
        this.logger.warn(`[Simulator:${accountId}] Posição do mercado anterior aberta — fechando antes da transição.`);
        await this.closePosition(state, orderbook, 'TROCA_DE_MERCADO', config);
        const stateAfterClose = await this.getOrCreateState(accountId);
        this.resetRuntime(runtime, window.marketId);
        if (inEntryWindow) {
          await this.tryOpenPosition(stateAfterClose, orderbook, window, accountId, now, config);
        }
        return;
      }
      this.resetRuntime(runtime, window.marketId);
    } else if (runtime.lastMarketId === null) {
      runtime.lastMarketId = window.marketId;
    }

    const settlement = this.detectEarlySettlement(orderbook, config);
    if (settlement !== null && runtime.settlementLockedMarketId !== window.marketId) {
      if (runtime.settlementConfirmSide === settlement.winningSide) {
        runtime.settlementConfirmTicks += 1;
      } else {
        runtime.settlementConfirmSide = settlement.winningSide;
        runtime.settlementConfirmTicks = 1;
      }

      if (runtime.settlementConfirmTicks >= config.settlementConfirmTicks) {
        runtime.settlementLockedMarketId = window.marketId;
        this.logger.warn(
          `[Simulator:${accountId}] Mercado liquidado precocemente confirmado ` +
          `(${runtime.settlementConfirmTicks}/${config.settlementConfirmTicks} ticks) ` +
          `(UP=${(settlement.upMid * 100).toFixed(2)}c | DOWN=${(settlement.downMid * 100).toFixed(2)}c | vencedor=${settlement.winningSide}). ` +
          `Operacao bloqueada ate o proximo mercado.`,
        );
      } else {
        this.logger.debug(
          `[Simulator:${accountId}] Settlement em confirmacao ` +
          `(${runtime.settlementConfirmTicks}/${config.settlementConfirmTicks}) ` +
          `vencedor=${settlement.winningSide}.`,
        );
      }
    } else if (settlement === null) {
      runtime.settlementConfirmTicks = 0;
      runtime.settlementConfirmSide = null;
    }

    if (runtime.settlementLockedMarketId === window.marketId) {
      if (state.openPosition !== null) {
        await this.closePosition(state, orderbook, 'SETTLEMENT_PRECOCE', config);
      }

      return;
    }

    // ── Fora da janela de entrada sem posição ────────────────────────────────
    if (!inEntryWindow && state.openPosition === null) {
      if (runtime.refDeltaBinance !== null) {
        this.logger.debug(`[Simulator:${accountId}] Fora da janela de entrada — limpando refDeltaBinance.`);
        runtime.refDeltaBinance = null;
      }
      return;
    }

    // ── Roteamento principal ─────────────────────────────────────────────────
    if (state.openPosition !== null) {
      // Com posição aberta: gerenciar saída (exclusivamente via Polymarket)
      await this.tryClosePosition(state, orderbook, window, accountId, now, config);
    } else if (inEntryWindow) {
      // Sem posição e dentro da janela: analisar gap Binance para entrada
      await this.tryOpenPosition(state, orderbook, window, accountId, now, config);
    } else {
      // Fora da janela com posição aberta (caso de borda) — gerenciar saída
      await this.tryClosePosition(state, orderbook, window, accountId, now, config);
    }
  }

  // ─────────────────────── Lógica de ENTRADA (BUY) ─────────────────────────

  /**
   * Avalia se há gap suficiente na Binance para abrir posição.
   *
   * FLUXO:
   * 1. Se refDeltaBinance == null: salvar deltaBinance atual como referência. Sair.
   * 2. Calcular gap = deltaBinance_atual - refDeltaBinance.
   * 3. Se |gap| < BINANCE_TRIGGER_DELTA_USD:
   *    → Atualizar refDeltaBinance com o valor atual (deslizar janela de referência).
   *    → Sair sem comprar.
   * 4. Se |gap| >= BINANCE_TRIGGER_DELTA_USD:
   *    → Comprar imediatamente na direção do gap.
   *    → Salvar referências de saída (deltaPolymarket atual, gapAlvo, gapDirecao).
   *    → Zerar refDeltaBinance (não analisa Binance enquanto tiver posição).
   */
  private async tryOpenPosition(
    state: SimulatorState,
    orderbook: OrderbookLivePayload,
    window: WindowLivePayload,
    accountId: string,
    now: number,
    config: SimulatorExecutionConfig,
  ): Promise<void> {
    const runtime = this.getOrCreateRuntime(accountId);

    if (runtime.lastCloseAtMs !== null && now - runtime.lastCloseAtMs < config.postCloseCooldownMs) {
      this.logger.debug(
        `[Simulator:${accountId}] Cooldown pós-fechamento ativo (${Math.round((now - runtime.lastCloseAtMs) / 1000)}s/${config.postCloseCooldownMs / 1000}s).`,
      );
      return;
    }

    const stake = Math.min(config.maxStakeUsdc, state.balanceUsdc);
    if (stake < 0.25) {
      this.logger.debug(`[Simulator:${accountId}] Saldo insuficiente: $${state.balanceUsdc.toFixed(4)}.`);
      return;
    }

    // ── Ler deltaBinance atual ───────────────────────────────────────────────
    const currentDeltaBinance = window.deltaBinance;
    if (currentDeltaBinance === null) {
      this.logger.debug(`[Simulator:${accountId}] deltaBinance null — sem dados Binance.`);
      return;
    }

    // ── Passo 1: Inicializar referência no primeiro tick limpo ───────────────
    if (runtime.refDeltaBinance === null) {
      runtime.refDeltaBinance = currentDeltaBinance;
      this.logger.debug(
        `[Simulator:${accountId}] Referência Binance iniciada: delta_bnc_1=${currentDeltaBinance.toFixed(2)}. Aguardando gap.`,
      );
      return;
    }

    // ── Passo 2: Calcular gap entre tick atual e referência ──────────────────
    const gap = currentDeltaBinance - runtime.refDeltaBinance;
    const absGap = Math.abs(gap);

    this.logger.debug(
      `[Simulator:${accountId}] Gap Binance: ${gap >= 0 ? '+' : ''}${gap.toFixed(2)} ` +
      `(atual=${currentDeltaBinance.toFixed(2)} | ref=${runtime.refDeltaBinance.toFixed(2)}) ` +
      `| gatilho=$${config.binanceTriggerDeltaUsd}`,
    );

    if (absGap < config.binanceTriggerDeltaUsd) {
      runtime.refDeltaBinance = currentDeltaBinance;
      return;
    }

    // ── Passo 4: GAP SUFICIENTE — comprar imediatamente ─────────────────────
    const direction: 'UP' | 'DOWN' = gap > 0 ? 'UP' : 'DOWN';

    this.logger.log(
      `[Simulator:${accountId}] ✅ GAP BINANCE: ${gap >= 0 ? '+' : ''}$${gap.toFixed(2)} → ${direction}. Comprando agora.`,
    );

    // ── Selecionar token no orderbook ────────────────────────────────────────
    if (orderbook.entries.length === 0) {
      this.logger.warn(`[Simulator:${accountId}] Orderbook vazio — impossível abrir posição.`);
      runtime.refDeltaBinance = currentDeltaBinance;
      return;
    }

    const selectedByOutcome = orderbook.entries.find((entry) => entry.outcomeSide === direction);
    const sorted = [...orderbook.entries].sort((a, b) => a.midpoint - b.midpoint);
    const fallbackSelected = sorted.length === 1
      ? sorted[0]
      : direction === 'UP' ? sorted[sorted.length - 1] : sorted[0];
    const selected = selectedByOutcome ?? fallbackSelected;

    if (!selectedByOutcome) {
      this.logger.warn(
        `[Simulator:${accountId}] Sem mapeamento outcomeSide no orderbook. Aplicando fallback por midpoint para ${direction}.`,
      );
    }

    if (direction === 'UP' && selected.midpoint < 0.45) {
      this.logger.warn(
        `[Simulator:${accountId}] ⚠️ UP mas midpoint do token é baixo (${selected.midpoint.toFixed(3)}) — verificar.`,
      );
    }
    if (direction === 'DOWN' && selected.midpoint > 0.55) {
      this.logger.warn(
        `[Simulator:${accountId}] ⚠️ DOWN mas midpoint do token é alto (${selected.midpoint.toFixed(3)}) — verificar.`,
      );
    }

    if (
      !selected ||
      !Number.isFinite(selected.bestAsk) ||
      selected.bestAsk <= 0 ||
      selected.bestAsk >= 1 ||
      !Number.isFinite(selected.askDepthTop5) ||
      selected.askDepthTop5 <= 0
    ) {
      this.logger.warn(`[Simulator:${accountId}] Token selecionado inválido — aguardando próximo tick.`);
      runtime.refDeltaBinance = currentDeltaBinance;
      return;
    }

    // V1: entrada por MID para consistência auditável (UP/DOWN)
    const price = this.applySlippage(selected.midpoint, 'BUY', config);
    const desiredQty = stake / price;
    const quantity = Math.min(desiredQty, selected.askDepthTop5);
    if (!Number.isFinite(quantity) || quantity <= 0) return;

    const actualStake = quantity * price;

    const nextPosition: SimulatorPosition = {
      positionId: randomUUID(),
      marketId: orderbook.marketId,
      tokenId: selected.tokenId,
      outcomeSide: direction,
      entryPrice: price,
      stakeUsdc: actualStake,
      shares: quantity,
      openedAt: now,
    };

    const nextState: SimulatorState = {
      ...state,
      balanceUsdc: Number((state.balanceUsdc - actualStake).toFixed(6)),
      openPosition: nextPosition,
      totalTradesCount: state.totalTradesCount + 1,
      buyTradesCount: state.buyTradesCount + 1,
      updatedAt: now,
    };

    const buyTrade: SimulatorTrade = {
      id: randomUUID(),
      positionId: nextPosition.positionId,
      accountId: state.accountId,
      side: 'BUY',
      outcomeSide: direction,
      marketId: orderbook.marketId,
      tokenId: selected.tokenId,
      entryPrice: price,
      exitPrice: null,
      stakeUsdc: actualStake,
      shares: quantity,
      grossPnlUsdc: null,
      feesUsdc: null,
      netPnlUsdc: null,
      exitReason: null,
      balanceBeforeUsdc: state.balanceUsdc,
      balanceAfterUsdc: nextState.balanceUsdc,
      price,
      quantity,
      realizedPnlUsdc: null,
      createdAt: now,
    };

    // Salvar referências para avaliação de saída:
    // - deltaPolymarket no momento da compra (delta_poly_1)
    // - gap que disparou como alvo de acompanhamento
    // - direção para alinhar o movimento da Polymarket
    runtime.refDeltaPolyAtEntry = window.deltaPolymarket;
    runtime.refDeltaBinanceAtEntry = currentDeltaBinance;
    runtime.gapAlvo = absGap;
    runtime.gapDirecao = direction;
    runtime.stopLossConfirmTicks = 0;
    // Zerar refDeltaBinance — não analisa Binance enquanto tiver posição
    runtime.refDeltaBinance = null;

    await this.saveState(nextState);
    await this.appendTrade(state.accountId, buyTrade);

    this.logger.log(
      `[Simulator:${accountId}] BUY ${direction} | ` +
      `stake=$${actualStake.toFixed(4)} | entryMid=$${price.toFixed(4)} | ` +
      `shares=${quantity.toFixed(6)} | saldoAntes=$${state.balanceUsdc.toFixed(4)} | ` +
      `saldoDepois=$${nextState.balanceUsdc.toFixed(4)} | ` +
      `gapAlvo=$${absGap.toFixed(2)} | deltaPolyRef=${(window.deltaPolymarket ?? 0).toFixed(4)}`,
    );
  }

  // ─────────────────────────── Lógica de SAÍDA (SELL) ──────────────────────

  /**
   * Avalia condições de saída baseadas EXCLUSIVAMENTE na Polymarket.
   * Binance não é consultada aqui — só após fechar posição.
   *
   * FLUXO:
   * 1. Verificar timeout de proteção (MAX_POSITION_HOLD_MS).
   * 2. Aguardar tempo mínimo (SAIDA_MIN_HOLD_MS).
   * 3. Calcular movimento da Polymarket desde a entrada:
   *    polyMoveSinceEntry = deltaPolymarket_atual - refDeltaPolyAtEntry
   *    alignedPolyMove = alinhado à direção da posição
   * 4. Stop-loss se alignedPolyMove <= -STOP_LOSS_POLY_DELTA.
   * 5. Saída bônus se alignedPolyMove/gapAlvo >= SAIDA_BONUS_PCT.
   * 6. Saída segura se alignedPolyMove/gapAlvo >= SAIDA_SAFETY_PCT.
   * 7. Ao fechar: limpar referências e voltar a analisar Binance.
   */
  private async tryClosePosition(
    state: SimulatorState,
    orderbook: OrderbookLivePayload,
    window: WindowLivePayload,
    accountId: string,
    now: number,
    config: SimulatorExecutionConfig,
  ): Promise<void> {
    const position = state.openPosition;
    if (!position) return;

    const runtime = this.getOrCreateRuntime(accountId);
    const positionAgeMs = now - position.openedAt;

    // ── Condição 1: Timeout de proteção ─────────────────────────────────────
    if (positionAgeMs >= config.maxPositionHoldMs) {
      this.logger.warn(
        `[Simulator:${accountId}] ⏱️ Timeout de ${config.maxPositionHoldMs / 1000}s atingido — fechando posição ${position.outcomeSide}.`,
      );
      await this.closePosition(state, orderbook, 'TIMEOUT_PROTECAO', config);
      return;
    }

    // ── Aguardar tempo mínimo de manutenção ──────────────────────────────────
    if (positionAgeMs < config.saidaMinHoldMs) {
      this.logger.debug(
        `[Simulator:${accountId}] Posição com ${positionAgeMs}ms — aguardando mínimo de ${config.saidaMinHoldMs}ms.`,
      );
      return;
    }

    // ── Buscar token da posição no orderbook ─────────────────────────────────
    const liveEntry = orderbook.entries.find((e) => e.tokenId === position.tokenId);
    if (!liveEntry) {
      this.logger.debug(
        `[Simulator:${accountId}] Token não encontrado no orderbook — aguardando (${Math.round(positionAgeMs / 1000)}s/${config.maxPositionHoldMs / 1000}s).`,
      );
      return;
    }

    // ── Calcular movimento da Polymarket desde a entrada ─────────────────────
    const currentDeltaPoly = window.deltaPolymarket;
    const refDeltaPoly = runtime.refDeltaPolyAtEntry;
    const currentDeltaBinance = window.deltaBinance;
    const refDeltaBinanceAtEntry = runtime.refDeltaBinanceAtEntry;
    const gapAlvo = runtime.gapAlvo ?? config.binanceTriggerDeltaUsd;
    const gapDirecao = runtime.gapDirecao ?? position.outcomeSide;

    let alignedPolyMove: number;

    if (currentDeltaPoly !== null && refDeltaPoly !== null) {
      // Movimento da Polymarket desde a entrada (usando delta acumulado da janela)
      // polyMoveSinceEntry = quanto o delta acumulado se deslocou desde a compra
      const polyMoveSinceEntry = currentDeltaPoly - refDeltaPoly;
      // Alinhar à direção da posição:
      // UP: movimento positivo do delta = favorável
      // DOWN: movimento negativo do delta = favorável (Poly caiu, token DOWN subiu)
      alignedPolyMove = gapDirecao === 'UP' ? polyMoveSinceEntry : -polyMoveSinceEntry;
    } else {
      // Fallback: usar variação do midpoint do token vs entryPrice
      const midpointMove = liveEntry.midpoint - position.entryPrice;
      alignedPolyMove = position.outcomeSide === 'UP' ? midpointMove : -midpointMove;
    }

    this.logger.debug(
      `[Simulator:${accountId}] Avaliando saída ${position.outcomeSide} | ` +
      `polyMove=${alignedPolyMove >= 0 ? '+' : ''}${alignedPolyMove.toFixed(4)} | ` +
      `gapAlvo=$${gapAlvo.toFixed(2)} | ` +
      `tracking=${gapAlvo > 0 ? ((alignedPolyMove / gapAlvo) * 100).toFixed(1) + '%' : 'n/a'} | ` +
      `midpoint=${liveEntry.midpoint.toFixed(4)} | ` +
      `age=${Math.round(positionAgeMs / 1000)}s`,
    );

    // ── Condição 2: Stop-loss — Polymarket moveu contra a posição ────────────
    if (alignedPolyMove <= -config.stopLossPolyDelta) {
      const binanceAlignedMove =
        currentDeltaBinance !== null && refDeltaBinanceAtEntry !== null
          ? (gapDirecao === 'UP'
            ? currentDeltaBinance - refDeltaBinanceAtEntry
            : -(currentDeltaBinance - refDeltaBinanceAtEntry))
          : null;

      // Se Binance ainda sustenta a direção, trata como ruído curto da Poly.
      if (binanceAlignedMove !== null && binanceAlignedMove > -config.stopLossBinanceReversalDeltaUsd) {
        runtime.stopLossConfirmTicks = 0;
        this.logger.debug(
          `[Simulator:${accountId}] Stop-loss pendente ignorado: Poly contra (${alignedPolyMove.toFixed(4)}), ` +
          `mas Binance ainda favoravel (${binanceAlignedMove >= 0 ? '+' : ''}${binanceAlignedMove.toFixed(2)}).`,
        );
        return;
      }

      runtime.stopLossConfirmTicks += 1;
      if (runtime.stopLossConfirmTicks < config.stopLossConfirmTicks) {
        this.logger.debug(
          `[Simulator:${accountId}] Stop-loss em confirmacao (${runtime.stopLossConfirmTicks}/${config.stopLossConfirmTicks}).`,
        );
        return;
      }

      this.logger.warn(
        `[Simulator:${accountId}] ⛔ STOP-LOSS: Polymarket moveu ${alignedPolyMove.toFixed(4)} contra ${position.outcomeSide}. Fechando.`,
      );
      await this.closePosition(state, orderbook, 'STOP_LOSS', config);
      return;
    }

    runtime.stopLossConfirmTicks = 0;

    // ── Condições de saída por lucro ─────────────────────────────────────────
    if (alignedPolyMove > 0 && gapAlvo > 0) {
      const trackingPct = alignedPolyMove / gapAlvo;

      // Condição 3: Saída bônus — Polymarket acompanhou 100%+ do gap
      if (trackingPct >= config.saidaBonusPct) {
        this.logger.log(
          `[Simulator:${accountId}] 💰 SAÍDA BÔNUS: Polymarket acompanhou ${(trackingPct * 100).toFixed(1)}% do gap Binance.`,
        );
        await this.closePosition(state, orderbook, 'SAIDA_BONUS', config);
        return;
      }

      // Condição 4: Saída segura — Polymarket acompanhou SAIDA_SAFETY_PCT
      if (trackingPct >= config.saidaSafetyPct) {
        this.logger.log(
          `[Simulator:${accountId}] 🟢 SAÍDA SEGURA: Polymarket acompanhou ${(trackingPct * 100).toFixed(1)}% do gap Binance (>=${(config.saidaSafetyPct * 100).toFixed(0)}%).`,
        );
        await this.closePosition(state, orderbook, 'SAIDA_SEGURA', config);
        return;
      }
    }

    // Nenhuma condição de saída atingida — manter posição
    this.logger.debug(
      `[Simulator:${accountId}] Mantendo posição ${position.outcomeSide} | ` +
      `tracking=${gapAlvo > 0 ? ((alignedPolyMove / gapAlvo) * 100).toFixed(1) + '%' : 'n/a'} | ` +
      `alvo>=${(config.saidaSafetyPct * 100).toFixed(0)}%`,
    );
  }

  /**
   * Executa o fechamento da posição e registra o SELL trade.
   * Após fechar: limpa todas as referências de entrada e de saída,
   * preparando o runtime para analisar Binance novamente.
   */
  private async closePosition(
    state: SimulatorState,
    orderbook: OrderbookLivePayload,
    closeReason: string,
    config: SimulatorExecutionConfig,
  ): Promise<void> {
    const position = state.openPosition;
    if (!position) return;

    const liveEntry = orderbook.entries.find((e) => e.tokenId === position.tokenId);

    // V1: saída por MID para consistência auditável (UP/DOWN)
    // Fallback conservador se token não encontrado no orderbook
    const rawExitPrice = liveEntry?.midpoint ?? position.entryPrice * 0.97;
    const slippageAdjustedExitPrice = this.applySlippage(rawExitPrice, 'SELL', config);
    const safeExitPrice = Number.isFinite(slippageAdjustedExitPrice) && slippageAdjustedExitPrice > 0
      ? slippageAdjustedExitPrice
      : position.entryPrice * 0.97;

    // Respeitar liquidez disponível no bid
    const maxSellable = liveEntry?.bidDepthTop5 ?? position.shares;
    const soldShares = Math.min(position.shares, maxSellable);
    const proportionalStakeUsdc = soldShares * position.entryPrice;
    const pnlComputation = this.computePnlFromContract({
      stakeUsdc: proportionalStakeUsdc,
      entryPrice: position.entryPrice,
      exitPrice: safeExitPrice,
    }, config);
    const nextBalance = Number((state.balanceUsdc + pnlComputation.exitValueUsdc - pnlComputation.feesUsdc).toFixed(6));
    const exitReason = this.mapExitReason(closeReason);

    const nextState: SimulatorState = {
      ...state,
      balanceUsdc: nextBalance,
      openPosition: null,
      totalTradesCount: state.totalTradesCount + 1,
      sellTradesCount: state.sellTradesCount + 1,
      updatedAt: Date.now(),
    };

    const sellTrade: SimulatorTrade = {
      id: randomUUID(),
      positionId: position.positionId,
      accountId: state.accountId,
      side: 'SELL',
      outcomeSide: position.outcomeSide,
      marketId: position.marketId,
      tokenId: position.tokenId,
      entryPrice: position.entryPrice,
      exitPrice: safeExitPrice,
      stakeUsdc: proportionalStakeUsdc,
      shares: pnlComputation.shares,
      grossPnlUsdc: Number(pnlComputation.grossPnlUsdc.toFixed(6)),
      feesUsdc: Number(pnlComputation.feesUsdc.toFixed(6)),
      netPnlUsdc: Number(pnlComputation.netPnlUsdc.toFixed(6)),
      exitReason,
      balanceBeforeUsdc: state.balanceUsdc,
      balanceAfterUsdc: nextBalance,
      price: safeExitPrice,
      quantity: soldShares,
      realizedPnlUsdc: Number(pnlComputation.netPnlUsdc.toFixed(6)),
      createdAt: Date.now(),
    };

    // Limpar TODAS as referências — sistema volta a analisar Binance no próximo ciclo
    const runtime = this.getOrCreateRuntime(state.accountId);
    runtime.lastCloseAtMs = Date.now();
    runtime.refDeltaBinance = null;       // próximo tick de entrada começa do zero
    runtime.refDeltaPolyAtEntry = null;   // limpar referência de saída
    runtime.refDeltaBinanceAtEntry = null;
    runtime.gapAlvo = null;
    runtime.gapDirecao = null;
    runtime.stopLossConfirmTicks = 0;

    await this.saveState(nextState);
    await this.appendTrade(state.accountId, sellTrade);

    const pnlStr = pnlComputation.netPnlUsdc >= 0
      ? `+$${pnlComputation.netPnlUsdc.toFixed(4)}`
      : `-$${Math.abs(pnlComputation.netPnlUsdc).toFixed(4)}`;
    const retornoUsdc = pnlComputation.exitValueUsdc - pnlComputation.feesUsdc;
    this.logger.log(
      `[Simulator:${state.accountId}] SELL (${closeReason}) | ` +
      `${position.outcomeSide} | stake=$${proportionalStakeUsdc.toFixed(4)} | ` +
      `entryMid=$${position.entryPrice.toFixed(4)} | exitMid=$${safeExitPrice.toFixed(4)} | ` +
      `pnl=${pnlStr} | retorno=$${retornoUsdc.toFixed(4)} | ` +
      `saldoAntes=$${state.balanceUsdc.toFixed(4)} | saldoDepois=$${nextBalance.toFixed(4)}`,
    );
  }

  // ─────────────────────── Utilitários de runtime ───────────────────────────

  private buildCleanRuntime(): AccountRuntimeState {
    return {
      refDeltaBinance: null,
      refDeltaPolyAtEntry: null,
      refDeltaBinanceAtEntry: null,
      gapAlvo: null,
      gapDirecao: null,
      stopLossConfirmTicks: 0,
      settlementLockedMarketId: null,
      settlementConfirmTicks: 0,
      settlementConfirmSide: null,
      lastMarketId: null,
      lastCloseAtMs: null,
      sessionStartBalanceUsdc: null,
      peakBalanceUsdc: null,
      drawdownLocked: false,
    };
  }

  private resetRuntime(runtime: AccountRuntimeState, newMarketId: string): void {
    runtime.refDeltaBinance = null;
    runtime.refDeltaPolyAtEntry = null;
    runtime.refDeltaBinanceAtEntry = null;
    runtime.gapAlvo = null;
    runtime.gapDirecao = null;
    runtime.stopLossConfirmTicks = 0;
    runtime.settlementLockedMarketId = null;
    runtime.settlementConfirmTicks = 0;
    runtime.settlementConfirmSide = null;
    runtime.lastMarketId = newMarketId;
    runtime.drawdownLocked = false;
    // lastCloseAtMs preservado — cooldown continua válido após troca de mercado
  }

  private updateRuntimeBalanceTrackers(runtime: AccountRuntimeState, currentBalanceUsdc: number): void {
    if (runtime.sessionStartBalanceUsdc === null) {
      runtime.sessionStartBalanceUsdc = currentBalanceUsdc;
    }

    if (runtime.peakBalanceUsdc === null || currentBalanceUsdc > runtime.peakBalanceUsdc) {
      runtime.peakBalanceUsdc = currentBalanceUsdc;
    }
  }

  private async enforceMaxDrawdownStop(
    state: SimulatorState,
    orderbook: OrderbookLivePayload,
    accountId: string,
    config: SimulatorExecutionConfig,
    runtime: AccountRuntimeState,
    effectiveBalanceUsdc: number,
  ): Promise<boolean> {
    if (!(config.maxDrawdownPct > 0) || runtime.peakBalanceUsdc === null || runtime.peakBalanceUsdc <= 0) {
      return false;
    }

    const drawdownPct = ((runtime.peakBalanceUsdc - effectiveBalanceUsdc) / runtime.peakBalanceUsdc) * 100;
    if (drawdownPct < config.maxDrawdownPct) {
      runtime.drawdownLocked = false;
      return false;
    }

    // Regra operacional: nunca pausar no meio da posição.
    // Enquanto houver posição aberta, apenas sinaliza o risco e deixa o fluxo de saída agir.
    if (state.openPosition !== null) {
      if (!runtime.drawdownLocked) {
        this.logger.warn(
          `[Simulator:${accountId}] Drawdown em ${drawdownPct.toFixed(2)}% com posição aberta. ` +
          `A pausa automática ficará pendente até fechar a posição.`,
        );
      }
      runtime.drawdownLocked = true;
      return false;
    }

    runtime.drawdownLocked = true;

    const stateForDisable = state;

    const nextState: SimulatorState = {
      ...stateForDisable,
      enabled: false,
      updatedAt: Date.now(),
    };

    await this.saveState(nextState);
    await this.removeActiveAccount(accountId);
    this.logger.error(
      `[Simulator:${accountId}] PERDA MAIOR QUE O PERMITIDO: drawdown ${drawdownPct.toFixed(2)}% ` +
      `>= limite ${config.maxDrawdownPct.toFixed(2)}%. Bot pausado automaticamente. ` +
      `(patrimonio=$${effectiveBalanceUsdc.toFixed(4)} | pico=$${runtime.peakBalanceUsdc.toFixed(4)}).`,
    );

    return true;
  }

  private detectEarlySettlement(
    orderbook: OrderbookLivePayload,
    config: SimulatorExecutionConfig,
  ): EarlySettlementState | null {
    const upEntry = orderbook.entries.find((entry) => entry.outcomeSide === 'UP');
    const downEntry = orderbook.entries.find((entry) => entry.outcomeSide === 'DOWN');
    if (!upEntry || !downEntry) {
      return null;
    }

    const upMid = this.normalizeProbability(upEntry.midpoint);
    const downMid = this.normalizeProbability(downEntry.midpoint);
    if (upMid === null || downMid === null) {
      return null;
    }

    if (upMid >= config.settlementHighMid && downMid <= config.settlementLowMid) {
      return { winningSide: 'UP', upMid, downMid };
    }

    if (downMid >= config.settlementHighMid && upMid <= config.settlementLowMid) {
      return { winningSide: 'DOWN', upMid, downMid };
    }

    return null;
  }

  private normalizeProbability(value: number): number | null {
    if (!Number.isFinite(value) || value < 0) {
      return null;
    }

    if (value <= 1) {
      return value;
    }

    if (value <= 100) {
      return value / 100;
    }

    return null;
  }

  private getOrCreateRuntime(accountId: string): AccountRuntimeState {
    if (!this.runtimeByAccount.has(accountId)) {
      this.runtimeByAccount.set(accountId, this.buildCleanRuntime());
    }
    return this.runtimeByAccount.get(accountId)!;
  }

  // ─────────────────────── Persistência (Redis) ─────────────────────────────

  private async getTrades(accountId: string, limit: number): Promise<SimulatorTrade[]> {
    const raw = await this.redisService.get(this.tradesKey(accountId));
    if (!raw) return [];

    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];

      const normalized = parsed
        .filter((t) => t !== null && typeof t === 'object')
        .map((t) => {
          const rawTrade = t as Record<string, unknown>;
          const legacyPrice = this.toFiniteNumber(rawTrade.price) ?? 0;
          const entryPrice = this.toFiniteNumber(rawTrade.entryPrice) ?? legacyPrice;
          const exitPrice = this.toFiniteNumber(rawTrade.exitPrice)
            ?? (rawTrade.side === 'SELL' && legacyPrice > 0 ? legacyPrice : null);
          const stakeUsdc = this.toFiniteNumber(rawTrade.stakeUsdc) ?? 0;
          const shares = this.toFiniteNumber(rawTrade.shares)
            ?? this.toFiniteNumber(rawTrade.quantity)
            ?? (entryPrice > 0 ? stakeUsdc / entryPrice : 0);
          const legacyPnl = this.toFiniteNumber(rawTrade.realizedPnlUsdc);
          const netPnlUsdc = this.toFiniteNumber(rawTrade.netPnlUsdc) ?? legacyPnl;
          const grossPnlUsdc = this.toFiniteNumber(rawTrade.grossPnlUsdc) ?? netPnlUsdc;
          const feesUsdc = this.toFiniteNumber(rawTrade.feesUsdc)
            ?? (typeof grossPnlUsdc === 'number' && typeof netPnlUsdc === 'number'
              ? grossPnlUsdc - netPnlUsdc
              : 0);

          return {
            id: String(rawTrade.id),
            positionId: typeof rawTrade.positionId === 'string'
              ? String(rawTrade.positionId)
              : `legacy:${String(rawTrade.id)}`,
            accountId: typeof rawTrade.accountId === 'string'
              ? String(rawTrade.accountId)
              : accountId,
            side: rawTrade.side === 'SELL' ? 'SELL' : 'BUY',
            outcomeSide: rawTrade.outcomeSide === 'DOWN' ? 'DOWN' : 'UP',
            marketId: typeof rawTrade.marketId === 'string'
              ? String(rawTrade.marketId)
              : '',
            tokenId: typeof rawTrade.tokenId === 'string'
              ? String(rawTrade.tokenId)
              : '',
            entryPrice,
            exitPrice,
            stakeUsdc,
            shares,
            grossPnlUsdc,
            feesUsdc,
            netPnlUsdc,
            exitReason: rawTrade.exitReason === 'TP' ||
              rawTrade.exitReason === 'SL' ||
              rawTrade.exitReason === 'TIMEOUT' ||
              rawTrade.exitReason === 'MANUAL'
              ? rawTrade.exitReason as SimulatorExitReason
              : null,
            balanceBeforeUsdc: this.toFiniteNumber(rawTrade.balanceBeforeUsdc)
              ?? this.toFiniteNumber(rawTrade.balanceAfterUsdc)
              ?? 0,
            balanceAfterUsdc: this.toFiniteNumber(rawTrade.balanceAfterUsdc) ?? 0,
            price: legacyPrice,
            quantity: this.toFiniteNumber(rawTrade.quantity) ?? shares,
            realizedPnlUsdc: legacyPnl,
            createdAt: this.toFiniteNumber(rawTrade.createdAt) ?? Date.now(),
          } satisfies SimulatorTrade;
        });

      return normalized.slice(-Math.max(1, Math.min(limit, MAX_TRADES_STORED))).reverse();
    } catch {
      return [];
    }
  }

  private async appendTrade(accountId: string, trade: SimulatorTrade): Promise<void> {
    const raw = await this.redisService.get(this.tradesKey(accountId));
    let trades: SimulatorTrade[] = [];

    if (raw) {
      try {
        const parsed = JSON.parse(raw) as SimulatorTrade[];
        if (Array.isArray(parsed)) trades = parsed;
      } catch {
        trades = [];
      }
    }

    trades.push(trade);
    if (trades.length > MAX_TRADES_STORED) {
      trades = trades.slice(trades.length - MAX_TRADES_STORED);
    }

    await this.redisService.set(this.tradesKey(accountId), JSON.stringify(trades), 24 * 60 * 60);
  }

  private async getOrCreateState(accountId: string): Promise<SimulatorState> {
    const config = await this.getExecutionConfig(accountId);
    const raw = await this.redisService.get(this.stateKey(accountId));
    if (!raw) {
      const created = await this.buildDefaultState(accountId);
      await this.saveState(created);
      return created;
    }

    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== 'object') {
        const recreated = await this.buildDefaultState(accountId);
        await this.saveState(recreated);
        return recreated;
      }

      const rawState = parsed as Record<string, unknown>;
      const openPositionRaw =
        rawState.openPosition && typeof rawState.openPosition === 'object'
          ? (rawState.openPosition as Record<string, unknown>)
          : null;

      return {
        accountId,
        enabled: rawState.enabled === true,
        initialBalanceUsdc:
          this.toFiniteNumber(rawState.initialBalanceUsdc) !== null && (this.toFiniteNumber(rawState.initialBalanceUsdc) ?? 0) > 0
            ? (this.toFiniteNumber(rawState.initialBalanceUsdc) as number)
            : config.initialBalanceUsdc,
        maxStakeUsdc:
          this.toFiniteNumber(rawState.maxStakeUsdc) !== null && (this.toFiniteNumber(rawState.maxStakeUsdc) ?? 0) > 0
            ? Math.min(this.toFiniteNumber(rawState.maxStakeUsdc) as number, config.maxStakeUsdc)
            : config.maxStakeUsdc,
        balanceUsdc:
          this.toFiniteNumber(rawState.balanceUsdc) !== null && (this.toFiniteNumber(rawState.balanceUsdc) ?? -1) >= 0
            ? (this.toFiniteNumber(rawState.balanceUsdc) as number)
            : config.initialBalanceUsdc,
        openPosition: openPositionRaw
          ? {
              positionId: typeof openPositionRaw.positionId === 'string' ? openPositionRaw.positionId : randomUUID(),
              marketId: typeof openPositionRaw.marketId === 'string' ? openPositionRaw.marketId : '',
              tokenId: typeof openPositionRaw.tokenId === 'string' ? openPositionRaw.tokenId : '',
              outcomeSide: openPositionRaw.outcomeSide === 'DOWN' ? 'DOWN' : 'UP',
              entryPrice: this.toFiniteNumber(openPositionRaw.entryPrice) ?? 0,
              stakeUsdc: this.toFiniteNumber(openPositionRaw.stakeUsdc) ?? 0,
              shares:
                this.toFiniteNumber(openPositionRaw.shares)
                ?? this.toFiniteNumber(openPositionRaw.quantity)
                ?? 0,
              openedAt: this.toFiniteNumber(openPositionRaw.openedAt) ?? Date.now(),
            }
          : null,
        totalTradesCount: this.toFiniteNumber(rawState.totalTradesCount) ?? 0,
        buyTradesCount: this.toFiniteNumber(rawState.buyTradesCount) ?? 0,
        sellTradesCount: this.toFiniteNumber(rawState.sellTradesCount) ?? 0,
        updatedAt: this.toFiniteNumber(rawState.updatedAt) ?? Date.now(),
      };
    } catch {
      const recreated = await this.buildDefaultState(accountId);
      await this.saveState(recreated);
      return recreated;
    }
  }

  private async buildDefaultState(accountId: string): Promise<SimulatorState> {
    const config = await this.getExecutionConfig(accountId);
    return {
      accountId,
      enabled: false,
      initialBalanceUsdc: config.initialBalanceUsdc,
      maxStakeUsdc: config.maxStakeUsdc,
      balanceUsdc: config.initialBalanceUsdc,
      openPosition: null,
      totalTradesCount: 0,
      buyTradesCount: 0,
      sellTradesCount: 0,
      updatedAt: Date.now(),
    };
  }

  private applySlippage(price: number, side: 'BUY' | 'SELL', config: SimulatorExecutionConfig): number {
    if (!config.simulationEnableSlippage || !Number.isFinite(price) || price <= 0) {
      return price;
    }

    const multiplier = side === 'BUY'
      ? 1 + config.simulationSlippagePct
      : 1 - config.simulationSlippagePct;

    return price * multiplier;
  }

  private computePnlFromContract(
    input: PnlComputationInput,
    config: SimulatorExecutionConfig,
  ): PnlComputationResult {
    const shares = input.entryPrice > 0 ? input.stakeUsdc / input.entryPrice : 0;

    // Contrato V1: pnl por stake em USDC sobre variacao de MID.
    const grossPnlUsdc = input.stakeUsdc * (input.exitPrice - input.entryPrice);
    const exitValueUsdc = input.stakeUsdc + grossPnlUsdc;

    let feesUsdc = 0;
    if (config.simulationEnableFees) {
      const entryFee = input.stakeUsdc * config.simulationFeeRatePct;
      const exitFee = exitValueUsdc * config.simulationFeeRatePct;
      feesUsdc = entryFee + exitFee;
    }

    const netPnlUsdc = grossPnlUsdc - feesUsdc;

    return {
      shares,
      exitValueUsdc,
      grossPnlUsdc,
      feesUsdc,
      netPnlUsdc,
    };
  }

  private mapExitReason(closeReason: string): SimulatorExitReason {
    if (closeReason === 'SAIDA_BONUS' || closeReason === 'SAIDA_SEGURA') {
      return 'TP';
    }

    if (closeReason === 'STOP_LOSS' || closeReason === 'MAX_DRAWDOWN') {
      return 'SL';
    }

    if (closeReason === 'TIMEOUT_PROTECAO') {
      return 'TIMEOUT';
    }

    return 'MANUAL';
  }

  private matchClosedPositions(trades: SimulatorTrade[]): SimulatorMatchedPosition[] {
    const byPositionId = new Map<string, SimulatorTrade>();
    const legacyQueue = new Map<string, SimulatorTrade[]>();
    const matched: SimulatorMatchedPosition[] = [];

    for (const trade of trades) {
      const tradeKey = `${trade.marketId}:${trade.tokenId}:${trade.outcomeSide}`;
      const hasLegacyPosition = trade.positionId.startsWith('legacy:');

      if (trade.side === 'BUY') {
        if (!hasLegacyPosition) {
          byPositionId.set(trade.positionId, trade);
          continue;
        }

        const queue = legacyQueue.get(tradeKey) ?? [];
        queue.push(trade);
        legacyQueue.set(tradeKey, queue);
        continue;
      }

      const buyTrade = !hasLegacyPosition
        ? byPositionId.get(trade.positionId) ?? null
        : (legacyQueue.get(tradeKey)?.shift() ?? null);

      if (!buyTrade) {
        continue;
      }

      const gross = typeof trade.grossPnlUsdc === 'number'
        ? trade.grossPnlUsdc
        : 0;
      const fees = typeof trade.feesUsdc === 'number'
        ? trade.feesUsdc
        : 0;
      const net = typeof trade.netPnlUsdc === 'number'
        ? trade.netPnlUsdc
        : gross - fees;

      matched.push({
        positionId: buyTrade.positionId,
        marketId: buyTrade.marketId,
        tokenId: buyTrade.tokenId,
        outcomeSide: buyTrade.outcomeSide,
        buyAt: buyTrade.createdAt,
        sellAt: trade.createdAt,
        holdMs: Math.max(0, trade.createdAt - buyTrade.createdAt),
        entryPrice: buyTrade.entryPrice,
        exitPrice: trade.exitPrice ?? trade.entryPrice,
        stakeUsdc: buyTrade.stakeUsdc,
        shares: buyTrade.shares,
        grossPnlUsdc: Number(gross.toFixed(6)),
        feesUsdc: Number(fees.toFixed(6)),
        netPnlUsdc: Number(net.toFixed(6)),
        exitReason: trade.exitReason ?? 'MANUAL',
        buyTradeId: buyTrade.id,
        sellTradeId: trade.id,
      });

      if (!hasLegacyPosition) {
        byPositionId.delete(trade.positionId);
      }
    }

    return matched;
  }

  private computeEffectiveBalanceUsdc(state: SimulatorState, orderbook: OrderbookLivePayload): number {
    if (state.openPosition === null) {
      return state.balanceUsdc;
    }

    const liveEntry = orderbook.entries.find((entry) => entry.tokenId === state.openPosition?.tokenId);
    const markPrice = liveEntry?.midpoint ?? state.openPosition.entryPrice;
    if (!Number.isFinite(markPrice) || markPrice <= 0) {
      return state.balanceUsdc;
    }

    // Patrimônio efetivo = caixa + valor marcado da posição pelo mesmo contrato V1 do simulador.
    const unrealizedPnlUsdc = state.openPosition.stakeUsdc * (markPrice - state.openPosition.entryPrice);
    const markedPositionValueUsdc = Math.max(0, state.openPosition.stakeUsdc + unrealizedPnlUsdc);
    return Number((state.balanceUsdc + markedPositionValueUsdc).toFixed(6));
  }

  private async saveState(state: SimulatorState): Promise<void> {
    await this.redisService.set(
      this.stateKey(state.accountId),
      JSON.stringify(state),
      24 * 60 * 60,
    );
  }

  private async getActiveAccounts(): Promise<string[]> {
    const raw = await this.redisService.get(ACTIVE_ACCOUNTS_KEY);
    if (!raw) return [];

    try {
      const parsed = JSON.parse(raw) as string[];
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((v) => v.length > 0);
    } catch {
      return [];
    }
  }

  private async addActiveAccount(accountId: string): Promise<void> {
    const current = await this.getActiveAccounts();
    if (!current.includes(accountId)) {
      current.push(accountId);
      await this.redisService.set(ACTIVE_ACCOUNTS_KEY, JSON.stringify(current), 24 * 60 * 60);
    }
  }

  private async removeActiveAccount(accountId: string): Promise<void> {
    const current = await this.getActiveAccounts();
    const next = current.filter((id) => id !== accountId);
    await this.redisService.set(ACTIVE_ACCOUNTS_KEY, JSON.stringify(next), 24 * 60 * 60);
  }

  private stateKey(accountId: string): string {
    return `${STATE_KEY_PREFIX}${accountId}`;
  }

  private tradesKey(accountId: string): string {
    return `${TRADES_KEY_PREFIX}${accountId}`;
  }

  // ──────────────────────── Parsers de Redis ────────────────────────────────

  private parseWindowLive(raw: string | null): WindowLivePayload | null {
    if (!raw) return null;

    try {
      const p = JSON.parse(raw) as Record<string, unknown>;
      if (typeof p.marketId !== 'string') return null;

      return {
        marketId: p.marketId,
        slug: typeof p.slug === 'string' ? p.slug : '',
        marketStartTs: this.toFiniteNumber(p.marketStartTs) ?? Date.now(),
        marketEndTs: this.toFiniteNumber(p.marketEndTs) ?? Date.now(),
        currentPricePolymarket: this.toFiniteNumber(p.currentPricePolymarket),
        priceToBeatPolymarket: this.toFiniteNumber(p.priceToBeatPolymarket),
        deltaPolymarket: this.toFiniteNumber(p.deltaPolymarket),
        currentPriceBinance: this.toFiniteNumber(p.currentPriceBinance),
        priceToBeatBinance: this.toFiniteNumber(p.priceToBeatBinance),
        deltaBinance: this.toFiniteNumber(p.deltaBinance),
        isWindowReady: p.isWindowReady === true,
        blockedReason:
          p.blockedReason === 'AGUARDANDO_NOVA_JANELA' ||
          p.blockedReason === 'AGUARDANDO_CAPTURA_BEAT'
            ? p.blockedReason
            : null,
      };
    } catch {
      return null;
    }
  }

  private parseOrderbookLive(raw: string | null): OrderbookLivePayload | null {
    if (!raw) return null;

    try {
      const p = JSON.parse(raw) as Record<string, unknown>;
      if (typeof p.marketId !== 'string' || !Array.isArray(p.entries)) return null;

      const entries: OrderbookLiveEntry[] = (p.entries as Record<string, unknown>[])
        .filter((e) => Boolean(e && typeof e === 'object'))
        .map((e): OrderbookLiveEntry => ({
          tokenId: typeof e.tokenId === 'string' ? e.tokenId : '',
          outcomeSide: e.outcomeSide === 'DOWN' ? 'DOWN' : 'UP',
          bestBid: this.toFiniteNumber(e.bestBid) ?? Number.NaN,
          bestAsk: this.toFiniteNumber(e.bestAsk) ?? Number.NaN,
          bidDepthTop5: this.toFiniteNumber(e.bidDepthTop5) ?? 0,
          askDepthTop5: this.toFiniteNumber(e.askDepthTop5) ?? 0,
          midpoint: this.toFiniteNumber(e.midpoint) ?? Number.NaN,
        }))
        .filter(
          (e) =>
            e.tokenId.length > 0 &&
            Number.isFinite(e.midpoint) &&
            Number.isFinite(e.bestBid) &&
            Number.isFinite(e.bestAsk),
        );

      return { marketId: p.marketId, entries };
    } catch {
      return null;
    }
  }

  private toFiniteNumber(value: unknown): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim().length > 0) {
      const parsed = Number.parseFloat(value);
      return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
  }

  private async getExecutionConfig(accountId: string): Promise<SimulatorExecutionConfig> {
    const cached = this.configByAccount.get(accountId);
    const now = Date.now();
    if (cached && now - cached.cachedAt < SimulatorService.CONFIG_CACHE_TTL_MS) {
      return cached.config;
    }

    const defaults = this.buildEnvConfigDefaults();
    const accountOverrides = await this.getAccountSimulatorOverrides(accountId);
    const config = {
      ...defaults,
      ...accountOverrides,
    };

    this.configByAccount.set(accountId, { config, cachedAt: now });
    return config;
  }

  private buildEnvConfigDefaults(): SimulatorExecutionConfig {
    return {
      initialBalanceUsdc: this.getConfigNumber('simulator.initialBalanceUsdc', INITIAL_BALANCE_USDC),
      maxStakeUsdc: this.getConfigNumber('simulator.maxStakeUsdc', MAX_STAKE_USDC),
      binanceTriggerDeltaUsd: this.getConfigNumber('simulator.binanceTriggerDeltaUsd', BINANCE_TRIGGER_DELTA_USD),
      saidaSafetyPct: this.getConfigNumber('simulator.saidaSafetyPct', SAIDA_SAFETY_PCT),
      saidaBonusPct: this.getConfigNumber('simulator.saidaBonusPct', SAIDA_BONUS_PCT),
      janelaInicioSegundos: this.getConfigNumber('simulator.janelaInicioSegundos', JANELA_INICIO_SEGUNDOS),
      janelaFimSegundos: this.getConfigNumber('simulator.janelaFimSegundos', JANELA_FIM_SEGUNDOS),
      maxPositionHoldMs: this.getConfigNumber('simulator.maxPositionHoldMs', MAX_POSITION_HOLD_MS),
      saidaMinHoldMs: this.getConfigNumber('simulator.saidaMinHoldMs', SAIDA_MIN_HOLD_MS),
      stopLossPolyDelta: this.getConfigNumber('simulator.stopLossPolyDelta', STOP_LOSS_POLY_DELTA),
      stopLossConfirmTicks: this.getConfigNumber('simulator.stopLossConfirmTicks', STOP_LOSS_CONFIRM_TICKS),
      stopLossBinanceReversalDeltaUsd: this.getConfigNumber(
        'simulator.stopLossBinanceReversalDeltaUsd',
        STOP_LOSS_BINANCE_REVERSAL_DELTA_USD,
      ),
      settlementHighMid: this.getConfigNumber('simulator.settlementHighMid', SETTLEMENT_HIGH_MID),
      settlementLowMid: this.getConfigNumber('simulator.settlementLowMid', SETTLEMENT_LOW_MID),
      settlementConfirmTicks: this.getConfigNumber('simulator.settlementConfirmTicks', SETTLEMENT_CONFIRM_TICKS),
      postCloseCooldownMs: this.getConfigNumber('simulator.postCloseCooldownMs', POST_CLOSE_COOLDOWN_MS),
      simulationEnableFees: this.getConfigBoolean('simulator.simulationEnableFees', SIMULATION_ENABLE_FEES),
      simulationFeeRatePct: this.getConfigNumber('simulator.simulationFeeRatePct', SIMULATION_FEE_RATE_PCT),
      simulationEnableSlippage: this.getConfigBoolean('simulator.simulationEnableSlippage', SIMULATION_ENABLE_SLIPPAGE),
      simulationSlippagePct: this.getConfigNumber('simulator.simulationSlippagePct', SIMULATION_SLIPPAGE_PCT),
      maxDrawdownPct: this.getConfigNumber('simulator.maxDrawdownPct', 0),
    };
  }

  private getConfigNumber(path: string, fallback: number): number {
    const value = this.configService.get<number>(path);
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  }

  private getConfigBoolean(path: string, fallback: boolean): boolean {
    const value = this.configService.get<boolean>(path);
    return typeof value === 'boolean' ? value : fallback;
  }

  private async getAccountSimulatorOverrides(
    accountId: string,
  ): Promise<Partial<SimulatorExecutionConfig>> {
    const specific = await this.prismaService.accountStrategy.findFirst({
      where: {
        accountId,
        strategyId: 'btc5min',
        marketKey: 'btc-updown-5m',
      },
      select: { extraConfig: true },
    });

    const fallback = !specific
      ? await this.prismaService.accountStrategy.findFirst({
          where: {
            accountId,
            strategyId: 'btc5min',
            marketKey: null,
          },
          select: { extraConfig: true },
        })
      : null;

    const configSource = specific?.extraConfig ?? fallback?.extraConfig ?? null;
    const rawConfig = this.toObject(configSource);
    if (!rawConfig) {
      return {};
    }

    const simulatorRaw = this.toObject(rawConfig.simulator as Prisma.JsonValue) ?? rawConfig;

    return {
      initialBalanceUsdc: this.toFiniteNumber(simulatorRaw.initialBalanceUsdc) ?? undefined,
      maxStakeUsdc: this.toFiniteNumber(simulatorRaw.maxStakeUsdc) ?? undefined,
      binanceTriggerDeltaUsd: this.toFiniteNumber(simulatorRaw.binanceTriggerDeltaUsd) ?? undefined,
      saidaSafetyPct: this.toFiniteNumber(simulatorRaw.saidaSafetyPct) ?? undefined,
      saidaBonusPct: this.toFiniteNumber(simulatorRaw.saidaBonusPct) ?? undefined,
      janelaInicioSegundos: this.toFiniteNumber(simulatorRaw.janelaInicioSegundos) ?? undefined,
      janelaFimSegundos: this.toFiniteNumber(simulatorRaw.janelaFimSegundos) ?? undefined,
      maxPositionHoldMs: this.toFiniteNumber(simulatorRaw.maxPositionHoldMs) ?? undefined,
      saidaMinHoldMs: this.toFiniteNumber(simulatorRaw.saidaMinHoldMs) ?? undefined,
      stopLossPolyDelta: this.toFiniteNumber(simulatorRaw.stopLossPolyDelta) ?? undefined,
      stopLossConfirmTicks: this.toFiniteNumber(simulatorRaw.stopLossConfirmTicks) ?? undefined,
      stopLossBinanceReversalDeltaUsd:
        this.toFiniteNumber(simulatorRaw.stopLossBinanceReversalDeltaUsd) ?? undefined,
      settlementHighMid: this.toFiniteNumber(simulatorRaw.settlementHighMid) ?? undefined,
      settlementLowMid: this.toFiniteNumber(simulatorRaw.settlementLowMid) ?? undefined,
      settlementConfirmTicks: this.toFiniteNumber(simulatorRaw.settlementConfirmTicks) ?? undefined,
      postCloseCooldownMs: this.toFiniteNumber(simulatorRaw.postCloseCooldownMs) ?? undefined,
      simulationEnableFees: this.toBoolean(simulatorRaw.simulationEnableFees) ?? undefined,
      simulationFeeRatePct: this.toFiniteNumber(simulatorRaw.simulationFeeRatePct) ?? undefined,
      simulationEnableSlippage: this.toBoolean(simulatorRaw.simulationEnableSlippage) ?? undefined,
      simulationSlippagePct: this.toFiniteNumber(simulatorRaw.simulationSlippagePct) ?? undefined,
      maxDrawdownPct: this.toFiniteNumber(simulatorRaw.maxDrawdownPct) ?? undefined,
    };
  }

  private toObject(value: Prisma.JsonValue | null | undefined): Record<string, unknown> | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return null;
    }

    return value as Record<string, unknown>;
  }

  private toBoolean(value: unknown): boolean | null {
    if (typeof value === 'boolean') {
      return value;
    }

    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (normalized === 'true') return true;
      if (normalized === 'false') return false;
    }

    return null;
  }
}
