let soundEnabled = true;
let audioCtx: AudioContext | null = null;

export function isSoundEnabled(): boolean {
  return soundEnabled;
}

export function setSoundEnabled(v: boolean): void {
  soundEnabled = v;
}

export function ensureAudio(): AudioContext | null {
  if (!soundEnabled) return null;
  if (!audioCtx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AC) audioCtx = new AC();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  vol = 0.12,
  delay = 0,
  slideTo?: number
) {
  const ac = ensureAudio();
  if (!ac) return;
  const now = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(vol, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export const SFX = {
  tap() { playTone(520, 0.06, 'triangle', 0.09, 0, 620); },
  rotate() { playTone(440, 0.07, 'sine', 0.09, 0, 560); },
  place() {
    playTone(190, 0.09, 'triangle', 0.16, 0, 120);
    playTone(360, 0.07, 'sine', 0.08, 0.02, 420);
  },
  conductor() {
    playTone(523.25, 0.09, 'sine', 0.11, 0);
    playTone(659.25, 0.13, 'sine', 0.11, 0.08);
  },
  trainComplete() {
    playTone(587.3, 0.16, 'triangle', 0.11, 0);
    playTone(739.9, 0.16, 'triangle', 0.08, 0);
    playTone(587.3, 0.24, 'triangle', 0.11, 0.22);
    playTone(739.9, 0.24, 'triangle', 0.08, 0.22);
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => playTone(f, 0.18, 'sine', 0.1, 0.45 + i * 0.07));
  },
  parkComplete() {
    [523.25, 659.25, 783.99, 987.77, 1046.5].forEach((f, i) => playTone(f, 0.22, 'sine', 0.1, i * 0.065));
  },
  landmarkComplete() {
    [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => playTone(f, 0.28, 'triangle', 0.12, i * 0.075));
  },
  victory() {
    const notes = [523.25, 659.25, 783.99, 659.25, 783.99, 1046.5];
    const times = [0, 0.12, 0.24, 0.36, 0.46, 0.6];
    notes.forEach((f, i) => playTone(f, i === notes.length - 1 ? 0.5 : 0.16, 'triangle', 0.13, times[i]));
  }
};
