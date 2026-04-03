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

import React, { useEffect, useMemo, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useSignalStore, type SignalEvent } from '@/store/signalStore';
import { useDashboardContextStore } from '@/store/dashboardContextStore';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';

type StatusFilter = 'all' | 'NOVO' | 'EXECUTADO';
type PeriodFilter = 'today' | '7d' | '30d' | 'all';

interface FilterState {
  status: StatusFilter;
  period: PeriodFilter;
}

interface PersistedTradeSignal {
  id: string;
  accountId: string;
  strategyId?: string;
  side: 'BUY' | 'SELL';
  outcomeSide: 'UP' | 'DOWN';
  createdAt: number;
}

interface RenderSignalRow {
  id: string;
  accountId: string;
  status: Exclude<StatusFilter, 'all'>;
  createdAt: number;
  summary: string;
  confidence: string;
}

export const SignalsHistoryTable: React.FC = () => {
  const { data: session } = useSession();
  const backendToken = session?.backendToken;
  const selectedAccountId = useDashboardContextStore((state) => state.selectedAccountId);
  const { recentSignals } = useSignalStore();
  const [persistedSignals, setPersistedSignals] = useState<PersistedTradeSignal[]>([]);
  const [loadingPersisted, setLoadingPersisted] = useState<boolean>(false);
  const [persistedError, setPersistedError] = useState<string | null>(null);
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

  useEffect(() => {
    const fetchPersistedSignals = async () => {
      if (!selectedAccountId || !backendToken) {
        setPersistedSignals([]);
        setPersistedError(null);
        return;
      }

      setLoadingPersisted(true);
      try {
        const response = await fetch(
          `${BACKEND_URL}/simulator/${selectedAccountId}/report?limit=500`,
          {
            headers: {
              Authorization: `Bearer ${backendToken}`,
              'Content-Type': 'application/json',
            },
            cache: 'no-store',
          },
        );

        if (!response.ok) {
          setPersistedError(`Falha ao carregar sinais persistidos (${response.status}).`);
          setPersistedSignals([]);
          return;
        }

        const payload = (await response.json()) as { trades?: PersistedTradeSignal[] };
        const persisted = Array.isArray(payload.trades)
          ? payload.trades.filter((trade) => trade.side === 'BUY')
          : [];

        setPersistedSignals(persisted);
        setPersistedError(null);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Falha ao carregar sinais persistidos.';
        setPersistedError(message);
        setPersistedSignals([]);
      } finally {
        setLoadingPersisted(false);
      }
    };

    void fetchPersistedSignals();
    const refreshTimer = setInterval(() => {
      void fetchPersistedSignals();
    }, 10_000);

    return () => clearInterval(refreshTimer);
  }, [backendToken, selectedAccountId]);

  const renderedRows = useMemo<RenderSignalRow[]>(() => {
    const fromRealtime: RenderSignalRow[] = recentSignals.map((signal) => ({
      id: `rt:${signal.id}`,
      accountId: signal.accountId,
      status: getSignalStatus(signal),
      createdAt: signal.createdAt,
      summary: parseSignalSummary(signal.payload),
      confidence: parseSignalConfidence(signal.payload),
    }));

    const fromPersisted: RenderSignalRow[] = persistedSignals.map((trade) => ({
      id: `db:${trade.id}`,
      accountId: trade.accountId,
      status: 'EXECUTADO',
      createdAt: trade.createdAt,
      summary: parsePersistedSummary(trade),
      confidence: 'N/D (sim)',
    }));

    const merged = [...fromRealtime, ...fromPersisted];
    const dedupedById = new Map<string, RenderSignalRow>();
    for (const row of merged) {
      dedupedById.set(row.id, row);
    }

    return Array.from(dedupedById.values());
  }, [persistedSignals, recentSignals]);

  const filteredSignals = useMemo(() => {
    return renderedRows
      .filter((signal) => {
        if (periodCutoffMs > 0 && signal.createdAt < periodCutoffMs) {
          return false;
        }

        if (filters.status !== 'all' && signal.status !== filters.status) {
          return false;
        }

        return true;
      })
      .sort((left, right) => right.createdAt - left.createdAt);
  }, [filters.status, periodCutoffMs, renderedRows]);

  const metrics = useMemo(() => {
    const total = filteredSignals.length;
    const executed = filteredSignals.filter((signal) => signal.status === 'EXECUTADO').length;
    const pending = filteredSignals.filter((signal) => signal.status === 'NOVO').length;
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

  function readTextField(record: Record<string, unknown>, key: string): string | null {
    const value = record[key];
    if (typeof value !== 'string') {
      return null;
    }

    const normalized = value.trim();
    if (!normalized || normalized.toLowerCase() === 'undefined' || normalized.toLowerCase() === 'null') {
      return null;
    }

    return normalized;
  }

  function sanitizeText(value: unknown): string | null {
    if (typeof value !== 'string') {
      return null;
    }

    const normalized = value.trim();
    if (!normalized || normalized.toLowerCase() === 'undefined' || normalized.toLowerCase() === 'null') {
      return null;
    }

    return normalized;
  }

  function parsePersistedSummary(trade: PersistedTradeSignal): string {
    const strategy = sanitizeText(trade.strategyId) ?? 'btc5min';
    return `${strategy} | ${trade.side} ${trade.outcomeSide}`;
  }

  function parseSignalSummary(payload: unknown): string {
    if (!payload || typeof payload !== 'object') {
      return '-';
    }

    const record = payload as Record<string, unknown>;

    const strategyId = readTextField(record, 'strategyId');
    const side = readTextField(record, 'side');
    const outcomeSide = readTextField(record, 'outcomeSide');
    const direction = readTextField(record, 'direction');

    if (strategyId && side && outcomeSide) {
      return `${strategyId} | ${side} ${outcomeSide}`;
    }

    if (strategyId && direction) {
      return `${strategyId} | ${direction}`;
    }

    if (strategyId) {
      return strategyId;
    }

    if (record.signal && typeof record.signal === 'object') {
      const signalObj = record.signal as Record<string, unknown>;
      const nestedStrategyId = readTextField(signalObj, 'strategyId');
      const nestedDirection = readTextField(signalObj, 'direction');
      const nestedSide = readTextField(signalObj, 'side');
      const nestedOutcomeSide = readTextField(signalObj, 'outcomeSide');

      if (nestedStrategyId && nestedSide && nestedOutcomeSide) {
        return `${nestedStrategyId} | ${nestedSide} ${nestedOutcomeSide}`;
      }

      if (nestedStrategyId && nestedDirection) {
        return `${nestedStrategyId} | ${nestedDirection}`;
      }

      if (nestedStrategyId) {
        return nestedStrategyId;
      }

      if (nestedDirection) {
        return `Direcao: ${nestedDirection}`;
      }
    }

    return 'Sem resumo';
  }

  function parseSignalConfidence(payload: unknown): string {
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

    return 'N/D';
  }

  return (
    <div className="space-y-6">
      <div className="rounded border border-emerald-700 bg-emerald-900/20 px-3 py-2 text-xs text-emerald-200">
        Histórico consolidado: sinais em sessão + execuções persistidas do backend.
      </div>

      {loadingPersisted ? (
        <div className="rounded border border-slate-700 bg-slate-900/60 px-3 py-2 text-xs text-slate-300">
          Carregando sinais persistidos...
        </div>
      ) : null}

      {persistedError ? (
        <div className="rounded border border-amber-700 bg-amber-900/20 px-3 py-2 text-xs text-amber-200">
          {persistedError}
        </div>
      ) : null}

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
                const status = signal.status;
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
                    <td className="px-3 py-2">{signal.summary}</td>
                    <td className="px-3 py-2">{signal.confidence}</td>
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

