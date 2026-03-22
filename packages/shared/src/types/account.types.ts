/**
 * account.types.ts — Tipos compartilhados de contas
 *
 * Define as interfaces para contas Polymarket e configurações de estratégias
 */

/**
 * Tipo de assinatura da conta
 */
export type SignatureTypeEnum = 'EOA' | 'PROXY' | 'GNOSIS_SAFE';

/**
 * Conta Polymarket gerenciada pelo Sentinel
 */
export interface Account {
  /**
   * ID único da conta (gerado pelo sistema)
   */
  id: string;

  /**
   * Nome descritivo da conta
   * Exemplo: "Conta Principal" | "Bot secundário"
   */
  name: string;

  /**
   * Endereço da wallet Polymarket
   */
  walletAddress: string;

  /**
   * Endereço que assina as ordens
   * Pode ser diferente da wallet se usando proxy
   */
  signerAddress: string;

  /**
   * Tipo de assinatura
   * 0 = EOA (Externally Owned Account)
   * 1 = Proxy
   * 2 = Gnosis Safe
   */
  signatureType: number;

  /**
   * Flag indicando se a conta está ativa/rodando
   */
  isActive: boolean;

  /**
   * Timestamp de criação da conta
   */
  createdAt: number;

  /**
   * Timestamp de última atualização
   */
  updatedAt: number;
}

/**
 * Resposta ao criar uma nova conta (sem expor private key)
 */
export interface CreateAccountResponse {
  /**
   * ID da conta criada
   */
  id: string;

  /**
   * Nome da conta
   */
  name: string;

  /**
   * Endereço truncado para visualização (ex: 0x1234...5678)
   */
  addressTruncated: string;

  /**
   * Tipo de assinatura configurado
   */
  signatureType: number;

  /**
   * Confirmação de sucesso
   */
  success: boolean;

  /**
   * Mensagem de retorno
   */
  message: string;
}

/**
 * Credenciais L1→L2 derivadas de uma conta
 * (usadas internamente, nunca enviadas ao frontend)
 */
export interface DerivedCredentials {
  /**
   * API Key derivada via L1
   */
  apiKey: string;

  /**
   * Secret derivado via L1
   */
  secret: string;

  /**
   * Passphrase derivada via L1
   */
  passphrase: string;

  /**
   * Timestamp de derivação
   */
  derivedAt: number;
}

/**
 * Configuração de uma estratégia para uma conta específica
 */
export interface AccountStrategy {
  /**
   * ID único da configuração
   */
  id: string;

  /**
   * ID da conta
   */
  accountId: string;

  /**
   * ID da estratégia
   * Exemplos: "btc5min" | "yesno_arb" | "market_maker" | "news_sentiment"
   */
  strategyId: string;

  /**
   * Se a estratégia está ativa para essa conta
   */
  isEnabled: boolean;

  /**
   * Configurações específicas da estratégia em JSON
   * Exemplo: { minConfidence: 0.65, maxSize: 50, ... }
   */
  config: Record<string, unknown>;

  /**
   * Timestamp de criação
   */
  createdAt: number;

  /**
   * Timestamp de última atualização
   */
  updatedAt: number;
}

/**
 * Resumo da conta para exibir na dashboard
 */
export interface AccountSummary {
  /**
   * ID da conta
   */
  id: string;

  /**
   * Nome descritivo
   */
  name: string;

  /**
   * Endereço truncado
   */
  addressTruncated: string;

  /**
   * Saldo atual em USDC na wallet
   */
  balanceUSDC: number;

  /**
   * PnL total desde início
   */
  totalPnL: number;

  /**
   * PnL hoje
   */
  todayPnL: number;

  /**
   * Total de trades executados
   */
  totalTrades: number;

  /**
   * Win rate (0.0 a 1.0)
   */
  winRate: number;

  /**
   * Número de posições abertas
   */
  openPositions: number;

  /**
   * Estratégias ativas nessa conta
   */
  activeStrategies: string[];

  /**
   * Status: "ACTIVE" | "INACTIVE" | "PAUSED"
   */
  status: 'ACTIVE' | 'INACTIVE' | 'PAUSED';

  /**
   * Última atividade (timestamp)
   */
  lastActivityAt: number;
}

/**
 * Dados de uma transação/heartbeat com a Polymarket
 */
export interface PolymarketTransaction {
  /**
   * ID único da transação
   */
  id: string;

  /**
   * ID da conta
   */
  accountId: string;

  /**
   * Tipo: "ORDER" | "CANCEL" | "HEARTBEAT" | "DERIVATIVE"
   */
  type: 'ORDER' | 'CANCEL' | 'HEARTBEAT' | 'DERIVATIVE';

  /**
   * Status da transação
   */
  status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'TIMEOUT';

  /**
   * Dados enviados para a API
   */
  requestData: Record<string, unknown>;

  /**
   * Resposta recebida da API
   */
  responseData: Record<string, unknown>;

  /**
   * Mensagem de erro (se houver)
   */
  errorMessage?: string;

  /**
   * Timestamp de envio
   */
  sentAt: number;

  /**
   * Timestamp de resposta
   */
  respondedAt?: number;
}

