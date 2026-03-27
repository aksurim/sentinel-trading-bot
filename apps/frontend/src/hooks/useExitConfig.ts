/**
 * hooks/useExitConfig.ts
 *
 * Hook para gerenciar configurações de saída via API
 */

import { useQuery, useMutation } from '@tanstack/react-query';
import { axios } from '@/lib/axios';
import { ExitConfig, ExitConfigFormData } from '@/types/exit-config';

function readExitConfigPayload(payload: unknown): ExitConfig {
  if (payload && typeof payload === 'object' && 'data' in (payload as Record<string, unknown>)) {
    return (payload as { data: ExitConfig }).data;
  }

  return payload as ExitConfig;
}

export function useExitConfig(accountId: string) {
  // GET /accounts/:accountId/exit-config
  const query = useQuery({
    queryKey: ['exit-config', accountId],
    queryFn: async (): Promise<ExitConfig> => {
      const { data } = await axios.get(
        `/accounts/${accountId}/exit-config`,
      );
      return readExitConfigPayload(data);
    },
    staleTime: 1000 * 60 * 5, // 5 minutos
  });

  // PUT /accounts/:accountId/exit-config
  const updateMutation = useMutation({
    mutationFn: async (formData: ExitConfigFormData): Promise<ExitConfig> => {
      const { data } = await axios.put(
        `/accounts/${accountId}/exit-config`,
        formData,
      );
      return readExitConfigPayload(data);
    },
    onSuccess: () => {
      // Invalidar query para recarregar
      query.refetch();
    },
  });

  // POST /accounts/:accountId/exit-config/reset
  const resetMutation = useMutation({
    mutationFn: async (): Promise<ExitConfig> => {
      const { data } = await axios.post(
        `/accounts/${accountId}/exit-config/reset`,
      );
      return readExitConfigPayload(data);
    },
    onSuccess: () => {
      query.refetch();
    },
  });

  return {
    config: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    updateConfig: updateMutation.mutate,
    isUpdating: updateMutation.isPending,
    resetConfig: resetMutation.mutate,
    isResetting: resetMutation.isPending,
  };
}

