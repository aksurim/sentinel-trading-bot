import { auth } from '@/auth';
import { AccountCard, AccountCardView } from '@/components/accounts/AccountCard';
import { AddAccountModal } from '@/components/accounts/AddAccountModal';
import { READINESS_REQUIRED_AMOUNT } from '@/lib/constants/trading';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

interface AccountListItem {
  id: string;
  name: string;
  walletAddress: string;
  signerAddress: string;
  signatureType: number;
  isActive: boolean;
}

type TradingReadinessStatus =
  | 'PRONTA_PARA_OPERAR'
  | 'SALDO_INSUFICIENTE'
  | 'CREDENCIAL_INVALIDA';

interface TradingReadinessResponse {
  status?: TradingReadinessStatus;
  balance?: string;
}

interface ReadinessBadgeView {
  status: TradingReadinessStatus | 'INDISPONIVEL';
  label: string;
  dotClassName: string;
  textClassName: string;
}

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

export default async function AccountsPage() {
  const session = await auth();

  if (!session) {
    redirect('/login');
  }

  const backendToken = session.backendToken;
  const backendUrl = process.env.BACKEND_URL || 'http://localhost:4000';

  const headers = {
    Authorization: `Bearer ${backendToken ?? ''}`,
    'Content-Type': 'application/json',
  };

  let accounts: AccountListItem[] = [];

  try {
    const response = await fetch(`${backendUrl}/accounts`, {
      headers,
      cache: 'no-store',
    });

    if (response.ok) {
      accounts = (await response.json()) as AccountListItem[];
    }
  } catch {
    accounts = [];
  }

  const cards: AccountCardView[] = await Promise.all(
    accounts.map(async (account) => {
      let balance = '-';
      let readiness: ReadinessBadgeView = mapReadinessBadge(undefined);

      try {
        const readinessResponse = await fetch(
          `${backendUrl}/accounts/${account.id}/trading-readiness`,
          {
            method: 'POST',
            headers,
            cache: 'no-store',
            body: JSON.stringify({
              side: 'BUY',
              requiredAmount: READINESS_REQUIRED_AMOUNT,
            }),
          },
        );

        if (readinessResponse.ok) {
          const readinessPayload = (await readinessResponse.json()) as TradingReadinessResponse;
          if (typeof readinessPayload.balance === 'string') {
            balance = formatUsdcBaseUnits(readinessPayload.balance);
          }
          readiness = mapReadinessBadge(readinessPayload.status);
        }
      } catch {
        balance = '-';
      }

      return {
        id: account.id,
        name: account.name,
        walletAddress: account.walletAddress,
        signatureType: account.signatureType,
        isActive: account.isActive,
        balance,
        activeStrategies: 0,
        readiness,
      };
    }),
  );

  return (
    <main className="min-h-screen bg-[color:var(--bg-primary)] px-6 py-8 text-[color:var(--text-primary)]">
      <section className="mx-auto w-full max-w-6xl space-y-6">
        <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-2xl font-semibold">Contas Polymarket</h1>
            <p className="mt-1 text-sm text-[color:var(--text-secondary)]">
              Lista basica de contas com saldo, estrategias ativas e toggle ON/OFF.
            </p>
          </div>
          <AddAccountModal backendUrl={backendUrl} backendToken={backendToken} />
        </header>

        {cards.length === 0 ? (
          <div className="rounded-xl border border-[color:var(--border)] bg-[color:var(--bg-secondary)] px-6 py-8 text-center text-sm text-[color:var(--text-secondary)]">
            Nenhuma conta encontrada.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {cards.map((card) => (
              <AccountCard
                key={card.id}
                card={card}
                backendUrl={backendUrl}
                backendToken={backendToken}
              />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

