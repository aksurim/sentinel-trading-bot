import { create } from 'zustand';

interface HeartbeatStatus {
  accountId: string;
  isRunning: boolean;
  lastSentAt?: number;
}

interface BotLogEntry {
  id: string;
  accountId: string | null;
  level: string;
  message: string;
  metadata: unknown;
  createdAt: string;
}

interface AnalyzerHeartbeatStatus {
  isAlive: boolean;
  lastCycleAt: string | null;
  lastAnalysisAt: string | null;
  lastSignalAt: string | null;
  reason: string;
  updatedAt: number;
}

interface BotStoreState {
  btcPrice: number | null;
  botStatus: 'CONNECTED' | 'DISCONNECTED' | 'CONNECTING';
  heartbeatStatus: HeartbeatStatus | null;
  analyzerStatus: AnalyzerHeartbeatStatus | null;
  recentLogs: BotLogEntry[];
  setBtcPrice: (price: number) => void;
  setBotStatus: (status: BotStoreState['botStatus']) => void;
  setHeartbeatStatus: (status: HeartbeatStatus) => void;
  setAnalyzerStatus: (status: AnalyzerHeartbeatStatus) => void;
  pushLog: (log: BotLogEntry) => void;
  resetRealtimeData: () => void;
}

const MAX_LOGS = 100;

export const useBotStore = create<BotStoreState>((set) => ({
  btcPrice: null,
  botStatus: 'DISCONNECTED',
  heartbeatStatus: null,
  analyzerStatus: null,
  recentLogs: [],
  setBtcPrice: (price) => set({ btcPrice: price }),
  setBotStatus: (status) => set({ botStatus: status }),
  setHeartbeatStatus: (status) => set({ heartbeatStatus: status }),
  setAnalyzerStatus: (status) => set({ analyzerStatus: status }),
  pushLog: (log) =>
    set((state) => {
      const exists = state.recentLogs.some((entry) => entry.id === log.id);
      if (exists) {
        return state;
      }

      const nextLogs = [log, ...state.recentLogs];
      return {
        recentLogs: nextLogs.slice(0, MAX_LOGS),
      };
    }),
  resetRealtimeData: () =>
    set({
      btcPrice: null,
      botStatus: 'DISCONNECTED',
      heartbeatStatus: null,
      analyzerStatus: null,
      recentLogs: [],
    }),
}));

export type { AnalyzerHeartbeatStatus, BotLogEntry, HeartbeatStatus };

