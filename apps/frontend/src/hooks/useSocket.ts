'use client';

import { useEffect } from 'react';
import { disconnectDashboardSocket, getDashboardSocket } from '@/lib/socket';
import { useBotStore } from '@/store/botStore';
import { useSignalStore } from '@/store/signalStore';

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

export function useSocket(params: UseSocketParams): void {
  const setBtcPrice = useBotStore((state) => state.setBtcPrice);
  const setBotStatus = useBotStore((state) => state.setBotStatus);
  const setHeartbeatStatus = useBotStore((state) => state.setHeartbeatStatus);
  const pushLog = useBotStore((state) => state.pushLog);
  const pushSignal = useSignalStore((state) => state.pushSignal);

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
    };

    const onDisconnect = (): void => {
      setBotStatus('DISCONNECTED');
    };

    const onPrice = (payload: BtcPricePayload): void => {
      if (Number.isFinite(payload.price)) {
        setBtcPrice(payload.price);
      }
    };

    const onBotLog = (payload: BotLogPayload): void => {
      pushLog(payload);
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
        payload,
        createdAt: timestamp,
      });
    };

    const onSignalExecuted = (payload: SignalExecutedPayload): void => {
      const timestamp = Date.parse(payload.executedAt);
      const safeTimestamp = Number.isFinite(timestamp) ? timestamp : Date.now();

      pushSignal({
        id: `signal:executed:${payload.orderId}`,
        accountId: payload.accountId,
        type: 'signal:executed',
        payload,
        createdAt: safeTimestamp,
      });
    };

    const onPositionUpdate = (_payload: PositionUpdatePayload): void => {
      // Reservado para store de posicoes na fase seguinte.
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('btc:price', onPrice);
    socket.on('bot:log', onBotLog);
    socket.on('heartbeat:status', onHeartbeat);
    socket.on('signal:new', onSignalNew);
    socket.on('signal:executed', onSignalExecuted);
    socket.on('position:update', onPositionUpdate);

    socket.connect();

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('btc:price', onPrice);
      socket.off('bot:log', onBotLog);
      socket.off('heartbeat:status', onHeartbeat);
      socket.off('signal:new', onSignalNew);
      socket.off('signal:executed', onSignalExecuted);
      socket.off('position:update', onPositionUpdate);
      disconnectDashboardSocket();
      setBotStatus('DISCONNECTED');
    };
  }, [
    params.accountId,
    params.backendUrl,
    params.token,
    pushLog,
    pushSignal,
    setBotStatus,
    setBtcPrice,
    setHeartbeatStatus,
  ]);
}
