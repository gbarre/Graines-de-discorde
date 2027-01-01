// Small synthesised sound effects, no external files.
let ac = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

// Runs a silent simulation.
export function quietly(run) {
  const before = muted;
  muted = true;
  try {
    return run();
  } finally {
    muted = before;
  }
}

export function unlock() {
  try {
    ac = ac || new AudioContext();
    if (ac.state === 'suspended') ac.resume().catch(() => {});
  } catch {
    ac = null;
  }
}

function tone(from, to, time, type = 'square', vol = 0.08, delay = 0) {
  if (!ac || muted) return;
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + time);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + time);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + time);
}

function burst(time, freq, vol) {
  if (!ac || muted) return;
  const size = Math.floor(ac.sampleRate * time);
  const buffer = ac.createBuffer(1, size, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < size; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / size) ** 2;
  }
  const src = ac.createBufferSource();
  const filter = ac.createBiquadFilter();
  const gain = ac.createGain();
  src.buffer = buffer;
  filter.type = 'lowpass';
  filter.frequency.value = freq;
  gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start();
}

export const sfx = {
  boom: (size) => {
    burst(0.35 + size / 130, 900 - size * 5, 0.55);
    tone(130, 32, 0.4, 'sine', 0.35);
  },
  launch: () => {
    burst(0.18, 2400, 0.16);
    tone(260, 620, 0.16, 'triangle', 0.1);
  },
  pop: () => {
    burst(0.12, 3200, 0.35);
    tone(300, 80, 0.1, 'square', 0.07);
  },
  jump: () => tone(260, 520, 0.12, 'triangle', 0.1),
  bounce: () => tone(210, 120, 0.06, 'triangle', 0.1),
  tick: () => tone(980, 900, 0.04, 'square', 0.04),
  ouch: () => tone(620, 210, 0.2, 'sawtooth', 0.05),
  splash: () => burst(0.5, 1300, 0.3),
  bonk: () => tone(170, 60, 0.18, 'square', 0.14),
  dig: () => burst(0.05, 700, 0.18),
  warp: () => tone(200, 1400, 0.3, 'sine', 0.1),
  bonus: () => [523, 659, 784].forEach(
    (f, i) => tone(f, f, 0.12, 'triangle', 0.1, i * 0.08),
  ),
  bell: () => [1320, 1980, 2640].forEach(
    (f) => tone(f, f * 0.98, 0.9, 'sine', 0.07),
  ),
  win: () => [392, 523, 659, 784, 1047].forEach(
    (f, i) => tone(f, f, 0.24, 'triangle', 0.12, i * 0.13),
  ),
};
