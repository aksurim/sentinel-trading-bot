/**
 * GlobalSettings.tsx
 * 
 * FASE 6.4 — Página Secundária /dashboard/settings
 * Painel de configurações globais do sistema
 * 
 * Features:
 * - Limites de risco globais
 * - Toggle DRY_RUN com confirmação
 * - Status do sistema (versão, uptime, últimos dados)
 * - Botão resetar conexões WS
 * 
 * HISTÓRICO:
 * - Criado: 2026-03-24
 * - Etapa: 6.4 Páginas Secundárias
 * - Status: Componente painel principal
 */

'use client';

import React, { useState } from 'react';
import { AlertTriangle, RotateCcw, CheckCircle } from 'lucide-react';

interface GlobalConfig {
  maxDailyLossUsdc: number;
  maxOpenPositions: number;
  dryRun: boolean;
}

const DEFAULT_CONFIG: GlobalConfig = {
  maxDailyLossUsdc: 1000,
  maxOpenPositions: 10,
  dryRun: true,
};

export const GlobalSettings: React.FC = () => {
  const [config, setConfig] = useState<GlobalConfig>(DEFAULT_CONFIG);
  const [showDryRunConfirm, setShowDryRunConfirm] = useState(false);
  const [resettingWs, setResettingWs] = useState(false);
  const [saving, setSaving] = useState(false);
  const settingsActionsEnabled = false;

  const handleDryRunToggle = (newValue: boolean) => {
    if (!newValue) {
      // Desativar DRY_RUN requer confirmação
      setShowDryRunConfirm(true);
    } else {
      setConfig((prev) => ({ ...prev, dryRun: newValue }));
    }
  };

  const confirmDryRunDisable = () => {
    setConfig((prev) => ({ ...prev, dryRun: false }));
    setShowDryRunConfirm(false);
  };

  const handleSave = async () => {
    if (!settingsActionsEnabled) {
      return;
    }

    setSaving(true);
    try {
      // TODO: Implementar chamada API PATCH /settings
      console.log('Salvando configurações globais:', config);
      await new Promise((resolve) => setTimeout(resolve, 500));
      // Toast de sucesso
    } finally {
      setSaving(false);
    }
  };

  const handleResetWs = async () => {
    if (!settingsActionsEnabled) {
      return;
    }

    setResettingWs(true);
    try {
      // TODO: Implementar chamada API POST /websocket/reconnect
      console.log('Resetando conexões WebSocket...');
      await new Promise((resolve) => setTimeout(resolve, 1000));
      // Toast de sucesso
    } finally {
      setResettingWs(false);
    }
  };

  const systemUptime = '24h 35m'; // TODO: Buscar do backend
  const botVersion = 'v1.0.0-beta'; // TODO: Buscar do backend
  const lastDataUpdate = new Date(Date.now() - 5000).toLocaleTimeString('pt-BR');

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="bg-amber-900/30 border border-amber-700 rounded-lg p-4">
        <p className="text-sm text-amber-200">
          Painel em revisão operacional: ações de salvar e reconectar estão temporariamente bloqueadas até integração completa com backend.
        </p>
      </div>

      {/* Aviso de Capital Real */}
      {!config.dryRun && (
        <div className="bg-red-900/30 border border-red-700 rounded-lg p-4 flex items-start gap-3">
          <AlertTriangle size={20} className="text-red-400 flex-shrink-0 mt-0.5" />
          <div>
            <h3 className="font-bold text-red-300 mb-1">🚨 OPERANDO COM CAPITAL REAL</h3>
            <p className="text-sm text-red-200">
              O bot está ativo COM DINHEIRO REAL. Qualquer erro pode resultar em perdas. Certifique-se de estar monitorando ativamente.
            </p>
          </div>
        </div>
      )}

      {/* Seção 1: Limites de Risco */}
      <div className="bg-slate-800 border border-slate-700 rounded-lg p-6 space-y-4">
        <h2 className="text-xl font-bold text-slate-100">📊 Limites de Risco Global</h2>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* MAX_DAILY_LOSS_USDC */}
          <div>
            <label className="text-sm font-semibold text-slate-300 block mb-2">
              Perda Máxima Diária (USDC)
            </label>
            <input
              type="number"
              value={config.maxDailyLossUsdc}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  maxDailyLossUsdc: parseFloat(e.target.value),
                }))
              }
              className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded text-slate-100 font-mono"
            />
            <p className="text-xs text-slate-500 mt-1">
              Se a perda do dia exceder este valor, o bot pausará automaticamente
            </p>
          </div>

          {/* MAX_OPEN_POSITIONS */}
          <div>
            <label className="text-sm font-semibold text-slate-300 block mb-2">
              Máximo de Posições Abertas
            </label>
            <input
              type="number"
              value={config.maxOpenPositions}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  maxOpenPositions: parseFloat(e.target.value),
                }))
              }
              className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded text-slate-100 font-mono"
            />
            <p className="text-xs text-slate-500 mt-1">
              Limite de posições simultâneas por conta
            </p>
          </div>
        </div>
      </div>

      {/* Seção 2: DRY_RUN Mode */}
      <div className="bg-slate-800 border border-slate-700 rounded-lg p-6 space-y-4">
        <h2 className="text-xl font-bold text-slate-100">🔄 Modo Simulação</h2>

        <div className="flex items-center gap-4">
          <div className="flex-1">
            <p className="text-slate-300 mb-1">
              {config.dryRun ? '✓ DRY_RUN Ativo' : '✗ DRY_RUN Desativado'}
            </p>
            <p className="text-sm text-slate-500">
              {config.dryRun
                ? 'Sinais são gerados mas nenhuma ordem real é enviada'
                : 'ATENÇÃO: Bot operando com capital real!'}
            </p>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={config.dryRun}
              onChange={(e) => handleDryRunToggle(e.target.checked)}
              className="w-5 h-5 rounded"
            />
            <span className="text-sm font-semibold text-slate-300">
              {config.dryRun ? '🟢 Ativo' : '🔴 Inativo'}
            </span>
          </label>
        </div>

        {/* Modal de Confirmação */}
        {showDryRunConfirm && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-slate-900 border border-red-700 rounded-lg p-6 max-w-md">
              <div className="flex items-start gap-3 mb-4">
                <AlertTriangle size={24} className="text-red-400 flex-shrink-0" />
                <div>
                  <h3 className="font-bold text-red-300 mb-2">Confirmação Crítica</h3>
                  <p className="text-sm text-slate-300">
                    Você está prestes a desativar o DRY_RUN. O bot começará a enviar ordens REAIS com dinheiro de verdade. Tem certeza?
                  </p>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => setShowDryRunConfirm(false)}
                  className="flex-1 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-100 rounded font-semibold transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={confirmDryRunDisable}
                  className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded font-semibold transition-colors"
                >
                  Desativar DRY_RUN
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Seção 3: Status do Sistema */}
      <div className="bg-slate-800 border border-slate-700 rounded-lg p-6 space-y-4">
        <h2 className="text-xl font-bold text-slate-100">🔍 Status do Sistema</h2>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="bg-slate-700 rounded p-4">
            <p className="text-sm text-slate-500 mb-1">Versão</p>
            <p className="text-lg font-bold text-slate-100">{botVersion}</p>
          </div>
          <div className="bg-slate-700 rounded p-4">
            <p className="text-sm text-slate-500 mb-1">Uptime</p>
            <p className="text-lg font-bold text-green-400">{systemUptime}</p>
          </div>
          <div className="bg-slate-700 rounded p-4">
            <p className="text-sm text-slate-500 mb-1">Última Atualização</p>
            <p className="text-lg font-bold text-slate-100">{lastDataUpdate}</p>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            onClick={handleResetWs}
            disabled={resettingWs || !settingsActionsEnabled}
            className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 disabled:cursor-not-allowed disabled:bg-slate-600 text-slate-100 rounded font-semibold transition-colors"
          >
            <RotateCcw size={16} className={resettingWs ? 'animate-spin' : ''} />
            {resettingWs ? 'Reconectando...' : 'Reconectar WebSocket (em revisão)'}
          </button>
        </div>
      </div>

      {/* Botões de Ação */}
      <div className="flex gap-2">
        <button
          onClick={handleSave}
          disabled={saving || !settingsActionsEnabled}
          className="flex items-center gap-2 px-6 py-3 bg-green-600 hover:bg-green-700 disabled:cursor-not-allowed disabled:bg-slate-600 text-white rounded font-bold transition-colors"
        >
          <CheckCircle size={18} />
          {saving ? 'Salvando...' : 'Salvar Configurações (em revisão)'}
        </button>
      </div>
    </div>
  );
};

