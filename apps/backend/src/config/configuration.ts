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
  btc5min: {
    cycleIntervalMs: Number(process.env.BTC5MIN_CYCLE_INTERVAL_MS ?? 15000),
    cycleIntervalMsDryRun: Number(process.env.BTC5MIN_CYCLE_INTERVAL_MS_DRYRUN ?? 5000),
    signal1DeltaThresholdPct: Number(process.env.BTC5MIN_SIGNAL1_DELTA_THRESHOLD_PCT ?? 0.15),
    signal1DeltaThresholdPctDryRun: Number(
      process.env.BTC5MIN_SIGNAL1_DELTA_THRESHOLD_PCT_DRYRUN ?? 0.01,
    ),
    signal4MinSecondsToEnter: Number(process.env.BTC5MIN_SIGNAL4_MIN_SECONDS_TO_ENTER ?? 60),
    signal4MinSecondsToEnterDryRun: Number(
      process.env.BTC5MIN_SIGNAL4_MIN_SECONDS_TO_ENTER_DRYRUN ?? 5,
    ),
  },
  latency: {
    loopIntervalMs: Number(process.env.LATENCY_LOOP_INTERVAL_MS ?? 2000),
    minDivergencePct: Number(process.env.LATENCY_MIN_DIVERGENCE_PCT ?? 0.02),
    minViableMs: Number(process.env.LATENCY_MIN_VIABLE_MS ?? 800),
    minViableMsDryRun: Number(process.env.LATENCY_MIN_VIABLE_MS_DRYRUN ?? 150),
    viableHoldMsDryRun: Number(process.env.LATENCY_VIABLE_HOLD_MS_DRYRUN ?? 8000),
    executionTimeMs: Number(process.env.LATENCY_EXECUTION_TIME_MS ?? 200),
    historySize: Number(process.env.LATENCY_HISTORY_SIZE ?? 100),
  },
});

