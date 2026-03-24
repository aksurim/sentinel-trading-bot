import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { OracleTrackerService } from '../src/strategies/btc5min/oracle-tracker.service';
import { RedisService } from '../src/redis/redis.service';

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['log', 'error', 'warn'],
  });

  try {
    const oracleTracker = app.get(OracleTrackerService);
    const redisService = app.get(RedisService);

    console.log('\n=== OracleTrackerService Verification ===\n');
    console.log('Aguardando 10 segundos para coleta de dados de múltiplas fontes...\n');

    // Aguardar dados se acumularem
    await new Promise((resolve) => setTimeout(resolve, 10_000));

    // Obter dados do Oracle
    const oracleData = await oracleTracker.getOracleData();

    console.log(`Preço Estimado (Oracle): $${oracleData.estimatedPrice ? oracleData.estimatedPrice.toFixed(2) : 'N/A'}`);
    console.log(`Fontes Conectadas: ${oracleData.connectedSources}/3`);
    console.log(`Probabilidade de Atualização: ${(oracleData.updateProbability * 100).toFixed(1)}%`);
    console.log('\nPreços por Fonte:');
    console.log(`  - Binance:  $${oracleData.sourcePrices.binance ? oracleData.sourcePrices.binance.toFixed(2) : 'N/A'}`);
    console.log(`  - Bitstamp: $${oracleData.sourcePrices.bitstamp ? oracleData.sourcePrices.bitstamp.toFixed(2) : 'N/A'}`);
    console.log(`  - Coinbase: $${oracleData.sourcePrices.coinbase ? oracleData.sourcePrices.coinbase.toFixed(2) : 'N/A'}`);

    // Verificar dados no Redis
    console.log('\nDados no Redis:');
    const redisEstimated = await redisService.get('oracle:estimated_price');
    const redisProbability = await redisService.get('oracle:update_probability');

    if (redisEstimated) {
      const estimatedData = JSON.parse(redisEstimated);
      console.log(`  oracle:estimated_price: $${estimatedData.price.toFixed(2)} (timestamp: ${new Date(estimatedData.timestamp).toISOString()})`);
    } else {
      console.log('  oracle:estimated_price: NÃO ENCONTRADO');
    }

    if (redisProbability) {
      const probabilityData = JSON.parse(redisProbability);
      console.log(`  oracle:update_probability: ${(probabilityData.probability * 100).toFixed(1)}% (fontes: ${probabilityData.connectedSources}/3)`);
    } else {
      console.log('  oracle:update_probability: NÃO ENCONTRADO');
    }

    console.log('\n✅ OracleTrackerService verificado com sucesso!\n');
  } catch (error) {
    console.error(
      `❌ Erro na verificação: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
  } finally {
    await app.close();
  }
}

main().catch((error) => {
  console.error(`Erro fatal: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});

