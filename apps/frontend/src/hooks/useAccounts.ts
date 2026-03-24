'use client';

/**
 * hooks/useAccounts.ts
 *
 * Hook para gerenciar contas do usuário
 */

import { useQuery } from '@tanstack/react-query';
import { axios } from '@/lib/axios';

export interface Account {
  id: string;
  name: string;
  walletAddress: string;
  saldo?: number;
  pnl?: number;
  isActive: boolean;
}

export function useAccounts() {
  const query = useQuery({
    queryKey: ['accounts'],
    queryFn: async (): Promise<Account[]> => {
      const { data } = await axios.get('/accounts');
      return data.data || [];
    },
    staleTime: 1000 * 60 * 2, // 2 minutos
  });

  return {
    accounts: query.data || [],
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

