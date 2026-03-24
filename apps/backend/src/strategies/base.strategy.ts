import { Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';

export abstract class BaseStrategy implements OnApplicationBootstrap, OnApplicationShutdown {
  private loopTimer: NodeJS.Timeout | null = null;
  private isRunning = false;

  protected constructor(
    private readonly strategyName: string,
    private readonly intervalMs: number,
    protected readonly logger: Logger,
  ) {}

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
    this.logger.log(`${this.strategyName} iniciada.`);

    await this.safeExecuteCycle();
    this.loopTimer = setInterval(() => {
      void this.safeExecuteCycle();
    }, this.intervalMs);
  }

  async stop(): Promise<void> {
    this.isRunning = false;

    if (this.loopTimer) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }

    this.logger.log(`${this.strategyName} parada.`);
  }

  protected isStrategyRunning(): boolean {
    return this.isRunning;
  }

  protected abstract executeCycle(): Promise<void>;

  private async safeExecuteCycle(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    try {
      await this.executeCycle();
    } catch (error) {
      this.logger.error(
        `${this.strategyName} falhou no ciclo: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}

