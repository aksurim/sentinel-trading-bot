'use client';

import { useMemo } from 'react';
import { useSocket } from '@/hooks/useSocket';
import { useBotStore } from '@/store/botStore';
import { useSignalStore } from '@/store/signalStore';

interface DashboardRealtimePanelProps {
  backendUrl: string;
  token?: string;
  accountId?: string;
}

function formatPrice(value: number | null): string {
  if (value === null) {
    return '--';
  }

  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function DashboardRealtimePanel(props: DashboardRealtimePanelProps) {
  useSocket({
    backendUrl: props.backendUrl,
    token: props.token,
    accountId: props.accountId,
  });

  const btcPrice = useBotStore((state) => state.btcPrice);
  const botStatus = useBotStore((state) => state.botStatus);
  const heartbeatStatus = useBotStore((state) => state.heartbeatStatus);
  const recentLogs = useBotStore((state) => state.recentLogs);
  const recentSignals = useSignalStore((state) => state.recentSignals);

  const heartbeatLabel = useMemo(() => {
    if (!heartbeatStatus) {
      return 'sem dados';
    }

    return heartbeatStatus.isRunning ? 'ativo' : 'parado';
  }, [heartbeatStatus]);

  return (
    <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
      <article className="rounded-xl border border-[color:var(--border)] bg-[color:var(--bg-secondary)] p-4">
        <p className="text-xs uppercase tracking-wide text-[color:var(--text-secondary)]">BTC ao vivo</p>
        <p className="mt-2 text-2xl font-semibold">${formatPrice(btcPrice)}</p>
      </article>

      <article className="rounded-xl border border-[color:var(--border)] bg-[color:var(--bg-secondary)] p-4">
        <p className="text-xs uppercase tracking-wide text-[color:var(--text-secondary)]">Socket status</p>
        <p className="mt-2 text-lg font-semibold">{botStatus}</p>
      </article>

      <article className="rounded-xl border border-[color:var(--border)] bg-[color:var(--bg-secondary)] p-4">
        <p className="text-xs uppercase tracking-wide text-[color:var(--text-secondary)]">Heartbeat</p>
        <p className="mt-2 text-lg font-semibold">{heartbeatLabel}</p>
      </article>

      <article className="rounded-xl border border-[color:var(--border)] bg-[color:var(--bg-secondary)] p-4">
        <p className="text-xs uppercase tracking-wide text-[color:var(--text-secondary)]">Sinais recentes</p>
        <p className="mt-2 text-lg font-semibold">{recentSignals.length}</p>
        <p className="mt-1 text-xs text-[color:var(--text-secondary)]">Logs: {recentLogs.length}</p>
      </article>
    </section>
  );
}

