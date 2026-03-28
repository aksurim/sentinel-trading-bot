import { create } from 'zustand';

export type RuntimeModeSource = 'socket' | 'local-ui' | 'unknown';
export type BotExecutionState = 'BOT_OFF' | 'BOT_ON_SIMULACAO' | 'BOT_ON_REAL';

interface RuntimeModeState {
  dryRun: boolean | null;
  botState: BotExecutionState;
  source: RuntimeModeSource;
  updatedAt: number | null;
  setFromSocket: (dryRun: boolean, botState: BotExecutionState, updatedAt: number) => void;
  setFromLocalUi: (dryRun: boolean) => void;
  setBotStateFromSocket: (botState: BotExecutionState, updatedAt: number) => void;
}

export const useRuntimeModeStore = create<RuntimeModeState>((set) => ({
  dryRun: null,
  botState: 'BOT_OFF',
  source: 'unknown',
  updatedAt: null,
  setFromSocket: (dryRun, botState, updatedAt) =>
    set({
      dryRun,
      botState,
      source: 'socket',
      updatedAt,
    }),
  setFromLocalUi: (dryRun) =>
    set({
      dryRun,
      source: 'local-ui',
      updatedAt: Date.now(),
    }),
  setBotStateFromSocket: (botState, updatedAt) =>
    set({
      botState,
      source: 'socket',
      updatedAt,
    }),
}));

