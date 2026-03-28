import { create } from 'zustand';

type SignalEventType = 'signal:new' | 'signal:executed';
export type SignalExecutionMode = 'SIMULACAO' | 'REAL' | 'DESCONHECIDO';

interface SignalEvent {
  id: string;
  accountId: string;
  type: SignalEventType;
  payload: unknown;
  executionMode: SignalExecutionMode;
  createdAt: number;
}

interface SignalStoreState {
  recentSignals: SignalEvent[];
  pushSignal: (entry: SignalEvent) => void;
  resetSignals: () => void;
}

const MAX_SIGNALS = 50;

export const useSignalStore = create<SignalStoreState>((set) => ({
  recentSignals: [],
  pushSignal: (entry) =>
    set((state) => {
      const exists = state.recentSignals.some((signal) => signal.id === entry.id);
      if (exists) {
        return state;
      }

      const nextSignals = [entry, ...state.recentSignals];
      return {
        recentSignals: nextSignals.slice(0, MAX_SIGNALS),
      };
    }),
  resetSignals: () => set({ recentSignals: [] }),
}));

export type { SignalEvent, SignalEventType };

