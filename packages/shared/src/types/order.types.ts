/**
 * order.types.ts — Tipos compartilhados de ordens
 *
 * Define as interfaces para ordens Polymarket, respostas da API e status
 */

/**
 * Status de uma ordem
 */
export type OrderStatus = 'PENDING' | 'OPEN' | 'FILLED' | 'CANCELLED' | 'FAILED' | 'EXPIRED';

/**
 * Tipo de assinatura EIP-712
 */
export type SignatureType = 'EOA' | 'PROXY' | 'GNOSIS_SAFE';

/**
 * Objeto de ordem para criar na Polymarket
 *
 * Baseado no schema da API `/order` do CLOB
 */
export interface CreateOrderRequest {
  /**
   * Endereço que funde a ordem (wallet ou proxy)
   */
  maker: string;

  /**
   * Endereço que assina a ordem (pode ser EOA ou contrato)
   */
  signer: string;

  /**
   * Endereço do taker (geralmente o exchange)
   */
  taker: string;

  /**
   * ID do token a comprar/vender
   */
  tokenId: string;

  /**
   * Quantidade que o maker oferece (em unidades de 6 decimais para USDC)
   * Exemplo: 50 USDC = "50000000"
   */
  makerAmount: string;

  /**
   * Quantidade que o taker oferece em troca
   */
  takerAmount: string;

  /**
   * 'BUY' = comprar o token (taker paga em USDC)
   * 'SELL' = vender o token (taker recebe USDC)
   */
  side: 'BUY' | 'SELL';

  /**
   * Timestamp de expiração da ordem (unix segundos)
   */
  expiration: number;

  /**
   * Nonce para evitar replay attacks
   * Pode ser "0" para ordens de mercado
   */
  nonce: string;

  /**
   * Taxa de fee em basis points (ex: 156 = 1.56%)
   * Deve ser buscado dinamicamente via GET /fee-rate
   */
  feeRateBps: number;

  /**
   * Assinatura EIP-712 da ordem
   */
  signature: string;

  /**
   * Salt para garantir unicidade (número aleatório)
   */
  salt: string;

  /**
   * Tipo de assinatura
   * 0 = EOA (Externally Owned Account)
   * 1 = Proxy
   * 2 = Gnosis Safe
   */
  signatureType: number;

  /**
   * Para mercados com `negRisk: true`
   */
  negRisk?: boolean;
}

/**
 * Resposta da API ao criar uma ordem
 */
export interface CreateOrderResponse {
  /**
   * ID da ordem retornado pela Polymarket
   */
  orderID: string;

  /**
   * Status imediato da ordem
   * "matched" = foi preenchida imediatamente
   * "live" = ficou aguardando no orderbook
   */
  status: 'matched' | 'live';

  /**
   * Transação hash (se houver operação on-chain)
   */
  transactionHash?: string;
}

/**
 * Ordem aberta ou histórica do usuário
 */
export interface Order {
  /**
   * ID único da ordem na Polymarket
   */
  id: string;

  /**
   * ID da conta (para rastreamento interno)
   */
  accountId: string;

  /**
   * ID do mercado
   */
  marketId: string;

  /**
   * ID do token
   */
  tokenId: string;

  /**
   * Lado: BUY ou SELL
   */
  side: 'BUY' | 'SELL';

  /**
   * Preço de entrada (0.0 a 1.0)
   */
  price: number;

  /**
   * Quantidade comprada/vendida em unidades
   */
  size: number;

  /**
   * Status atual da ordem
   */
  status: OrderStatus;

  /**
   * Fee pago/a pagar em USDC
   */
  fee: number;

  /**
   * Timestamp de criação
   */
  createdAt: number;

  /**
   * Timestamp de preenchimento (se aplicável)
   */
  filledAt?: number;

  /**
   * Timestamp de cancelamento (se aplicável)
   */
  cancelledAt?: number;
}

/**
 * Parâmetros para cancelar uma ordem
 */
export interface CancelOrderRequest {
  /**
   * ID da ordem a cancelar
   */
  orderId: string;

  /**
   * Endereço que assina o cancelamento
   */
  signer: string;

  /**
   * Timestamp de expiração do pedido de cancelamento
   */
  expiration: number;

  /**
   * Nonce para evitar replay
   */
  nonce: string;

  /**
   * Assinatura EIP-712
   */
  signature: string;

  /**
   * Tipo de assinatura
   */
  signatureType: number;
}

/**
 * Resposta ao cancelar uma ordem
 */
export interface CancelOrderResponse {
  /**
   * ID da ordem cancelada
   */
  orderID: string;

  /**
   * Confirmação de sucesso
   */
  success: boolean;

  /**
   * Hash da transação (se on-chain)
   */
  transactionHash?: string;
}

/**
 * Info de preço e fee de um token
 */
export interface TokenPricingInfo {
  /**
   * ID do token
   */
  tokenId: string;

  /**
   * Preço atual (0.0 a 1.0)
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
   * Spread entre bid e ask
   */
  spread: number;

  /**
   * Tick size mínimo para esse token
   */
  tickSize: number;

  /**
   * Taxa de fee em basis points
   */
  feeRateBps: number;
}

