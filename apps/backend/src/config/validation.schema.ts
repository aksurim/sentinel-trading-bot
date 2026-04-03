import * as Joi from 'joi';

const hexAddressRegex = /^0x[a-fA-F0-9]{40}$/;

export const validationSchema = Joi.object({
  NEXTAUTH_SECRET: Joi.string().min(16).required(),
  NEXTAUTH_URL: Joi.string().uri().required(),
  DASHBOARD_USERNAME: Joi.string().min(3).required(),
  DASHBOARD_PASSWORD: Joi.string().min(1).required(),

  DATABASE_URL: Joi.string().uri({ scheme: ['postgres', 'postgresql'] }).required(),
  REDIS_URL: Joi.string().uri({ scheme: ['redis', 'rediss'] }).required(),

  BACKEND_PORT: Joi.number().port().default(4000),
  BACKEND_URL: Joi.string().uri().required(),
  JWT_SECRET: Joi.string().min(16).required(),

  POLY_PRIVATE_KEY_1: Joi.string().pattern(/^0x[a-fA-F0-9]{64}$/).required(),
  POLY_WALLET_ADDRESS_1: Joi.string().pattern(hexAddressRegex).required(),
  POLY_SIGNER_ADDRESS_1: Joi.string().pattern(hexAddressRegex).required(),
  POLY_SIGNATURE_TYPE_1: Joi.number().valid(0, 1, 2).required(),

  POLY_PRIVATE_KEY_2: Joi.alternatives()
    .try(Joi.string().pattern(/^0x[a-fA-F0-9]{64}$/), Joi.string().valid('0x...'))
    .optional(),
  POLY_WALLET_ADDRESS_2: Joi.alternatives()
    .try(Joi.string().pattern(hexAddressRegex), Joi.string().valid('0x...'))
    .optional(),
  POLY_SIGNER_ADDRESS_2: Joi.alternatives()
    .try(Joi.string().pattern(hexAddressRegex), Joi.string().valid('0x...'))
    .optional(),
  POLY_SIGNATURE_TYPE_2: Joi.number().valid(0, 1, 2).optional(),

  CLOB_HOST: Joi.string().uri().required(),
  GAMMA_API: Joi.string().uri().required(),
  DATA_API: Joi.string().uri().required(),
  RELAYER_URL: Joi.string().uri().required(),
  WS_URL: Joi.string().uri({ scheme: ['ws', 'wss'] }).required(),
  POLY_WS_STALE_AFTER_MS: Joi.number().integer().min(2_000).default(12_000),
  POLY_DEGRADED_MIDPOINT_FALLBACK_COOLDOWN_MS: Joi.number().integer().min(5_000).default(15_000),
  POLYGON_CHAIN_ID: Joi.number().integer().required(),

  USDC_CONTRACT: Joi.string().pattern(hexAddressRegex).required(),
  CTF_CONTRACT: Joi.string().pattern(hexAddressRegex).required(),
  CTF_EXCHANGE: Joi.string().pattern(hexAddressRegex).required(),
  NEG_RISK_EXCHANGE: Joi.string().pattern(hexAddressRegex).required(),

  RPC_URL: Joi.string().uri().required(),
  BINANCE_WS_URL: Joi.string().uri({ scheme: ['ws', 'wss'] }).required(),

  MAX_POSITION_USDC: Joi.number().positive().required(),
  MAX_DAILY_LOSS_USDC: Joi.number().positive().required(),
  MAX_OPEN_POSITIONS: Joi.number().integer().positive().required(),
  MIN_CONFIDENCE: Joi.number().min(0).max(1).optional(),
  BTC5MIN_MIN_CONFIDENCE: Joi.number().min(0).max(1).required(),
  ARB_MIN_PROFIT_PCT: Joi.number().min(0).required(),

  EXIT_STOP_GAIN_PRICE: Joi.number().min(0).max(1).optional(),
  EXIT_STOP_GAIN_DELTA: Joi.number().min(0).optional(),
  EXIT_STOP_LOSS_DELTA: Joi.number().min(0).optional(),
  EXIT_BTC_REVERSAL_PCT: Joi.number().min(0).optional(),
  EXIT_MIN_SECONDS_REMAINING: Joi.number().integer().min(1).optional(),

  DRY_RUN: Joi.boolean().default(false),
  REAL_MODE_UNLOCKED: Joi.boolean().default(false),
  EXECUTOR_MODE_SWITCH_ENABLED: Joi.boolean().default(true),
  EXECUTOR_ORDER_MIN_INTERVAL_MS: Joi.number().integer().min(50).default(100),
  EXECUTOR_RETRY_425_DELAY_MS: Joi.number().integer().min(250).default(2000),
  EXECUTOR_RETRY_429_BASE_DELAY_MS: Joi.number().integer().min(250).default(1000),
  EXECUTOR_RETRY_503_DELAY_MS: Joi.number().integer().min(500).default(5000),
  EXECUTOR_RETRY_429_MAX_ATTEMPTS: Joi.number().integer().min(1).max(10).default(3),
  EXECUTOR_RETRY_503_MAX_ATTEMPTS: Joi.number().integer().min(1).max(10).default(3),

  PREFLIGHT_ENABLED: Joi.boolean().default(true),
  PREFLIGHT_INTERVAL_MS: Joi.number().integer().min(5_000).default(30_000),
  PREFLIGHT_REQUIRED_AMOUNT_BASE_UNITS: Joi.string().pattern(/^\d+$/).default('1000000'),
  PREFLIGHT_BLOCK_ACCOUNT_ON_FAILURE: Joi.boolean().default(true),

  LATENCY_LOOP_INTERVAL_MS: Joi.number().integer().min(500).default(2000),
  LATENCY_MIN_DIVERGENCE_PCT: Joi.number().positive().default(0.1),
  LATENCY_MIN_VIABLE_MS: Joi.number().integer().min(100).default(800),
  LATENCY_EXECUTION_TIME_MS: Joi.number().integer().min(1).default(200),
  LATENCY_HISTORY_SIZE: Joi.number().integer().min(10).max(500).default(100),

  SIMULATOR_INITIAL_BALANCE_USDC: Joi.number().positive().default(50),
  SIMULATOR_MAX_STAKE_USDC: Joi.number().positive().default(3),
  SIMULATOR_BINANCE_TRIGGER_DELTA_USD: Joi.number().positive().default(6),
  SIMULATOR_SAIDA_SAFETY_PCT: Joi.number().min(0).max(2).default(0.5),
  SIMULATOR_SAIDA_BONUS_PCT: Joi.number().min(0).max(3).default(1),
  SIMULATOR_JANELA_INICIO_SEGUNDOS: Joi.number().integer().min(1).default(270),
  SIMULATOR_JANELA_FIM_SEGUNDOS: Joi.number().integer().min(1).default(60),
  SIMULATOR_MAX_POSITION_HOLD_MS: Joi.number().integer().min(1000).default(30000),
  SIMULATOR_SAIDA_MIN_HOLD_MS: Joi.number().integer().min(0).default(2000),
  SIMULATOR_STOP_LOSS_POLY_DELTA: Joi.number().min(0).max(1).default(0.05),
  SIMULATOR_STOP_LOSS_CONFIRM_TICKS: Joi.number().integer().min(1).default(2),
  SIMULATOR_STOP_LOSS_BINANCE_REVERSAL_DELTA_USD: Joi.number().min(0).default(1.5),
  SIMULATOR_SETTLEMENT_HIGH_MID: Joi.number().min(0).max(1).default(0.98),
  SIMULATOR_SETTLEMENT_LOW_MID: Joi.number().min(0).max(1).default(0.02),
  SIMULATOR_SETTLEMENT_CONFIRM_TICKS: Joi.number().integer().min(1).default(3),
  SIMULATOR_POST_CLOSE_COOLDOWN_MS: Joi.number().integer().min(0).default(3000),
  SIMULATOR_ENABLE_FEES: Joi.boolean().default(false),
  SIMULATOR_FEE_RATE_PCT: Joi.number().min(0).max(1).default(0.0156),
  SIMULATOR_ENABLE_SLIPPAGE: Joi.boolean().default(false),
  SIMULATOR_SLIPPAGE_PCT: Joi.number().min(0).max(1).default(0.001),
  SIMULATOR_MAX_DRAWDOWN_PCT: Joi.number().min(0).max(100).default(0),
});

