/**
 * signal-audio-generator.ts
 *
 * Gerador de áudio usando Web Audio API como fallback.
 * Se não conseguir tocar arquivo MP3, cria beep programaticamente.
 *
 * Uso:
 * import { playSignalSound } from '@/lib/signal-audio-generator';
 * await playSignalSound();
 */

/**
 * Toca um som de notificação/alerta.
 *
 * Primeiro tenta usar arquivo MP3, se falhar usa Web Audio API.
 */
export async function playSignalSound(): Promise<void> {
  // ─────────────────────────────────────────
  // Opção 1: Arquivo MP3
  // ─────────────────────────────────────────
  try {
    const audio = new Audio('/sounds/signal.mp3');
    audio.volume = 0.3; // 30% do volume
    await audio.play();
    return;
  } catch (err) {
    console.debug('Falha ao tocar MP3, usando Web Audio API...', err);
  }

  // ─────────────────────────────────────────
  // Opção 2: Web Audio API (Fallback)
  // ─────────────────────────────────────────
  try {
    await playBeepWithWebAudio();
  } catch (err) {
    console.warn('Não foi possível tocar som de alerta:', err);
  }
}

/**
 * Gera beep simples usando Web Audio API.
 * Cria dois tons curtos (440Hz) separados por pequeno silêncio.
 *
 * Tom 1: 0.1s de beep
 * Silêncio: 0.05s
 * Tom 2: 0.1s de beep
 * Total: ~0.25s
 */
async function playBeepWithWebAudio(): Promise<void> {
  // Verificar suporte
  const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();

  // Parâmetros do som
  const frequency = 440; // Hz (nota A4)
  const volumeGain = 0.3; // 30% do volume

  // Criar nós
  const oscillator = audioContext.createOscillator();
  const gainNode = audioContext.createGain();

  // Configurar oscilador
  oscillator.frequency.value = frequency;
  oscillator.type = 'sine';

  // Configurar ganho
  gainNode.gain.setValueAtTime(volumeGain, audioContext.currentTime);

  // Conectar nós
  oscillator.connect(gainNode);
  gainNode.connect(audioContext.destination);

  // Programar envelope de som: ataque/decaimento rápido
  const now = audioContext.currentTime;

  // Primeiro beep (0.1s)
  oscillator.start(now);
  gainNode.gain.setValueAtTime(volumeGain, now);
  gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.1);

  // Silêncio (0.05s)
  oscillator.stop(now + 0.15);

  // Se quiser segundo beep, descomente:
  // const osc2 = audioContext.createOscillator();
  // const gain2 = audioContext.createGain();
  // osc2.frequency.value = 550;
  // osc2.type = 'sine';
  // gain2.gain.setValueAtTime(volumeGain, now + 0.15);
  // gain2.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
  // osc2.connect(gain2);
  // gain2.connect(audioContext.destination);
  // osc2.start(now + 0.15);
  // osc2.stop(now + 0.25);
}

/**
 * Toca som de sucesso (dois tons ascendentes)
 */
export async function playSuccessSound(): Promise<void> {
  try {
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    const now = audioContext.currentTime;
    const duration = 0.1;

    // Tom 1: 440Hz
    const osc1 = audioContext.createOscillator();
    const gain1 = audioContext.createGain();
    osc1.frequency.value = 440;
    osc1.type = 'sine';
    gain1.gain.setValueAtTime(0.2, now);
    gain1.gain.exponentialRampToValueAtTime(0.01, now + duration);
    osc1.connect(gain1);
    gain1.connect(audioContext.destination);
    osc1.start(now);
    osc1.stop(now + duration);

    // Tom 2: 660Hz (mais alto)
    const osc2 = audioContext.createOscillator();
    const gain2 = audioContext.createGain();
    osc2.frequency.value = 660;
    osc2.type = 'sine';
    gain2.gain.setValueAtTime(0.2, now + duration + 0.05);
    gain2.gain.exponentialRampToValueAtTime(0.01, now + (duration * 2) + 0.05);
    osc2.connect(gain2);
    gain2.connect(audioContext.destination);
    osc2.start(now + duration + 0.05);
    osc2.stop(now + (duration * 2) + 0.05);
  } catch (err) {
    console.debug('Erro ao tocar som de sucesso:', err);
  }
}

/**
 * Toca som de erro (tom único baixo)
 */
export async function playErrorSound(): Promise<void> {
  try {
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    const now = audioContext.currentTime;

    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();

    oscillator.frequency.value = 220; // Tom mais grave
    oscillator.type = 'sine';

    gainNode.gain.setValueAtTime(0.2, now);
    gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.2);

    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);

    oscillator.start(now);
    oscillator.stop(now + 0.2);
  } catch (err) {
    console.debug('Erro ao tocar som de erro:', err);
  }
}

