'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { StrategiesControl } from '@/components/dashboard/StrategiesControl';

/**
 * Página: /dashboard/strategies
 * 
 * FASE 6.4 — Página Secundária: Controle de Estratégias ✅
 * 
 * Features:
 * - Toggle por estratégia/conta
 * - Parâmetros editáveis (sliders e inputs)
 * - Salvamento via API PATCH
 * - Status de sincronização
 * 
 * HISTÓRICO:
 * - Criado: 2026-03-24
 * - Etapa: 6.4 Páginas Secundárias
 * - Status: ✅ Página integrada
 */

export default function StrategiesPage() {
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
          <p className="text-slate-400">Carregando estratégias...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col gap-6 overflow-y-auto p-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-slate-100 mb-2">⚙️ CONTROLE DE ESTRATÉGIAS</h1>
        <p className="text-slate-400">Configure parâmetros de cada estratégia por conta</p>
      </div>

      {/* Conteúdo */}
      <StrategiesControl />
    </div>
  );
}

