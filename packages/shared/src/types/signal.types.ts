/**
 * signal.types.ts — Tipos compartilhados do sistema de sinais
 *
 * Define as interfaces de TradingSignal e SignalResult usadas
 * entre estratégias, Signal Bus, Risk Service e Executor Service.
 */

/**
 * Direção/ação do sinal de trading
 */
export type SignalDirection = 'UP' | 'DOWN' | 'BUY_YES' | 'BUY_NO' | 'SKIP';

/**
 * Tipo de ordem
 */
export type OrderType = 'FOK' | 'GTC' | 'FAK';

/**
 * Sinal de trading gerado por uma estratégia
 *
 * Fluxo: Estratégia → TradingSignal → SignalBus → RiskService → ExecutorService → Database
 */
export interface TradingSignal {
  /**
   * Identificador único do sinal (UUID)
   */
  id: string;

  /**
   * Estratégia que gerou o sinal
   * Exemplos: "btc5min" | "yesno_arb" | "market_maker" | "news_sentiment"
   */
  strategyId: string;

  /**
   * Conta Polymarket que deve executar a ordem
   */
  accountId: string;

  /**
   * ID do mercado (condition ID na Polymarket)
   */
  marketId: string;

  /**
   * ID do token a comprar (YES ou NO token ID)
   */
  tokenId: string;

  /**
   * Direção do sinal
   */
  direction: SignalDirection;

  /**
   * Confiança do sinal entre 0.0 e 1.0
   * Exemplo: 0.75 = 75% de confiança
   */
  confidence: number;

  /**
   * Tamanho sugerido em USDC para investir
   */
  suggestedSize: number;

  /**
   * Preço máximo a pagar pelo token (0.0 a 1.0)
   */
  suggestedPrice: number;

  /**
   * Tipo de ordem
   * FOK = Fill or Kill (imediato ou não)
   * GTC = Good Till Canceled (fica no livro até cancelar)
   * FAK = Fill and Kill (preenche o máximo possível, cancela o resto)
   */
  orderType: OrderType;

  /**
   * Dados adicionais do sinal para logging e análise
   * Exemplo: { lag_percentage: 0.25, rsi_value: 67.5, ...}
   */
  metadata: Record<string, unknown>;

  /**
   * Timestamp de expiração do sinal (unix em millisegundos)
   * Sinais expirados são rejeitados pelo RiskService
   */
  expiresAt: number;

  /**
   * Timestamp de criação do sinal (unix em millisegundos)
   */
  createdAt: number;
}

/**
 * Resultado da execução de um sinal
 *
 * Retornado pelo ExecutorService após tentar executar a ordem
 */
export interface SignalResult {
  /**
   * ID do sinal que foi processado
   */
  signalId: string;

  /**
   * Status final da execução
   */
  status: 'EXECUTED' | 'REJECTED' | 'EXPIRED' | 'RISK_BLOCKED';

  /**
   * ID da ordem criada (se executada com sucesso)
   */
  orderId?: string;

  /**
   * Motivo da rejeição (se não executada)
   * Exemplo: "Daily loss limit exceeded" | "Position already open for this market"
   */
  reason?: string;
}

