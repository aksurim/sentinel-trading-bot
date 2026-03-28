/**
 * logStore.ts
 * Zustand store para logs em tempo real com buffer circular
 * 
 * Características:
 * - Buffer circular máximo de 200 logs
 * - Filtros: ALL | TRADE | ERROR | WARN
 * - Pausar/retomar scroll automático
 * - Limpeza apenas visual (dados persistem no banco)
 */

import { create } from 'zustand';

export type LogLevel = 'INFO' | 'WARN' | 'ERROR' | 'TRADE';
export type LogFilter = 'ALL' | 'TRADE' | 'ERROR' | 'WARN' | 'SIMULACAO';

export interface BotLog {
  id: string;
  level: LogLevel;
  message: string;
  dryRun?: boolean;
  channel?: 'GENERAL' | 'PAPER';
  timestamp: number;
}

interface LogStore {
  logs: BotLog[];
  filter: LogFilter;
  isScrollPaused: boolean;
  
  // Actions
  addLog: (log: BotLog) => void;
  clearLogs: () => void;
  setFilter: (filter: LogFilter) => void;
  setScrollPaused: (paused: boolean) => void;
  
  // Selectors
  getFilteredLogs: () => BotLog[];
  getLogCount: () => number;
}

const MAX_LOGS = 200;

export const useLogStore = create<LogStore>((set, get) => ({
  logs: [],
  filter: 'ALL',
  isScrollPaused: false,

  addLog: (log: BotLog) => {
    set((state) => {
      const newLogs = [...state.logs, log];
      
      // Implementar buffer circular: remover o mais antigo se exceeder MAX_LOGS
      if (newLogs.length > MAX_LOGS) {
        newLogs.shift();
      }
      
      return { logs: newLogs };
    });
  },

  clearLogs: () => {
    set({ logs: [] });
  },

  setFilter: (filter: LogFilter) => {
    set({ filter });
  },

  setScrollPaused: (paused: boolean) => {
    set({ isScrollPaused: paused });
  },

  getFilteredLogs: () => {
    const state = get();
    const { logs, filter } = state;
    
    if (filter === 'ALL') {
      return logs;
    }

    if (filter === 'SIMULACAO') {
      return logs.filter((log) => log.dryRun || log.channel === 'PAPER');
    }
    
    return logs.filter((log) => log.level === filter);
  },

  getLogCount: () => {
    return get().logs.length;
  },
}));

