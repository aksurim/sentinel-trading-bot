/**
 * types/exit-config.ts
 *
 * Tipos para configurações de saída (stop-gain/stop-loss)
 */

export interface ExitConfig {
  id: string;
  accountId: string;
  stopGainTokenPrice: number;      // USD
  stopGainPerShare: number;        // USD
  stopLossBtcReversion: number;    // %
  stopLossPerShare: number;        // USD
  minTimeBeforeExit: number;       // segundos
  updatedAt: string;
  updatedBy?: string;
}

export interface ExitConfigFormData {
  stopGainTokenPrice: number;
  stopGainPerShare: number;
  stopLossBtcReversion: number;
  stopLossPerShare: number;
  minTimeBeforeExit: number;
}

export const DEFAULT_EXIT_CONFIG: ExitConfigFormData = {
  stopGainTokenPrice: 0.85,
  stopGainPerShare: 0.30,
  stopLossBtcReversion: 0.20,
  stopLossPerShare: 0.15,
  minTimeBeforeExit: 60,
};

