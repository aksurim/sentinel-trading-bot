'use client';

/**
 * DashboardLayout.tsx
 * Container raiz da dashboard — gerencia sidebar colapsável, topbar fixa e content área
 * 
 * Layout responsivo:
 * - Desktop (1024px+): sidebar expandido à esquerda, content à direita
 * - Tablet (768px-1024px): sidebar colapsado (ícones apenas), content integral
 * - Mobile (<768px): sidebar hidden, menu hamburguer no topbar
 */

import React, { ReactNode } from 'react';
import { DashboardRealtimeBootstrap } from '@/components/dashboard/DashboardRealtimeBootstrap';
import { useBotStore } from '@/store/botStore';
import { useBtcStore } from '@/store/btcStore';
import { useDashboardContextStore } from '@/store/dashboardContextStore';
import { useLatencyStore } from '@/store/latencyStore';
import { useLogStore } from '@/store/logStore';
import { useMarketOrderbookStore } from '@/store/marketOrderbookStore';
import { usePositionStore } from '@/store/positionStore';
import { useSignalStore } from '@/store/signalStore';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { StatusBar } from './StatusBar';

interface DashboardAccountOption {
  id: string;
  name: string;
  isActive: boolean;
}

interface DashboardLayoutProps {
  children: ReactNode;
  backendUrl: string;
  initialActiveAccountId?: string;
  accounts: DashboardAccountOption[];
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  children,
  backendUrl,
  initialActiveAccountId,
  accounts,
}) => {
  const ACCOUNT_STORAGE_KEY = 'sentinel.dashboard.selectedAccountId';
  const [sidebarOpen, setSidebarOpen] = React.useState(true);
  const [selectedAccountId, setSelectedAccountId] = React.useState<string | undefined>(
    initialActiveAccountId ?? accounts[0]?.id,
  );
  const setContextSelectedAccountId = useDashboardContextStore(
    (state) => state.setSelectedAccountId,
  );
  const previousAccountIdRef = React.useRef<string | undefined>(undefined);

  React.useEffect(() => {
    try {
      const persistedAccountId = window.localStorage.getItem(ACCOUNT_STORAGE_KEY);
      if (!persistedAccountId) {
        return;
      }

      const existsInAccountList = accounts.some((account) => account.id === persistedAccountId);
      if (existsInAccountList) {
        setSelectedAccountId(persistedAccountId);
      }
    } catch {
      // Ignore storage access issues in restrictive browser contexts.
    }
  }, [accounts]);

  React.useEffect(() => {
    if (selectedAccountId) {
      const selectedAccount = accounts.find((account) => account.id === selectedAccountId);
      if (selectedAccount?.isActive) {
        return;
      }
    }

    const fallbackAccount = accounts.find((account) => account.isActive) ?? accounts[0];
    setSelectedAccountId(fallbackAccount?.id);
  }, [accounts, selectedAccountId]);

  React.useEffect(() => {
    if (!selectedAccountId) {
      return;
    }

    try {
      window.localStorage.setItem(ACCOUNT_STORAGE_KEY, selectedAccountId);
    } catch {
      // Ignore storage access issues in restrictive browser contexts.
    }
  }, [selectedAccountId]);

  React.useEffect(() => {
    setContextSelectedAccountId(selectedAccountId);
  }, [selectedAccountId, setContextSelectedAccountId]);

  React.useEffect(() => {
    if (!selectedAccountId) {
      return;
    }

    const previousAccountId = previousAccountIdRef.current;
    previousAccountIdRef.current = selectedAccountId;

    if (!previousAccountId || previousAccountId === selectedAccountId) {
      return;
    }

    // Limpa estado visual ao trocar de conta para evitar mistura de dados entre rooms.
    useBotStore.getState().resetRealtimeData();
    useBtcStore.getState().clearCandles();
    useLatencyStore.getState().clearHistory();
    useLatencyStore.getState().updateLagData({
      lagCurrentMs: 0,
      lagViable: false,
      marginMs: 0,
      binancePrice: 0,
      bitstampPrice: 0,
      coinbasePrice: 0,
      oracleEstimated: 0,
      oracleUpdateProbability: 0,
    });
    useLogStore.getState().clearLogs();
    useSignalStore.getState().resetSignals();
    usePositionStore.getState().clearPositions();
    useMarketOrderbookStore.getState().clearEntries();
  }, [selectedAccountId]);

  React.useEffect(() => {
    const applyVisibilityState = () => {
      document.documentElement.classList.toggle('dashboard-paused', document.hidden);
    };

    applyVisibilityState();
    document.addEventListener('visibilitychange', applyVisibilityState);

    return () => {
      document.removeEventListener('visibilitychange', applyVisibilityState);
      document.documentElement.classList.remove('dashboard-paused');
    };
  }, []);

  return (
    <div className="flex h-screen w-full bg-slate-950 dark">
      <DashboardRealtimeBootstrap
        backendUrl={backendUrl}
        activeAccountId={selectedAccountId}
      />

      {/* Sidebar */}
      <Sidebar isOpen={sidebarOpen} setIsOpen={setSidebarOpen} />

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Bar */}
        <TopBar
          onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          backendUrl={backendUrl}
          accounts={accounts}
          selectedAccountId={selectedAccountId}
          onSelectAccount={setSelectedAccountId}
        />

        {/* Status Bar (4 métricas ao vivo) */}
        <StatusBar />

        {/* Content Area (scrollável) */}
        <main className="flex-1 overflow-auto">
          <div className="p-4">{children}</div>
        </main>
      </div>

      {/* Toaster (para notificações) — integrado globalmente */}
    </div>
  );
};

