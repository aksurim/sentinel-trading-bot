'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { GlobalSettings } from '@/components/dashboard/GlobalSettings';

/**
 * Página: /dashboard/settings
 * 
 * FASE 6.4 — Página Secundária: Configurações Globais ✅
 * 
 * Features:
 * - Limites de risco globais
 * - Toggle DRY_RUN com confirmação crítica
 * - Status do sistema (versão, uptime, etc)
 * - Botão reconectar WebSocket
 * 
 * HISTÓRICO:
 * - Criado: 2026-03-24
 * - Etapa: 6.4 Páginas Secundárias
 * - Status: ✅ Página integrada
 */

export default function SettingsPage() {
  const { data: session, status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/login');
    }
  }, [status, router]);

  if (status === 'loading') {
    return (
      <div className="w-full h-full flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-green-400 mx-auto mb-4"></div>
          <p className="text-slate-400">Carregando configurações...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col gap-6 overflow-y-auto p-6">
      {/* Header */}
      <div>
        <div className="mb-2 inline-flex rounded border border-cyan-500/50 bg-cyan-500/10 px-2 py-1 text-[11px] font-bold tracking-wide text-cyan-300">
          TUNING CENTRAL
        </div>
        <h1 className="text-3xl font-bold text-slate-100 mb-2">⚙️ SETTINGS OPERACIONAL</h1>
        <p className="text-slate-400">Modo, risco, simulacao e calibracao unificados em uma unica tela.</p>
      </div>

      {/* Conteúdo */}
      <GlobalSettings />
    </div>
  );
}

