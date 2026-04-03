/**
 * StrategiesControl.tsx
 * 
 * FASE 6.4 — Página Secundária /dashboard/strategies
 * Painel de controle de estratégias por conta
 * 
 * Features:
 * - Toggle por estratégia/conta
 * - Parâmetros editáveis:
 *   * MIN_CONFIDENCE (slider 0.5 a 0.9)
 *   * MAX_POSITION_USDC (input)
 *   * EXIT_STOP_GAIN_PRICE (input)
 *   * EXIT_STOP_LOSS_DELTA (input)
 * - Salvamento via API PATCH
 * - Status de sincronização
 * 
 * HISTÓRICO:
 * - Criado: 2026-03-24
 * - Etapa: 6.4 Páginas Secundárias
 * - Status: Componente painel principal
 */

'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Save, AlertCircle, SlidersHorizontal } from 'lucide-react';
import { useStrategyConfig } from '@/hooks/useStrategyConfig';

interface StrategiesControlProps {
  accountId: string;
}

export const StrategiesControl: React.FC<StrategiesControlProps> = ({ accountId }) => {
  const strategyId = 'btc5min';
  const marketKey = 'btc-updown-5m';

  const {
    config,
    isLoading,
    isError,
    error,
    isUpdating,
    updateConfig,
    isUpdateError,
    updateError,
  } = useStrategyConfig({
    accountId,
    strategyId,
    marketKey,
  });

  const [isEnabled, setIsEnabled] = useState<boolean>(true);
  const [isDirty, setIsDirty] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!config || isDirty) {
      return;
    }

    setIsEnabled(config.isEnabled);
  }, [config, isDirty]);

  const handleSave = () => {
    setSaveMessage(null);

    updateConfig(
      {
        strategyId,
        marketKey,
        isEnabled,
      },
      {
        onSuccess: () => {
          setIsDirty(false);
          setLastSavedAt(Date.now());
          setSaveMessage('Configuracao salva com sucesso.');
        },
        onError: () => {
          setSaveMessage('Falha ao salvar configuracao. Verifique a conexao com o backend.');
        },
      },
    );
  };

  const handleReset = () => {
    if (config) {
      setIsEnabled(config.isEnabled);
    }
    setIsDirty(false);
  };

  if (isLoading) {
    return <div className="text-sm text-slate-400">Carregando configuracao da estrategia...</div>;
  }

  if (isError) {
    return (
      <div className="rounded border border-red-700 bg-red-500/10 px-4 py-3 text-sm text-red-300">
        Falha ao carregar configuracao de estrategia. {error instanceof Error ? error.message : ''}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-slate-800 border border-slate-700 rounded-lg p-6 space-y-4">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-lg font-bold text-slate-100">BTC 5min</h3>
            <p className="text-sm text-slate-500 font-mono">marketKey: {marketKey}</p>
          </div>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isEnabled}
                onChange={(e) => {
                  setIsEnabled(e.target.checked);
                  setIsDirty(true);
                }}
                className="w-4 h-4 rounded"
              />
              <span className="text-sm text-slate-300">
                {isEnabled ? 'Ativo' : 'Inativo'}
              </span>
            </label>
          </div>
        </div>

        <div className="rounded border border-slate-700 bg-slate-900/70 p-4 text-sm text-slate-300">
          <p className="font-semibold text-cyan-300">Arquitetura aplicada nesta fase</p>
          <p className="mt-1">
            Esta tela controla apenas a ativacao da estrategia por conta/mercado.
          </p>
          <p className="mt-1 text-slate-400">
            Todo tuning de risco, saida e simulacao foi centralizado em Settings.
          </p>
          <Link
            href="/dashboard/settings"
            className="mt-3 inline-flex items-center gap-2 rounded border border-cyan-500/50 bg-cyan-500/10 px-3 py-1.5 text-xs font-bold text-cyan-300 hover:bg-cyan-500/20"
          >
            <SlidersHorizontal size={14} />
            Abrir tuning em Settings
          </Link>
        </div>

        {saveMessage && (
          <div className="text-xs text-cyan-300">{saveMessage}</div>
        )}

        {isUpdateError && (
          <div className="text-xs text-red-300">
            Erro no salvamento: {updateError instanceof Error ? updateError.message : 'erro desconhecido'}
          </div>
        )}

        {lastSavedAt && (
          <div className="text-xs text-green-400 flex items-center gap-1">
            Salvo em {new Date(lastSavedAt).toLocaleTimeString('pt-BR')}
          </div>
        )}

        {config && (
          <div className="text-xs text-cyan-400">Origem atual: {config.source.toUpperCase()}</div>
        )}

        <div className="flex gap-2">
          <button
            onClick={handleSave}
            disabled={isUpdating || !isDirty}
            className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 disabled:bg-slate-600 text-white rounded font-semibold transition-colors"
          >
            <Save size={16} />
            {isUpdating ? 'Salvando...' : 'Salvar'}
          </button>
          <button
            onClick={handleReset}
            className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-100 rounded font-semibold transition-colors"
          >
            Recarregar estado
          </button>
        </div>

        {!isEnabled && (
          <div className="flex items-start gap-2 bg-amber-500/10 border border-amber-700 rounded p-3">
            <AlertCircle size={16} className="text-amber-400 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-amber-300">
              Estrategia desativada. Nenhum sinal sera gerado para esta conta.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

