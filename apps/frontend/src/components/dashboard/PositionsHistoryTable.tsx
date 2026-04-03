/**
 * PositionsHistoryTable.tsx
 * 
 * FASE 6.4 — Página Secundária /dashboard/positions
 * Histórico de posições fechadas com filtros, ordenação e totais
 * 
 * Features:
 * - Tabela com colunas: mercado, lado, entrada, saída, PnL, tipo saída, data
 * - Filtros: período (hoje/7d/30d), lado (YES/NO), estratégia
 * - Ordenação por coluna
 * - Linha de totais: investido, PnL, win rate
 * - Badge para saídas antecipadas
 * 
 * HISTÓRICO:
 * - Criado: 2026-03-24
 * - Etapa: 6.4 Páginas Secundárias
 * - Status: Componente tabela principal
 */

'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useDashboardContextStore } from '@/store/dashboardContextStore';
import { usePositionStore } from '@/store/positionStore';
import { ChevronUp, ChevronDown, AlertCircle } from 'lucide-react';

type SortColumn = 'date' | 'market' | 'pnl' | 'entry' | 'exit';
type SortDirection = 'asc' | 'desc';
type PeriodFilter = 'today' | '7d' | '30d' | 'all';
type SideFilter = 'all' | 'YES' | 'NO';

interface FilterState {
  period: PeriodFilter;
  side: SideFilter;
  strategy: string;
}

export const PositionsHistoryTable: React.FC = () => {
  const { closedPositions } = usePositionStore();
  const selectedAccountId = useDashboardContextStore((state) => state.selectedAccountId);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [sortColumn, setSortColumn] = useState<SortColumn>('date');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [filters, setFilters] = useState<FilterState>({
    period: 'all',
    side: 'all',
    strategy: 'all',
  });

  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 60000);

    return () => clearInterval(interval);
  }, []);

  // Calcular data limite para filtro de período
  const getPeriodLimit = (period: PeriodFilter, now: number): number => {
    switch (period) {
      case 'today':
        return now - 24 * 60 * 60 * 1000;
      case '7d':
        return now - 7 * 24 * 60 * 60 * 1000;
      case '30d':
        return now - 30 * 24 * 60 * 60 * 1000;
      default:
        return 0;
    }
  };

  // Filtrar posições
  const filteredPositions = useMemo(() => {
    const periodLimit = getPeriodLimit(filters.period, nowMs);

    return closedPositions.filter((pos) => {
      const passesAccount = !selectedAccountId || pos.accountId === selectedAccountId;
      const passesDate = !periodLimit || (pos.lastUpdate || 0) >= periodLimit;
      const passesSide = filters.side === 'all' || pos.side === filters.side;
      // const passesStrategy = filters.strategy === 'all' || pos.strategy === filters.strategy;

      return passesAccount && passesDate && passesSide;
    });
  }, [closedPositions, filters, nowMs, selectedAccountId]);

  // Ordenar posições
  const sortedPositions = useMemo(() => {
    const sorted = [...filteredPositions];

    sorted.sort((a, b) => {
      let aValue: number | string;
      let bValue: number | string;

      switch (sortColumn) {
        case 'date':
          aValue = a.lastUpdate || 0;
          bValue = b.lastUpdate || 0;
          break;
        case 'market':
          aValue = a.marketName;
          bValue = b.marketName;
          break;
        case 'pnl':
          aValue = a.currentPnL;
          bValue = b.currentPnL;
          break;
        case 'entry':
          aValue = a.entryPrice;
          bValue = b.entryPrice;
          break;
        case 'exit':
          aValue = a.currentPrice;
          bValue = b.currentPrice;
          break;
        default:
          return 0;
      }

      if (typeof aValue === 'string') {
        const left = aValue;
        const right = String(bValue);
        return sortDirection === 'asc' ? left.localeCompare(right) : right.localeCompare(left);
      }

      const left = Number(aValue);
      const right = Number(bValue);
      return sortDirection === 'asc' ? left - right : right - left;
    });

    return sorted;
  }, [filteredPositions, sortColumn, sortDirection]);

  // Calcular totais
  const totals = useMemo(() => {
    const totalInvested = sortedPositions.reduce(
      (sum, pos) => sum + (pos.positionSize || 0),
      0
    );
    const totalPnL = sortedPositions.reduce((sum, pos) => sum + (pos.currentPnL || 0), 0);
    const winners = sortedPositions.filter((pos) => (pos.currentPnL || 0) > 0).length;
    const winRate = sortedPositions.length > 0 ? (winners / sortedPositions.length) * 100 : 0;

    return { totalInvested, totalPnL, winRate };
  }, [sortedPositions]);

  // Função para sortear
  const handleSort = (column: SortColumn) => {
    if (sortColumn === column) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortColumn(column);
      setSortDirection('asc');
    }
  };

  // Render helper para header ordenavel
  const renderSortHeader = (column: SortColumn, label: string) => (
    <button
      onClick={() => handleSort(column)}
      className="flex items-center gap-1 hover:text-slate-100 transition-colors"
    >
      {label}
      {sortColumn === column && (
        sortDirection === 'asc' ? (
          <ChevronUp size={14} />
        ) : (
          <ChevronDown size={14} />
        )
      )}
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="rounded border border-amber-700 bg-amber-900/20 px-3 py-2 text-xs text-amber-200">
        Histórico em transição: os dados desta tabela vêm do estado local da sessão e podem não refletir todo o histórico persistido.
      </div>

      {/* Filtros */}
      <div className="flex gap-4 flex-wrap">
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

        <div className="flex gap-2">
          <label className="text-sm text-slate-400">Lado:</label>
          <select
            value={filters.side}
            onChange={(e) => setFilters({ ...filters, side: e.target.value as SideFilter })}
            className="px-2 py-1 text-sm rounded bg-slate-700 text-slate-100 border border-slate-600"
          >
            <option value="all">Todos</option>
            <option value="YES">YES</option>
            <option value="NO">NO</option>
          </select>
        </div>
      </div>

      {/* Tabela */}
      <div className="overflow-x-auto rounded-lg border border-slate-700 bg-slate-800">
        {sortedPositions.length === 0 ? (
          <div className="text-center py-8 text-slate-500">
            Nenhuma posição fechada no período selecionado
          </div>
        ) : (
          <table className="w-full text-sm">
            {/* Header */}
            <thead>
              <tr className="border-b border-slate-700 bg-slate-900">
                <th className="px-4 py-2 text-left text-slate-300">
                  {renderSortHeader('market', 'Mercado')}
                </th>
                <th className="px-4 py-2 text-center text-slate-300">Lado</th>
                <th className="px-4 py-2 text-right text-slate-300">
                  {renderSortHeader('entry', 'Entrada')}
                </th>
                <th className="px-4 py-2 text-right text-slate-300">
                  {renderSortHeader('exit', 'Saída')}
                </th>
                <th className="px-4 py-2 text-right text-slate-300">Tamanho</th>
                <th className="px-4 py-2 text-right text-slate-300">
                  {renderSortHeader('pnl', 'PnL')}
                </th>
                <th className="px-4 py-2 text-center text-slate-300">Tipo Saída</th>
                <th className="px-4 py-2 text-left text-slate-300">
                  {renderSortHeader('date', 'Data')}
                </th>
              </tr>
            </thead>

            {/* Body */}
            <tbody>
              {sortedPositions.map((pos) => {
                const sideColor = pos.side === 'YES' ? 'bg-cyan-500/20 text-cyan-300' : 'bg-amber-500/20 text-amber-300';
                const pnlColor = pos.currentPnL >= 0 ? 'text-green-400' : 'text-red-400';
                const date = new Date(pos.lastUpdate || 0).toLocaleString('pt-BR');

                return (
                  <tr
                    key={pos.id}
                    className="border-b border-slate-700 hover:bg-slate-700/50 transition-colors"
                  >
                    <td className="px-4 py-2 text-slate-300 truncate max-w-xs">{pos.marketName}</td>
                    <td className="px-4 py-2 text-center">
                      <span className={`px-2 py-1 rounded text-xs font-semibold ${sideColor}`}>
                        {pos.side}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-right font-mono text-slate-300">
                      ${pos.entryPrice.toFixed(4)}
                    </td>
                    <td className="px-4 py-2 text-right font-mono text-slate-300">
                      ${pos.currentPrice.toFixed(4)}
                    </td>
                    <td className="px-4 py-2 text-right font-mono text-slate-300">
                      {pos.positionSize.toFixed(2)} USDC
                    </td>
                    <td className={`px-4 py-2 text-right font-mono font-semibold ${pnlColor}`}>
                      {pos.currentPnL >= 0 ? '+' : ''}${pos.currentPnL.toFixed(2)} ({pos.currentPnLPercent.toFixed(1)}%)
                    </td>
                    <td className="px-4 py-2 text-center">
                      <span className="text-xs text-slate-400">Manual</span>
                    </td>
                    <td className="px-4 py-2 text-slate-400 text-xs">{date}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Linha de Totais */}
      {sortedPositions.length > 0 && (
        <div className="bg-slate-900 border border-slate-700 rounded p-4 flex gap-8">
          <div>
            <span className="text-sm text-slate-400">Total Investido:</span>
            <p className="text-lg font-bold text-slate-100">
              ${totals.totalInvested.toFixed(2)} USDC
            </p>
          </div>
          <div>
            <span className="text-sm text-slate-400">Total PnL:</span>
            <p className={`text-lg font-bold ${totals.totalPnL >= 0 ? 'text-green-400' : 'text-red-400'}`}>
              {totals.totalPnL >= 0 ? '+' : ''}${totals.totalPnL.toFixed(2)}
            </p>
          </div>
          <div>
            <span className="text-sm text-slate-400">Win Rate:</span>
            <p className="text-lg font-bold text-slate-100">{totals.winRate.toFixed(1)}%</p>
          </div>
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <AlertCircle size={16} />
            <span>
              {sortedPositions.length} posições fechadas
              {selectedAccountId ? ` (conta ${selectedAccountId.slice(0, 8)}...)` : ''}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

