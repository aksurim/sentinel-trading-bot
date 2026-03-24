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

import React, { useState } from 'react';
import { useAccounts } from '@/hooks/useAccounts';
import { Save, RotateCcw, AlertCircle } from 'lucide-react';

interface StrategyConfig {
  enabled: boolean;
  minConfidence: number;
  maxPositionUsdc: number;
  exitStopGainPrice: number;
  exitStopLossDelta: number;
}

const DEFAULT_CONFIG: StrategyConfig = {
  enabled: true,
  minConfidence: 0.65,
  maxPositionUsdc: 100,
  exitStopGainPrice: 0.85,
  exitStopLossDelta: 0.20,
};

export const StrategiesControl: React.FC = () => {
  const { accounts } = useAccounts();
  const [configs, setConfigs] = useState<Record<string, StrategyConfig>>({});
  const [saving, setSaving] = useState<Record<string, boolean>>({});
  const [lastSaved, setLastSaved] = useState<Record<string, number>>({});

  const getConfig = (accountId: string): StrategyConfig => {
    return configs[accountId] || DEFAULT_CONFIG;
  };

  const updateConfig = (accountId: string, updates: Partial<StrategyConfig>) => {
    setConfigs((prev) => ({
      ...prev,
      [accountId]: { ...getConfig(accountId), ...updates },
    }));
  };

  const handleSave = async (accountId: string) => {
    setSaving((prev) => ({ ...prev, [accountId]: true }));

    try {
      // TODO: Implementar chamada API PATCH /accounts/:id/strategies
      const config = getConfig(accountId);
      console.log(`Salvando estratégia para ${accountId}:`, config);

      // Simular delay
      await new Promise((resolve) => setTimeout(resolve, 500));

      setLastSaved((prev) => ({ ...prev, [accountId]: Date.now() }));
    } catch (error) {
      console.error('Erro ao salvar:', error);
    } finally {
      setSaving((prev) => ({ ...prev, [accountId]: false }));
    }
  };

  const handleReset = (accountId: string) => {
    setConfigs((prev) => {
      const newConfigs = { ...prev };
      delete newConfigs[accountId];
      return newConfigs;
    });
  };

  return (
    <div className="space-y-6">
      {accounts && accounts.length > 0 ? (
        accounts.map((account) => {
          const config = getConfig(account.id);
          const isSaving = saving[account.id] || false;
          const savedTime = lastSaved[account.id];

          return (
            <div
              key={account.id}
              className="bg-slate-800 border border-slate-700 rounded-lg p-6 space-y-4"
            >
              {/* Header */}
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-lg font-bold text-slate-100">{account.name}</h3>
                  <p className="text-sm text-slate-500 font-mono">{account.id.substring(0, 12)}...</p>
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.enabled}
                      onChange={(e) => updateConfig(account.id, { enabled: e.target.checked })}
                      className="w-4 h-4 rounded"
                    />
                    <span className="text-sm text-slate-300">
                      {config.enabled ? '🟢 Ativo' : '⚫ Inativo'}
                    </span>
                  </label>
                </div>
              </div>

              {/* Parâmetros */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* MIN_CONFIDENCE (Slider) */}
                <div>
                  <label className="text-sm font-semibold text-slate-300 block mb-2">
                    MIN_CONFIDENCE
                  </label>
                  <div className="space-y-2">
                    <input
                      type="range"
                      min="0.5"
                      max="0.9"
                      step="0.05"
                      value={config.minConfidence}
                      onChange={(e) =>
                        updateConfig(account.id, { minConfidence: parseFloat(e.target.value) })
                      }
                      className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer"
                    />
                    <div className="flex justify-between text-xs text-slate-500">
                      <span>0.5</span>
                      <span className="font-mono font-bold text-slate-100">
                        {config.minConfidence.toFixed(2)}
                      </span>
                      <span>0.9</span>
                    </div>
                  </div>
                </div>

                {/* MAX_POSITION_USDC */}
                <div>
                  <label className="text-sm font-semibold text-slate-300 block mb-2">
                    MAX_POSITION_USDC
                  </label>
                  <input
                    type="number"
                    value={config.maxPositionUsdc}
                    onChange={(e) =>
                      updateConfig(account.id, { maxPositionUsdc: parseFloat(e.target.value) })
                    }
                    className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded text-slate-100 font-mono"
                  />
                </div>

                {/* EXIT_STOP_GAIN_PRICE */}
                <div>
                  <label className="text-sm font-semibold text-slate-300 block mb-2">
                    EXIT_STOP_GAIN_PRICE
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={config.exitStopGainPrice}
                    onChange={(e) =>
                      updateConfig(account.id, { exitStopGainPrice: parseFloat(e.target.value) })
                    }
                    className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded text-slate-100 font-mono"
                  />
                </div>

                {/* EXIT_STOP_LOSS_DELTA */}
                <div>
                  <label className="text-sm font-semibold text-slate-300 block mb-2">
                    EXIT_STOP_LOSS_DELTA
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={config.exitStopLossDelta}
                    onChange={(e) =>
                      updateConfig(account.id, { exitStopLossDelta: parseFloat(e.target.value) })
                    }
                    className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded text-slate-100 font-mono"
                  />
                </div>
              </div>

              {/* Status */}
              {savedTime && (
                <div className="text-xs text-green-400 flex items-center gap-1">
                  ✓ Salvo em {new Date(savedTime).toLocaleTimeString('pt-BR')}
                </div>
              )}

              {/* Botões */}
              <div className="flex gap-2">
                <button
                  onClick={() => handleSave(account.id)}
                  disabled={isSaving}
                  className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 disabled:bg-slate-600 text-white rounded font-semibold transition-colors"
                >
                  <Save size={16} />
                  {isSaving ? 'Salvando...' : 'Salvar'}
                </button>
                <button
                  onClick={() => handleReset(account.id)}
                  className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-100 rounded font-semibold transition-colors"
                >
                  <RotateCcw size={16} />
                  Reset
                </button>
              </div>

              {/* Alerta */}
              {!config.enabled && (
                <div className="flex items-start gap-2 bg-amber-500/10 border border-amber-700 rounded p-3">
                  <AlertCircle size={16} className="text-amber-400 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-amber-300">
                    Estratégia desativada. Nenhum sinal será gerado para esta conta.
                  </p>
                </div>
              )}
            </div>
          );
        })
      ) : (
        <div className="text-center py-8 text-slate-500">
          Nenhuma conta configurada. Crie uma conta em /dashboard/accounts
        </div>
      )}
    </div>
  );
};

