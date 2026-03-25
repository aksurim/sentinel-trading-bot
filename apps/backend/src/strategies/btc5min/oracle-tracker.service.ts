import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { RedisService } from '../../redis/redis.service';

/**
 * OracleTrackerService — múltiplas fontes de preço para BTC
 *
 * Conecta em 3 WebSockets (Binance, Bitstamp, Coinbase) e calcula preço
 * estimado Chainlink com pesos: Binance(50%) + Bitstamp(25%) + Coinbase(25%)
 */

interface PriceSourceData {
  price: number | null;
  lastUpdatedMs: number;
  isConnected: boolean;
  reconnectAttempts: number;
}

@Injectable()
export class OracleTrackerService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(OracleTrackerService.name);

  private binanceWs: WebSocket | null = null;
  private bitstampWs: WebSocket | null = null;
  private coinbaseWs: WebSocket | null = null;

  private binancePrice: PriceSourceData = { price: null, lastUpdatedMs: 0, isConnected: false, reconnectAttempts: 0 };
  private bitstampPrice: PriceSourceData = { price: null, lastUpdatedMs: 0, isConnected: false, reconnectAttempts: 0 };
  private coinbasePrice: PriceSourceData = { price: null, lastUpdatedMs: 0, isConnected: false, reconnectAttempts: 0 };

  private static readonly BINANCE_URL = 'wss://stream.binance.com:9443/stream?streams=btcusdt@trade';
  private static readonly BITSTAMP_URL = 'wss://ws.bitstamp.net';
  private static readonly COINBASE_URL = 'wss://advanced-trade-ws.coinbase.com';

  private static readonly RECONNECT_BACKOFF_MS = [1000, 2000, 4000, 8000, 15000, 30000];
  private static readonly REDIS_TTL_SECONDS = 30;

  private updateTimer: NodeJS.Timeout | null = null;
  private isRunning = false;

  constructor(private readonly redisService: RedisService) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.start();
  }

  async onApplicationShutdown(): Promise<void> {
    await this.stop();
  }

  async start(): Promise<void> {
    if (this.isRunning) {
      return;
    }

    this.isRunning = true;
    this.logger.log('OracleTrackerService iniciado.');

    // Iniciar conexões WS em paralelo
    await Promise.all([
      this.connectBinance(),
      this.connectBitstamp(),
      this.connectCoinbase(),
    ]);

    // Loop para calcular e publicar preço estimado a cada 5 segundos
    this.updateTimer = setInterval(() => {
      void this.updateOracleData();
    }, 5000);
  }

  async stop(): Promise<void> {
    this.isRunning = false;

    if (this.updateTimer) {
      clearInterval(this.updateTimer);
      this.updateTimer = null;
    }

    this.disconnectBinance();
    this.disconnectBitstamp();
    this.disconnectCoinbase();

    this.logger.log('OracleTrackerService parado.');
  }

  /**
   * Conectar no Binance WS
   */
  private async connectBinance(): Promise<void> {
    if (this.binanceWs) {
      return;
    }

    try {
      this.binanceWs = new WebSocket(OracleTrackerService.BINANCE_URL);

      this.binanceWs.onopen = () => {
        this.binancePrice.isConnected = true;
        this.binancePrice.reconnectAttempts = 0;
        this.logger.log('[Binance] Conexão WebSocket estabelecida.');
      };

      this.binanceWs.onmessage = (event: MessageEvent) => {
        try {
          const data = JSON.parse(event.data as string);
          if (data.data?.c) {
            const price = parseFloat(data.data.c);
            if (!isNaN(price) && price > 0) {
              this.binancePrice.price = price;
              this.binancePrice.lastUpdatedMs = Date.now();
            }
          }
        } catch (error) {
          this.logger.error(`[Binance] Erro ao parsear mensagem: ${error instanceof Error ? error.message : String(error)}`);
        }
      };

      this.binanceWs.onerror = (error: Event) => {
        this.logger.error(`[Binance] Erro WebSocket: ${error}`);
      };

      this.binanceWs.onclose = () => {
        this.binancePrice.isConnected = false;
        this.binanceWs = null;
        this.logger.warn('[Binance] Conexão fechada. Tentando reconectar...');
        void this.reconnectBinance();
      };
    } catch (error) {
      this.logger.error(
        `[Binance] Erro ao conectar: ${error instanceof Error ? error.message : String(error)}`,
      );
      void this.reconnectBinance();
    }
  }

  private async reconnectBinance(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    this.binancePrice.reconnectAttempts = Math.min(
      this.binancePrice.reconnectAttempts + 1,
      OracleTrackerService.RECONNECT_BACKOFF_MS.length - 1,
    );

    const delayMs = OracleTrackerService.RECONNECT_BACKOFF_MS[this.binancePrice.reconnectAttempts];
    this.logger.log(`[Binance] Reconectando em ${delayMs}ms (tentativa ${this.binancePrice.reconnectAttempts + 1})...`);

    await new Promise((resolve) => setTimeout(resolve, delayMs));
    await this.connectBinance();
  }

  private disconnectBinance(): void {
    if (this.binanceWs) {
      this.binanceWs.close();
      this.binanceWs = null;
    }
  }

  /**
   * Conectar no Bitstamp WS
   */
  private async connectBitstamp(): Promise<void> {
    if (this.bitstampWs) {
      return;
    }

    try {
      this.bitstampWs = new WebSocket(OracleTrackerService.BITSTAMP_URL);

      this.bitstampWs.onopen = () => {
        this.bitstampPrice.isConnected = true;
        this.bitstampPrice.reconnectAttempts = 0;
        this.logger.log('[Bitstamp] Conexão WebSocket estabelecida.');

        // Subscrever ao canal de trade BTC/USD
        const subscribeMsg = {
          event: 'bts:subscribe',
          data: {
            channel: 'live_trades_btcusd',
          },
        };
        this.bitstampWs?.send(JSON.stringify(subscribeMsg));
      };

      this.bitstampWs.onmessage = (event: MessageEvent) => {
        try {
          const data = JSON.parse(event.data as string);
          if (data.data?.price) {
            const price = parseFloat(data.data.price);
            if (!isNaN(price) && price > 0) {
              this.bitstampPrice.price = price;
              this.bitstampPrice.lastUpdatedMs = Date.now();
            }
          }
        } catch (error) {
          this.logger.debug(`[Bitstamp] Erro ao parsear mensagem: ${error instanceof Error ? error.message : String(error)}`);
        }
      };

      this.bitstampWs.onerror = (error: Event) => {
        this.logger.error(`[Bitstamp] Erro WebSocket: ${error}`);
      };

      this.bitstampWs.onclose = () => {
        this.bitstampPrice.isConnected = false;
        this.bitstampWs = null;
        this.logger.warn('[Bitstamp] Conexão fechada. Tentando reconectar...');
        void this.reconnectBitstamp();
      };
    } catch (error) {
      this.logger.error(
        `[Bitstamp] Erro ao conectar: ${error instanceof Error ? error.message : String(error)}`,
      );
      void this.reconnectBitstamp();
    }
  }

  private async reconnectBitstamp(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    this.bitstampPrice.reconnectAttempts = Math.min(
      this.bitstampPrice.reconnectAttempts + 1,
      OracleTrackerService.RECONNECT_BACKOFF_MS.length - 1,
    );

    const delayMs = OracleTrackerService.RECONNECT_BACKOFF_MS[this.bitstampPrice.reconnectAttempts];
    this.logger.log(`[Bitstamp] Reconectando em ${delayMs}ms (tentativa ${this.bitstampPrice.reconnectAttempts + 1})...`);

    await new Promise((resolve) => setTimeout(resolve, delayMs));
    await this.connectBitstamp();
  }

  private disconnectBitstamp(): void {
    if (this.bitstampWs) {
      this.bitstampWs.close();
      this.bitstampWs = null;
    }
  }

  /**
   * Conectar no Coinbase WS
   */
  private async connectCoinbase(): Promise<void> {
    if (this.coinbaseWs) {
      return;
    }

    try {
      this.coinbaseWs = new WebSocket(OracleTrackerService.COINBASE_URL);

      this.coinbaseWs.onopen = () => {
        this.coinbasePrice.isConnected = true;
        this.coinbasePrice.reconnectAttempts = 0;
        this.logger.log('[Coinbase] Conexão WebSocket estabelecida.');

        // Alguns ambientes aceitam formatos diferentes de subscrição; enviamos ambos.
        const subscribeMessages = [
          {
            type: 'subscribe',
            product_ids: ['BTC-USD'],
            channel: 'ticker',
          },
          {
            type: 'subscribe',
            product_ids: ['BTC-USD'],
            channels: ['ticker'],
          },
        ];

        for (const message of subscribeMessages) {
          this.coinbaseWs?.send(JSON.stringify(message));
        }
      };

      this.coinbaseWs.onmessage = (event: MessageEvent) => {
        try {
          const data = JSON.parse(event.data as string);

          // Formato simples: { type: 'ticker', price: '...' }
          if (data && typeof data === 'object' && 'price' in data) {
            const price = parseFloat(String(data.price));
            if (!isNaN(price) && price > 0) {
              this.coinbasePrice.price = price;
              this.coinbasePrice.lastUpdatedMs = Date.now();
              return;
            }
          }

          // Formato Advanced Trade: { events: [{ tickers: [{ price: '...' }] }] }
          if (
            data &&
            typeof data === 'object' &&
            Array.isArray((data as { events?: unknown[] }).events)
          ) {
            const events = (data as { events: Array<{ tickers?: Array<{ price?: string }> }> }).events;
            for (const eventItem of events) {
              const tickers = eventItem.tickers;
              if (!Array.isArray(tickers)) {
                continue;
              }

              for (const ticker of tickers) {
                if (!ticker?.price) {
                  continue;
                }

                const price = parseFloat(ticker.price);
                if (!isNaN(price) && price > 0) {
                  this.coinbasePrice.price = price;
                  this.coinbasePrice.lastUpdatedMs = Date.now();
                  return;
                }
              }
            }
          }
        } catch (error) {
          this.logger.debug(`[Coinbase] Erro ao parsear mensagem: ${error instanceof Error ? error.message : String(error)}`);
        }
      };

      this.coinbaseWs.onerror = (error: Event) => {
        this.logger.error(`[Coinbase] Erro WebSocket: ${error}`);
      };

      this.coinbaseWs.onclose = () => {
        this.coinbasePrice.isConnected = false;
        this.coinbaseWs = null;
        this.logger.warn('[Coinbase] Conexão fechada. Tentando reconectar...');
        void this.reconnectCoinbase();
      };
    } catch (error) {
      this.logger.error(
        `[Coinbase] Erro ao conectar: ${error instanceof Error ? error.message : String(error)}`,
      );
      void this.reconnectCoinbase();
    }
  }

  private async reconnectCoinbase(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    this.coinbasePrice.reconnectAttempts = Math.min(
      this.coinbasePrice.reconnectAttempts + 1,
      OracleTrackerService.RECONNECT_BACKOFF_MS.length - 1,
    );

    const delayMs = OracleTrackerService.RECONNECT_BACKOFF_MS[this.coinbasePrice.reconnectAttempts];
    this.logger.log(`[Coinbase] Reconectando em ${delayMs}ms (tentativa ${this.coinbasePrice.reconnectAttempts + 1})...`);

    await new Promise((resolve) => setTimeout(resolve, delayMs));
    await this.connectCoinbase();
  }

  private disconnectCoinbase(): void {
    if (this.coinbaseWs) {
      this.coinbaseWs.close();
      this.coinbaseWs = null;
    }
  }

  /**
   * Atualizar dados do Oracle no Redis
   */
  private async updateOracleData(): Promise<void> {
    // Calcular preço estimado (Chainlink-like): Binance(50%) + Bitstamp(25%) + Coinbase(25%)
    const estimatedPrice = this.calculateEstimatedPrice();
    const updateProbability = this.calculateUpdateProbability();

    if (estimatedPrice !== null) {
      try {
        // Publicar preço estimado
        await this.redisService.setex(
          'oracle:estimated_price',
          OracleTrackerService.REDIS_TTL_SECONDS,
          JSON.stringify({
            price: estimatedPrice,
            timestamp: Date.now(),
            sources: {
              binance: this.binancePrice.price,
              bitstamp: this.bitstampPrice.price,
              coinbase: this.coinbasePrice.price,
            },
          }),
        );

        // Publicar probabilidade de atualização (quando devemos esperar novas actualizações)
        await this.redisService.setex(
          'oracle:update_probability',
          OracleTrackerService.REDIS_TTL_SECONDS,
          JSON.stringify({
            probability: updateProbability,
            timestamp: Date.now(),
            connectedSources: this.getConnectedSourceCount(),
          }),
        );

        this.logger.debug(
          `Oracle atualizado: preço=$${estimatedPrice.toFixed(2)}, fontes conectadas=${this.getConnectedSourceCount()}`,
        );
      } catch (error) {
        this.logger.error(
          `Erro ao publicar dados do Oracle no Redis: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }

  /**
   * Calcular preço estimado usando pesos
   */
  private calculateEstimatedPrice(): number | null {
    const binanceValid = this.binancePrice.price !== null && this.isFresh(this.binancePrice.lastUpdatedMs);
    const bitstampValid = this.bitstampPrice.price !== null && this.isFresh(this.bitstampPrice.lastUpdatedMs);
    const coinbaseValid = this.coinbasePrice.price !== null && this.isFresh(this.coinbasePrice.lastUpdatedMs);

    // Se nenhuma fonte válida, retornar null
    if (!binanceValid && !bitstampValid && !coinbaseValid) {
      return null;
    }

    let totalWeight = 0;
    let weightedSum = 0;

    // Binance: 50%
    if (binanceValid) {
      weightedSum += (this.binancePrice.price ?? 0) * 0.5;
      totalWeight += 0.5;
    }

    // Bitstamp: 25%
    if (bitstampValid) {
      weightedSum += (this.bitstampPrice.price ?? 0) * 0.25;
      totalWeight += 0.25;
    }

    // Coinbase: 25%
    if (coinbaseValid) {
      weightedSum += (this.coinbasePrice.price ?? 0) * 0.25;
      totalWeight += 0.25;
    }

    // Se temos pelo menos uma fonte, normalizamos pelos pesos disponíveis
    if (totalWeight > 0) {
      return weightedSum / totalWeight;
    }

    return null;
  }

  /**
   * Calcular probabilidade de atualização: quanto maior o número de fontes
   * conectadas e frescas, maior a probabilidade
   */
  private calculateUpdateProbability(): number {
    let probability = 0;

    if (this.isFresh(this.binancePrice.lastUpdatedMs)) {
      probability += 0.5;
    }

    if (this.isFresh(this.bitstampPrice.lastUpdatedMs)) {
      probability += 0.25;
    }

    if (this.isFresh(this.coinbasePrice.lastUpdatedMs)) {
      probability += 0.25;
    }

    return Math.min(probability, 1.0);
  }

  /**
   * Verificar se dado está fresco (< 10 segundos)
   */
  private isFresh(lastUpdatedMs: number): boolean {
    return lastUpdatedMs > 0 && Date.now() - lastUpdatedMs < 10_000;
  }

  /**
   * Contar quantas fontes estão conectadas e com dados frescos
   */
  private getConnectedSourceCount(): number {
    let count = 0;
    if (this.binancePrice.isConnected && this.isFresh(this.binancePrice.lastUpdatedMs)) count++;
    if (this.bitstampPrice.isConnected && this.isFresh(this.bitstampPrice.lastUpdatedMs)) count++;
    if (this.coinbasePrice.isConnected && this.isFresh(this.coinbasePrice.lastUpdatedMs)) count++;
    return count;
  }

  /**
   * Método público para obter dados do Oracle (pode ser usado em estratégias)
   */
  public async getOracleData(): Promise<{
    estimatedPrice: number | null;
    updateProbability: number;
    connectedSources: number;
    sourcePrices: {
      binance: number | null;
      bitstamp: number | null;
      coinbase: number | null;
    };
  }> {
    const estimatedPrice = this.calculateEstimatedPrice();
    const updateProbability = this.calculateUpdateProbability();

    return {
      estimatedPrice,
      updateProbability,
      connectedSources: this.getConnectedSourceCount(),
      sourcePrices: {
        binance: this.binancePrice.price,
        bitstamp: this.bitstampPrice.price,
        coinbase: this.coinbasePrice.price,
      },
    };
  }
}


