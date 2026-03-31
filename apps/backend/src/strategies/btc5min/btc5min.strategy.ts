import { Injectable, Logger } from '@nestjs/common';
import { BaseStrategy } from '../base.strategy';
import { SimulatorService } from '../../simulator/simulator.service';
import { PrismaService } from '../../database/prisma.service';
import { PositionManagerService } from './position-manager.service';

@Injectable()
export class Btc5minStrategy extends BaseStrategy {
  constructor(
    private readonly simulatorService: SimulatorService,
    private readonly prismaService: PrismaService,
    private readonly positionManager: PositionManagerService,
  ) {
    // O intervalo do ciclo é gerenciado internamente pelo SimulatorService agora.
    // Passamos um intervalo maior aqui para que ele atue apenas como um gatilho de verificação.
    super('Btc5minStrategy', 15_000, new Logger(Btc5minStrategy.name));
  }

  protected async executeCycle(): Promise<void> {
    if (!this.isStrategyRunning()) {
      return;
    }

    const activeAccounts = await this.findEligibleAccounts();
    if (activeAccounts.length === 0) {
      this.logger.warn('Nenhuma conta ativa para o simulador de btc5min.');
      return;
    }

    // O SimulatorService agora centraliza a lógica de tick.
    // A estratégia apenas garante que o tick seja processado para as contas ativas.
    for (const accountId of activeAccounts) {
        // O processTick já é chamado globalmente pelo @Interval do simulador.
        // A função deste ciclo é garantir que as contas estejam ativas no simulador.
        await this.simulatorService.setEnabled(accountId, true);
    }
    this.logger.debug(`Ciclo da Btc5minStrategy concluído. ${activeAccounts.length} contas verificadas/ativadas no simulador.`);
  }

  private async findEligibleAccounts(): Promise<string[]> {
    const activeAccounts = await this.prismaService.account.findMany({
      where: { isActive: true },
    });
    return activeAccounts.map((account) => account.id);
  }
}
