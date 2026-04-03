'use client';

import { useCallback, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { useSimulatorStore } from '@/store/simulatorStore';

interface UseSimulatorParams {
  backendUrl: string;
  accountId?: string;
  pollMs?: number;
}

export function useSimulator(params: UseSimulatorParams) {
  const { data: session } = useSession();
  const summary = useSimulatorStore((state) => state.summary);
  const loading = useSimulatorStore((state) => state.loading);
  const error = useSimulatorStore((state) => state.error);
  const setSummary = useSimulatorStore((state) => state.setSummary);
  const setLoading = useSimulatorStore((state) => state.setLoading);
  const setError = useSimulatorStore((state) => state.setError);
  const reset = useSimulatorStore((state) => state.reset);

  const token = session?.backendToken;
  const pollMs = params.pollMs ?? 3000;

  const fetchSummary = useCallback(async () => {
    if (!token || !params.accountId) {
      return;
    }

    try {
      setLoading(true);
      const response = await fetch(
        `${params.backendUrl}/simulator/${params.accountId}/state?limit=100`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          cache: 'no-store',
        },
      );

      if (!response.ok) {
        throw new Error(`Falha ao consultar simulador (${response.status}).`);
      }

      const payload = await response.json();
      setSummary(payload);
      setError(null);
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : String(requestError);
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [params.accountId, params.backendUrl, setError, setLoading, setSummary, token]);

  const toggleBot = useCallback(
    async (enabled: boolean) => {
      if (!token || !params.accountId) {
        return false;
      }

      try {
        setLoading(true);
        const response = await fetch(`${params.backendUrl}/simulator/${params.accountId}/toggle`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ enabled }),
        });

        if (!response.ok) {
          throw new Error(`Falha ao alterar estado do bot (${response.status}).`);
        }

        const payload = (await response.json()) as { success?: boolean; message?: string };
        if (payload.success === false) {
          setError(payload.message ?? 'Ativacao do bot bloqueada pelo gate da janela/delta.');
          await fetchSummary();
          return false;
        }

        await fetchSummary();
        return true;
      } catch (requestError) {
        const message = requestError instanceof Error ? requestError.message : String(requestError);
        setError(message);
        return false;
      } finally {
        setLoading(false);
      }
    },
    [fetchSummary, params.accountId, params.backendUrl, setError, setLoading, token],
  );

  const resetSimulator = useCallback(async () => {
    if (!token || !params.accountId) {
      return false;
    }

    try {
      setLoading(true);
      const response = await fetch(
        `${params.backendUrl}/simulator/${params.accountId}/reset?confirm=true`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        },
      );

      if (!response.ok) {
        throw new Error(`Falha ao resetar simulador (${response.status}).`);
      }

      await fetchSummary();
      return true;
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : String(requestError);
      setError(message);
      return false;
    } finally {
      setLoading(false);
    }
  }, [fetchSummary, params.accountId, params.backendUrl, setError, setLoading, token]);

  useEffect(() => {
    if (!params.accountId || !token) {
      reset();
      return;
    }

    void fetchSummary();
    const interval = setInterval(() => {
      void fetchSummary();
    }, pollMs);

    return () => clearInterval(interval);
  }, [fetchSummary, params.accountId, pollMs, reset, token]);

  return {
    summary,
    loading,
    error,
    refresh: fetchSummary,
    toggleBot,
    resetSimulator,
  };
}

