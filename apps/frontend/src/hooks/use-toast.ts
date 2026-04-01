/**
 * use-toast.ts
 *
 * Hook do shadcn/ui para exibir toast notifications
 * Compatível com Sonner toast library
 */

import { useCallback } from 'react';

export interface ToastProps {
  title?: string;
  description?: string;
  duration?: number;
  className?: string;
  [key: string]: any;
}

export function useToast() {
  const toast = useCallback((props: ToastProps) => {
    // Se estiver usando Sonner, descomente:
    // import { toast as sonnerToast } from 'sonner';
    // sonnerToast.success(props.description || props.title || '');

    // Fallback: usar console.log se Sonner não estiver disponível
    console.log('[TOAST]', {
      title: props.title,
      description: props.description,
      duration: props.duration || 5000,
    });

    // Se Sonner estiver instalado, use:
    try {
      // @ts-ignore
      if (typeof window !== 'undefined' && window.__sonnerToast) {
        // @ts-ignore
        window.__sonnerToast(props);
      }
    } catch (err) {
      // Silenciosamente falhar se Sonner não estiver disponível
    }
  }, []);

  return { toast };
}

