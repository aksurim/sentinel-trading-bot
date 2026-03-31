import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { randomUUID } from 'node:crypto';
import { RedisService } from '../redis/redis.service';
import {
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
const MAX_STAKE_USDC = 1;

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

  /** MarketId do último tick processado dentro da janela — detecta troca de mercado */
  lastMarketId: string | null;

  /** Timestamp do último fechamento de posição — controle de cooldown */
  lastCloseAtMs: number | null;
}

// ─────────────────────────────────────────────────────────────────────────────
// SERVIÇO
// ─────────────────────────────────────────────────────────────────────────────

@Injectable()
export class SimulatorService {
  private readonly logger = new Logger(SimulatorService.name);

  private readonly runtimeByAccount = new Map<string, AccountRuntimeState>();

  constructor(private readonly redisService: RedisService) {}

  // ───────────────────────────── API pública ────────────────────────────────

  async getSummary(accountId: string, limit = 50): Promise<SimulatorSummary> {
    const state = await this.getOrCreateState(accountId);
    const trades = await this.getTrades(accountId, limit);

    let buyCount = 0;
    let sellCount = 0;
    let realizedPnlUsdc = 0;

    for (const trade of trades) {
      if (trade.side === 'BUY') buyCount += 1;
      if (trade.side === 'SELL') sellCount += 1;
      if (typeof trade.realizedPnlUsdc === 'number') {
        realizedPnlUsdc += trade.realizedPnlUsdc;
      }
    }

    return {
      accountId,
      enabled: state.enabled,
      initialBalanceUsdc: state.initialBalanceUsdc,
      maxStakeUsdc: state.maxStakeUsdc,
      balanceUsdc: state.balanceUsdc,
      openPosition: state.openPosition,
      totalTrades: trades.length,
      buyCount,
      sellCount,
      realizedPnlUsdc,
      trades,
    };
  }

  async setEnabled(accountId: string, enabled: boolean): Promise<SimulatorState> {
    const state = await this.getOrCreateState(accountId);
    const nextState: SimulatorState = { ...state, enabled, updatedAt: Date.now() };
    await this.saveState(nextState);

    if (enabled) {
      await this.addActiveAccount(accountId);
      this.runtimeByAccount.set(accountId, this.buildCleanRuntime());
      this.logger.log(`[Simulator] ativado para conta ${accountId}.`);
    } else {
      await this.removeActiveAccount(accountId);
      this.runtimeByAccount.delete(accountId);
      this.logger.log(`[Simulator] pausado para conta ${accountId}.`);
    }

    return nextState;
  }

  async reset(accountId: string): Promise<SimulatorState> {
    const nextState = this.buildDefaultState(accountId);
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
        await this.closePosition(state, orderbook, 'MERCADO_ENCERRADO');
      }
      return;
    }

    const now = Date.now();
    const secondsRemaining = Math.max(0, Math.floor((window.marketEndTs - now) / 1000));

    // Janela de ENTRADA — posições abertas continuam ativas fora dela
    const inEntryWindow =
      secondsRemaining <= JANELA_INICIO_SEGUNDOS &&
      secondsRemaining >= JANELA_FIM_SEGUNDOS;

    const runtime = this.getOrCreateRuntime(accountId);

    // ── Detectar troca de mercado ────────────────────────────────────────────
    if (runtime.lastMarketId !== null && runtime.lastMarketId !== window.marketId) {
      this.logger.log(
        `[Simulator:${accountId}] 🔄 Novo mercado: ${runtime.lastMarketId} → ${window.marketId}. Resetando runtime.`,
      );
      if (state.openPosition !== null) {
        this.logger.warn(`[Simulator:${accountId}] Posição do mercado anterior aberta — fechando antes da transição.`);
        await this.closePosition(state, orderbook, 'TROCA_DE_MERCADO');
        const stateAfterClose = await this.getOrCreateState(accountId);
        this.resetRuntime(runtime, window.marketId);
        if (inEntryWindow) {
          await this.tryOpenPosition(stateAfterClose, orderbook, window, accountId, now);
        }
        return;
      }
      this.resetRuntime(runtime, window.marketId);
    } else if (runtime.lastMarketId === null) {
      runtime.lastMarketId = window.marketId;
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
      await this.tryClosePosition(state, orderbook, window, accountId, now);
    } else if (inEntryWindow) {
      // Sem posição e dentro da janela: analisar gap Binance para entrada
      await this.tryOpenPosition(state, orderbook, window, accountId, now);
    } else {
      // Fora da janela com posição aberta (caso de borda) — gerenciar saída
      await this.tryClosePosition(state, orderbook, window, accountId, now);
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
  ): Promise<void> {
    const runtime = this.getOrCreateRuntime(accountId);

    // ── Cooldown pós-fechamento ──────────────────────────────────────────────
    if (runtime.lastCloseAtMs !== null && now - runtime.lastCloseAtMs < POST_CLOSE_COOLDOWN_MS) {
      this.logger.debug(
        `[Simulator:${accountId}] Cooldown pós-fechamento ativo (${Math.round((now - runtime.lastCloseAtMs) / 1000)}s/${POST_CLOSE_COOLDOWN_MS / 1000}s).`,
      );
      return;
    }

    // ── Verificar saldo ──────────────────────────────────────────────────────
    const stake = Math.min(state.maxStakeUsdc, state.balanceUsdc);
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
      `| gatilho=$${BINANCE_TRIGGER_DELTA_USD}`,
    );

    // ── Passo 3: Gap insuficiente — deslizar janela de referência ───────────
    // Descarta o delta_bnc_1 antigo e salva o atual como nova referência.
    // Isso garante que o sistema captura o próximo impulso a partir do patamar atual,
    // sem ficar preso esperando o delta total recuar abaixo do gatilho.
    if (absGap < BINANCE_TRIGGER_DELTA_USD) {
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

    const sorted = [...orderbook.entries].sort((a, b) => a.midpoint - b.midpoint);

    // UP → token YES (maior midpoint = maior probabilidade de BTC subir)
    // DOWN → token NO (menor midpoint = maior probabilidade de BTC cair)
    const selected = sorted.length === 1
      ? sorted[0]
      : direction === 'UP' ? sorted[sorted.length - 1] : sorted[0];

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

    const price = selected.bestAsk;
    const desiredQty = stake / price;
    const quantity = Math.min(desiredQty, selected.askDepthTop5);
    if (!Number.isFinite(quantity) || quantity <= 0) return;

    const actualStake = quantity * price;

    const nextPosition: SimulatorPosition = {
      marketId: orderbook.marketId,
      tokenId: selected.tokenId,
      outcomeSide: direction,
      entryPrice: price,
      stakeUsdc: actualStake,
      quantity,
      openedAt: now,
    };

    const nextState: SimulatorState = {
      ...state,
      balanceUsdc: Number((state.balanceUsdc - actualStake).toFixed(6)),
      openPosition: nextPosition,
      updatedAt: now,
    };

    const buyTrade: SimulatorTrade = {
      id: randomUUID(),
      accountId: state.accountId,
      side: 'BUY',
      outcomeSide: direction,
      marketId: orderbook.marketId,
      tokenId: selected.tokenId,
      stakeUsdc: actualStake,
      price,
      quantity,
      realizedPnlUsdc: null,
      balanceAfterUsdc: nextState.balanceUsdc,
      createdAt: now,
    };

    // Salvar referências para avaliação de saída:
    // - deltaPolymarket no momento da compra (delta_poly_1)
    // - gap que disparou como alvo de acompanhamento
    // - direção para alinhar o movimento da Polymarket
    runtime.refDeltaPolyAtEntry = window.deltaPolymarket;
    runtime.gapAlvo = absGap;
    runtime.gapDirecao = direction;
    // Zerar refDeltaBinance — não analisa Binance enquanto tiver posição
    runtime.refDeltaBinance = null;

    await this.saveState(nextState);
    await this.appendTrade(state.accountId, buyTrade);

    this.logger.log(
      `[Simulator:${accountId}] BUY ${direction} | ` +
      `token=${selected.tokenId.slice(0, 8)}... | ` +
      `price=$${price.toFixed(4)} | stake=$${actualStake.toFixed(4)} | ` +
      `qty=${quantity.toFixed(4)} | midpoint=${selected.midpoint.toFixed(4)} | ` +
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
  ): Promise<void> {
    const position = state.openPosition;
    if (!position) return;

    const runtime = this.getOrCreateRuntime(accountId);
    const positionAgeMs = now - position.openedAt;

    // ── Condição 1: Timeout de proteção ─────────────────────────────────────
    if (positionAgeMs >= MAX_POSITION_HOLD_MS) {
      this.logger.warn(
        `[Simulator:${accountId}] ⏱️ Timeout de ${MAX_POSITION_HOLD_MS / 1000}s atingido — fechando posição ${position.outcomeSide}.`,
      );
      await this.closePosition(state, orderbook, 'TIMEOUT_PROTECAO');
      return;
    }

    // ── Aguardar tempo mínimo de manutenção ──────────────────────────────────
    if (positionAgeMs < SAIDA_MIN_HOLD_MS) {
      this.logger.debug(
        `[Simulator:${accountId}] Posição com ${positionAgeMs}ms — aguardando mínimo de ${SAIDA_MIN_HOLD_MS}ms.`,
      );
      return;
    }

    // ── Buscar token da posição no orderbook ─────────────────────────────────
    const liveEntry = orderbook.entries.find((e) => e.tokenId === position.tokenId);
    if (!liveEntry) {
      this.logger.debug(
        `[Simulator:${accountId}] Token não encontrado no orderbook — aguardando (${Math.round(positionAgeMs / 1000)}s/${MAX_POSITION_HOLD_MS / 1000}s).`,
      );
      return;
    }

    // ── Calcular movimento da Polymarket desde a entrada ─────────────────────
    const currentDeltaPoly = window.deltaPolymarket;
    const refDeltaPoly = runtime.refDeltaPolyAtEntry;
    const gapAlvo = runtime.gapAlvo ?? BINANCE_TRIGGER_DELTA_USD;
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
    if (alignedPolyMove <= -STOP_LOSS_POLY_DELTA) {
      this.logger.warn(
        `[Simulator:${accountId}] ⛔ STOP-LOSS: Polymarket moveu ${alignedPolyMove.toFixed(4)} contra ${position.outcomeSide}. Fechando.`,
      );
      await this.closePosition(state, orderbook, 'STOP_LOSS');
      return;
    }

    // ── Condições de saída por lucro ─────────────────────────────────────────
    if (alignedPolyMove > 0 && gapAlvo > 0) {
      const trackingPct = alignedPolyMove / gapAlvo;

      // Condição 3: Saída bônus — Polymarket acompanhou 100%+ do gap
      if (trackingPct >= SAIDA_BONUS_PCT) {
        this.logger.log(
          `[Simulator:${accountId}] 💰 SAÍDA BÔNUS: Polymarket acompanhou ${(trackingPct * 100).toFixed(1)}% do gap Binance.`,
        );
        await this.closePosition(state, orderbook, 'SAIDA_BONUS');
        return;
      }

      // Condição 4: Saída segura — Polymarket acompanhou SAIDA_SAFETY_PCT
      if (trackingPct >= SAIDA_SAFETY_PCT) {
        this.logger.log(
          `[Simulator:${accountId}] 🟢 SAÍDA SEGURA: Polymarket acompanhou ${(trackingPct * 100).toFixed(1)}% do gap Binance (>=${(SAIDA_SAFETY_PCT * 100).toFixed(0)}%).`,
        );
        await this.closePosition(state, orderbook, 'SAIDA_SEGURA');
        return;
      }
    }

    // Nenhuma condição de saída atingida — manter posição
    this.logger.debug(
      `[Simulator:${accountId}] Mantendo posição ${position.outcomeSide} | ` +
      `tracking=${gapAlvo > 0 ? ((alignedPolyMove / gapAlvo) * 100).toFixed(1) + '%' : 'n/a'} | ` +
      `alvo>=${(SAIDA_SAFETY_PCT * 100).toFixed(0)}%`,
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
  ): Promise<void> {
    const position = state.openPosition;
    if (!position) return;

    const liveEntry = orderbook.entries.find((e) => e.tokenId === position.tokenId);

    // Preço de saída: bestBid (o que o mercado paga por nós)
    // Fallback conservador se token não encontrado no orderbook
    const rawExitPrice = liveEntry?.bestBid ?? position.entryPrice * 0.97;
    const safeExitPrice = Number.isFinite(rawExitPrice) && rawExitPrice > 0
      ? rawExitPrice
      : position.entryPrice * 0.97;

    // Respeitar liquidez disponível no bid
    const maxSellable = liveEntry?.bidDepthTop5 ?? position.quantity;
    const soldQuantity = Math.min(position.quantity, maxSellable);

    const costBasis = soldQuantity * position.entryPrice;
    const proceeds = soldQuantity * safeExitPrice;
    const pnl = proceeds - costBasis;
    const nextBalance = Number((state.balanceUsdc + proceeds).toFixed(6));

    const nextState: SimulatorState = {
      ...state,
      balanceUsdc: nextBalance,
      openPosition: null,
      updatedAt: Date.now(),
    };

    const sellTrade: SimulatorTrade = {
      id: randomUUID(),
      accountId: state.accountId,
      side: 'SELL',
      outcomeSide: position.outcomeSide,
      marketId: position.marketId,
      tokenId: position.tokenId,
      stakeUsdc: costBasis,
      price: safeExitPrice,
      quantity: soldQuantity,
      realizedPnlUsdc: Number(pnl.toFixed(6)),
      balanceAfterUsdc: nextBalance,
      createdAt: Date.now(),
    };

    // Limpar TODAS as referências — sistema volta a analisar Binance no próximo ciclo
    const runtime = this.getOrCreateRuntime(state.accountId);
    runtime.lastCloseAtMs = Date.now();
    runtime.refDeltaBinance = null;       // próximo tick de entrada começa do zero
    runtime.refDeltaPolyAtEntry = null;   // limpar referência de saída
    runtime.gapAlvo = null;
    runtime.gapDirecao = null;

    await this.saveState(nextState);
    await this.appendTrade(state.accountId, sellTrade);

    const pnlStr = pnl >= 0 ? `+$${pnl.toFixed(4)}` : `-$${Math.abs(pnl).toFixed(4)}`;
    this.logger.log(
      `[Simulator:${state.accountId}] SELL (${closeReason}) | ` +
      `${position.outcomeSide} | exitPrice=$${safeExitPrice.toFixed(4)} | ` +
      `pnl=${pnlStr} | saldo=$${nextBalance.toFixed(4)}`,
    );
  }

  // ─────────────────────── Utilitários de runtime ───────────────────────────

  private buildCleanRuntime(): AccountRuntimeState {
    return {
      refDeltaBinance: null,
      refDeltaPolyAtEntry: null,
      gapAlvo: null,
      gapDirecao: null,
      lastMarketId: null,
      lastCloseAtMs: null,
    };
  }

  private resetRuntime(runtime: AccountRuntimeState, newMarketId: string): void {
    runtime.refDeltaBinance = null;
    runtime.refDeltaPolyAtEntry = null;
    runtime.gapAlvo = null;
    runtime.gapDirecao = null;
    runtime.lastMarketId = newMarketId;
    // lastCloseAtMs preservado — cooldown continua válido após troca de mercado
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
      const parsed = JSON.parse(raw) as SimulatorTrade[];
      if (!Array.isArray(parsed)) return [];

      const normalized = parsed
        .filter((t) => t && typeof t.id === 'string')
        .map((t) => ({
          ...t,
          outcomeSide: (t.outcomeSide === 'DOWN' ? 'DOWN' : 'UP') as 'UP' | 'DOWN',
        }));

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
    const raw = await this.redisService.get(this.stateKey(accountId));
    if (!raw) {
      const created = this.buildDefaultState(accountId);
      await this.saveState(created);
      return created;
    }

    try {
      const parsed = JSON.parse(raw) as SimulatorState;
      if (!parsed || typeof parsed.accountId !== 'string') {
        const recreated = this.buildDefaultState(accountId);
        await this.saveState(recreated);
        return recreated;
      }

      return {
        accountId,
        enabled: parsed.enabled,
        initialBalanceUsdc:
          Number.isFinite(parsed.initialBalanceUsdc) && parsed.initialBalanceUsdc > 0
            ? parsed.initialBalanceUsdc
            : INITIAL_BALANCE_USDC,
        maxStakeUsdc:
          Number.isFinite(parsed.maxStakeUsdc) && parsed.maxStakeUsdc > 0
            ? Math.min(parsed.maxStakeUsdc, MAX_STAKE_USDC)
            : MAX_STAKE_USDC,
        balanceUsdc:
          Number.isFinite(parsed.balanceUsdc) && parsed.balanceUsdc >= 0
            ? parsed.balanceUsdc
            : INITIAL_BALANCE_USDC,
        openPosition: parsed.openPosition
          ? {
              ...parsed.openPosition,
              outcomeSide: parsed.openPosition.outcomeSide === 'DOWN' ? 'DOWN' : 'UP',
            }
          : null,
        updatedAt: Number.isFinite(parsed.updatedAt) ? parsed.updatedAt : Date.now(),
      };
    } catch {
      const recreated = this.buildDefaultState(accountId);
      await this.saveState(recreated);
      return recreated;
    }
  }

  private buildDefaultState(accountId: string): SimulatorState {
    return {
      accountId,
      enabled: false,
      initialBalanceUsdc: INITIAL_BALANCE_USDC,
      maxStakeUsdc: MAX_STAKE_USDC,
      balanceUsdc: INITIAL_BALANCE_USDC,
      openPosition: null,
      updatedAt: Date.now(),
    };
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
      return parsed.filter((v) => typeof v === 'string' && v.length > 0);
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

      const entries = (p.entries as Record<string, unknown>[])
        .filter((e) => Boolean(e && typeof e === 'object'))
        .map((e) => ({
          tokenId: typeof e.tokenId === 'string' ? e.tokenId : '',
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
}
