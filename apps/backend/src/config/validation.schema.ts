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

  BTC5MIN_CYCLE_INTERVAL_MS: Joi.number().integer().min(1000).default(15000),
  BTC5MIN_CYCLE_INTERVAL_MS_DRYRUN: Joi.number().integer().min(1000).default(5000),
  BTC5MIN_SIGNAL1_DELTA_THRESHOLD_PCT: Joi.number().min(0.01).max(1).default(0.15),
  BTC5MIN_SIGNAL1_DELTA_THRESHOLD_PCT_DRYRUN: Joi.number().min(0.001).max(1).default(0.01),
  BTC5MIN_SIGNAL4_MIN_SECONDS_TO_ENTER: Joi.number().integer().min(5).default(60),
  BTC5MIN_SIGNAL4_MIN_SECONDS_TO_ENTER_DRYRUN: Joi.number().integer().min(1).default(5),

  LATENCY_LOOP_INTERVAL_MS: Joi.number().integer().min(500).default(2000),
  LATENCY_MIN_DIVERGENCE_PCT: Joi.number().positive().default(0.02),
  LATENCY_MIN_VIABLE_MS: Joi.number().integer().min(100).default(800),
  LATENCY_MIN_VIABLE_MS_DRYRUN: Joi.number().integer().min(50).default(150),
  LATENCY_VIABLE_HOLD_MS_DRYRUN: Joi.number().integer().min(0).default(8000),
  LATENCY_EXECUTION_TIME_MS: Joi.number().integer().min(1).default(200),
  LATENCY_HISTORY_SIZE: Joi.number().integer().min(10).max(500).default(100),
});

