import { Injectable, Logger } from '@nestjs/common';

// Interfaces mínimas para não quebrar a injeção de dependência em outros arquivos.
// Esta classe está obsoleta e será removida em breve.
type SignalDirection = 'UP' | 'DOWN' | 'SKIP';
interface SignalResult { direction: SignalDirection; strength: number; reason: string; metadata?: Record<string, unknown>; }
interface Signal4Result { strength: number; confidenceMultiplier: number; shouldSkip: boolean; reason: string; metadata?: Record<string, unknown>; }
interface AnalyzeSignalsView { lagArbitrage: SignalResult; momentumTecnico: SignalResult; orderbookImbalance: SignalResult; tempoRestante: Signal4Result; }
export interface AnalyzeResult { direction: SignalDirection; confidence: number; signals: AnalyzeSignalsView; tokenPriceFilterApplied?: { multiplier: number; shouldSkip: boolean; reason?: string; tokenPrice?: number; }; }
interface MarketContext { marketId: string; yesTokenId: string; noTokenId: string; endsAt: string; startsAt?: string; referencePrice?: number; groupItemThreshold?: number; question?: string; }


@Injectable()
export class Btc5minAnalyzer {
  private readonly logger = new Logger(Btc5minAnalyzer.name);

  constructor() {
    this.logger.warn('Btc5minAnalyzer: Instância criada. ATENÇÃO: Este analisador está obsoleto e sua lógica de decisão foi movida para o SimulatorService.');
  }

  /**
   * @deprecated A lógica de análise foi movida para o SimulatorService. Este método agora retorna SKIP por padrão.
   */
  async analyze(marketInput: string | MarketContext): Promise<AnalyzeResult> {
    const marketIdForLog = typeof marketInput === 'string' ? marketInput.trim() : (marketInput as MarketContext).marketId ?? 'n/a';
    this.logger.debug(`[Btc5minAnalyzer] Análise solicitada para ${marketIdForLog}, mas a lógica foi movida para SimulatorService. Retornando SKIP.`);
    return {
      direction: 'SKIP',
      confidence: 0,
      signals: {
        lagArbitrage: { direction: 'SKIP', strength: 0, reason: 'Lógica movida para SimulatorService.' },
        momentumTecnico: { direction: 'SKIP', strength: 0, reason: 'Lógica movida para SimulatorService.' },
        orderbookImbalance: { direction: 'SKIP', strength: 0, reason: 'Lógica movida para SimulatorService.' },
        tempoRestante: { strength: 0, confidenceMultiplier: 0, shouldSkip: true, reason: 'Lógica movida para SimulatorService.' },
      },
    };
  }
}
