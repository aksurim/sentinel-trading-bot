import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { RedisService } from '../redis/redis.service';

/**
 * Interface mínima de TradingSignal para o SignalBus
 * (a interface completa está em packages/shared/src/types/signal.types.ts)
 */
interface TradingSignal {
  id: string;
  strategyId: string;
  accountId: string;
  marketId: string;
  tokenId: string;
  side: 'BUY_YES' | 'BUY_NO';
  strength: number;
  expiresAt: number;
  [key: string]: unknown;
}

/**
 * SignalBusService - Event Bus para sinais de trading
 *
 * Responsável por:
 * - Publicar sinais de trading em canais Redis
 * - Subscrever handlers a sinais específicos por conta
 * - Broadcast de sinais para múltiplas contas
 *
 * Canais Redis:
 * - `signals:{accountId}` → sinais específicos da conta
 * - `signals:broadcast` → sinais broadcast para todas as contas
 */
@Injectable()
export class SignalBusService implements OnModuleInit {
  private readonly logger = new Logger('SignalBusService');
  private subscriptions: Map<string, Set<(signal: TradingSignal) => void>> = new Map();

  constructor(private readonly redisService: RedisService) {}

  onModuleInit() {
    this.logger.log('SignalBusService inicializado');
  }

  /**
   * Publicar sinal para uma conta específica
   * Persiste no Redis por 30 segundos para auditoria
   */
  async publish(signal: TradingSignal): Promise<void> {
    if (!signal.accountId) {
      this.logger.warn('Signal sem accountId, ignorando');
      return;
    }

    const channel = `signals:${signal.accountId}`;
    const signalJson = JSON.stringify(signal);

    try {
      // Persistir no Redis por 30s (auditoria)
      await this.redisService.set(channel, signalJson, 30);

      // Log do sinal
      this.logger.debug(
        `[${signal.accountId}] Sinal publicado: ${signal.type} | ` +
        `Confiança: ${signal.strength} | Mercado: ${signal.marketId}`
      );

      // Chamar handlers locais (para subscribers dentro do mesmo processo)
      const handlers = this.subscriptions.get(channel) || new Set();
      handlers.forEach(handler => {
        try {
          handler(signal);
        } catch (error) {
          this.logger.error(
            `Erro ao executar handler para ${channel}: ${error.message}`
          );
        }
      });
    } catch (error) {
      this.logger.error(`Falha ao publicar sinal no Redis: ${error.message}`);
    }
  }

  /**
   * Publicar sinal para TODAS as contas ativas
   * Útil para sinais globais que não dependem de conta específica
   */
  async publishToAll(signal: TradingSignal): Promise<void> {
    const channel = 'signals:broadcast';
    const signalJson = JSON.stringify(signal);

    try {
      // Persistir no Redis por 30s
      await this.redisService.set(channel, signalJson, 30);

      this.logger.debug(
        `[BROADCAST] Sinal publicado: ${signal.type} | Confiança: ${signal.strength}`
      );

      // Chamar handlers locais
      const handlers = this.subscriptions.get(channel) || new Set();
      handlers.forEach(handler => {
        try {
          handler(signal);
        } catch (error) {
          this.logger.error(
            `Erro ao executar handler para broadcast: ${error.message}`
          );
        }
      });
    } catch (error) {
      this.logger.error(`Falha ao publicar broadcast: ${error.message}`);
    }
  }

  /**
   * Subscrever a sinais de uma conta específica
   * Handler é chamado imediatamente quando sinal é publicado
   */
  subscribe(accountId: string, handler: (signal: TradingSignal) => void): () => void {
    const channel = `signals:${accountId}`;

    // Se ainda não temos handlers para este canal, criar Set
    if (!this.subscriptions.has(channel)) {
      this.subscriptions.set(channel, new Set());
    }

    // Adicionar handler
    const handlers = this.subscriptions.get(channel)!;
    handlers.add(handler);

    this.logger.debug(`Handler registrado para ${channel}`);

    // Retornar função de unsubscribe
    return () => {
      handlers.delete(handler);
      if (handlers.size === 0) {
        this.subscriptions.delete(channel);
      }
      this.logger.debug(`Handler removido de ${channel}`);
    };
  }

  /**
   * Subscrever a broadcast de sinais (todas as contas)
   */
  subscribeBroadcast(handler: (signal: TradingSignal) => void): () => void {
    const channel = 'signals:broadcast';

    if (!this.subscriptions.has(channel)) {
      this.subscriptions.set(channel, new Set());
    }

    const handlers = this.subscriptions.get(channel)!;
    handlers.add(handler);

    this.logger.debug(`Handler registrado para broadcast`);

    return () => {
      handlers.delete(handler);
      if (handlers.size === 0) {
        this.subscriptions.delete(channel);
      }
      this.logger.debug(`Handler removido de broadcast`);
    };
  }

  /**
   * Obter número de handlers registrados (para testes)
   */
  getSubscriptionCount(accountId?: string): number {
    if (accountId) {
      const channel = `signals:${accountId}`;
      return this.subscriptions.get(channel)?.size || 0;
    }
    return Array.from(this.subscriptions.values()).reduce(
      (sum, handlers) => sum + handlers.size,
      0
    );
  }

  /**
   * Limpar todos os subscriptions (para shutdown)
   */
  clearAllSubscriptions(): void {
    this.subscriptions.clear();
    this.logger.debug('Todos os subscriptions foram limpos');
  }
}

