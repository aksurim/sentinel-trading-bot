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

import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import { useSession } from 'next-auth/react';
import { useDashboardContextStore } from '@/store/dashboardContextStore';
import { useTradeAudioStore } from '@/store/tradeAudioStore';
import { playTradeAudio, TradeAudioEvent } from '@/lib/trade-audio';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';

type OperationMode = 'SIMULADO' | 'REAL';

interface ExecutorModeResponse {
  success: boolean;
  mode: OperationMode;
  dryRun: boolean;
  realModeUnlocked: boolean;
  modeSwitchEnabled: boolean;
  message?: string;
}

interface StrategyConfigResponse {
  success: boolean;
  data: {
    strategyId: string;
    marketKey: string | null;
    maxDailyLossUsdc: number;
    maxOpenPositions: number;
    minConfidence: number;
    source: 'db' | 'env';
    extraConfig?: Record<string, unknown>;
  };
}

interface TradingReadinessResponse {
  status: 'PRONTA_PARA_OPERAR' | 'SALDO_INSUFICIENTE' | 'CREDENCIAL_INVALIDA';
  reason?: string;
  balance?: string;
  allowance?: string;
}

interface SimulatorConfigForm {
  initialBalanceUsdc: number;
  maxStakeUsdc: number;
  binanceTriggerDeltaUsd: number;
  saidaSafetyPct: number;
  saidaBonusPct: number;
  janelaInicioSegundos: number;
  janelaFimSegundos: number;
  maxPositionHoldMs: number;
  saidaMinHoldMs: number;
  stopLossPolyDelta: number;
  stopLossConfirmTicks: number;
  stopLossBinanceReversalDeltaUsd: number;
  settlementHighMid: number;
  settlementLowMid: number;
  settlementConfirmTicks: number;
  postCloseCooldownMs: number;
  simulationEnableFees: boolean;
  simulationFeeRatePct: number;
  simulationEnableSlippage: boolean;
  simulationSlippagePct: number;
  maxDrawdownPct: number;
}

const DEFAULT_SIMULATOR_CONFIG: SimulatorConfigForm = {
  initialBalanceUsdc: 50,
  maxStakeUsdc: 3,
  binanceTriggerDeltaUsd: 6,
  saidaSafetyPct: 0.5,
  saidaBonusPct: 1,
  janelaInicioSegundos: 270,
  janelaFimSegundos: 60,
  maxPositionHoldMs: 30000,
  saidaMinHoldMs: 2000,
  stopLossPolyDelta: 0.05,
  stopLossConfirmTicks: 2,
  stopLossBinanceReversalDeltaUsd: 1.5,
  settlementHighMid: 0.98,
  settlementLowMid: 0.02,
  settlementConfirmTicks: 3,
  postCloseCooldownMs: 3000,
  simulationEnableFees: false,
  simulationFeeRatePct: 0.0156,
  simulationEnableSlippage: false,
  simulationSlippagePct: 0.001,
  maxDrawdownPct: 20,
};

export const GlobalSettings: React.FC = () => {
  const { data: session } = useSession();
  const backendToken = session?.backendToken;
  const selectedAccountId = useDashboardContextStore((state) => state.selectedAccountId);

  const [modeInfo, setModeInfo] = useState<ExecutorModeResponse | null>(null);
  const [maxOpenPositions, setMaxOpenPositions] = useState<number>(1);
  const [readiness, setReadiness] = useState<TradingReadinessResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSwitchingMode, setIsSwitchingMode] = useState<boolean>(false);
  const [isSavingSimulatorConfig, setIsSavingSimulatorConfig] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdateMs, setLastUpdateMs] = useState<number>(Date.now());
  const [simulatorConfig, setSimulatorConfig] = useState<SimulatorConfigForm>(DEFAULT_SIMULATOR_CONFIG);
  const tradeAudioVolumePercent = useTradeAudioStore((state) => state.volumePercent);
  const tradeAudioMuted = useTradeAudioStore((state) => state.muted);
  const hydrateTradeAudio = useTradeAudioStore((state) => state.hydrate);
  const setTradeAudioVolumePercent = useTradeAudioStore((state) => state.setVolumePercent);
  const setTradeAudioMuted = useTradeAudioStore((state) => state.setMuted);
  const [audioTestPlaying, setAudioTestPlaying] = useState<TradeAudioEvent | null>(null);

  const fetchWithAuth = async (url: string, init?: RequestInit): Promise<Response> => {
    if (!backendToken) {
      throw new Error('Sessao indisponivel para consultar configuracoes.');
    }

    return fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${backendToken}`,
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      cache: 'no-store',
    });
  };

  const loadPanelData = async (): Promise<void> => {
    if (!selectedAccountId || !backendToken) {
      setModeInfo(null);
      setMaxOpenPositions(1);
      setReadiness(null);
      setError(null);
      return;
    }

    setIsLoading(true);
    try {
      const [modeRes, strategyRes, readinessRes] = await Promise.all([
        fetchWithAuth(`${BACKEND_URL}/executor/mode`),
        fetchWithAuth(
          `${BACKEND_URL}/accounts/${selectedAccountId}/strategies?strategyId=btc5min&marketKey=btc-updown-5m`,
        ),
        fetchWithAuth(`${BACKEND_URL}/accounts/${selectedAccountId}/trading-readiness`, {
          method: 'POST',
          body: JSON.stringify({
            side: 'BUY',
            requiredAmount: '1000000',
          }),
        }),
      ]);

      if (modeRes.ok) {
        const payload = (await modeRes.json()) as ExecutorModeResponse;
        setModeInfo(payload);
      }

      if (strategyRes.ok) {
        const payload = (await strategyRes.json()) as StrategyConfigResponse;
        setMaxOpenPositions(
          Number.isFinite(payload.data.maxOpenPositions) && payload.data.maxOpenPositions > 0
            ? payload.data.maxOpenPositions
            : 1,
        );

        const extraConfig = payload.data.extraConfig ?? {};
        const simulatorRaw =
          extraConfig && typeof extraConfig === 'object' && !Array.isArray(extraConfig)
            ? ((extraConfig as Record<string, unknown>).simulator as Record<string, unknown> | undefined)
            : undefined;

        if (simulatorRaw && typeof simulatorRaw === 'object') {
          const readNumber = (key: keyof SimulatorConfigForm): number => {
            const value = simulatorRaw[key as string];
            if (typeof value === 'number' && Number.isFinite(value)) return value;
            if (typeof value === 'string' && value.trim().length > 0) {
              const parsed = Number.parseFloat(value);
              return Number.isFinite(parsed) ? parsed : DEFAULT_SIMULATOR_CONFIG[key] as number;
            }
            return DEFAULT_SIMULATOR_CONFIG[key] as number;
          };
          const readBoolean = (key: keyof SimulatorConfigForm): boolean => {
            const value = simulatorRaw[key as string];
            if (typeof value === 'boolean') return value;
            if (typeof value === 'string') return value.trim().toLowerCase() === 'true';
            return DEFAULT_SIMULATOR_CONFIG[key] as boolean;
          };

          setSimulatorConfig({
            initialBalanceUsdc: readNumber('initialBalanceUsdc'),
            maxStakeUsdc: readNumber('maxStakeUsdc'),
            binanceTriggerDeltaUsd: readNumber('binanceTriggerDeltaUsd'),
            saidaSafetyPct: readNumber('saidaSafetyPct'),
            saidaBonusPct: readNumber('saidaBonusPct'),
            janelaInicioSegundos: readNumber('janelaInicioSegundos'),
            janelaFimSegundos: readNumber('janelaFimSegundos'),
            maxPositionHoldMs: readNumber('maxPositionHoldMs'),
            saidaMinHoldMs: readNumber('saidaMinHoldMs'),
            stopLossPolyDelta: readNumber('stopLossPolyDelta'),
            stopLossConfirmTicks: readNumber('stopLossConfirmTicks'),
            stopLossBinanceReversalDeltaUsd: readNumber('stopLossBinanceReversalDeltaUsd'),
            settlementHighMid: readNumber('settlementHighMid'),
            settlementLowMid: readNumber('settlementLowMid'),
            settlementConfirmTicks: readNumber('settlementConfirmTicks'),
            postCloseCooldownMs: readNumber('postCloseCooldownMs'),
            simulationEnableFees: readBoolean('simulationEnableFees'),
            simulationFeeRatePct: readNumber('simulationFeeRatePct'),
            simulationEnableSlippage: readBoolean('simulationEnableSlippage'),
            simulationSlippagePct: readNumber('simulationSlippagePct'),
            maxDrawdownPct: readNumber('maxDrawdownPct'),
          });
        }
      }

      if (readinessRes.ok) {
        const payload = (await readinessRes.json()) as TradingReadinessResponse;
        setReadiness(payload);
      }

      setLastUpdateMs(Date.now());
      setError(null);
    } catch (loadError) {
      const message = loadError instanceof Error ? loadError.message : 'Falha ao carregar painel de configuracoes.';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    hydrateTradeAudio();
  }, [hydrateTradeAudio]);

  useEffect(() => {
    void loadPanelData();
    const timer = setInterval(() => {
      void loadPanelData();
    }, 12_000);

    return () => clearInterval(timer);
  }, [backendToken, selectedAccountId]);

  const formatBaseUnits = (value?: string): string => {
    if (!value || !/^\d+$/.test(value)) {
      return '--';
    }

    const amount = Number(value) / 1_000_000;
    return Number.isFinite(amount) ? `$${amount.toFixed(2)}` : '--';
  };

  const readinessColor = useMemo(() => {
    if (!readiness) return 'text-slate-300';
    if (readiness.status === 'PRONTA_PARA_OPERAR') return 'text-emerald-300';
    if (readiness.status === 'SALDO_INSUFICIENTE') return 'text-amber-300';
    return 'text-rose-300';
  }, [readiness]);

  const handleModeSwitch = async (): Promise<void> => {
    if (!modeInfo || !modeInfo.modeSwitchEnabled || isSwitchingMode) {
      return;
    }

    const nextMode: OperationMode = modeInfo.mode === 'REAL' ? 'SIMULADO' : 'REAL';

    if (nextMode === 'REAL' && !modeInfo.realModeUnlocked) {
      setError('Modo REAL ainda bloqueado por governanca pre-B.2.');
      return;
    }

    if (nextMode === 'REAL') {
      const confirmed = window.confirm(
        'Voce esta prestes a alternar para MODO REAL. Confirma a troca operacional?',
      );
      if (!confirmed) {
        return;
      }
    }

    setIsSwitchingMode(true);
    try {
      const response = await fetchWithAuth(`${BACKEND_URL}/executor/mode`, {
        method: 'POST',
        body: JSON.stringify({ mode: nextMode }),
      });

      const payload = (await response.json()) as ExecutorModeResponse;
      if (!response.ok || payload.success === false) {
        setError(payload.message ?? `Falha ao alternar modo (${response.status}).`);
      } else {
        setModeInfo(payload);
        setError(null);
      }
    } catch {
      setError('Falha de comunicacao ao alternar modo operacional.');
    } finally {
      setIsSwitchingMode(false);
    }
  };

  const handleSimulatorFieldChange = <K extends keyof SimulatorConfigForm>(
    key: K,
    value: SimulatorConfigForm[K],
  ): void => {
    setSimulatorConfig((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const saveSimulatorConfig = async (): Promise<void> => {
    if (!selectedAccountId || !backendToken || isSavingSimulatorConfig) {
      return;
    }

    setIsSavingSimulatorConfig(true);
    try {
      const response = await fetchWithAuth(`${BACKEND_URL}/accounts/${selectedAccountId}/strategies`, {
        method: 'PATCH',
        body: JSON.stringify({
          strategyId: 'btc5min',
          marketKey: 'btc-updown-5m',
          maxOpenPositions,
          extraConfig: {
            simulator: simulatorConfig,
            risk: {
              maxDrawdownPct: simulatorConfig.maxDrawdownPct,
            },
          },
        }),
      });

      const payload = (await response.json()) as { success?: boolean; message?: string };
      if (!response.ok || payload.success === false) {
        setError(payload.message ?? `Falha ao salvar configuracao do simulador (${response.status}).`);
      } else {
        setError(null);
        await loadPanelData();
      }
    } catch {
      setError('Falha de comunicacao ao salvar configuracao do simulador.');
    } finally {
      setIsSavingSimulatorConfig(false);
    }
  };

  const handleTestAudio = async (event: TradeAudioEvent): Promise<void> => {
    if (audioTestPlaying) {
      return;
    }

    setAudioTestPlaying(event);
    try {
      await playTradeAudio(event, {
        muted: tradeAudioMuted,
        volumePercent: tradeAudioVolumePercent,
      });
    } catch {
      setError('Falha ao tocar audio de teste. Verifique permissao de audio no navegador.');
    } finally {
      setTimeout(() => {
        setAudioTestPlaying(null);
      }, 150);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="bg-slate-800 border border-slate-700 rounded-lg p-6 space-y-4">
        <h2 className="text-xl font-bold text-slate-100">Modo Operacional</h2>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm text-slate-400">Modo atual</p>
            <p className={`text-lg font-bold ${modeInfo?.mode === 'REAL' ? 'text-rose-300' : 'text-emerald-300'}`}>
              {modeInfo?.mode ?? '--'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Gate REAL: {modeInfo?.realModeUnlocked ? 'LIBERADO' : 'BLOQUEADO'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              void handleModeSwitch();
            }}
            disabled={!modeInfo?.modeSwitchEnabled || isSwitchingMode}
            className="rounded border border-cyan-500/50 bg-cyan-500/10 px-4 py-2 text-xs font-bold text-cyan-300 hover:bg-cyan-500/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSwitchingMode ? 'ALTERANDO...' : 'ALTERNAR MODO'}
          </button>
        </div>
      </div>

      <div className="bg-slate-800 border border-slate-700 rounded-lg p-6 space-y-4">
        <h2 className="text-xl font-bold text-slate-100">Moldagem da Estratégia (Simulação e Modo Real)</h2>
        <p className="text-xs text-slate-400">
          Ajuste os parâmetros de execução. A mesma calibração da simulação é reaproveitada no modo REAL.
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-sm">
          <label className="space-y-1">
            <span className="text-slate-300">Saldo inicial (USDC)</span>
            <input type="number" value={simulatorConfig.initialBalanceUsdc} onChange={(e) => handleSimulatorFieldChange('initialBalanceUsdc', Number(e.target.value))} className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-100" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Aposta máxima (USDC)</span>
            <input type="number" value={simulatorConfig.maxStakeUsdc} onChange={(e) => handleSimulatorFieldChange('maxStakeUsdc', Number(e.target.value))} className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-100" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Gatilho Binance (USD)</span>
            <input type="number" value={simulatorConfig.binanceTriggerDeltaUsd} onChange={(e) => handleSimulatorFieldChange('binanceTriggerDeltaUsd', Number(e.target.value))} className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-100" />
          </label>

          <label className="space-y-1">
            <span className="text-slate-300">Saída segura (%)</span>
            <input type="number" step="0.01" value={simulatorConfig.saidaSafetyPct} onChange={(e) => handleSimulatorFieldChange('saidaSafetyPct', Number(e.target.value))} className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-100" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Saída bônus (%)</span>
            <input type="number" step="0.01" value={simulatorConfig.saidaBonusPct} onChange={(e) => handleSimulatorFieldChange('saidaBonusPct', Number(e.target.value))} className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-100" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Janela início (s)</span>
            <input type="number" value={simulatorConfig.janelaInicioSegundos} onChange={(e) => handleSimulatorFieldChange('janelaInicioSegundos', Number(e.target.value))} className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-100" />
          </label>

          <label className="space-y-1">
            <span className="text-slate-300">Janela fim (s)</span>
            <input type="number" value={simulatorConfig.janelaFimSegundos} onChange={(e) => handleSimulatorFieldChange('janelaFimSegundos', Number(e.target.value))} className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-100" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Timeout posição (ms)</span>
            <input type="number" value={simulatorConfig.maxPositionHoldMs} onChange={(e) => handleSimulatorFieldChange('maxPositionHoldMs', Number(e.target.value))} className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-100" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Hold mínimo (ms)</span>
            <input type="number" value={simulatorConfig.saidaMinHoldMs} onChange={(e) => handleSimulatorFieldChange('saidaMinHoldMs', Number(e.target.value))} className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-100" />
          </label>

          <label className="space-y-1">
            <span className="text-slate-300">Stop loss Poly delta</span>
            <input type="number" step="0.001" value={simulatorConfig.stopLossPolyDelta} onChange={(e) => handleSimulatorFieldChange('stopLossPolyDelta', Number(e.target.value))} className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-100" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Ticks confirmação stop</span>
            <input type="number" value={simulatorConfig.stopLossConfirmTicks} onChange={(e) => handleSimulatorFieldChange('stopLossConfirmTicks', Number(e.target.value))} className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-100" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Reversão Binance (USD)</span>
            <input type="number" step="0.1" value={simulatorConfig.stopLossBinanceReversalDeltaUsd} onChange={(e) => handleSimulatorFieldChange('stopLossBinanceReversalDeltaUsd', Number(e.target.value))} className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-100" />
          </label>

          <label className="space-y-1">
            <span className="text-slate-300">Settlement alto</span>
            <input type="number" step="0.01" value={simulatorConfig.settlementHighMid} onChange={(e) => handleSimulatorFieldChange('settlementHighMid', Number(e.target.value))} className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-100" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Settlement baixo</span>
            <input type="number" step="0.01" value={simulatorConfig.settlementLowMid} onChange={(e) => handleSimulatorFieldChange('settlementLowMid', Number(e.target.value))} className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-100" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Ticks confirmação settlement</span>
            <input type="number" value={simulatorConfig.settlementConfirmTicks} onChange={(e) => handleSimulatorFieldChange('settlementConfirmTicks', Number(e.target.value))} className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-100" />
          </label>

          <label className="space-y-1">
            <span className="text-slate-300">Cooldown pós-fechamento (ms)</span>
            <input type="number" value={simulatorConfig.postCloseCooldownMs} onChange={(e) => handleSimulatorFieldChange('postCloseCooldownMs', Number(e.target.value))} className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-100" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Fee rate (%)</span>
            <input type="number" step="0.0001" value={simulatorConfig.simulationFeeRatePct} onChange={(e) => handleSimulatorFieldChange('simulationFeeRatePct', Number(e.target.value))} className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-100" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-300">Slippage (%)</span>
            <input type="number" step="0.0001" value={simulatorConfig.simulationSlippagePct} onChange={(e) => handleSimulatorFieldChange('simulationSlippagePct', Number(e.target.value))} className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-100" />
          </label>

          <label className="space-y-1">
            <span className="text-slate-300">Perda máxima (%) sobre pico</span>
            <input type="number" step="0.1" value={simulatorConfig.maxDrawdownPct} onChange={(e) => handleSimulatorFieldChange('maxDrawdownPct', Number(e.target.value))} className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-100" />
            <p className="text-[11px] text-slate-500">
              Base: patrimonio (caixa + posicao marcada). Pausa automatica so sem posicao aberta.
            </p>
          </label>

          <label className="space-y-1">
            <span className="text-slate-300">Máximo de posições abertas</span>
            <input
              type="number"
              min={1}
              step={1}
              value={maxOpenPositions}
              onChange={(e) => setMaxOpenPositions(Math.max(1, Number.parseInt(e.target.value || '1', 10) || 1))}
              className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-100"
            />
          </label>

          <label className="flex items-center gap-2 text-slate-300">
            <input type="checkbox" checked={simulatorConfig.simulationEnableFees} onChange={(e) => handleSimulatorFieldChange('simulationEnableFees', e.target.checked)} />
            Ativar fees na simulação
          </label>
          <label className="flex items-center gap-2 text-slate-300">
            <input type="checkbox" checked={simulatorConfig.simulationEnableSlippage} onChange={(e) => handleSimulatorFieldChange('simulationEnableSlippage', e.target.checked)} />
            Ativar slippage na simulação
          </label>
        </div>

        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={() => {
              void saveSimulatorConfig();
            }}
            disabled={isSavingSimulatorConfig}
            className="rounded border border-emerald-500/60 bg-emerald-500/10 px-4 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSavingSimulatorConfig ? 'SALVANDO...' : 'SALVAR PARÂMETROS'}
          </button>
        </div>
      </div>

      <div className="bg-slate-800 border border-slate-700 rounded-lg p-6 space-y-4">
        <h2 className="text-xl font-bold text-slate-100">Audio Operacional (Trade)</h2>
        <p className="text-xs text-slate-400">Controle de volume e mute para alertas BUY/SELL/WIN/LOSS da tela Trade.</p>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <label className="space-y-2">
            <span className="text-sm text-slate-300">Volume ({tradeAudioVolumePercent}%)</span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={tradeAudioVolumePercent}
              onChange={(e) => setTradeAudioVolumePercent(Number(e.target.value))}
              className="w-full"
            />
          </label>

          <label className="flex items-center gap-3 rounded border border-slate-700 bg-slate-900/40 px-3 py-2 text-sm text-slate-200">
            <input
              type="checkbox"
              checked={tradeAudioMuted}
              onChange={(e) => setTradeAudioMuted(e.target.checked)}
            />
            {tradeAudioMuted ? <VolumeX size={16} className="text-amber-300" /> : <Volume2 size={16} className="text-emerald-300" />}
            Mute de audio operacional
          </label>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => {
              void handleTestAudio('BUY');
            }}
            disabled={audioTestPlaying !== null}
            className="rounded border border-emerald-500/60 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
          >
            Testar BUY
          </button>
          <button
            type="button"
            onClick={() => {
              void handleTestAudio('SELL');
            }}
            disabled={audioTestPlaying !== null}
            className="rounded border border-cyan-500/60 bg-cyan-500/10 px-3 py-2 text-xs font-bold text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-50"
          >
            Testar SELL
          </button>
          <button
            type="button"
            onClick={() => {
              void handleTestAudio('WIN');
            }}
            disabled={audioTestPlaying !== null}
            className="rounded border border-lime-500/60 bg-lime-500/10 px-3 py-2 text-xs font-bold text-lime-300 hover:bg-lime-500/20 disabled:opacity-50"
          >
            Testar WIN
          </button>
          <button
            type="button"
            onClick={() => {
              void handleTestAudio('LOSS');
            }}
            disabled={audioTestPlaying !== null}
            className="rounded border border-rose-500/60 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
          >
            Testar LOSS
          </button>
        </div>
      </div>

      <div className="bg-slate-800 border border-slate-700 rounded-lg p-6 space-y-3">
        <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
          <ShieldCheck size={18} className="text-emerald-300" />
          Prontidão de Conta (BUY)
        </h2>

        <p className={`text-sm font-semibold ${readinessColor}`}>{readiness?.status ?? '--'}</p>
        <p className="text-xs text-slate-400">Saldo: {formatBaseUnits(readiness?.balance)} | Allowance: {formatBaseUnits(readiness?.allowance)}</p>
        <p className="text-xs text-slate-500">{readiness?.reason ?? 'Conta apta para preflight de compra no estado atual.'}</p>
      </div>

      <div className="bg-slate-900 border border-slate-700 rounded-lg p-4 text-xs text-slate-400">
        <p>Conta selecionada: {selectedAccountId ?? '--'}</p>
        <p>Última atualização: {new Date(lastUpdateMs).toLocaleTimeString('pt-BR')}</p>
        <p>Status de carregamento: {isLoading ? 'sincronizando' : 'ok'}</p>
      </div>

      {error ? (
        <div className="bg-amber-900/30 border border-amber-700 rounded-lg p-4 flex items-start gap-3">
          <AlertTriangle size={18} className="text-amber-300 shrink-0 mt-0.5" />
          <p className="text-sm text-amber-200">{error}</p>
        </div>
      ) : null}
    </div>
  );
};

