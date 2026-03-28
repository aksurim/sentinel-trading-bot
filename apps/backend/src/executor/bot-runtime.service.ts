import { Injectable } from '@nestjs/common';

export type BotExecutionState = 'BOT_OFF' | 'BOT_ON_SIMULACAO' | 'BOT_ON_REAL';

interface PaperLedgerState {
  cumulativePnlUsdc: number;
  tradesCount: number;
}

@Injectable()
export class BotRuntimeService {
  private executionState: BotExecutionState = 'BOT_OFF';
  private readonly paperLedgerByAccount = new Map<string, PaperLedgerState>();

  getExecutionState(): BotExecutionState {
    return this.executionState;
  }

  setExecutionState(nextState: BotExecutionState): BotExecutionState {
    this.executionState = nextState;
    return this.executionState;
  }

  isBotEnabled(): boolean {
    return this.executionState !== 'BOT_OFF';
  }

  isSimulationMode(): boolean {
    return this.executionState === 'BOT_ON_SIMULACAO';
  }

  isRealMode(): boolean {
    return this.executionState === 'BOT_ON_REAL';
  }

  registerPaperResult(accountId: string, pnlUsdc: number): { balanceUsdc: number; tradesCount: number } {
    const current = this.paperLedgerByAccount.get(accountId) ?? {
      cumulativePnlUsdc: 0,
      tradesCount: 0,
    };

    const next: PaperLedgerState = {
      cumulativePnlUsdc: current.cumulativePnlUsdc + pnlUsdc,
      tradesCount: current.tradesCount + 1,
    };

    this.paperLedgerByAccount.set(accountId, next);

    return {
      balanceUsdc: next.cumulativePnlUsdc,
      tradesCount: next.tradesCount,
    };
  }
}

