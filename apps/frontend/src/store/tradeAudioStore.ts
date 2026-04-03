import { create } from 'zustand';

const STORAGE_KEY = 'sentinel:trade-audio:settings';
const DEFAULT_VOLUME_PERCENT = 30;

interface TradeAudioState {
  volumePercent: number;
  muted: boolean;
  hydrated: boolean;
  hydrate: () => void;
  setVolumePercent: (value: number) => void;
  setMuted: (value: boolean) => void;
}

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_VOLUME_PERCENT;
  }

  return Math.min(100, Math.max(0, Math.round(value)));
}

function readStorage(): { volumePercent: number; muted: boolean } {
  if (typeof window === 'undefined') {
    return { volumePercent: DEFAULT_VOLUME_PERCENT, muted: false };
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { volumePercent: DEFAULT_VOLUME_PERCENT, muted: false };
    }

    const parsed = JSON.parse(raw) as { volumePercent?: unknown; muted?: unknown };
    return {
      volumePercent:
        typeof parsed.volumePercent === 'number' ? clampVolume(parsed.volumePercent) : DEFAULT_VOLUME_PERCENT,
      muted: parsed.muted === true,
    };
  } catch {
    return { volumePercent: DEFAULT_VOLUME_PERCENT, muted: false };
  }
}

function saveStorage(volumePercent: number, muted: boolean): void {
  if (typeof window === 'undefined') {
    return;
  }

  window.localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      volumePercent: clampVolume(volumePercent),
      muted,
    }),
  );
}

export const useTradeAudioStore = create<TradeAudioState>((set, get) => ({
  volumePercent: DEFAULT_VOLUME_PERCENT,
  muted: false,
  hydrated: false,
  hydrate: () => {
    if (get().hydrated) {
      return;
    }

    const stored = readStorage();
    set({ volumePercent: stored.volumePercent, muted: stored.muted, hydrated: true });
  },
  setVolumePercent: (value) => {
    const volumePercent = clampVolume(value);
    set({ volumePercent });
    saveStorage(volumePercent, get().muted);
  },
  setMuted: (muted) => {
    set({ muted });
    saveStorage(get().volumePercent, muted);
  },
}));

