/**
 * Generadores procedurales ejecutados una sola vez al inicializar AudioContext.
 * Permiten reproducir percusión y saturación industrial con costo de CPU ~0%.
 */

export function createWaveShaperCurve(
  drive: number,
  mode: 'tanh' | 'fold' | 'hardclip' = 'tanh',
  samples = 1024
): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    if (mode === 'fold') {
      curve[i] = Math.sin(x * Math.PI * (1.2 + drive * 0.8));
    } else if (mode === 'hardclip') {
      const gained = x * (1 + drive * 3.5);
      curve[i] = Math.max(-0.891, Math.min(0.891, gained));
    } else {
      curve[i] = Math.tanh(x * (1.4 + drive * 2.5));
    }
  }
  return curve;
}

export function createSafetyLimiterCurve(ceiling = 0.891, samples = 1024): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    if (Math.abs(x) <= ceiling * 0.85) {
      curve[i] = x;
    } else {
      curve[i] = Math.sign(x) * ceiling * Math.tanh(Math.abs(x) / ceiling);
    }
  }
  return curve;
}

export function createNoiseBuffer(
  ctx: AudioContext,
  type: 'white' | 'pink' = 'white',
  seconds = 2
): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  if (type === 'white') {
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  // Filtro Paul Kellet para ruido rosa cálido
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
  }
  return buffer;
}

export function create909HatBuffer(ctx: AudioContext, open: boolean): AudioBuffer {
  const duration = open ? 0.28 : 0.065;
  const length = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  const freqs = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0];
  let hpPrev = 0;
  let prevIn = 0;

  for (let i = 0; i < length; i++) {
    const t = i / ctx.sampleRate;
    let metal = 0;
    for (let f = 0; f < freqs.length; f++) {
      metal += Math.sin(2 * Math.PI * freqs[f] * t) >= 0 ? 1 : -1;
    }
    const raw = (metal / freqs.length) * 0.55 + (Math.random() * 2 - 1) * 0.45;
    // Filtro pasa-altos simple de 1 polo (~7 kHz)
    const hp = 0.62 * (hpPrev + raw - prevIn);
    hpPrev = hp;
    prevIn = raw;
    const env = Math.exp(-t / (open ? 0.085 : 0.016));
    data[i] = Math.max(-0.95, Math.min(0.95, hp * env * 1.1));
  }
  return buffer;
}

export function createAnvilBuffer(ctx: AudioContext): AudioBuffer {
  const duration = 0.52;
  const length = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < length; i++) {
    const t = i / ctx.sampleRate;
    const mod = Math.sin(2 * Math.PI * 1141 * t) * 4.2 * Math.exp(-t / 0.09);
    const carrier1 = Math.sin(2 * Math.PI * 360 * t + mod);
    const carrier2 = Math.sin(2 * Math.PI * 587 * t + mod * 0.6);
    const fold = Math.sin((carrier1 * 0.65 + carrier2 * 0.35) * Math.PI * 1.65);
    const env = Math.exp(-t / 0.14);
    data[i] = fold * env * 0.72;
  }
  return buffer;
}

export function createIndustrialSnareBuffer(ctx: AudioContext): AudioBuffer {
  const duration = 0.24;
  const length = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < length; i++) {
    const t = i / ctx.sampleRate;
    const bodyFreq = 185 + 140 * Math.exp(-t / 0.014);
    const body = Math.sin(2 * Math.PI * bodyFreq * t) * Math.exp(-t / 0.045);
    const noise = (Math.random() * 2 - 1) * Math.exp(-t / 0.065);
    data[i] = Math.tanh((body * 0.85 + noise * 0.95) * 2.2) * 0.85;
  }
  return buffer;
}

export function createDarkWarehouseImpulse(ctx: AudioContext, seconds = 0.75): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, 2.8);
      const raw = (Math.random() * 2 - 1) * env;
      // Suavizado pasa-bajos oscuro de búnker
      lp = lp * 0.72 + raw * 0.28;
      data[i] = lp * 0.65;
    }
  }
  return buffer;
}
