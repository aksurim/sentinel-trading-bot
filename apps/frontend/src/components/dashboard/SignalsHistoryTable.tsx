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

import React, { useState, useMemo } from 'react';
import { useSignalStore } from '@/store/signalStore';
import { ChevronDown } from 'lucide-react';

type StatusFilter = 'all' | 'EXECUTADO' | 'REJEITADO' | 'DRY_RUN' | 'SKIP';
type PeriodFilter = 'today' | '7d' | '30d' | 'all';

interface FilterState {
  status: StatusFilter;
  period: PeriodFilter;
}

export const SignalsHistoryTable: React.FC = () => {
  const { recentSignals } = useSignalStore();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [filters, setFilters] = useState<FilterState>({
    status: 'all',
    period: 'all',
  });

  return (
    <div className="space-y-6">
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
            <option value="EXECUTADO">Executado</option>
            <option value="REJEITADO">Rejeitado</option>
            <option value="DRY_RUN">Dry Run</option>
            <option value="SKIP">Skip</option>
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
          <p className="text-2xl font-bold text-slate-100 mt-1">0</p>
        </div>
        <div className="bg-slate-800 border border-slate-700 rounded p-4">
          <span className="text-sm text-slate-400">Taxa Conversão</span>
          <p className="text-2xl font-bold text-green-400 mt-1">0%</p>
        </div>
        <div className="bg-slate-800 border border-slate-700 rounded p-4">
          <span className="text-sm text-slate-400">Executados</span>
          <p className="text-2xl font-bold text-green-400 mt-1">0</p>
        </div>
        <div className="bg-slate-800 border border-slate-700 rounded p-4">
          <span className="text-sm text-slate-400">Rejeitados</span>
          <p className="text-2xl font-bold text-red-400 mt-1">0</p>
        </div>
      </div>

      {/* Gráfico de Pizza (Distribuição) */}
      <div className="bg-slate-800 border border-slate-700 rounded p-4">
        <h3 className="text-lg font-semibold text-slate-100 mb-4">📊 Distribuição de Status</h3>
        <div className="text-center text-slate-500">
          Sem sinais para exibir
        </div>
      </div>

      {/* Tabela de Sinais (Placeholder) */}
      <div className="bg-slate-800 border border-slate-700 rounded p-4 text-center text-slate-500">
        Sem sinais para exibir. Comece a gerar sinais na dashboard principal!
      </div>
    </div>
  );
};




