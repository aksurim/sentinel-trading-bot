'use client';

/**
 * components/dashboard/ExitConfigPanel.tsx
 *
 * Painel configurável para gerenciar parâmetros de saída (stop-gain/stop-loss)
 * Permite que o usuário customize valores em tempo real
 */

import { useEffect, useState } from 'react';
import { useExitConfig } from '@/hooks/useExitConfig';
import { DEFAULT_EXIT_CONFIG, ExitConfigFormData } from '@/types/exit-config';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AlertCircle, CheckCircle2, RotateCcw, Save } from 'lucide-react';

interface ExitConfigPanelProps {
  accountId: string;
}

export function ExitConfigPanel({ accountId }: ExitConfigPanelProps) {
  const { config, isLoading, updateConfig, isUpdating, resetConfig, isResetting } =
    useExitConfig(accountId);
  const [formData, setFormData] = useState<ExitConfigFormData>(
    config || DEFAULT_EXIT_CONFIG,
  );
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    if (!config || isDirty) {
      return;
    }

    setFormData({
      stopGainTokenPrice: config.stopGainTokenPrice,
      stopGainPerShare: config.stopGainPerShare,
      stopLossBtcReversion: config.stopLossBtcReversion,
      stopLossPerShare: config.stopLossPerShare,
      minTimeBeforeExit: config.minTimeBeforeExit,
    });
  }, [config, isDirty]);

  const handleInputChange = (field: keyof ExitConfigFormData, value: string) => {
    const normalizedValue = value.replace(',', '.');
    const parsed = Number.parseFloat(normalizedValue);
    const numValue = Number.isFinite(parsed) ? parsed : 0;
    setFormData((prev) => ({
      ...prev,
      [field]: numValue,
    }));
    setIsDirty(true);
  };

  const handleSave = () => {
    updateConfig(formData, {
      onSuccess: () => {
        setIsDirty(false);
      },
    });
  };

  const handleReset = () => {
    resetConfig();
    setFormData(DEFAULT_EXIT_CONFIG);
    setIsDirty(false);
  };

  if (isLoading) {
    return (
      <Card className="p-6 border-cyan-500/20 bg-gradient-to-br from-slate-900 to-slate-800">
        <div className="flex items-center justify-center h-64">
          <div className="text-cyan-400 animate-pulse">Carregando configurações...</div>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-2">
        <h2 className="text-2xl font-bold text-cyan-400 font-mono">EXIT CONFIG</h2>
        <p className="text-sm text-gray-400">
          Configure os parâmetros de saída automática (stop-gain/stop-loss)
        </p>
      </div>

      {/* Cards de configuração */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* STOP GAIN */}
        <Card className="p-4 border-green-500/20 bg-gradient-to-br from-green-950 to-slate-900">
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-green-400" />
              <h3 className="font-mono font-bold text-green-400">STOP GAIN</h3>
            </div>

            {/* Token Price */}
            <div className="space-y-2">
              <Label className="text-xs text-gray-400">
                Token YES ≥ USD (vender com lucro)
              </Label>
              <Input
                type="number"
                step="0.01"
                value={formData.stopGainTokenPrice}
                onChange={(e) =>
                  handleInputChange('stopGainTokenPrice', e.target.value)
                }
                className="bg-slate-800 border-green-500/30 text-green-400 font-mono"
              />
              <p className="text-xs text-gray-500">
                Padrão: ${DEFAULT_EXIT_CONFIG.stopGainTokenPrice.toFixed(2)}
              </p>
            </div>

            {/* Per Share Gain */}
            <div className="space-y-2">
              <Label className="text-xs text-gray-400">
                Ganho por Share (USD)
              </Label>
              <Input
                type="number"
                step="0.01"
                value={formData.stopGainPerShare}
                onChange={(e) =>
                  handleInputChange('stopGainPerShare', e.target.value)
                }
                className="bg-slate-800 border-green-500/30 text-green-400 font-mono"
              />
              <p className="text-xs text-gray-500">
                Padrão: ${DEFAULT_EXIT_CONFIG.stopGainPerShare.toFixed(2)}
              </p>
            </div>
          </div>
        </Card>

        {/* STOP LOSS */}
        <Card className="p-4 border-red-500/20 bg-gradient-to-br from-red-950 to-slate-900">
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-red-400" />
              <h3 className="font-mono font-bold text-red-400">STOP LOSS</h3>
            </div>

            {/* BTC Reversion */}
            <div className="space-y-2">
              <Label className="text-xs text-gray-400">
                BTC reverteu % (Binance)
              </Label>
              <Input
                type="number"
                step="0.01"
                value={formData.stopLossBtcReversion}
                onChange={(e) =>
                  handleInputChange('stopLossBtcReversion', e.target.value)
                }
                className="bg-slate-800 border-red-500/30 text-red-400 font-mono"
              />
              <p className="text-xs text-gray-500">
                Padrão: {DEFAULT_EXIT_CONFIG.stopLossBtcReversion.toFixed(2)}%
              </p>
            </div>

            {/* Per Share Loss */}
            <div className="space-y-2">
              <Label className="text-xs text-gray-400">
                Perda por Share (USD)
              </Label>
              <Input
                type="number"
                step="0.01"
                value={formData.stopLossPerShare}
                onChange={(e) =>
                  handleInputChange('stopLossPerShare', e.target.value)
                }
                className="bg-slate-800 border-red-500/30 text-red-400 font-mono"
              />
              <p className="text-xs text-gray-500">
                Padrão: ${DEFAULT_EXIT_CONFIG.stopLossPerShare.toFixed(2)}
              </p>
            </div>
          </div>
        </Card>
      </div>

      {/* Min Time Before Exit */}
      <Card className="p-4 border-amber-500/20 bg-gradient-to-br from-amber-950 to-slate-900">
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-amber-400" />
            <h3 className="font-mono font-bold text-amber-400">REGRAS</h3>
          </div>

          <div className="space-y-2">
            <Label className="text-xs text-gray-400">
              Tempo Mínimo Antes de Sair (segundos)
            </Label>
            <Input
              type="number"
              step="1"
              value={formData.minTimeBeforeExit}
              onChange={(e) =>
                handleInputChange('minTimeBeforeExit', e.target.value)
              }
              className="bg-slate-800 border-amber-500/30 text-amber-400 font-mono"
            />
            <p className="text-xs text-gray-500">
              Padrão: {DEFAULT_EXIT_CONFIG.minTimeBeforeExit}s
              <br />
              Se tempo restante &lt; este valor → não sair (deixa resolver)
            </p>
          </div>
        </div>
      </Card>

      {/* Status Badge */}
      {config && (
        <div className="flex items-center justify-between p-3 bg-slate-800/50 rounded border border-slate-700/50">
          <div className="flex items-center gap-2 text-xs text-gray-400">
            <span>Última atualização:</span>
            <span className="text-cyan-400 font-mono">
              {new Date(config.updatedAt).toLocaleString('pt-BR')}
            </span>
          </div>
        </div>
      )}

      {/* Buttons */}
      <div className="flex gap-2 justify-end">
        <Button
          onClick={handleReset}
          disabled={isResetting || !isDirty}
          variant="outline"
          className="border-gray-600 text-gray-400 hover:bg-gray-900 hover:text-gray-200"
        >
          <RotateCcw className="w-4 h-4 mr-2" />
          {isResetting ? 'Resetando...' : 'Resetar'}
        </Button>

        <Button
          onClick={handleSave}
          disabled={isUpdating || !isDirty}
          className="bg-cyan-600 hover:bg-cyan-500 text-white"
        >
          <Save className="w-4 h-4 mr-2" />
          {isUpdating ? 'Salvando...' : 'Salvar'}
        </Button>
      </div>
    </div>
  );
}



