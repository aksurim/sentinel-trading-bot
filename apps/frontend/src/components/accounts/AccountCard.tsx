"use client";

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { READINESS_REQUIRED_AMOUNT } from '@/lib/constants/trading';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

interface ReadinessBadgeView {
  status: 'PRONTA_PARA_OPERAR' | 'SALDO_INSUFICIENTE' | 'CREDENCIAL_INVALIDA' | 'INDISPONIVEL';
  label: string;
  dotClassName: string;
  textClassName: string;
}

export interface AccountCardView {
  id: string;
  name: string;
  walletAddress: string;
  signatureType: number;
  isActive: boolean;
  balance: string;
  activeStrategies: number;
  readiness: ReadinessBadgeView;
}

interface TradingReadinessResponse {
  status?: 'PRONTA_PARA_OPERAR' | 'SALDO_INSUFICIENTE' | 'CREDENCIAL_INVALIDA';
  balance?: string;
}

function truncateAddress(address: string): string {
  if (address.length < 12) {
    return address;
  }

  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

interface AccountCardProps {
  card: AccountCardView;
  backendUrl: string;
  backendToken?: string;
}

type AllowanceSubstatus =
  | 'SUBMETENDO_ALLOWANCE'
  | 'CONFIRMANDO_ALLOWANCE'
  | 'ALLOWANCE_FALHOU'
  | null;

function formatUsdcBaseUnits(value: string): string {
  if (!/^\d+$/.test(value)) {
    return '-';
  }

  const raw = BigInt(value);
  const decimals = BigInt(6);
  const divisor = BigInt(10) ** decimals;
  const integerPart = raw / divisor;
  const decimalPart = raw % divisor;
  const decimalText = decimalPart.toString().padStart(Number(decimals), '0').replace(/0+$/, '');

  if (decimalText.length === 0) {
    return `$${integerPart.toString()}`;
  }

  return `$${integerPart.toString()}.${decimalText}`;
}

function mapReadinessBadge(status: TradingReadinessResponse['status']): ReadinessBadgeView {
  if (status === 'PRONTA_PARA_OPERAR') {
    return {
      status,
      label: 'Pronta para operar',
      dotClassName: 'bg-emerald-400',
      textClassName: 'text-emerald-300',
    };
  }

  if (status === 'SALDO_INSUFICIENTE') {
    return {
      status,
      label: 'Saldo insuficiente',
      dotClassName: 'bg-amber-400',
      textClassName: 'text-amber-300',
    };
  }

  if (status === 'CREDENCIAL_INVALIDA') {
    return {
      status,
      label: 'Credencial invalida',
      dotClassName: 'bg-red-500',
      textClassName: 'text-red-300',
    };
  }

  return {
    status: 'INDISPONIVEL',
    label: 'Indisponivel',
    dotClassName: 'bg-slate-500',
    textClassName: 'text-slate-300',
  };
}

export function AccountCard({ card, backendUrl, backendToken }: AccountCardProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isTogglingActive, setIsTogglingActive] = useState(false);
  const [allowanceSide, setAllowanceSide] = useState<'BUY' | 'SELL'>('BUY');
  const [allowanceScope, setAllowanceScope] = useState<'EXATO' | 'MAX'>('MAX');
  const [allowanceSubstatus, setAllowanceSubstatus] = useState<AllowanceSubstatus>(null);
  const [currentIsActive, setCurrentIsActive] = useState(card.isActive);
  const [currentBalance, setCurrentBalance] = useState(card.balance);
  const [currentReadiness, setCurrentReadiness] = useState(card.readiness);

  async function handleToggleActive(): Promise<void> {
    if (!backendToken) {
      toast.error('Sessao invalida. Faca login novamente.');
      return;
    }

    try {
      setIsTogglingActive(true);

      const response = await fetch(`${backendUrl}/accounts/${card.id}/toggle-active`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${backendToken}`,
        },
      });

      if (!response.ok) {
        const errorBody = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(errorBody?.message ?? 'Falha ao alternar status da conta.');
      }

      const payload = (await response.json()) as { isActive: boolean };
      setCurrentIsActive(payload.isActive);
      toast.success(payload.isActive ? 'Conta ativada com sucesso.' : 'Conta desativada com sucesso.');
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Falha ao alternar status da conta.';
      toast.error(message);
    } finally {
      setIsTogglingActive(false);
    }
  }

  async function handleConfirmAllowance(): Promise<void> {
    if (!backendToken) {
      toast.error('Sessao invalida. Faca login novamente.');
      return;
    }

    setIsModalOpen(false);

    try {
      setAllowanceSubstatus('SUBMETENDO_ALLOWANCE');
      const releaseResponse = await fetch(`${backendUrl}/accounts/${card.id}/allowance/release`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${backendToken}`,
        },
        body: JSON.stringify({
          side: allowanceSide,
          scope: allowanceScope,
        }),
      });

      if (!releaseResponse.ok) {
        const errorBody = (await releaseResponse.json().catch(() => null)) as
          | { message?: string }
          | null;
        throw new Error(errorBody?.message ?? 'Falha ao liberar allowance.');
      }

      setAllowanceSubstatus('CONFIRMANDO_ALLOWANCE');

      const readinessResponse = await fetch(`${backendUrl}/accounts/${card.id}/trading-readiness`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${backendToken}`,
        },
        body: JSON.stringify({
          side: 'BUY',
          requiredAmount: READINESS_REQUIRED_AMOUNT,
        }),
      });

      if (readinessResponse.ok) {
        const payload = (await readinessResponse.json()) as TradingReadinessResponse;
        if (typeof payload.balance === 'string') {
          setCurrentBalance(formatUsdcBaseUnits(payload.balance));
        }
        setCurrentReadiness(mapReadinessBadge(payload.status));
      }

      toast.success('Allowance processado com sucesso.');
      setAllowanceSubstatus(null);
    } catch {
      setAllowanceSubstatus('ALLOWANCE_FALHOU');
      toast.error('Falha ao liberar allowance.');
    }
  }

  const substatusClassName =
    allowanceSubstatus === 'ALLOWANCE_FALHOU' ? 'text-red-300' : 'text-cyan-300';

  const substatusLabel =
    allowanceSubstatus === 'SUBMETENDO_ALLOWANCE'
      ? 'Verificando conta...'
      : allowanceSubstatus === 'CONFIRMANDO_ALLOWANCE'
        ? 'Confirmando liberacao...'
        : allowanceSubstatus === 'ALLOWANCE_FALHOU'
          ? 'Falha ao liberar allowance'
          : null;

  return (
    <article
      key={card.id}
      className="rounded-xl border border-[color:var(--border)] bg-[color:var(--bg-secondary)] p-5"
    >
      <h2 className="text-lg font-medium">{card.name}</h2>
      <p className="mt-1 text-sm text-[color:var(--text-secondary)]">{truncateAddress(card.walletAddress)}</p>

      {card.signatureType === 2 ? (
        <div className="mt-3 rounded-md border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          allowance manual nao necessario
        </div>
      ) : null}

      <dl className="mt-4 space-y-2 text-sm">
        <div className="flex items-center justify-between">
          <dt className="text-[color:var(--text-secondary)]">Status</dt>
          <dd className={`inline-flex items-center gap-2 ${currentReadiness.textClassName}`}>
            <span
              className={`inline-block h-2.5 w-2.5 rounded-full ${currentReadiness.dotClassName}`}
              aria-hidden
            />
            {currentReadiness.label}
          </dd>
        </div>
        <div className="flex items-center justify-between">
          <dt className="text-[color:var(--text-secondary)]">Saldo</dt>
          <dd>{currentBalance}</dd>
        </div>
        <div className="flex items-center justify-between">
          <dt className="text-[color:var(--text-secondary)]">Estrategias ativas</dt>
          <dd>{card.activeStrategies}</dd>
        </div>
        <div className="flex items-center justify-between">
          <dt className="text-[color:var(--text-secondary)]">Toggle</dt>
          <dd className={currentIsActive ? 'text-green-400' : 'text-red-400'}>
            {currentIsActive ? 'ON' : 'OFF'}
          </dd>
        </div>
      </dl>

      {allowanceSubstatus ? (
        <div className={`mt-3 rounded-md border border-[color:var(--border)] px-3 py-2 text-xs ${substatusClassName}`}>
          {substatusLabel}
        </div>
      ) : null}

      <div className="mt-4">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Button
            type="button"
            variant={currentIsActive ? 'destructive' : 'default'}
            onClick={handleToggleActive}
            disabled={isTogglingActive}
          >
            {isTogglingActive ? 'Atualizando...' : currentIsActive ? 'Desativar conta' : 'Ativar conta'}
          </Button>

          <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
            <DialogTrigger asChild>
              <Button type="button" variant="outline" className="w-full">
                Liberar allowance
              </Button>
            </DialogTrigger>
            <DialogContent className="border border-[color:var(--border)] bg-[color:var(--bg-secondary)] text-[color:var(--text-primary)] sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Confirmar liberacao de allowance</DialogTitle>
                <DialogDescription className="text-[color:var(--text-secondary)]">
                  Revise os parametros abaixo antes de seguir. Ao confirmar, o card envia para o
                  backend e atualiza o status sem recarregar a pagina.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <div className="space-y-2">
                  <p className="text-xs uppercase tracking-wide text-[color:var(--text-secondary)]">side</p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant={allowanceSide === 'BUY' ? 'default' : 'outline'}
                      onClick={() => setAllowanceSide('BUY')}
                    >
                      BUY
                    </Button>
                    <Button
                      type="button"
                      variant={allowanceSide === 'SELL' ? 'default' : 'outline'}
                      onClick={() => setAllowanceSide('SELL')}
                    >
                      SELL
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs uppercase tracking-wide text-[color:var(--text-secondary)]">scope</p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant={allowanceScope === 'EXATO' ? 'default' : 'outline'}
                      onClick={() => setAllowanceScope('EXATO')}
                    >
                      EXATO
                    </Button>
                    <Button
                      type="button"
                      variant={allowanceScope === 'MAX' ? 'default' : 'outline'}
                      onClick={() => setAllowanceScope('MAX')}
                    >
                      MAX
                    </Button>
                  </div>
                </div>

                <div className="rounded-md border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                  Aviso de risco: liberar allowance permite que o protocolo movimente ativos da conta
                  dentro das regras da operacao. Confirme apenas se voce entende o impacto.
                </div>

                <div className="rounded-md border border-[color:var(--border)] bg-[color:var(--bg-primary)] px-3 py-2 text-xs text-[color:var(--text-secondary)]">
                  Selecionado: side=<strong>{allowanceSide}</strong>, scope=<strong>{allowanceScope}</strong>
                </div>
              </div>

              <DialogFooter className="bg-transparent p-0 pt-2">
                <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
                  Cancelar
                </Button>
                <Button type="button" onClick={handleConfirmAllowance}>
                  Confirmar
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>
    </article>
  );
}

