import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClobService } from '../polymarket/clob.service';
import { PrismaService } from '../database/prisma.service';

interface ActiveHeartbeatLoop {
  accountId: string;
  intervalId: NodeJS.Timeout;
  heartbeatId: string;
  lastSentAt: number;
  consecutiveErrors: number;
}

@Injectable()
export class HeartbeatService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(HeartbeatService.name);
  private readonly heartbeatLoops = new Map<string, ActiveHeartbeatLoop>();
  private readonly HEARTBEAT_INTERVAL_MS = 5000; // 5 segundos
  private readonly MAX_CONSECUTIVE_ERRORS = 3;
  private readonly WARN_MISSING_HEARTBEAT_ID_THROTTLE_MS = 60_000;
  private isRunning = false;
  private readonly lastWarnMissingHeartbeatIdByAccount = new Map<string, number>();

  constructor(
    private readonly configService: ConfigService,
    private readonly clobService: ClobService,
    private readonly prismaService: PrismaService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.start();
  }

  async onApplicationShutdown(): Promise<void> {
    await this.stop();
  }

  async start(): Promise<void> {
    this.isRunning = true;
    this.logger.log('HeartbeatService iniciado');

    // Iniciar loops de heartbeat para todas as contas ativas
    await this.initializeAllActiveAccounts();
  }

  async stop(): Promise<void> {
    this.isRunning = false;
    this.logger.log('Parando todos os loops de heartbeat');

    // Parar todos os loops em progresso
    for (const [accountId, loop] of this.heartbeatLoops.entries()) {
      clearInterval(loop.intervalId);
      this.heartbeatLoops.delete(accountId);
      this.logger.log(`Loop de heartbeat parado para conta: ${accountId}`);
    }
  }

  async startHeartbeatLoop(accountId: string): Promise<void> {
    if (!this.isRunning) {
      this.logger.warn(`HeartbeatService não está rodando. Não iniciando loop para ${accountId}`);
      return;
    }

    // Se já existe loop ativo, retornar
    if (this.heartbeatLoops.has(accountId)) {
      this.logger.warn(`Loop de heartbeat já existe para conta: ${accountId}`);
      return;
    }

    this.logger.log(`Iniciando loop de heartbeat para conta: ${accountId}`);

    const intervalId = setInterval(() => {
      void this.sendHeartbeat(accountId);
    }, this.HEARTBEAT_INTERVAL_MS);

    const loop: ActiveHeartbeatLoop = {
      accountId,
      intervalId,
      heartbeatId: '', // Vazio na primeira requisição
      lastSentAt: Date.now(),
      consecutiveErrors: 0,
    };

    this.heartbeatLoops.set(accountId, loop);

    // Enviar heartbeat imediatamente
    await this.sendHeartbeat(accountId);
  }

  async stopHeartbeatLoop(accountId: string): Promise<void> {
    const loop = this.heartbeatLoops.get(accountId);

    if (!loop) {
      this.logger.warn(`Nenhum loop de heartbeat encontrado para conta: ${accountId}`);
      return;
    }

    clearInterval(loop.intervalId);
    this.heartbeatLoops.delete(accountId);

    this.logger.log(`Loop de heartbeat parado para conta: ${accountId}`);
  }

  private async initializeAllActiveAccounts(): Promise<void> {
    try {
      const activeAccounts = await this.prismaService.account.findMany({
        where: { isActive: true },
      });

      this.logger.log(`Encontradas ${activeAccounts.length} contas ativas para heartbeat`);

      for (const account of activeAccounts) {
        await this.startHeartbeatLoop(account.id);
      }
    } catch (error) {
      this.logger.error(
        `Erro ao inicializar contas ativas para heartbeat: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async sendHeartbeat(accountId: string): Promise<void> {
    const loop = this.heartbeatLoops.get(accountId);

    if (!loop) {
      return;
    }

    try {
      const client = await this.clobService.initClient(accountId);

      // Chamar postHeartbeat com heartbeat_id anterior (vazio na primeira vez)
      const response = await client.postHeartbeat(loop.heartbeatId);

      const responseRecord = this.asRecord(response as unknown);
      const errorMessageFromApi = this.readString(responseRecord?.error_msg);
      if (errorMessageFromApi) {
        throw new Error(`Heartbeat rejeitado pela API: ${errorMessageFromApi}`);
      }

      const nextHeartbeatId = this.readString(responseRecord?.heartbeat_id);
      if (!nextHeartbeatId) {
        loop.lastSentAt = Date.now();

        const shouldLogWarn = this.shouldLogMissingHeartbeatIdWarn(accountId);

        if (shouldLogWarn) {
          await this.prismaService.botLog.create({
            data: {
              accountId,
              level: 'WARN',
              message: 'Heartbeat respondeu sem heartbeat_id. Verifique credenciais/API key da conta.',
              metadata: {
                previousHeartbeatId: loop.heartbeatId,
                timestamp: new Date().toISOString(),
              },
            },
          });

          this.logger.warn(`Heartbeat sem ID para ${accountId}. Possivel credencial invalida/expirada.`);
        }
        return;
      }

      // Atualizar heartbeat_id para próxima requisição
      loop.heartbeatId = nextHeartbeatId;
      loop.lastSentAt = Date.now();
      loop.consecutiveErrors = 0;

      // Logar sucesso como BotLog
      await this.prismaService.botLog.create({
        data: {
          accountId,
          level: 'INFO',
          message: `Heartbeat enviado com sucesso (heartbeat_id: ${loop.heartbeatId})`,
          metadata: {
            heartbeatId: loop.heartbeatId,
            timestamp: new Date().toISOString(),
          },
        },
      });

      this.logger.debug(`Heartbeat enviado para ${accountId}: ${loop.heartbeatId}`);
    } catch (error: unknown) {
      loop.consecutiveErrors += 1;

      const errorMessage = error instanceof Error ? error.message : String(error);
      const isHttpError = error instanceof Error && errorMessage.includes('400');

      // Se erro 400, pode ser heartbeat_id inválido — tentar resetar
      if (isHttpError) {
        this.logger.warn(
          `Erro 400 ao enviar heartbeat para ${accountId}: heartbeat_id pode estar expirado. Resetando.`,
        );
        loop.heartbeatId = ''; // Resetar para próxima tentativa

        // Logar o erro
        await this.prismaService.botLog.create({
          data: {
            accountId,
            level: 'WARN',
            message: `Heartbeat retornou 400 (heartbeat_id expirado?). Resetando heartbeat_id.`,
            metadata: {
              error: errorMessage,
              timestamp: new Date().toISOString(),
            },
          },
        });
      } else {
        this.logger.error(`Erro ao enviar heartbeat para ${accountId}: ${errorMessage}`);

        // Logar erro genérico
        await this.prismaService.botLog.create({
          data: {
            accountId,
            level: 'ERROR',
            message: `Falha ao enviar heartbeat: ${errorMessage}`,
            metadata: {
              error: errorMessage,
              consecutiveErrors: loop.consecutiveErrors,
              timestamp: new Date().toISOString(),
            },
          },
        });
      }

      // Se muitos erros consecutivos, desativar conta
      if (loop.consecutiveErrors >= this.MAX_CONSECUTIVE_ERRORS) {
        this.logger.error(
          `${this.MAX_CONSECUTIVE_ERRORS} erros consecutivos no heartbeat para ${accountId}. Desativando conta.`,
        );

        await this.prismaService.botLog.create({
          data: {
            accountId,
            level: 'ERROR',
            message: `Conta desativada devido a ${this.MAX_CONSECUTIVE_ERRORS} erros consecutivos no heartbeat`,
            metadata: {
              timestamp: new Date().toISOString(),
            },
          },
        });

        // Desativar conta
        await this.prismaService.account.update({
          where: { id: accountId },
          data: { isActive: false },
        });

        // Parar o loop
        await this.stopHeartbeatLoop(accountId);
      }
    }
  }

  getHeartbeatStatus(accountId: string): { accountId: string; isRunning: boolean; lastSentAt?: number } | null {
    const loop = this.heartbeatLoops.get(accountId);

    if (!loop) {
      return null;
    }

    return {
      accountId,
      isRunning: true,
      lastSentAt: loop.lastSentAt,
    };
  }

  getAllHeartbeatStatuses(): Array<{ accountId: string; isRunning: boolean; lastSentAt?: number }> {
    const statuses: Array<{ accountId: string; isRunning: boolean; lastSentAt?: number }> = [];

    for (const loop of this.heartbeatLoops.values()) {
      statuses.push({
        accountId: loop.accountId,
        isRunning: true,
        lastSentAt: loop.lastSentAt,
      });
    }

    return statuses;
  }

  private asRecord(value: unknown): Record<string, unknown> | null {
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }

    return null;
  }

  private readString(value: unknown): string | null {
    if (typeof value !== 'string') {
      return null;
    }

    const normalized = value.trim();
    return normalized.length > 0 ? normalized : null;
  }

  private shouldLogMissingHeartbeatIdWarn(accountId: string): boolean {
    const now = Date.now();
    const lastWarnAt = this.lastWarnMissingHeartbeatIdByAccount.get(accountId) ?? 0;

    if (now - lastWarnAt < this.WARN_MISSING_HEARTBEAT_ID_THROTTLE_MS) {
      return false;
    }

    this.lastWarnMissingHeartbeatIdByAccount.set(accountId, now);
    return true;
  }
}



