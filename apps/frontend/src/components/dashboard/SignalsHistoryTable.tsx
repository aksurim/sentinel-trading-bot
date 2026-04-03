/**
 * SignalsHistoryTable.tsx
 * 
 * FASE 6.4 — Página Secundária /dashboard/signals
 * Histórico de sinais gerados com análise detalhada
 * 
 * Features:
 * - Tabela com: timestamp, estratégia, direção, confiança, status, motivo
 * - Filtros: status, período
 * - Gráfico de pizza: distribuição de status
 * - Métrica: taxa de conversão sinais → trades
 * - Linha expandível para detalhes
 * 
 * HISTÓRICO:
 * - Criado: 2026-03-24
 * - Etapa: 6.4 Páginas Secundárias
 * - Status: Componente tabela principal
 */

'use client';

import React, { useMemo, useState } from 'react';
import { useSignalStore, type SignalEvent } from '@/store/signalStore';

type StatusFilter = 'all' | 'NOVO' | 'EXECUTADO';
type PeriodFilter = 'today' | '7d' | '30d' | 'all';

interface FilterState {
  status: StatusFilter;
  period: PeriodFilter;
}

export const SignalsHistoryTable: React.FC = () => {
  const { recentSignals } = useSignalStore();
  const [filters, setFilters] = useState<FilterState>({
    status: 'all',
    period: 'all',
  });

  const nowMs = Date.now();

  const periodCutoffMs = useMemo(() => {
    if (filters.period === 'today') {
      return nowMs - 24 * 60 * 60 * 1000;
    }

    if (filters.period === '7d') {
      return nowMs - 7 * 24 * 60 * 60 * 1000;
    }

    if (filters.period === '30d') {
      return nowMs - 30 * 24 * 60 * 60 * 1000;
    }

    return 0;
  }, [filters.period, nowMs]);

  const getSignalStatus = (signal: SignalEvent): Exclude<StatusFilter, 'all'> =>
    signal.type === 'signal:executed' ? 'EXECUTADO' : 'NOVO';

  const filteredSignals = useMemo(() => {
    return recentSignals
      .filter((signal) => {
        if (periodCutoffMs > 0 && signal.createdAt < periodCutoffMs) {
          return false;
        }

        if (filters.status !== 'all' && getSignalStatus(signal) !== filters.status) {
          return false;
        }

        return true;
      })
      .sort((left, right) => right.createdAt - left.createdAt);
  }, [filters.status, periodCutoffMs, recentSignals]);

  const metrics = useMemo(() => {
    const total = filteredSignals.length;
    const executed = filteredSignals.filter((signal) => signal.type === 'signal:executed').length;
    const pending = filteredSignals.filter((signal) => signal.type === 'signal:new').length;
    const conversion = total > 0 ? (executed / total) * 100 : 0;

    return {
      total,
      executed,
      pending,
      conversion,
    };
  }, [filteredSignals]);

  const formatTime = (timestamp: number): string =>
    new Date(timestamp).toLocaleString('pt-BR', {
      hour12: false,
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

  const parseSignalSummary = (payload: unknown): string => {
    if (!payload || typeof payload !== 'object') {
      return '-';
    }

    const record = payload as Record<string, unknown>;

    if (typeof record.strategyId === 'string') {
      return record.strategyId;
    }

    if (record.signal && typeof record.signal === 'object') {
      const signalObj = record.signal as Record<string, unknown>;
      if (typeof signalObj.strategyId === 'string') {
        return signalObj.strategyId;
      }
      if (typeof signalObj.direction === 'string') {
        return `Direcao: ${signalObj.direction}`;
      }
    }

    return '-';
  };

  const parseSignalConfidence = (payload: unknown): string => {
    if (!payload || typeof payload !== 'object') {
      return '-';
    }

    const record = payload as Record<string, unknown>;

    const directConfidence = record.confidence;
    if (typeof directConfidence === 'number' && Number.isFinite(directConfidence)) {
      return `${(directConfidence * 100).toFixed(0)}%`;
    }

    if (record.signal && typeof record.signal === 'object') {
      const signalObj = record.signal as Record<string, unknown>;
      const nestedConfidence = signalObj.confidence;
      if (typeof nestedConfidence === 'number' && Number.isFinite(nestedConfidence)) {
        return `${(nestedConfidence * 100).toFixed(0)}%`;
      }
    }

    return '-';
  };

  return (
    <div className="space-y-6">
      <div className="rounded border border-amber-700 bg-amber-900/20 px-3 py-2 text-xs text-amber-200">
        Histórico em transição: esta visão usa sinais recentes em memória da sessão e não substitui auditoria persistida do backend.
      </div>

      {/* Filtros */}
      <div className="flex gap-4 flex-wrap">
        <div className="flex gap-2">
          <label className="text-sm text-slate-400">Status:</label>
          <select
            value={filters.status}
            onChange={(e) => setFilters({ ...filters, status: e.target.value as StatusFilter })}
            className="px-2 py-1 text-sm rounded bg-slate-700 text-slate-100 border border-slate-600"
          >
            <option value="all">Todos</option>
            <option value="NOVO">Novo</option>
            <option value="EXECUTADO">Executado</option>
          </select>
        </div>

        <div className="flex gap-2">
          <label className="text-sm text-slate-400">Período:</label>
          <select
            value={filters.period}
            onChange={(e) => setFilters({ ...filters, period: e.target.value as PeriodFilter })}
            className="px-2 py-1 text-sm rounded bg-slate-700 text-slate-100 border border-slate-600"
          >
            <option value="today">Hoje</option>
            <option value="7d">Últimos 7 dias</option>
            <option value="30d">Últimos 30 dias</option>
            <option value="all">Todos</option>
          </select>
        </div>
      </div>

      {/* Métricas */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-800 border border-slate-700 rounded p-4">
          <span className="text-sm text-slate-400">Total de Sinais</span>
          <p className="text-2xl font-bold text-slate-100 mt-1">{metrics.total}</p>
        </div>
        <div className="bg-slate-800 border border-slate-700 rounded p-4">
          <span className="text-sm text-slate-400">Taxa Conversão</span>
          <p className="text-2xl font-bold text-green-400 mt-1">{metrics.conversion.toFixed(0)}%</p>
        </div>
        <div className="bg-slate-800 border border-slate-700 rounded p-4">
          <span className="text-sm text-slate-400">Executados</span>
          <p className="text-2xl font-bold text-green-400 mt-1">{metrics.executed}</p>
        </div>
        <div className="bg-slate-800 border border-slate-700 rounded p-4">
          <span className="text-sm text-slate-400">Novos</span>
          <p className="text-2xl font-bold text-amber-400 mt-1">{metrics.pending}</p>
        </div>
      </div>

      {/* Tabela de Sinais */}
      <div className="overflow-x-auto rounded-lg border border-slate-700 bg-slate-800">
        {filteredSignals.length === 0 ? (
          <div className="p-6 text-center text-slate-500">Sem sinais para exibir no filtro selecionado.</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-700 bg-slate-900 text-left text-slate-300">
                <th className="px-3 py-2">Data/Hora</th>
                <th className="px-3 py-2">Conta</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Resumo</th>
                <th className="px-3 py-2">Confianca</th>
              </tr>
            </thead>
            <tbody>
              {filteredSignals.map((signal) => {
                const status = getSignalStatus(signal);
                const statusClass =
                  status === 'EXECUTADO'
                    ? 'bg-green-500/15 text-green-300'
                    : 'bg-amber-500/15 text-amber-300';

                return (
                  <tr key={signal.id} className="border-b border-slate-700/60 text-slate-200">
                    <td className="px-3 py-2 whitespace-nowrap">{formatTime(signal.createdAt)}</td>
                    <td className="px-3 py-2">{signal.accountId.slice(0, 10)}...</td>
                    <td className="px-3 py-2">
                      <span className={`rounded px-2 py-0.5 text-xs font-semibold ${statusClass}`}>
                        {status}
                      </span>
                    </td>
                    <td className="px-3 py-2">{parseSignalSummary(signal.payload)}</td>
                    <td className="px-3 py-2">{parseSignalConfidence(signal.payload)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};




