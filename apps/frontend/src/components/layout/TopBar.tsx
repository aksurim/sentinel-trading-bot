/**
 * TopBar.tsx
 * Barra superior fixa com: logo, relógio UTC, status de conexão,
 * seletor de conta, e botão de logout
 */

'use client';

import React, { useEffect, useState } from 'react';
import { signOut } from 'next-auth/react';
import { Menu, LogOut, Clock } from 'lucide-react';
import { useBotStore } from '@/store/botStore';
import { useSimulator } from '@/hooks/useSimulator';
import { useMarketOrderbookStore } from '@/store/marketOrderbookStore';
import { useSession } from 'next-auth/react';
import { READINESS_REQUIRED_AMOUNT } from '@/lib/constants/trading';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface TopBarProps {
  onToggleSidebar: () => void;
  backendUrl: string;
  accounts: Array<{ id: string; name: string; isActive: boolean }>;
  selectedAccountId?: string;
  onSelectAccount: (accountId: string) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  onToggleSidebar,
  backendUrl,
  accounts,
  selectedAccountId,
  onSelectAccount,
}) => {
  const { data: session } = useSession();
  const [currentEtTime, setCurrentEtTime] = useState<string>('');
  const [currentUtcTime, setCurrentUtcTime] = useState<string>('');
  const [realBalanceLabel, setRealBalanceLabel] = useState<string>('Saldo real: --');
  const [botGateReason, setBotGateReason] = useState<string | null>(null);
  const [operationMode, setOperationMode] = useState<'SIMULADO' | 'REAL'>(
    process.env.NEXT_PUBLIC_DRY_RUN !== 'false' ? 'SIMULADO' : 'REAL',
  );
  const [modeSwitchEnabled, setModeSwitchEnabled] = useState<boolean>(true);
  const [realModeUnlocked, setRealModeUnlocked] = useState<boolean>(false);
  const [modeMessage, setModeMessage] = useState<string | null>(null);
  const [modeLoading, setModeLoading] = useState<boolean>(false);
  const botStatus = useBotStore((state) => state.botStatus);
  const entriesByTokenId = useMarketOrderbookStore((state) => state.entriesByTokenId);
  const isDryRun = operationMode !== 'REAL';
  const isConnected = botStatus === 'CONNECTED';
  const selectValue = selectedAccountId ?? (accounts[0]?.id ?? 'no-account');
  const simulator = useSimulator({
    backendUrl,
    accountId: selectedAccountId,
    pollMs: 3000,
  });
  const simulatorEnabled = simulator.summary?.enabled === true;
  const backendToken = session?.backendToken;

  const activeOrderbookEntry = Object.values(entriesByTokenId)
    .filter((entry) => entry.strategyId === 'btc5min' && entry.marketKey === 'btc-updown-5m' && entry.isActive)
    .sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null;

  const canEnableBot = Boolean(
    activeOrderbookEntry &&
      activeOrderbookEntry.isWindowReady &&
      activeOrderbookEntry.blockedReason === null &&
      activeOrderbookEntry.deltaBinance !== null &&
      activeOrderbookEntry.deltaPolymarket !== null,
  );

  const isToggleDisabled =
    !selectedAccountId ||
    simulator.loading ||
    modeLoading ||
    operationMode === 'REAL' ||
    (!simulatorEnabled && !canEnableBot);

  const operationModeBadge = operationMode === 'REAL' ? 'CAPITAL REAL' : 'MODO SIMULADO';

  const formatUsdcBaseUnits = (value: string): string => {
    if (!/^\d+$/.test(value)) {
      return '--';
    }

    const amount = Number(value) / 1_000_000;
    if (!Number.isFinite(amount)) {
      return '--';
    }

    return `$ ${amount.toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  // Atualizar relógio operacional (ET) + referência UTC a cada segundo.
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const etTime = now.toLocaleTimeString('pt-BR', {
        hour12: false,
        timeZone: 'America/New_York',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      const utcTime = now.toLocaleTimeString('pt-BR', {
        hour12: false,
        timeZone: 'UTC',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setCurrentEtTime(etTime);
      setCurrentUtcTime(utcTime);
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (operationMode === 'REAL') {
      setBotGateReason('Modo REAL ativo: simulador de trade desabilitado.');
      return;
    }

    if (simulatorEnabled) {
      setBotGateReason(null);
      return;
    }

    if (!selectedAccountId) {
      setBotGateReason('Selecione uma conta para ligar o bot.');
      return;
    }

    if (!activeOrderbookEntry) {
      setBotGateReason('Aguardando janela BTC5m ativa para calcular delta.');
      return;
    }

    if (!activeOrderbookEntry.isWindowReady || activeOrderbookEntry.blockedReason !== null) {
      setBotGateReason('Aguardando captura de beat/delta da janela atual.');
      return;
    }

    if (activeOrderbookEntry.deltaBinance === null || activeOrderbookEntry.deltaPolymarket === null) {
      setBotGateReason('Delta ainda indisponivel. Aguarde sincronizacao.');
      return;
    }

    setBotGateReason(null);
  }, [activeOrderbookEntry, operationMode, selectedAccountId, simulatorEnabled]);

  useEffect(() => {
    const fetchMode = async () => {
      if (!backendToken) {
        return;
      }

      try {
        const response = await fetch(`${backendUrl}/executor/mode`, {
          headers: {
            Authorization: `Bearer ${backendToken}`,
            'Content-Type': 'application/json',
          },
          cache: 'no-store',
        });

        if (!response.ok) {
          return;
        }

        const payload = (await response.json()) as {
          mode?: 'SIMULADO' | 'REAL';
          modeSwitchEnabled?: boolean;
          realModeUnlocked?: boolean;
        };

        if (payload.mode === 'REAL' || payload.mode === 'SIMULADO') {
          setOperationMode(payload.mode);
        }

        setModeSwitchEnabled(payload.modeSwitchEnabled !== false);
        setRealModeUnlocked(payload.realModeUnlocked === true);
      } catch {
        // fallback silencioso: manter modo atual local
      }
    };

    void fetchMode();
  }, [backendToken, backendUrl]);

  useEffect(() => {
    const fetchRealBalance = async () => {
      if (!selectedAccountId || !backendToken) {
        setRealBalanceLabel('Saldo real: --');
        return;
      }

      try {
        const response = await fetch(`${backendUrl}/accounts/${selectedAccountId}/trading-readiness`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${backendToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            side: 'BUY',
            requiredAmount: READINESS_REQUIRED_AMOUNT,
          }),
        });

        if (!response.ok) {
          setRealBalanceLabel('Saldo real: --');
          return;
        }

        const payload = (await response.json()) as { balance?: string };
        const balance = typeof payload.balance === 'string' ? formatUsdcBaseUnits(payload.balance) : '--';
        setRealBalanceLabel(`Saldo real: ${balance}`);
      } catch {
        setRealBalanceLabel('Saldo real: --');
      }
    };

    void fetchRealBalance();
    const timer = setInterval(() => {
      void fetchRealBalance();
    }, 15000);

    return () => clearInterval(timer);
  }, [backendToken, backendUrl, selectedAccountId]);

  const toggleOperationMode = async () => {
    if (!backendToken || modeLoading || !modeSwitchEnabled) {
      return;
    }

    const nextMode: 'SIMULADO' | 'REAL' = operationMode === 'REAL' ? 'SIMULADO' : 'REAL';

    if (nextMode === 'REAL' && simulatorEnabled) {
      const disabled = await simulator.toggleBot(false);
      if (!disabled) {
        setModeMessage('Nao foi possivel desligar o simulador antes de ativar o modo REAL.');
        return;
      }
    }

    setModeLoading(true);
    try {
      const response = await fetch(`${backendUrl}/executor/mode`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${backendToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ mode: nextMode }),
      });

      if (!response.ok) {
        setModeMessage(`Falha ao alterar modo operacional (${response.status}).`);
        return;
      }

      const payload = (await response.json()) as {
        success?: boolean;
        mode?: 'SIMULADO' | 'REAL';
        message?: string;
        realModeUnlocked?: boolean;
        modeSwitchEnabled?: boolean;
      };

      if (payload.mode === 'REAL' || payload.mode === 'SIMULADO') {
        setOperationMode(payload.mode);
      }

      setRealModeUnlocked(payload.realModeUnlocked === true);
      setModeSwitchEnabled(payload.modeSwitchEnabled !== false);
      setModeMessage(payload.message ?? null);
    } catch {
      setModeMessage('Falha de comunicacao ao alterar modo operacional.');
    } finally {
      setModeLoading(false);
    }
  };

  return (
    <header className="h-16 bg-slate-950/95 backdrop-blur border-b border-slate-700 flex items-center justify-between px-4 sticky top-0 z-40">
      {/* Lado esquerdo: Menu hamburguer (mobile) + Logo */}
      <div className="flex items-center gap-3">
        {/* Menu hamburguer (mobile only) */}
        <button
          onClick={onToggleSidebar}
          className="p-2 hover:bg-slate-800 rounded lg:hidden"
          title="Menu"
        >
          <Menu size={20} className="text-slate-300" />
        </button>

        {/* Logo/Branding */}
        <div className="hidden lg:flex items-center">
          <h1 className="text-lg font-bold bg-gradient-to-r from-green-400 to-green-500 bg-clip-text text-transparent">
            SENTINEL
          </h1>
        </div>
      </div>

      {/* Lado direito: Status + Relógio + Conta + Logout */}
      <div className="flex items-center gap-4">
        {!isDryRun && (
          <div className="rounded border border-red-500/60 bg-red-500/15 px-2 py-1 text-[11px] font-bold tracking-wide text-red-300">
            {operationModeBadge}
          </div>
        )}

        {isDryRun && (
          <div className="rounded border border-amber-500/60 bg-amber-500/15 px-2 py-1 text-[11px] font-bold tracking-wide text-amber-300">
            {operationModeBadge}
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            void toggleOperationMode();
          }}
          disabled={modeLoading || !modeSwitchEnabled}
          className={`rounded border px-3 py-1 text-[11px] font-bold tracking-wide transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
            operationMode === 'REAL'
              ? 'border-red-500/60 bg-red-500/10 text-red-300 hover:bg-red-500/20'
              : 'border-emerald-500/60 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
          }`}
          title={
            !modeSwitchEnabled
              ? 'Troca de modo desabilitada no ambiente atual.'
              : !realModeUnlocked
                ? 'Modo REAL bloqueado por governanca ate conclusao dos gates.'
                : 'Alternar entre modo SIMULADO e REAL'
          }
        >
          {modeLoading ? 'ALTERANDO...' : `MODO: ${operationMode}`}
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              void simulator.toggleBot(!simulatorEnabled);
            }}
            className={`rounded border px-3 py-1 text-xs font-semibold transition-colors ${
              simulatorEnabled
                ? 'border-rose-500/60 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                : 'border-cyan-500/50 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20'
            }`}
            disabled={isToggleDisabled}
            title={botGateReason ?? 'Liga/desliga o simulador para a conta selecionada'}
          >
            {simulatorEnabled ? 'Parar BOT' : 'Ligar BOT'}
          </button>

          <button
            type="button"
            onClick={() => {
              void simulator.resetSimulator();
            }}
            className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20"
            disabled={!selectedAccountId || simulator.loading}
            title="Reseta carteira simulada para $50,00"
          >
            Reset Sim
          </button>
        </div>

        {modeMessage ? (
          <div className="hidden xl:flex rounded border border-slate-600 bg-slate-900 px-2 py-1 text-[11px] text-slate-300">
            {modeMessage}
          </div>
        ) : null}

        {/* Status de conexão */}
        <div className="flex items-center gap-2">
          {isConnected ? (
            <>
              <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
              <span className="text-xs text-green-400 hidden sm:inline">Conectado</span>
            </>
          ) : (
            <>
              <div className="w-2 h-2 bg-red-500 rounded-full"></div>
              <span className="text-xs text-red-400 hidden sm:inline">Desconectado</span>
            </>
          )}
        </div>

        {/* Relógio ET (operacional) + UTC secundário */}
        <div className="flex items-center gap-2 text-slate-300 hidden sm:flex">
          <Clock size={16} className="text-slate-400" />
          <span className="text-sm font-mono">{currentEtTime || '--:--:--'} ET</span>
          <span className="text-[11px] text-slate-500">{currentUtcTime || '--:--:--'} UTC</span>
        </div>

        {/* Seletor de Conta */}
        <Select
          value={selectValue}
          onValueChange={(value) => onSelectAccount(value)}
          disabled={accounts.length === 0}
        >
          <SelectTrigger className="w-32 h-9 bg-slate-800 border-slate-600 text-slate-200 text-sm">
            <SelectValue placeholder="Conta" />
          </SelectTrigger>
          <SelectContent className="bg-slate-800 border-slate-600">
            {accounts.length === 0 ? (
              <SelectItem value="no-account" disabled>
                Sem contas
              </SelectItem>
            ) : (
              accounts.map((account, index) => (
                <SelectItem key={account.id} value={account.id} disabled={!account.isActive}>
                  {account.name || `Conta ${index + 1}`}
                  {!account.isActive ? ' (inativa)' : ''}
                </SelectItem>
              ))
            )}
          </SelectContent>
        </Select>

        <div className="hidden md:flex rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px] font-semibold text-amber-300">
          {realBalanceLabel}
        </div>

        {/* Logout */}
        <button
          onClick={() => signOut({ redirect: true, callbackUrl: '/login' })}
          className="p-2 hover:bg-slate-800 rounded transition-colors text-slate-300 hover:text-red-400"
          title="Sair"
        >
          <LogOut size={18} />
        </button>
      </div>
    </header>
  );
};


