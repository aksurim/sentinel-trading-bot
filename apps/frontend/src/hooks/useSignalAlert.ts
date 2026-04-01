/**
 * useSignalAlert.ts
 *
 * Hook para disparar alertas visuais e sonoros quando um sinal é gerado.
 *
 * Features:
 * - Toast visual com direção e confiança
 * - Som (beep curto) com fallback para Web Audio API
 * - Notificação browser (se não em foco)
 * - Toggle ativado/desativado em localStorage
 * - Log em console para análise
 */

import { useEffect, useCallback, useState } from 'react';
import { useSignalStore } from '@/store/signalStore';
import { useToast } from '@/hooks/use-toast';
import { playSignalSound } from '@/lib/signal-audio-generator';

const SIGNAL_STORAGE_KEY = 'sentinel:alerts:enabled';

export interface UseSignalAlertParams {
  enabled?: boolean;
  soundEnabled?: boolean;
}

export function useSignalAlert(params: UseSignalAlertParams = {}) {
  const { enabled: defaultEnabled = true, soundEnabled: defaultSoundEnabled = true } = params;
  const { recentSignals } = useSignalStore();
  const { toast } = useToast();

  const [alertsEnabled, setAlertsEnabled] = useState(defaultEnabled);
  const [soundEnabled, setSoundEnabled] = useState(defaultSoundEnabled);
  const [lastSignalId, setLastSignalId] = useState<string | null>(null);

  // Carregar preferências do localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem(SIGNAL_STORAGE_KEY);
      if (stored) {
        const { alerts, sound } = JSON.parse(stored);
        setAlertsEnabled(alerts ?? defaultEnabled);
        setSoundEnabled(sound ?? defaultSoundEnabled);
      }
    } catch {
      // localStorage indisponível, usar valores padrão
    }
  }, [defaultEnabled, defaultSoundEnabled]);

  // Monitorar novos sinais
  useEffect(() => {
    if (!alertsEnabled || recentSignals.length === 0) return;

    const latestSignal = recentSignals[0];
    if (!latestSignal || latestSignal.id === lastSignalId) return;

    setLastSignalId(latestSignal.id);

    // Extrair dados do payload (pode ser signal: string ou objeto)
    const payload = latestSignal.payload as any;
    const direction = payload?.type ?? payload?.signal ?? 'DESCONHECIDO';
    const confidence = payload?.confidence ?? 0;
    const confidencePercent = Math.round(confidence * 100);

    // ─────────── 1. LOG NO CONSOLE ─────────────────
    console.log(
      `%c[SIGNAL] ${direction} @ ${confidencePercent}%`,
      'color: #00ff00; font-weight: bold; font-size: 12px;',
      {
        direction,
        confidence: confidencePercent,
        timestamp: new Date(latestSignal.createdAt).toLocaleTimeString('pt-BR'),
      },
    );

    // ─────────── 2. NOTIFICAÇÃO BROWSER ────────────
    if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
      new Notification('🚨 Sinal Sentinel', {
        body: `${direction} — Confiança: ${confidencePercent}%`,
        icon: '/icon.png',
        tag: 'sentinel-signal',
      });
    }

    // ─────────── 3. TOAST VISUAL ─────────────────
    const toastConfig = {
      BUY_UP: { title: '📈 COMPRA UP', description: `Confiança: ${confidencePercent}%`, color: 'bg-emerald-500' },
      BUY_DOWN: { title: '📉 COMPRA DOWN', description: `Confiança: ${confidencePercent}%`, color: 'bg-rose-500' },
      SELL_UP: { title: '✅ VENDA UP', description: `Confiança: ${confidencePercent}%`, color: 'bg-emerald-600' },
      SELL_DOWN: { title: '✅ VENDA DOWN', description: `Confiança: ${confidencePercent}%`, color: 'bg-rose-600' },
    };

    const config = (toastConfig as any)[direction] || {
      title: '🔔 Novo Sinal',
      description: `Confiança: ${confidencePercent}%`,
      color: 'bg-cyan-500',
    };

    toast({
      title: config.title,
      description: config.description,
      duration: 5000,
      className: `${config.color} text-white`,
    });

    // ─────────── 4. SOM ────────────────────────────
    if (soundEnabled) {
      playSignalSound().catch((err) => {
        console.debug('Não foi possível tocar som:', err.message);
      });
    }
  }, [recentSignals, alertsEnabled, soundEnabled, lastSignalId, toast]);

  // Funções de controle
  const toggleAlerts = useCallback((enabled: boolean) => {
    setAlertsEnabled(enabled);
    try {
      const current = JSON.parse(localStorage.getItem(SIGNAL_STORAGE_KEY) ?? '{}');
      localStorage.setItem(
        SIGNAL_STORAGE_KEY,
        JSON.stringify({ ...current, alerts: enabled }),
      );
    } catch {
      // localStorage indisponível
    }
  }, []);

  const toggleSound = useCallback((enabled: boolean) => {
    setSoundEnabled(enabled);
    try {
      const current = JSON.parse(localStorage.getItem(SIGNAL_STORAGE_KEY) ?? '{}');
      localStorage.setItem(
        SIGNAL_STORAGE_KEY,
        JSON.stringify({ ...current, sound: enabled }),
      );
    } catch {
      // localStorage indisponível
    }
  }, []);

  return {
    alertsEnabled,
    soundEnabled,
    toggleAlerts,
    toggleSound,
  };
}








