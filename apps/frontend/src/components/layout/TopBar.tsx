/**
 * TopBar.tsx
 * Barra superior fixa com: logo, relógio UTC, status de conexão,
 * seletor de conta, e botão de logout
 */

'use client';

import React, { useEffect, useState } from 'react';
import { signOut } from 'next-auth/react';
import { Menu, LogOut, Clock } from 'lucide-react';
import { getCurrentDashboardSocket } from '@/lib/socket';
import { useBotStore } from '@/store/botStore';
import { useRuntimeModeStore } from '@/store/runtimeModeStore';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface TopBarProps {
  onToggleSidebar: () => void;
  accounts: Array<{ id: string; name: string; isActive: boolean }>;
  selectedAccountId?: string;
  onSelectAccount: (accountId: string) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  onToggleSidebar,
  accounts,
  selectedAccountId,
  onSelectAccount,
}) => {
  const [currentEtTime, setCurrentEtTime] = useState<string>('');
  const [currentUtcTime, setCurrentUtcTime] = useState<string>('');
  const [isTogglingBot, setIsTogglingBot] = useState<boolean>(false);
  const botStatus = useBotStore((state) => state.botStatus);
  const analyzerStatus = useBotStore((state) => state.analyzerStatus);
  const dryRun = useRuntimeModeStore((state) => state.dryRun);
  const botExecutionState = useRuntimeModeStore((state) => state.botState);
  const isConnected = botStatus === 'CONNECTED';
  const selectValue = selectedAccountId ?? (accounts[0]?.id ?? 'no-account');

  const toggleBotPower = () => {
    const socket = getCurrentDashboardSocket();
    if (!socket || !socket.connected) {
      return;
    }

    const nextState = botExecutionState === 'BOT_OFF' ? 'BOT_ON_SIMULACAO' : 'BOT_OFF';
    setIsTogglingBot(true);
    socket.emit('bot:mode:set', { nextState });
    socket.emit('mode:status:request');
    setTimeout(() => {
      setIsTogglingBot(false);
    }, 300);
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
        {dryRun === true && (
          <div className="rounded border border-amber-500/60 bg-amber-500/15 px-2 py-1 text-[11px] font-bold tracking-wide text-amber-300">
            MODO SIMULACAO
          </div>
        )}

        {dryRun === false && (
          <div className="rounded border border-red-500/60 bg-red-500/15 px-2 py-1 text-[11px] font-bold tracking-wide text-red-300">
            CAPITAL REAL
          </div>
        )}

        <div className="rounded border border-slate-600 bg-slate-800 px-2 py-1 text-[11px] font-bold tracking-wide">
          <span
            className={
              botExecutionState === 'BOT_OFF'
                ? 'text-slate-300'
                : botExecutionState === 'BOT_ON_SIMULACAO'
                  ? 'text-amber-300'
                  : 'text-red-300'
            }
          >
            {botExecutionState === 'BOT_OFF'
              ? 'BOT OFF'
              : botExecutionState === 'BOT_ON_SIMULACAO'
                ? 'SIMULANDO'
                : 'BOT REAL'}
          </span>
        </div>

        <button
          onClick={toggleBotPower}
          disabled={!isConnected || isTogglingBot}
          className="rounded border border-slate-600 bg-slate-800 px-2 py-1 text-[11px] font-bold tracking-wide text-slate-200 disabled:cursor-not-allowed disabled:opacity-50"
          title="Ligar ou desligar processamento do bot"
        >
          {isTogglingBot
            ? 'APLICANDO...'
            : botExecutionState === 'BOT_OFF'
              ? 'LIGAR BOT'
              : 'DESLIGAR BOT'}
        </button>

        <div
          className="rounded border border-slate-600 bg-slate-800 px-2 py-1 text-[11px] font-bold tracking-wide"
          title={analyzerStatus?.reason ?? 'Aguardando heartbeat do analisador'}
        >
          <span className="mr-1">CEREBRO</span>
          <span
            className={
              analyzerStatus?.isAlive
                ? 'text-green-300'
                : analyzerStatus === null
                  ? 'text-amber-300'
                  : 'text-red-300'
            }
          >
            {analyzerStatus?.isAlive ? 'VIVO' : analyzerStatus === null ? 'AGUARDANDO' : 'MORTO'}
          </span>
        </div>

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


