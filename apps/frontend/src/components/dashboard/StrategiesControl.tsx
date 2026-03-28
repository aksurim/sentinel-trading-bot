/**
 * StrategiesControl.tsx
 * 
 * FASE 6.4 — Página Secundária /dashboard/strategies
 * Painel de controle de estratégias por conta
 * 
 * Features:
 * - Toggle por estratégia/conta
 * - Parâmetros editáveis:
 *   * MIN_CONFIDENCE (slider 0.35 a 0.9)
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
import { Save, RotateCcw, AlertCircle } from 'lucide-react';
import { useStrategyConfig } from '@/hooks/useStrategyConfig';

interface StrategyConfigForm {
  isEnabled: boolean;
  minConfidence: number;
  maxPositionUsdc: number;
  maxDailyLossUsdc: number;
  maxOpenPositions: number;
  arbMinProfitPct: number;
  exitStopGainPrice: number;
  exitStopGainDelta: number;
  exitStopLossDelta: number;
  exitBtcReversalPct: number;
  exitMinSecondsRemaining: number;
}

const DEFAULT_CONFIG: StrategyConfigForm = {
  isEnabled: true,
  minConfidence: 0.65,
  maxPositionUsdc: 1,
  maxDailyLossUsdc: 1,
  maxOpenPositions: 1,
  arbMinProfitPct: 0.03,
  exitStopGainPrice: 0.85,
  exitStopGainDelta: 0.3,
  exitStopLossDelta: 0.15,
  exitBtcReversalPct: 0.2,
  exitMinSecondsRemaining: 60,
};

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

  const [formData, setFormData] = useState<StrategyConfigForm>(DEFAULT_CONFIG);
  const [isDirty, setIsDirty] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const parseInputNumber = (rawValue: string): number => {
    const normalized = rawValue.replace(',', '.');
    const parsed = Number.parseFloat(normalized);
    return Number.isFinite(parsed) ? parsed : 0;
  };

  useEffect(() => {
    if (!config || isDirty) {
      return;
    }

    setFormData({
      isEnabled: config.isEnabled,
      minConfidence: config.minConfidence,
      maxPositionUsdc: config.maxPositionUsdc,
      maxDailyLossUsdc: config.maxDailyLossUsdc,
      maxOpenPositions: config.maxOpenPositions,
      arbMinProfitPct: config.arbMinProfitPct,
      exitStopGainPrice: config.exitStopGainPrice,
      exitStopGainDelta: config.exitStopGainDelta,
      exitStopLossDelta: config.exitStopLossDelta,
      exitBtcReversalPct: config.exitBtcReversalPct,
      exitMinSecondsRemaining: config.exitMinSecondsRemaining,
    });
  }, [config, isDirty]);

  const updateField = <TKey extends keyof StrategyConfigForm>(
    field: TKey,
    value: StrategyConfigForm[TKey],
  ) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
    setIsDirty(true);
  };

  const handleSave = () => {
    setSaveMessage(null);

    updateConfig(
      {
        strategyId,
        marketKey,
        isEnabled: formData.isEnabled,
        minConfidence: formData.minConfidence,
        maxPositionUsdc: formData.maxPositionUsdc,
        maxDailyLossUsdc: formData.maxDailyLossUsdc,
        maxOpenPositions: formData.maxOpenPositions,
        arbMinProfitPct: formData.arbMinProfitPct,
        exitStopGainPrice: formData.exitStopGainPrice,
        exitStopGainDelta: formData.exitStopGainDelta,
        exitStopLossDelta: formData.exitStopLossDelta,
        exitBtcReversalPct: formData.exitBtcReversalPct,
        exitMinSecondsRemaining: formData.exitMinSecondsRemaining,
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
    if (!config) {
      setFormData(DEFAULT_CONFIG);
      setIsDirty(false);
      return;
    }

    setFormData({
      isEnabled: config.isEnabled,
      minConfidence: config.minConfidence,
      maxPositionUsdc: config.maxPositionUsdc,
      maxDailyLossUsdc: config.maxDailyLossUsdc,
      maxOpenPositions: config.maxOpenPositions,
      arbMinProfitPct: config.arbMinProfitPct,
      exitStopGainPrice: config.exitStopGainPrice,
      exitStopGainDelta: config.exitStopGainDelta,
      exitStopLossDelta: config.exitStopLossDelta,
      exitBtcReversalPct: config.exitBtcReversalPct,
      exitMinSecondsRemaining: config.exitMinSecondsRemaining,
    });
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
                checked={formData.isEnabled}
                onChange={(e) => updateField('isEnabled', e.target.checked)}
                className="w-4 h-4 rounded"
              />
              <span className="text-sm text-slate-300">
                {formData.isEnabled ? 'Ativo' : 'Inativo'}
              </span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div>
            <label className="text-sm font-semibold text-slate-300 block mb-2">MIN_CONFIDENCE</label>
            <div className="space-y-2">
              <input
                type="range"
                min="0.35"
                max="0.9"
                step="0.05"
                value={formData.minConfidence}
                onChange={(e) => updateField('minConfidence', parseInputNumber(e.target.value))}
                className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer"
              />
              <div className="flex justify-between text-xs text-slate-500">
                <span>0.35</span>
                <span className="font-mono font-bold text-slate-100">{formData.minConfidence.toFixed(2)}</span>
                <span>0.9</span>
              </div>
            </div>
          </div>

          <div>
            <label className="text-sm font-semibold text-slate-300 block mb-2">MAX_POSITION_USDC</label>
            <input
              type="number"
              value={formData.maxPositionUsdc}
              onChange={(e) => updateField('maxPositionUsdc', parseInputNumber(e.target.value))}
              className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded text-slate-100 font-mono"
            />
          </div>

          <div>
            <label className="text-sm font-semibold text-slate-300 block mb-2">MAX_DAILY_LOSS_USDC</label>
            <input
              type="number"
              value={formData.maxDailyLossUsdc}
              onChange={(e) => updateField('maxDailyLossUsdc', parseInputNumber(e.target.value))}
              className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded text-slate-100 font-mono"
            />
          </div>

          <div>
            <label className="text-sm font-semibold text-slate-300 block mb-2">MAX_OPEN_POSITIONS</label>
            <input
              type="number"
              step="1"
              value={formData.maxOpenPositions}
              onChange={(e) => updateField('maxOpenPositions', Math.max(1, Math.floor(parseInputNumber(e.target.value))))}
              className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded text-slate-100 font-mono"
            />
          </div>

          <div>
            <label className="text-sm font-semibold text-slate-300 block mb-2">EXIT_STOP_GAIN_PRICE</label>
            <input
              type="number"
              step="0.01"
              value={formData.exitStopGainPrice}
              onChange={(e) => updateField('exitStopGainPrice', parseInputNumber(e.target.value))}
              className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded text-slate-100 font-mono"
            />
          </div>

          <div>
            <label className="text-sm font-semibold text-slate-300 block mb-2">EXIT_STOP_LOSS_DELTA</label>
            <input
              type="number"
              step="0.01"
              value={formData.exitStopLossDelta}
              onChange={(e) => updateField('exitStopLossDelta', parseInputNumber(e.target.value))}
              className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded text-slate-100 font-mono"
            />
          </div>

          <div>
            <label className="text-sm font-semibold text-slate-300 block mb-2">EXIT_STOP_GAIN_DELTA</label>
            <input
              type="number"
              step="0.01"
              value={formData.exitStopGainDelta}
              onChange={(e) => updateField('exitStopGainDelta', parseInputNumber(e.target.value))}
              className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded text-slate-100 font-mono"
            />
          </div>

          <div>
            <label className="text-sm font-semibold text-slate-300 block mb-2">EXIT_BTC_REVERSAL_PCT</label>
            <input
              type="number"
              step="0.01"
              value={formData.exitBtcReversalPct}
              onChange={(e) => updateField('exitBtcReversalPct', parseInputNumber(e.target.value))}
              className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded text-slate-100 font-mono"
            />
          </div>

          <div>
            <label className="text-sm font-semibold text-slate-300 block mb-2">EXIT_MIN_SECONDS_REMAINING</label>
            <input
              type="number"
              step="1"
              value={formData.exitMinSecondsRemaining}
              onChange={(e) =>
                updateField(
                  'exitMinSecondsRemaining',
                  Math.max(1, Math.floor(parseInputNumber(e.target.value))),
                )
              }
              className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded text-slate-100 font-mono"
            />
          </div>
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
            <RotateCcw size={16} />
            Reset
          </button>
        </div>

        {!formData.isEnabled && (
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

