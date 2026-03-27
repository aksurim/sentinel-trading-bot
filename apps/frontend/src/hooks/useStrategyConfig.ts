import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { axios } from '@/lib/axios';
import { StrategyConfig, StrategyConfigUpdateInput } from '@/types/strategy-config';

interface ApiSuccessResponse<TData> {
  success: boolean;
  data: TData;
}

interface UseStrategyConfigParams {
  accountId: string;
  strategyId: string;
  marketKey?: string;
}

export function useStrategyConfig(params: UseStrategyConfigParams) {
  const queryClient = useQueryClient();
  const { accountId, strategyId, marketKey } = params;

  const query = useQuery({
    queryKey: ['strategy-config', accountId, strategyId, marketKey ?? 'default'],
    enabled: Boolean(accountId),
    queryFn: async (): Promise<StrategyConfig> => {
      const { data } = await axios.get<ApiSuccessResponse<StrategyConfig>>(
        `/accounts/${accountId}/strategies`,
        {
          params: {
            strategyId,
            ...(marketKey ? { marketKey } : {}),
          },
        },
      );

      return data.data;
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (payload: StrategyConfigUpdateInput): Promise<StrategyConfig> => {
      const { data } = await axios.patch<ApiSuccessResponse<StrategyConfig>>(
        `/accounts/${accountId}/strategies`,
        payload,
      );

      return data.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['strategy-config', accountId, strategyId, marketKey ?? 'default'],
      });
      void queryClient.invalidateQueries({
        queryKey: ['strategy-config', accountId],
        exact: false,
      });
    },
  });

  return {
    config: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    updateConfig: updateMutation.mutate,
    isUpdating: updateMutation.isPending,
    updateError: updateMutation.error,
    isUpdateError: updateMutation.isError,
    isUpdateSuccess: updateMutation.isSuccess,
  };
}

