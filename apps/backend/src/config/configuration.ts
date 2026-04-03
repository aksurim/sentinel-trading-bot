export default () => ({
  app: {
    port: Number(process.env.BACKEND_PORT ?? 4000),
    url: process.env.BACKEND_URL,
  },
  auth: {
    jwtSecret: process.env.JWT_SECRET,
    dashboardUsername: process.env.DASHBOARD_USERNAME,
    dashboardPassword: process.env.DASHBOARD_PASSWORD,
  },
  database: {
    url: process.env.DATABASE_URL,
  },
  redis: {
    url: process.env.REDIS_URL,
  },
  polymarket: {
    clobHost: process.env.CLOB_HOST,
    gammaApi: process.env.GAMMA_API,
    dataApi: process.env.DATA_API,
    relayerUrl: process.env.RELAYER_URL,
    wsUrl: process.env.WS_URL,
    polygonChainId: Number(process.env.POLYGON_CHAIN_ID ?? 137),
    account1: {
      apiKey: process.env.POLY_API_KEY_1,
      secret: process.env.POLY_SECRET_1,
      passphrase: process.env.POLY_PASSPHRASE_1,
    },
  },
  contracts: {
    usdc: process.env.USDC_CONTRACT,
    ctf: process.env.CTF_CONTRACT,
    ctfExchange: process.env.CTF_EXCHANGE,
    negRiskExchange: process.env.NEG_RISK_EXCHANGE,
  },
  blockchain: {
    rpcUrl: process.env.RPC_URL,
  },
  binance: {
    wsUrl: process.env.BINANCE_WS_URL,
  },
  risk: {
    maxPositionUsdc: Number(process.env.MAX_POSITION_USDC ?? 50),
    maxDailyLossUsdc: Number(process.env.MAX_DAILY_LOSS_USDC ?? 200),
    maxOpenPositions: Number(process.env.MAX_OPEN_POSITIONS ?? 10),
    minConfidence: Number(process.env.MIN_CONFIDENCE ?? process.env.BTC5MIN_MIN_CONFIDENCE ?? 0.65),
    btc5minMinConfidence: Number(process.env.BTC5MIN_MIN_CONFIDENCE ?? 0.65),
    arbMinProfitPct: Number(process.env.ARB_MIN_PROFIT_PCT ?? 0.03),
  },
  exit: {
    stopGainPrice: Number(process.env.EXIT_STOP_GAIN_PRICE ?? 0.85),
    stopGainDelta: Number(process.env.EXIT_STOP_GAIN_DELTA ?? 0.30),
    stopLossDelta: Number(process.env.EXIT_STOP_LOSS_DELTA ?? 0.15),
    btcReversalPct: Number(process.env.EXIT_BTC_REVERSAL_PCT ?? 0.20),
    minSecondsRemaining: Number(process.env.EXIT_MIN_SECONDS_REMAINING ?? 60),
  },
  executor: {
    dryRun: process.env.DRY_RUN === 'true',
  },
  latency: {
    loopIntervalMs: Number(process.env.LATENCY_LOOP_INTERVAL_MS ?? 2000),
    minDivergencePct: Number(process.env.LATENCY_MIN_DIVERGENCE_PCT ?? 0.1),
    minViableMs: Number(process.env.LATENCY_MIN_VIABLE_MS ?? 800),
    executionTimeMs: Number(process.env.LATENCY_EXECUTION_TIME_MS ?? 200),
    historySize: Number(process.env.LATENCY_HISTORY_SIZE ?? 100),
  },
  simulator: {
    initialBalanceUsdc: Number(process.env.SIMULATOR_INITIAL_BALANCE_USDC ?? 50),
    maxStakeUsdc: Number(process.env.SIMULATOR_MAX_STAKE_USDC ?? 3),
    binanceTriggerDeltaUsd: Number(process.env.SIMULATOR_BINANCE_TRIGGER_DELTA_USD ?? 6),
    saidaSafetyPct: Number(process.env.SIMULATOR_SAIDA_SAFETY_PCT ?? 0.5),
    saidaBonusPct: Number(process.env.SIMULATOR_SAIDA_BONUS_PCT ?? 1.0),
    janelaInicioSegundos: Number(process.env.SIMULATOR_JANELA_INICIO_SEGUNDOS ?? 270),
    janelaFimSegundos: Number(process.env.SIMULATOR_JANELA_FIM_SEGUNDOS ?? 60),
    maxPositionHoldMs: Number(process.env.SIMULATOR_MAX_POSITION_HOLD_MS ?? 30_000),
    saidaMinHoldMs: Number(process.env.SIMULATOR_SAIDA_MIN_HOLD_MS ?? 2_000),
    stopLossPolyDelta: Number(process.env.SIMULATOR_STOP_LOSS_POLY_DELTA ?? 0.05),
    stopLossConfirmTicks: Number(process.env.SIMULATOR_STOP_LOSS_CONFIRM_TICKS ?? 2),
    stopLossBinanceReversalDeltaUsd: Number(process.env.SIMULATOR_STOP_LOSS_BINANCE_REVERSAL_DELTA_USD ?? 1.5),
    settlementHighMid: Number(process.env.SIMULATOR_SETTLEMENT_HIGH_MID ?? 0.98),
    settlementLowMid: Number(process.env.SIMULATOR_SETTLEMENT_LOW_MID ?? 0.02),
    settlementConfirmTicks: Number(process.env.SIMULATOR_SETTLEMENT_CONFIRM_TICKS ?? 3),
    postCloseCooldownMs: Number(process.env.SIMULATOR_POST_CLOSE_COOLDOWN_MS ?? 3_000),
  },
});

