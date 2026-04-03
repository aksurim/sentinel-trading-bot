import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AccountsService } from '../accounts/accounts.service';
import { PrismaService } from '../database/prisma.service';
import { ClobService, TradingReadinessView } from '../polymarket/clob.service';
import { PolyStreamService } from '../polymarket/poly-stream.service';

interface AccountPreflightSnapshot {
  accountId: string;
  accountName: string;
  authOk: boolean;
  eip712Ok: boolean;
  buyReadiness: TradingReadinessView;
  sellYesReadiness: TradingReadinessView;
  sellNoReadiness: TradingReadinessView;
  checkedAt: number;
  blocked: boolean;
  reasons: string[];
}

@Injectable()
export class AccountPreflightService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(AccountPreflightService.name);
  private loopTimer: NodeJS.Timeout | null = null;
  private running = false;
  private readonly preflightEnabled: boolean;
  private readonly preflightIntervalMs: number;
  private readonly requiredAmountBaseUnits: string;
  private readonly blockAccountOnFailure: boolean;

  constructor(
    private readonly configService: ConfigService,
    private readonly accountsService: AccountsService,
    private readonly prismaService: PrismaService,
    private readonly clobService: ClobService,
    private readonly polyStreamService: PolyStreamService,
  ) {
    this.preflightEnabled = this.configService.get<boolean>('preflight.enabled', true);
    this.preflightIntervalMs = this.configService.get<number>('preflight.intervalMs', 30_000);
    this.requiredAmountBaseUnits = this.configService.get<string>(
      'preflight.requiredAmountBaseUnits',
      '1000000',
    );
    this.blockAccountOnFailure = this.configService.get<boolean>(
      'preflight.blockAccountOnFailure',
      true,
    );
  }

  async onApplicationBootstrap(): Promise<void> {
    if (!this.preflightEnabled) {
      this.logger.warn('[R3] Preflight por conta desabilitado por ambiente (PREFLIGHT_ENABLED=false).');
      return;
    }

    this.running = true;
    await this.runCycle();
    this.loopTimer = setInterval(() => {
      void this.runCycle();
    }, this.preflightIntervalMs);
  }

  async onApplicationShutdown(): Promise<void> {
    this.running = false;

    if (this.loopTimer) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
  }

  private async runCycle(): Promise<void> {
    if (!this.running) {
      return;
    }

    const tokenIds = this.resolveTokenIdsForPreflight();
    if (!tokenIds) {
      this.logger.warn('[R3] Preflight aguardando mercado ativo para validar SELL (tokenId YES/NO indisponivel).');
      return;
    }

    const accounts = await this.accountsService.findAll();
    const activeAccounts = accounts.filter((account) => account.isActive);

    for (const account of activeAccounts) {
      try {
        const snapshot = await this.evaluateAccountPreflight(
          account.id,
          account.name,
          tokenIds.yes,
          tokenIds.no,
        );
        if (snapshot.blocked) {
          await this.blockAccount(snapshot);
        }
      } catch (error: unknown) {
        this.logger.error(
          `[R3] Falha no preflight da conta ${account.id}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }

  private resolveTokenIdsForPreflight(): { yes: string; no: string } | null {
    const streamStatus = this.polyStreamService.getStatus();
    const yesTokenId = streamStatus.currentYesTokenId?.trim();
    const noTokenId = streamStatus.currentNoTokenId?.trim();

    if (!yesTokenId || !noTokenId) {
      return null;
    }

    return {
      yes: yesTokenId,
      no: noTokenId,
    };
  }

  private async evaluateAccountPreflight(
    accountId: string,
    accountName: string,
    yesTokenId: string,
    noTokenId: string,
  ): Promise<AccountPreflightSnapshot> {
    const auth = await this.clobService.validateAuthAndSignaturePreflight(accountId, yesTokenId);

    const buyReadiness = await this.clobService.getTradingReadiness(accountId, {
      side: 'BUY',
      requiredAmount: this.requiredAmountBaseUnits,
      tokenId: yesTokenId,
    });

    const sellYesReadiness = await this.clobService.getTradingReadiness(accountId, {
      side: 'SELL',
      requiredAmount: this.requiredAmountBaseUnits,
      tokenId: yesTokenId,
    });

    const sellNoReadiness = await this.clobService.getTradingReadiness(accountId, {
      side: 'SELL',
      requiredAmount: this.requiredAmountBaseUnits,
      tokenId: noTokenId,
    });

    const reasons: string[] = [];

    if (!auth.l1L2Valid) {
      reasons.push(`L1/L2 invalido: ${auth.reason ?? 'erro nao informado'}`);
    }

    if (!auth.eip712Valid) {
      reasons.push(`Assinatura EIP-712 invalida: ${auth.reason ?? 'erro nao informado'}`);
    }

    if (buyReadiness.status !== 'PRONTA_PARA_OPERAR') {
      reasons.push(`BUY nao pronto: ${buyReadiness.status}${buyReadiness.reason ? ` (${buyReadiness.reason})` : ''}`);
    }

    if (sellYesReadiness.status !== 'PRONTA_PARA_OPERAR') {
      reasons.push(
        `SELL/YES nao pronto: ${sellYesReadiness.status}${sellYesReadiness.reason ? ` (${sellYesReadiness.reason})` : ''}`,
      );
    }

    if (sellNoReadiness.status !== 'PRONTA_PARA_OPERAR') {
      reasons.push(
        `SELL/NO nao pronto: ${sellNoReadiness.status}${sellNoReadiness.reason ? ` (${sellNoReadiness.reason})` : ''}`,
      );
    }

    const transientFailureDetected = [auth.reason, ...reasons].some((reason) =>
      this.isTransientFailureReason(reason),
    );
    const blocked = this.blockAccountOnFailure && reasons.length > 0 && !transientFailureDetected;

    const snapshot: AccountPreflightSnapshot = {
      accountId,
      accountName,
      authOk: auth.l1L2Valid,
      eip712Ok: auth.eip712Valid,
      buyReadiness,
      sellYesReadiness,
      sellNoReadiness,
      checkedAt: Date.now(),
      blocked,
      reasons,
    };

    await this.prismaService.botLog.create({
      data: {
        accountId,
        level: blocked ? 'WARN' : 'INFO',
        message: blocked
          ? '[R3] Preflight reprovado - conta bloqueada automaticamente'
          : reasons.length > 0
            ? '[R3] Preflight com falha transiente - conta preservada ativa'
            : '[R3] Preflight aprovado para conta ativa',
        metadata: {
          accountName,
          authOk: snapshot.authOk,
          eip712Ok: snapshot.eip712Ok,
          buyStatus: snapshot.buyReadiness.status,
          sellYesStatus: snapshot.sellYesReadiness.status,
          sellNoStatus: snapshot.sellNoReadiness.status,
          reasons: snapshot.reasons,
          checkedAt: snapshot.checkedAt,
        },
      },
    });

    return snapshot;
  }

  private async blockAccount(snapshot: AccountPreflightSnapshot): Promise<void> {
    const account = await this.prismaService.account.findUnique({
      where: { id: snapshot.accountId },
      select: { isActive: true },
    });

    if (!account || !account.isActive) {
      return;
    }

    await this.prismaService.account.update({
      where: { id: snapshot.accountId },
      data: { isActive: false },
    });

    this.logger.error(
      `[R3] Conta ${snapshot.accountName} (${snapshot.accountId}) bloqueada por preflight: ${snapshot.reasons.join(' | ')}`,
    );
  }

  private isTransientFailureReason(reason: string | undefined): boolean {
    if (!reason) {
      return false;
    }

    const normalized = reason.toLowerCase();
    return (
      normalized.includes('timeout') ||
      normalized.includes('timed out') ||
      normalized.includes('econn') ||
      normalized.includes('network') ||
      normalized.includes('fetch failed') ||
      normalized.includes('http 429') ||
      normalized.includes('http 503') ||
      normalized.includes('rate limit')
    );
  }
}




