let context: AudioContext | null = null;
let muted = (() => {
  try {
    return localStorage.getItem("pit.muted") === "1";
  } catch {
    return false;
  }
})();

const audio = (): AudioContext | null => {
  if (muted) return null;
  if (!context) {
    try {
      context = new AudioContext();
    } catch {
      return null;
    }
  }
  if (context.state === "suspended") void context.resume();
  return context;
};

const tone = (frequency: number, duration: number, type: OscillatorType, gain: number, delay = 0) => {
  const ctx = audio();
  if (!ctx) return;
  const at = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, at);
  amp.gain.setValueAtTime(gain, at);
  amp.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  osc.connect(amp).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + duration + 0.02);
};

export const sound = {
  get muted() {
    return muted;
  },
  toggle(): boolean {
    muted = !muted;
    try {
      localStorage.setItem("pit.muted", muted ? "1" : "0");
    } catch {
      return muted;
    }
    return muted;
  },
  bell() {
    [0, 0.18, 0.36].forEach((delay) => tone(1320, 0.9, "sine", 0.18, delay));
    [0, 0.18, 0.36].forEach((delay) => tone(2640, 0.4, "sine", 0.05, delay));
  },
  fill(buy: boolean) {
    tone(buy ? 660 : 440, 0.09, "square", 0.05);
  },
  crowd() {
    tone(180, 0.12, "sawtooth", 0.025);
  },
  flash() {
    tone(880, 0.12, "triangle", 0.12);
    tone(1175, 0.18, "triangle", 0.1, 0.12);
  },
};
