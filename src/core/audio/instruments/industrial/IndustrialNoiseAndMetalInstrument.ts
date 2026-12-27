import * as Tone from 'tone';
import {
  create909HatBuffer,
  createAnvilBuffer,
  createIndustrialSnareBuffer,
  createNoiseBuffer,
  createWaveShaperCurve,
} from '../../dsp/proceduralBuffers';

/**
 * Percusión metálica de fábrica (yunque con wavefolder, 909 hats, caja industrial saturada)
 * y motor continuo de Screech / Noise Riser distorsionado.
 * Percusión metálica industrial por buffers pre-horneados (0% CPU en reposo)
 * + Screech FM continuo activado bajo demanda.
 */
export class IndustrialNoiseAndMetalInstrument {
  readonly output: Tone.Gain;
  private readonly ctx: AudioContext;
  private readonly output: GainNode;

  private readonly openHat: Tone.MetalSynth;
  private readonly closedHat: Tone.NoiseSynth;
  private readonly hatFilter: Tone.Filter;
  private readonly openHatBuffer: AudioBuffer;
  private readonly closedHatBuffer: AudioBuffer;
  private readonly anvilBuffer: AudioBuffer;
  private readonly snareBuffer: AudioBuffer;
  private readonly whiteNoiseBuffer: AudioBuffer;

  private readonly anvil: Tone.MetalSynth;
  private readonly anvilFolder: Tone.WaveShaper;
  private readonly anvilDist: Tone.Distortion;
  private readonly anvilOut: Tone.Gain;
  private readonly hatOut: GainNode;
  private readonly anvilOut: GainNode;
  private readonly snareOut: GainNode;

  private readonly snareNoise: Tone.NoiseSynth;
  private readonly snareBody: Tone.MembraneSynth;
  private readonly snareDist: Tone.Distortion;
  private readonly snareOut: Tone.Gain;

  private readonly screechNoise: Tone.Noise;
  private readonly screechFm: Tone.FMOscillator;
  private readonly screechFilter: Tone.Filter;
  private readonly screechDist: Tone.Distortion;
  private readonly screechOut: Tone.Gain;
  private screechNoise: AudioBufferSourceNode | null = null;
  private screechCarrier: OscillatorNode | null = null;
  private screechMod: OscillatorNode | null = null;
  private readonly screechFilter: BiquadFilterNode;
  private readonly screechPreDrive: GainNode;
  private readonly screechShaper: WaveShaperNode;
  private readonly screechOut: GainNode;
  private screechStarted = false;

  private lastManualAnvilMs = -Infinity;
  private lastManualSnareMs = -Infinity;
  private lastOpenHatTime = -1;
  private lastClosedHatTime = -1;
  private lastAnvilTime = -1;
  private lastSnareTime = -1;
  private lastScreechGain = -1;
  private lastScreechFreq = -1;
  private lastDrive = -1;

  constructor(destination: Tone.InputNode) {
    this.output = new Tone.Gain(1.0);
  constructor(ctx: AudioContext, destination: AudioNode) {
    this.ctx = ctx;
    this.output = ctx.createGain();
    this.output.gain.value = 1.0;
    this.output.connect(destination);

    // 1. 909 Open & Closed Hats
    this.hatFilter = new Tone.Filter({ type: 'highpass', frequency: 6800 });
    this.hatFilter.connect(this.output);
    this.openHatBuffer = create909HatBuffer(ctx, true);
    this.closedHatBuffer = create909HatBuffer(ctx, false);
    this.anvilBuffer = createAnvilBuffer(ctx);
    this.snareBuffer = createIndustrialSnareBuffer(ctx);
    this.whiteNoiseBuffer = createNoiseBuffer(ctx, 'white', 2);

    this.openHat = new Tone.MetalSynth({
      harmonicity: 5.8,
      modulationIndex: 36,
      resonance: 5400,
      octaves: 1.2,
      envelope: { attack: 0.001, decay: 0.19, release: 0.08 },
    });
    this.openHat.volume.value = -13;
    this.openHat.connect(this.hatFilter);
    this.hatOut = ctx.createGain();
    this.hatOut.gain.value = 0.42;
    this.hatOut.connect(this.output);

    this.closedHat = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.001, decay: 0.038, sustain: 0 },
    });
    this.closedHat.volume.value = -12;
    this.closedHat.connect(this.hatFilter);
    this.anvilOut = ctx.createGain();
    this.anvilOut.gain.value = 0.65;
    this.anvilOut.connect(this.output);

    // 2. Yunque hidráulico (MetalSynth + Wavefolder senoidal + Distorsión)
    this.anvilOut = new Tone.Gain(0.82);
    this.anvilDist = new Tone.Distortion({ distortion: 0.72, oversample: '2x' });
    this.anvilFolder = new Tone.WaveShaper((x) => Math.sin(x * Math.PI * 1.75), 2048);
    this.anvil = new Tone.MetalSynth({
      harmonicity: 3.17,
      modulationIndex: 52,
      resonance: 1400,
      octaves: 1.8,
      envelope: { attack: 0.001, decay: 0.34, release: 0.18 },
    });
    this.anvil.volume.value = -11;
    this.anvil.chain(this.anvilFolder, this.anvilDist, this.anvilOut, this.output);
    this.snareOut = ctx.createGain();
    this.snareOut.gain.value = 0.72;
    this.snareOut.connect(this.output);

    // 3. Caja / Clap industrial saturada
    this.snareOut = new Tone.Gain(0.88);
    this.snareDist = new Tone.Distortion({ distortion: 0.8, oversample: '2x' });
    this.snareNoise = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.001, decay: 0.16, sustain: 0 },
    });
    this.snareNoise.volume.value = -8;
    this.snareBody = new Tone.MembraneSynth({
      pitchDecay: 0.02,
      octaves: 2.5,
      envelope: { attack: 0.001, decay: 0.11, sustain: 0, release: 0.06 },
    });
    this.snareBody.volume.value = -7;
    this.snareNoise.connect(this.snareDist);
    this.snareBody.connect(this.snareDist);
    this.snareDist.chain(this.snareOut, this.output);
    // Screech Riser FM
    this.screechFilter = ctx.createBiquadFilter();
    this.screechFilter.type = 'bandpass';
    this.screechFilter.frequency.value = 980;
    this.screechFilter.Q.value = 8.5;

    // 4. Screech / Noise Riser continuo
    this.screechOut = new Tone.Gain(0);
    this.screechDist = new Tone.Distortion({ distortion: 0.88, oversample: '2x' });
    this.screechFilter = new Tone.Filter({
      type: 'bandpass',
      frequency: 980,
      Q: 8.5,
    });
    this.screechNoise = new Tone.Noise('white');
    this.screechNoise.volume.value = -14;
    this.screechFm = new Tone.FMOscillator({
      frequency: 185,
      harmonicity: 2.71,
      modulationIndex: 28,
      type: 'sawtooth',
      modulationType: 'square',
    });
    this.screechFm.volume.value = -15;
    this.screechNoise.connect(this.screechFilter);
    this.screechFm.connect(this.screechFilter);
    this.screechFilter.chain(this.screechDist, this.screechOut, this.output);
    this.screechPreDrive = ctx.createGain();
    this.screechPreDrive.gain.value = 1.7;
    this.screechShaper = ctx.createWaveShaper();
    this.screechShaper.curve = createWaveShaperCurve(0.9, 'tanh');
    this.screechShaper.oversample = 'none';

    this.screechOut = ctx.createGain();
    this.screechOut.gain.value = 0;

    this.screechFilter.connect(this.screechPreDrive);
    this.screechPreDrive.connect(this.screechShaper);
    this.screechShaper.connect(this.screechOut);
    this.screechOut.connect(this.output);
  }

  private ensureScreechStarted(): void {
    if (this.screechStarted) return;
    this.screechStarted = true;

    const noiseSrc = this.ctx.createBufferSource();
    noiseSrc.buffer = this.whiteNoiseBuffer;
    noiseSrc.loop = true;
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.value = 0.25;
    noiseSrc.connect(noiseGain);
    noiseGain.connect(this.screechFilter);
    noiseSrc.start();
    this.screechNoise = noiseSrc;

    const carrier = this.ctx.createOscillator();
    carrier.type = 'sawtooth';
    carrier.frequency.value = 185;

    const mod = this.ctx.createOscillator();
    mod.type = 'square';
    mod.frequency.value = 501.35;
    const modDepth = this.ctx.createGain();
    modDepth.gain.value = 420;

    const fmGain = this.ctx.createGain();
    fmGain.gain.value = 0.24;

    mod.connect(modDepth);
    modDepth.connect(carrier.frequency);
    carrier.connect(fmGain);
    fmGain.connect(this.screechFilter);

    mod.start();
    carrier.start();
    this.screechCarrier = carrier;
    this.screechMod = mod;
  }

  private playBuffer(
    buffer: AudioBuffer,
    outNode: AudioNode,
    gainVal: number,
    time?: number,
    playbackRate = 1
  ): void {
    const t = Math.max(this.ctx.currentTime, time ?? this.ctx.currentTime);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    if (playbackRate !== 1) src.playbackRate.value = playbackRate;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainVal, t);
    src.connect(g);
    g.connect(outNode);
    src.start(t);
  }

  triggerOpenHat(vel01: number, time?: number): void {
    const t = Math.max(this.lastOpenHatTime + 0.02, time ?? Tone.now());
    this.lastOpenHatTime = t;
    this.openHat.triggerAttackRelease('16n', t, Math.max(0.15, Math.min(0.95, vel01)));
    this.playBuffer(this.openHatBuffer, this.hatOut, Math.max(0.15, Math.min(0.95, vel01)), time);
  }

  triggerClosedHat(vel01: number, time?: number): void {
    const t = Math.max(this.lastClosedHatTime + 0.015, time ?? Tone.now());
    this.lastClosedHatTime = t;
    this.closedHat.triggerAttackRelease('32n', t, Math.max(0.12, Math.min(0.9, vel01)));
    this.playBuffer(
      this.closedHatBuffer,
      this.hatOut,
      Math.max(0.12, Math.min(0.9, vel01)),
      time
    );
  }

  triggerAnvil(vel01: number, freqHz = 380, time?: number): boolean {
  triggerAnvil(vel01: number, freqHz = 360, time?: number): boolean {
    const nowMs = performance.now();
    if (time === undefined && nowMs - this.lastManualAnvilMs < 95) return false;
    if (time === undefined) this.lastManualAnvilMs = nowMs;

    const t = Math.max(this.lastAnvilTime + 0.02, time ?? Tone.now());
    this.lastAnvilTime = t;
    this.anvil.frequency.setValueAtTime(Math.max(140, Math.min(1200, freqHz)), t);
    this.anvil.triggerAttackRelease('8n', t, Math.max(0.25, Math.min(1, vel01)));
    const rate = Math.max(0.45, Math.min(2.6, freqHz / 360));
    this.playBuffer(
      this.anvilBuffer,
      this.anvilOut,
      Math.max(0.25, Math.min(1, vel01)),
      time,
      rate
    );
    return true;
  }

  triggerSnareClap(vel01: number, time?: number): boolean {
    const nowMs = performance.now();
    if (time === undefined && nowMs - this.lastManualSnareMs < 85) return false;
    if (time === undefined) this.lastManualSnareMs = nowMs;

    const t = Math.max(this.lastSnareTime + 0.02, time ?? Tone.now());
    this.lastSnareTime = t;
    const v = Math.max(0.25, Math.min(1, vel01));
    this.snareNoise.triggerAttackRelease('16n', t, v);
    this.snareBody.triggerAttackRelease(185, '16n', t, v * 0.9);
    this.playBuffer(
      this.snareBuffer,
      this.snareOut,
      Math.max(0.25, Math.min(1, vel01)),
      time
    );
    return true;
  }

  setScreechGain(gain01: number): void {
    const clamped = Math.max(0, Math.min(0.85, gain01));
    if (clamped > 0.015 && !this.screechStarted) {
      this.screechNoise.start();
      this.screechFm.start();
      this.screechStarted = true;
    const clamped = Math.max(0, Math.min(0.75, gain01));
    if (Math.abs(clamped - this.lastScreechGain) < 0.01) return;
    this.lastScreechGain = clamped;
    if (clamped > 0.015) {
      this.ensureScreechStarted();
    }
    this.screechOut.gain.rampTo(clamped, 0.045);
    this.screechOut.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.03);
  }

  setScreechFreq(freqHz: number): void {
    const clamped = Math.max(160, Math.min(5200, freqHz));
    this.screechFilter.frequency.rampTo(clamped, 0.04);
    this.screechFm.frequency.rampTo(Math.max(70, Math.min(920, clamped * 0.28)), 0.045);
    if (Math.abs(clamped - this.lastScreechFreq) < 8) return;
    this.lastScreechFreq = clamped;
    const now = this.ctx.currentTime;
    this.screechFilter.frequency.setTargetAtTime(clamped, now, 0.03);
    if (this.screechCarrier && this.screechMod) {
      const f = Math.max(70, Math.min(920, clamped * 0.28));
      this.screechCarrier.frequency.setTargetAtTime(f, now, 0.035);
      this.screechMod.frequency.setTargetAtTime(f * 2.71, now, 0.035);
    }
  }

  setDrive(drive01: number): void {
    const d = Math.max(0, Math.min(1, drive01));
    this.anvilDist.distortion = 0.35 + d * 0.6;
    this.snareDist.distortion = 0.4 + d * 0.55;
    this.screechDist.distortion = 0.45 + d * 0.52;
    if (Math.abs(d - this.lastDrive) < 0.01) return;
    this.lastDrive = d;
    this.screechPreDrive.gain.setTargetAtTime(1.0 + d * 2.2, this.ctx.currentTime, 0.03);
  }

  silenceContinuous(): void {
    this.screechOut.gain.rampTo(0, 0.05);
    if (this.lastScreechGain === 0) return;
    this.lastScreechGain = 0;
    this.screechOut.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
  }

  dispose(): void {
    if (this.screechStarted) {
      this.screechNoise.stop();
      this.screechFm.stop();
    try {
      this.screechNoise?.stop();
      this.screechCarrier?.stop();
      this.screechMod?.stop();
    } catch {
      // Ya detenidos
    }
    this.openHat.dispose();
    this.closedHat.dispose();
    this.hatFilter.dispose();
    this.anvil.dispose();
    this.anvilFolder.dispose();
    this.anvilDist.dispose();
    this.anvilOut.dispose();
    this.snareNoise.dispose();
    this.snareBody.dispose();
    this.snareDist.dispose();
    this.snareOut.dispose();
    this.screechNoise.dispose();
    this.screechFm.dispose();
    this.screechFilter.dispose();
    this.screechDist.dispose();
    this.screechOut.dispose();
    this.output.dispose();
    this.output.disconnect();
  }
}
