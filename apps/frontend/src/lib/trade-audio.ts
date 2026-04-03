const DEFAULT_VOLUME_PERCENT = 30;

export type TradeAudioEvent = 'BUY' | 'SELL' | 'WIN' | 'LOSS';

export interface TradeAudioOptions {
  muted: boolean;
  volumePercent: number;
}

interface WindowWithWebkitAudioContext extends Window {
  webkitAudioContext?: typeof AudioContext;
}

let cachedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }

  if (cachedAudioContext) {
    return cachedAudioContext;
  }

  const audioCtor = window.AudioContext ?? (window as WindowWithWebkitAudioContext).webkitAudioContext;
  if (!audioCtor) {
    return null;
  }

  cachedAudioContext = new audioCtor();
  return cachedAudioContext;
}

function normalizeVolumePercent(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_VOLUME_PERCENT;
  }

  return Math.min(100, Math.max(0, value));
}

function scheduleTone(
  audioContext: AudioContext,
  startAt: number,
  frequencyHz: number,
  durationMs: number,
  gainValue: number,
  type: OscillatorType = 'sine',
): void {
  const oscillator = audioContext.createOscillator();
  const gainNode = audioContext.createGain();
  const attackSeconds = 0.01;
  const releaseSeconds = Math.min(0.08, (durationMs / 1000) * 0.5);
  const endAt = startAt + durationMs / 1000;

  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequencyHz, startAt);

  gainNode.gain.setValueAtTime(0.0001, startAt);
  gainNode.gain.exponentialRampToValueAtTime(Math.max(gainValue, 0.0002), startAt + attackSeconds);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, Math.max(startAt + attackSeconds + releaseSeconds, endAt));

  oscillator.connect(gainNode);
  gainNode.connect(audioContext.destination);

  oscillator.start(startAt);
  oscillator.stop(endAt + 0.02);
}

export async function playTradeAudio(event: TradeAudioEvent, options: TradeAudioOptions): Promise<void> {
  if (options.muted) {
    return;
  }

  const audioContext = getAudioContext();
  if (!audioContext) {
    return;
  }

  if (audioContext.state === 'suspended') {
    await audioContext.resume();
  }

  const volumePercent = normalizeVolumePercent(options.volumePercent);
  const masterGain = Math.max(0.02, volumePercent / 100);
  const now = audioContext.currentTime;

  if (event === 'BUY') {
    scheduleTone(audioContext, now, 523.25, 300, 0.22 * masterGain, 'triangle');
    return;
  }

  if (event === 'SELL') {
    scheduleTone(audioContext, now, 349.23, 300, 0.22 * masterGain, 'triangle');
    return;
  }

  if (event === 'WIN') {
    scheduleTone(audioContext, now, 784, 170, 0.18 * masterGain, 'sine');
    scheduleTone(audioContext, now + 0.14, 988, 170, 0.18 * masterGain, 'sine');
    scheduleTone(audioContext, now + 0.28, 1047, 240, 0.2 * masterGain, 'sine');
    return;
  }

  scheduleTone(audioContext, now, 200, 220, 0.2 * masterGain, 'sawtooth');
  scheduleTone(audioContext, now + 0.12, 100, 260, 0.17 * masterGain, 'square');
}

