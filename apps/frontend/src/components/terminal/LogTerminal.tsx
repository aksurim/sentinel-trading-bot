/**
 * LogTerminal.tsx
 * Terminal de logs estilo hacker com syntax highlight por nível
 * 
 * Cores:
 * - INFO: ciano (#00D4FF)
 * - WARN: âmbar (#FFB800)
 * - ERROR: vermelho (#FF3B5C)
 * - TRADE: verde brilhante (#00FF88)
 */

'use client';

import React, { useEffect, useRef } from 'react';
import { useLogStore, type LogFilter } from '@/store/logStore';
import { Button } from '@/components/ui/button';
import { Trash2, Pause, Play } from 'lucide-react';
import { FreshnessIndicator } from '@/components/ui/FreshnessIndicator';
import { useDataFreshness } from '@/hooks/useDataFreshness';

const filterButtons: LogFilter[] = ['ALL', 'SIMULACAO', 'TRADE', 'ERROR', 'WARN'];

const levelColors: Record<'INFO' | 'WARN' | 'ERROR' | 'TRADE', string> = {
  INFO: 'text-cyan-400',      // #00D4FF
  WARN: 'text-amber-400',     // #FFB800
  ERROR: 'text-red-500',      // #FF3B5C
  TRADE: 'text-green-400',    // #00FF88
};

const levelBgColors: Record<'INFO' | 'WARN' | 'ERROR' | 'TRADE', string> = {
  INFO: 'bg-cyan-400/5',
  WARN: 'bg-amber-400/5',
  ERROR: 'bg-red-500/5',
  TRADE: 'bg-green-400/10',
};

interface LogLineProps {
  log: {
    id: string;
    level: 'INFO' | 'WARN' | 'ERROR' | 'TRADE';
    message: string;
    dryRun?: boolean;
    timestamp: number;
  };
}

// Componente memoizado para linha individual de log
const LogLine: React.FC<LogLineProps> = React.memo(({ log }) => {
  const formattedTime = new Date(log.timestamp).toLocaleTimeString('pt-BR', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return (
    <div
      className={`py-0.5 px-2 text-xs font-mono leading-relaxed hover:bg-slate-700/30 transition-colors ${levelBgColors[log.level]}`}
    >
      <span className="text-slate-500">[{formattedTime}]</span>
      {' '}
      <span className={`font-semibold ${levelColors[log.level]}`}>
        {log.level.padEnd(5)}
      </span>
      {log.dryRun && (
        <span className="ml-1 rounded border border-amber-700 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
          SIMULACAO
        </span>
      )}
      {' '}
      <span className="text-slate-300 break-words whitespace-pre-wrap">{log.message}</span>
    </div>
  );
});

LogLine.displayName = 'LogLine';

export const LogTerminal: React.FC = () => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const {
    logs,
    filter,
    isScrollPaused,
    setFilter,
    setScrollPaused,
    clearLogs,
    getFilteredLogs,
  } = useLogStore();

  const freshness = useDataFreshness('bot:logs', 10000);
  const filteredLogs = getFilteredLogs();

  // Auto-scroll para o final quando novo log chega (se não pausado)
  useEffect(() => {
    if (!isScrollPaused && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
    }
  }, [filteredLogs, isScrollPaused]);

  return (
    <div className="flex flex-col h-full bg-black border border-slate-700 rounded-lg overflow-hidden">
      {/* Header com Filtros e Controles */}
      <div className="bg-slate-900 border-b border-slate-700 p-3 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-slate-300">LOG TERMINAL</span>
            <FreshnessIndicator
              status={freshness.status}
              ageMs={freshness.ageMs}
              label="Logs"
              size="sm"
            />
          </div>
          <div className="text-xs text-slate-500">
            {filteredLogs.length} / {logs.length}
          </div>
        </div>

        {/* Filtros */}
        <div className="flex gap-1 flex-wrap">
          {filterButtons.map((btn) => (
            <button
              key={btn}
              onClick={() => setFilter(btn)}
              className={`px-2 py-1 text-xs font-mono rounded transition-colors ${
                filter === btn
                  ? 'bg-green-500 text-black'
                  : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
              }`}
            >
              {btn}
            </button>
          ))}
        </div>

        {/* Controles */}
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setScrollPaused(!isScrollPaused)}
            className="h-7 text-xs"
          >
            {isScrollPaused ? (
              <>
                <Play size={14} className="mr-1" />
                Retomar
              </>
            ) : (
              <>
                <Pause size={14} className="mr-1" />
                Pausar
              </>
            )}
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => clearLogs()}
            className="h-7 text-xs ml-auto"
          >
            <Trash2 size={14} className="mr-1" />
            Limpar
          </Button>
        </div>
      </div>

      {/* Área de Logs (scrollável) */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto bg-black text-slate-200"
        style={{
          fontFamily: 'var(--font-jetbrains-mono)',
        }}
      >
        {filteredLogs.length === 0 ? (
          <div className="flex items-center justify-center h-full text-slate-600 text-xs">
            {logs.length === 0
              ? 'Aguardando logs do bot...'
              : `Nenhum log com filtro "${filter}"`}
          </div>
        ) : (
          filteredLogs.map((log) => <LogLine key={log.id} log={log} />)
        )}
      </div>

      {/* Footer com Info */}
      <div className="bg-slate-900 border-t border-slate-700 px-3 py-1 text-xs text-slate-500">
        Max 200 linhas | Scroll {isScrollPaused ? 'pausado' : 'automático'}
      </div>
    </div>
  );
};

