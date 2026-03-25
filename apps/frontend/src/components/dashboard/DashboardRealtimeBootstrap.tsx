'use client';

import { useSession } from 'next-auth/react';
import { useSocket } from '@/hooks/useSocket';

interface DashboardRealtimeBootstrapProps {
  backendUrl: string;
  activeAccountId?: string;
}

export function DashboardRealtimeBootstrap(props: DashboardRealtimeBootstrapProps) {
  const { data: session, status } = useSession();
  const backendToken = session?.backendToken;

  const shouldConnect = status === 'authenticated' && !!backendToken && !!props.activeAccountId;

  useSocket({
    backendUrl: props.backendUrl,
    token: shouldConnect ? backendToken : undefined,
    accountId: shouldConnect ? props.activeAccountId : undefined,
  });

  return null;
}


