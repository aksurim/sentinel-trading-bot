'use client';

/**
 * app/dashboard/exit-config/page.tsx
 *
 * Página do dashboard para gerenciar configurações de saída
 */

export const dynamic = 'force-dynamic';

import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { ExitConfigPanel } from '@/components/dashboard/ExitConfigPanel';
import { useAccounts } from '@/hooks/useAccounts';
import { Card } from '@/components/ui/card';


export default function ExitConfigPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const { accounts, isLoading: accountsLoading } = useAccounts();
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');

  // Autenticação
  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/login');
    }
  }, [status, router]);

  if (status === 'loading') {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-cyan-400 animate-pulse">Carregando sessão...</div>
      </div>
    );
  }

  if (!session) {
    return null;
  }

  // Aguardar contas carregarem
  if (accountsLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-cyan-400 animate-pulse">Carregando contas...</div>
      </div>
    );
  }

  // Selecionar primeira conta automaticamente
  if (!selectedAccountId && accounts?.length > 0) {
    setSelectedAccountId(accounts[0].id);
  }

  if (!accounts || accounts.length === 0) {
    return (
      <Card className="p-6 border-yellow-500/20 bg-gradient-to-br from-yellow-950 to-slate-900">
        <div className="text-center space-y-3">
          <h3 className="text-lg font-bold text-yellow-400">Nenhuma Conta Disponível</h3>
          <p className="text-sm text-gray-400">
            Configure uma conta em <span className="font-mono">/dashboard/accounts</span> para
            gerenciar configurações de saída.
          </p>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-4">
        <h1 className="text-4xl font-bold text-cyan-400 font-mono">SAÍDA ANTECIPADA</h1>
        <p className="text-gray-400">
          Configure quando o bot deve sair automaticamente de posições abertas
        </p>
      </div>

      {/* Seletor de Conta */}
      <Card className="p-4 border-slate-700 bg-slate-900">
        <div className="space-y-3">
          <label className="text-sm font-bold text-gray-300">Conta Ativa:</label>
          <div className="flex gap-2 flex-wrap">
            {accounts.map((account) => (
              <button
                key={account.id}
                onClick={() => setSelectedAccountId(account.id)}
                className={`px-4 py-2 rounded border font-mono text-sm transition ${
                  selectedAccountId === account.id
                    ? 'bg-cyan-600 border-cyan-500 text-white'
                    : 'bg-slate-800 border-slate-600 text-gray-400 hover:border-cyan-500'
                }`}
              >
                {account.name}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* Painel de Configuração */}
      {selectedAccountId && <ExitConfigPanel accountId={selectedAccountId} />}

      {/* Documentação */}
      <Card className="p-4 border-slate-700 bg-slate-900">
        <div className="space-y-3">
          <h3 className="font-bold text-cyan-400 font-mono text-sm">DOCUMENTAÇÃO</h3>
          <div className="text-xs text-gray-400 space-y-2">
            <p>
              <span className="text-green-400 font-mono">STOP GAIN:</span> O bot sai com
              lucro quando o token YES atinge o preço mínimo ou quando o lucro por share
              excede o limite.
            </p>
            <p>
              <span className="text-red-400 font-mono">STOP LOSS:</span> O bot sai com
              prejuízo quando o BTC reverteu a porcentagem especificada na Binance ou quando
              a perda por share excede o limite.
            </p>
            <p>
              <span className="text-amber-400 font-mono">MIN TIME:</span> Se menos tempo
              restante que este valor, o bot aguarda a resolução natural do contrato
              (padrão: 60 segundos = não sair no último minuto).
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}




