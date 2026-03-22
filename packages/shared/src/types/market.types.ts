/**
 * market.types.ts — Tipos compartilhados de mercados
 *
 * Define as interfaces para mercados Polymarket e dados de preço
 */

/**
 * Mercado/contrato na Polymarket
 */
export interface Market {
  /**
   * ID único do mercado (condition ID)
   */
  id: string;

  /**
   * Slug único do mercado
   * Exemplo: "will-btc-be-higher-in-5-minutes-March-21-2026-1200-UTC"
   */
  slug: string;

  /**
   * Pergunta/descrição do mercado
   * Exemplo: "Will BTC be higher in 5 minutes?"
   */
  question: string;

  /**
   * Resultados possíveis
   * Exemplo: ["Yes", "No"] ou ["BTC Up", "BTC Down", "Stalled"]
   */
  outcomes: string[];

  /**
   * ID dos tokens correspondentes a cada outcome
   * Exemplo: [yesTokenId, noTokenId]
   */
  clobTokenIds: string[];

  /**
   * Preço de referência (momento de abertura)
   * Para BTC 5min: preço spot do BTC quando o mercado abriu
   */
  referencePrice?: number;

  /**
   * Timestamp de abertura
   */
  openedAt: number;

  /**
   * Timestamp de fechamento/resolução
   */
  closedAt?: number;

  /**
   * Resultado do mercado (0-indexed em outcomes)
   * Null = ainda não resolvido
   */
  resolvedOutcome?: number;

  /**
   * Tick size mínimo para preços nesse mercado
   */
  orderPriceMinTickSize: number;

  /**
   * Mínimo de tamanho para uma ordem
   */
  minSize: number;

  /**
   * Se o mercado permite negative risk (3+ outcomes)
   */
  negRisk: boolean;

  /**
   * Se o mercado é marcado como "series" (apenas informativo)
   */
  series?: boolean;

  /**
   * Tags do mercado
   * Exemplo: ["crypto", "bitcoin", "5min", "prediction"]
   */
  tags: string[];

  /**
   * Volume 24h
   */
  volume24h: number;

  /**
   * Juros abertos (open interest)
   */
  openInterest: number;

  /**
   * Última atualização de preço
   */
  lastUpdatedAt: number;
}

/**
 * Resumo rápido de um mercado para listagens
 */
export interface MarketSummary {
  /**
   * ID do mercado
   */
  id: string;

  /**
   * Pergunta
   */
  question: string;

  /**
   * Resultados possíveis
   */
  outcomes: string[];

  /**
   * Preço médio YES
   */
  yesPrice: number;

  /**
   * Preço médio NO
   */
  noPrice: number;

  /**
   * Spread (diferença entre best bid e best ask)
   */
  spread: number;

  /**
   * Timestamp de fechamento
   */
  closedAt: number;

  /**
   * Tempo restante em segundos
   */
  secondsRemaining: number;

  /**
   * Resolvido? true/false/null
   */
  resolved?: boolean;

  /**
   * Resultado (se resolvido)
   */
  resolvedOutcome?: number;
}

/**
 * Dados de orderbook de um token
 */
export interface OrderBook {
  /**
   * ID do token
   */
  tokenId: string;

  /**
   * Bids (compradores)
   * Cada nível: { price, amount }
   */
  bids: PriceLevel[];

  /**
   * Asks (vendedores)
   */
  asks: PriceLevel[];

  /**
   * Timestamp da captura
   */
  timestamp: number;
}

/**
 * Um nível de preço no orderbook
 */
export interface PriceLevel {
  /**
   * Preço (0.0 a 1.0)
   */
  price: number;

  /**
   * Quantidade no nível
   */
  amount: number;
}

/**
 * Histórico de preços para um token
 */
export interface PriceHistory {
  /**
   * ID do token
   */
  tokenId: string;

  /**
   * Candle de preço (1 minuto ou outro intervalo)
   */
  candles: PriceCandle[];

  /**
   * Intervalo dos candles (em segundos)
   * Exemplo: 60 = 1 minuto
   */
  intervalSeconds: number;
}

/**
 * Um candle/barra de preço
 */
export interface PriceCandle {
  /**
   * Timestamp de abertura
   */
  timestamp: number;

  /**
   * Preço de abertura
   */
  open: number;

  /**
   * Preço máximo
   */
  high: number;

  /**
   * Preço mínimo
   */
  low: number;

  /**
   * Preço de fechamento
   */
  close: number;

  /**
   * Volume em USDC
   */
  volume: number;
}

/**
 * Informações de preço consolidadas (midpoint, spread, etc.)
 */
export interface PriceInfo {
  /**
   * ID do token
   */
  tokenId: string;

  /**
   * Preço médio (midpoint entre bid e ask)
   */
  midpoint: number;

  /**
   * Melhor bid (maior comprador)
   */
  bestBid: number;

  /**
   * Melhor ask (menor vendedor)
   */
  bestAsk: number;

  /**
   * Spread em pontos base (ex: 150 = 1.5%)
   */
  spreadBps: number;

  /**
   * Preço do último trade
   */
  lastTradePrice: number;

  /**
   * Timestamp do último trade
   */
  lastTradeAt: number;

  /**
   * Volume 24h
   */
  volume24h: number;

  /**
   * Timestamp da captura
   */
  capturedAt: number;
}

/**
 * Configuração de fee para um token
 */
export interface FeeConfiguration {
  /**
   * ID do token
   */
  tokenId: string;

  /**
   * Taxa de fee em basis points (ex: 156 = 1.56%)
   */
  feeRateBps: number;

  /**
   * Se a estratégia maker tem desconto
   */
  makerDiscount?: number;

  /**
   * Timestamp da configuração
   */
  validAt: number;
}

/**
 * Critérios para buscar/filtrar mercados
 */
export interface MarketSearchCriteria {
  /**
   * Termo de busca na pergunta
   */
  query?: string;

  /**
   * Tags a filtrar
   */
  tags?: string[];

  /**
   * Apenas mercados resolvidos? Abertos? Todos?
   */
  status?: 'open' | 'closed' | 'resolved' | 'all';

  /**
   * Volume mínimo
   */
  minVolume?: number;

  /**
   * Duração máxima (em minutos)
   * Exemplo: 5 para apenas mercados de 5 minutos
   */
  maxDurationMinutes?: number;

  /**
   * Limite de resultados
   */
  limit?: number;

  /**
   * Offset para paginação
   */
  offset?: number;
}

