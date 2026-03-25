'use client';

import { useEffect, useRef } from 'react';
import { disconnectDashboardSocket, getDashboardSocket } from '@/lib/socket';
import { useBotStore } from '@/store/botStore';
import { useBtcStore } from '@/store/btcStore';
import { useLatencyStore } from '@/store/latencyStore';
import { useLogStore } from '@/store/logStore';
import { usePositionStore } from '@/store/positionStore';
import { useSignalStore } from '@/store/signalStore';
import { useDataFreshnessStore } from '@/store/dataFreshnessStore';

interface BtcPricePayload {
  price: number;
  eventTime: number;
  tradeTime: number;
  source: string;
}

interface SignalPayload {
  accountId: string;
  signal?: unknown;
  timestamp?: number;
}

interface SignalExecutedPayload {
  accountId: string;
  orderId: string;
  positionId: string;
  strategyId: string;
  status: string;
  signal?: unknown;
  executedAt: string;
}

interface PositionUpdatePayload {
  accountId: string;
  positionId: string;
  marketId: string;
  tokenId: string;
  side: string;
  entryPrice: string;
  size: string;
  status: string;
  pnl: string | null;
  openedAt: string;
  closedAt: string | null;
}

interface PositionEarlyExitPayload {
  accountId: string;
  positionId: string;
  exitReason: 'STOP_GAIN' | 'STOP_LOSS' | 'BTC_REVERSAL';
  entryPrice: number;
  exitPrice: number;
  pnl: number;
  updatedAt: number;
}

interface LatencyUpdatePayload {
  lagCurrentMs: number;
  lagViable: boolean;
  executionBudgetMs: number;
  estimatedOraclePrice: number;
  oracleProbabilityUpdate: number;
  lagHistory: number[];
  binancePrice: number;
  bitstampPrice: number;
  coinbasePrice: number;
  timestamp: number;
}

interface BotLogPayload {
  id: string;
  accountId: string | null;
  level: string;
  message: string;
  metadata: unknown;
  createdAt: string;
}

interface HeartbeatStatusPayload {
  accountId: string;
  isRunning: boolean;
  lastSentAt?: number;
}

interface UseSocketParams {
  backendUrl: string;
  token?: string;
  accountId?: string;
}

const SENSITIVE_KEYS = ['privatekey', 'apikey', 'secret', 'passphrase'];

function sanitizePayload(input: unknown): unknown {
  if (Array.isArray(input)) {
    return input.map((item) => sanitizePayload(item));
  }

  if (input !== null && typeof input === 'object') {
    const entries = Object.entries(input as Record<string, unknown>);
    const sanitized: Record<string, unknown> = {};

    for (const [key, value] of entries) {
      const lowerKey = key.toLowerCase();
      const isSensitive = SENSITIVE_KEYS.some((sensitiveKey) => lowerKey.includes(sensitiveKey));
      sanitized[key] = isSensitive ? '[REDACTED]' : sanitizePayload(value);
    }

    return sanitized;
  }

  return input;
}

export function useSocket(params: UseSocketParams): void {
  const setBtcPrice = useBotStore((state) => state.setBtcPrice);
  const setBotStatus = useBotStore((state) => state.setBotStatus);
  const setHeartbeatStatus = useBotStore((state) => state.setHeartbeatStatus);
  const pushLog = useBotStore((state) => state.pushLog);
  const updateLastPrice = useBtcStore((state) => state.updateLastPrice);
  const addCandle = useBtcStore((state) => state.addCandle);
  const updateLagData = useLatencyStore((state) => state.updateLagData);
  const addLagHistory = useLatencyStore((state) => state.addLagHistory);
  const addLog = useLogStore((state) => state.addLog);
  const addPosition = usePositionStore((state) => state.addPosition);
  const updatePosition = usePositionStore((state) => state.updatePosition);
  const closePosition = usePositionStore((state) => state.closePosition);
  const pushSignal = useSignalStore((state) => state.pushSignal);
  const updateSourceTimestamp = useDataFreshnessStore((state) => state.updateSourceTimestamp);
  const registerSource = useDataFreshnessStore((state) => state.registerSource);
  const lastCandleBucketRef = useRef<number | null>(null);
  const logBufferRef = useRef<BotLogPayload[]>([]);
  const logFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!params.token || !params.accountId) {
      return;
    }

    const socket = getDashboardSocket({
      backendUrl: params.backendUrl,
      token: params.token,
      accountId: params.accountId,
    });

    setBotStatus('CONNECTING');

    const onConnect = (): void => {
      setBotStatus('CONNECTED');
      // Registrar todas as fontes de dados esperadas
      registerSource('btc:price:live', 'Preço BTC', 5000);
      registerSource('lag:current', 'Latência Atual', 10000);
      registerSource('oracle:estimated_price', 'Oracle Estimado', 30000);
      registerSource('position:update', 'Posições', 3000);
      registerSource('signal:new', 'Sinais', 60000);
      registerSource('signal:stream', 'Fluxo de Sinais', 15000);
      registerSource('bot:logs', 'Logs do Bot', 10000);
    };

    const onDisconnect = (): void => {
      setBotStatus('DISCONNECTED');
      // Marcar todas as fontes como degradadas
      const freshnessStore = useDataFreshnessStore.getState();
      freshnessStore.markAllDegraded();
    };

    const onConnectError = (error: Error): void => {
      setBotStatus('DISCONNECTED');
      addLog({
        id: `socket:error:${Date.now()}`,
        level: 'ERROR',
        message: `Falha de conexao websocket: ${error.message}`,
        timestamp: Date.now(),
      });
    };

    const flushLogBuffer = (): void => {
      const queue = logBufferRef.current;
      if (queue.length === 0) {
        logFlushTimerRef.current = null;
        return;
      }

      logBufferRef.current = [];
      logFlushTimerRef.current = null;

      for (const payload of queue) {
        const timestamp = Date.parse(payload.createdAt);
        const safeTimestamp = Number.isFinite(timestamp) ? timestamp : Date.now();
        const normalizedLevel =
          payload.level === 'ERROR' || payload.level === 'WARN' || payload.level === 'TRADE'
            ? payload.level
            : 'INFO';

        pushLog({
          ...payload,
          metadata: sanitizePayload(payload.metadata),
        });

        addLog({
          id: payload.id,
          level: normalizedLevel,
          message: payload.message,
          timestamp: safeTimestamp,
        });
      }

      updateSourceTimestamp('bot:logs');
    };

    const onPrice = (payload: BtcPricePayload): void => {
      if (Number.isFinite(payload.price)) {
        setBtcPrice(payload.price);
        updateLastPrice(payload.price);

        const sourceTimestamp = payload.tradeTime || payload.eventTime || Date.now();
        const candleBucket = Math.floor(sourceTimestamp / 60000) * 60;
        if (lastCandleBucketRef.current !== candleBucket) {
          lastCandleBucketRef.current = candleBucket;
          addCandle({
            time: candleBucket,
            open: payload.price,
            high: payload.price,
            low: payload.price,
            close: payload.price,
            volume: 0,
          });
        }

        updateSourceTimestamp('btc:price:live');
        updateSourceTimestamp('signal:stream');
      }
    };

    const onBotLog = (payload: BotLogPayload): void => {
      logBufferRef.current.push(payload);
      if (logFlushTimerRef.current) {
        return;
      }

      // Buffer de 100ms para reduzir rerenders sem perder responsividade.
      logFlushTimerRef.current = setTimeout(flushLogBuffer, 100);
    };

    const onHeartbeat = (payload: HeartbeatStatusPayload): void => {
      setHeartbeatStatus(payload);
    };

    const onSignalNew = (payload: SignalPayload): void => {
      const timestamp = typeof payload.timestamp === 'number' ? payload.timestamp : Date.now();
      pushSignal({
        id: `signal:new:${payload.accountId}:${timestamp}`,
        accountId: payload.accountId,
        type: 'signal:new',
        payload: sanitizePayload(payload),
        createdAt: timestamp,
      });
      updateSourceTimestamp('signal:new');
      updateSourceTimestamp('signal:stream');
    };

    const onSignalExecuted = (payload: SignalExecutedPayload): void => {
      const timestamp = Date.parse(payload.executedAt);
      const safeTimestamp = Number.isFinite(timestamp) ? timestamp : Date.now();

      pushSignal({
        id: `signal:executed:${payload.orderId}`,
        accountId: payload.accountId,
        type: 'signal:executed',
        payload: sanitizePayload(payload),
        createdAt: safeTimestamp,
      });
      updateSourceTimestamp('signal:new', safeTimestamp);
      updateSourceTimestamp('signal:stream', safeTimestamp);
    };

    const onPositionUpdate = (payload: PositionUpdatePayload): void => {
      const entryPrice = Number.parseFloat(payload.entryPrice);
      const size = Number.parseFloat(payload.size);
      const pnl = payload.pnl ? Number.parseFloat(payload.pnl) : 0;
      const openedAt = Date.parse(payload.openedAt);
      const fallbackNow = Date.now();
      const openedAtMs = Number.isFinite(openedAt) ? openedAt : fallbackNow;
      const currentPrice = Number.isFinite(entryPrice) && Number.isFinite(size) && size > 0
        ? entryPrice + pnl / size
        : entryPrice;
      const currentPnLPercent = Number.isFinite(entryPrice) && entryPrice > 0 && Number.isFinite(currentPrice)
        ? ((currentPrice - entryPrice) / entryPrice) * 100
        : 0;

      const normalizedSide = payload.side === 'NO' ? 'NO' : 'YES';

      if (payload.status === 'OPEN') {
        addPosition({
          id: payload.positionId,
          marketName: payload.marketId,
          marketSlug: payload.marketId,
          side: normalizedSide,
          entryPrice: Number.isFinite(entryPrice) ? entryPrice : 0,
          currentPrice: Number.isFinite(currentPrice) ? currentPrice : 0,
          currentPnL: Number.isFinite(pnl) ? pnl : 0,
          currentPnLPercent,
          positionSize: Number.isFinite(size) ? size : 0,
          resolutionTime: openedAtMs + 5 * 60 * 1000,
          isBeingMonitored: true,
          lastUpdate: fallbackNow,
        });

        updatePosition(payload.positionId, {
          currentPrice: Number.isFinite(currentPrice) ? currentPrice : 0,
          currentPnL: Number.isFinite(pnl) ? pnl : 0,
          currentPnLPercent,
          positionSize: Number.isFinite(size) ? size : 0,
          lastUpdate: fallbackNow,
        });
      }

      updateSourceTimestamp('position:update');
    };

    const onPositionEarlyExit = (payload: PositionEarlyExitPayload): void => {
      closePosition(payload.positionId, payload.exitReason, payload.exitPrice);
      updateSourceTimestamp('position:update');
    };

    const onLatencyUpdate = (payload: LatencyUpdatePayload): void => {
      updateLagData({
        lagCurrentMs: payload.lagCurrentMs,
        lagViable: payload.lagViable,
        marginMs: payload.executionBudgetMs,
        binancePrice: payload.binancePrice,
        bitstampPrice: payload.bitstampPrice,
        coinbasePrice: payload.coinbasePrice,
        oracleEstimated: payload.estimatedOraclePrice,
        oracleUpdateProbability: payload.oracleProbabilityUpdate,
      });

      for (const lag of payload.lagHistory) {
        if (Number.isFinite(lag)) {
          addLagHistory(lag);
        }
      }

      updateSourceTimestamp('lag:current');
      updateSourceTimestamp('oracle:estimated_price');
      updateSourceTimestamp('signal:stream');
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.on('btc:price', onPrice);
    socket.on('bot:log', onBotLog);
    socket.on('heartbeat:status', onHeartbeat);
    socket.on('signal:new', onSignalNew);
    socket.on('signal:executed', onSignalExecuted);
    socket.on('position:update', onPositionUpdate);
    socket.on('position:early_exit', onPositionEarlyExit);
    socket.on('latency:update', onLatencyUpdate);

    socket.connect();

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.off('btc:price', onPrice);
      socket.off('bot:log', onBotLog);
      socket.off('heartbeat:status', onHeartbeat);
      socket.off('signal:new', onSignalNew);
      socket.off('signal:executed', onSignalExecuted);
      socket.off('position:update', onPositionUpdate);
      socket.off('position:early_exit', onPositionEarlyExit);
      socket.off('latency:update', onLatencyUpdate);
      if (logFlushTimerRef.current) {
        clearTimeout(logFlushTimerRef.current);
        logFlushTimerRef.current = null;
      }
      disconnectDashboardSocket();
      setBotStatus('DISCONNECTED');
    };
  }, [
    params.accountId,
    params.backendUrl,
    params.token,
    pushLog,
    updateLastPrice,
    addCandle,
    updateLagData,
    addLagHistory,
    addLog,
    addPosition,
    updatePosition,
    closePosition,
    pushSignal,
    setBotStatus,
    setBtcPrice,
    setHeartbeatStatus,
    updateSourceTimestamp,
    registerSource,
  ]);
}
