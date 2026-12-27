import * as Tone from 'tone';
import { createWaveShaperCurve } from '../../dsp/proceduralBuffers';

/**
 * 303 Acid Screamer distorsionado + Warehouse Hoover / Rave Stab disonante.
 * 303 Acid Screamer (1 oscilador sawtooth persistente sin asignaciones por paso)
 * + Warehouse Rave Hoover Stab disonante en Web Audio nativo.
 */
export class AcidAndHooverInstrument {
  readonly output: Tone.Gain;
  private readonly acidOut: Tone.Gain;
  private readonly hooverOut: Tone.Gain;
  private readonly ctx: AudioContext;
  private readonly output: GainNode;

  private readonly acid: Tone.MonoSynth;
  private readonly acidDist: Tone.Distortion;
  private readonly acidHighpass: Tone.Filter;
  private readonly acidOsc: OscillatorNode;
  private readonly acidFilter: BiquadFilterNode;
  private readonly acidVca: GainNode;
  private readonly acidPreDrive: GainNode;
  private readonly acidShaper: WaveShaperNode;
  private readonly acidOut: GainNode;

  private readonly hoover: Tone.PolySynth<Tone.Synth>;
  private readonly hooverDist: Tone.Distortion;
  private readonly hooverBandpass: Tone.Filter;
  private readonly hooverBandpass: BiquadFilterNode;
  private readonly hooverShaper: WaveShaperNode;
  private readonly hooverOut: GainNode;

  private lastAcidTime = -1;
  private acidCutoffHz = 360;
  private acidDecaySec = 0.16;
  private lastResonance = -1;
  private lastDrive = -1;
  private lastManualStabMs = -Infinity;

  constructor(destination: Tone.InputNode) {
    this.output = new Tone.Gain(1.0);
  constructor(ctx: AudioContext, destination: AudioNode) {
    this.ctx = ctx;
    this.output = ctx.createGain();
    this.output.gain.value = 1.0;
    this.output.connect(destination);

    // 1. Acid 303 Screamer
    this.acidOut = new Tone.Gain(0.72);
    this.acidHighpass = new Tone.Filter({ type: 'highpass', frequency: 90 });
    this.acidDist = new Tone.Distortion({ distortion: 0.76, oversample: '2x' });
    // 1. Acid 303 monofónico persistente
    this.acidOsc = ctx.createOscillator();
    this.acidOsc.type = 'sawtooth';
    this.acidOsc.frequency.value = 87.31;

    this.acid = new Tone.MonoSynth({
      oscillator: { type: 'sawtooth' },
      portamento: 0.018,
      filter: {
        type: 'lowpass',
        rolloff: -24,
        Q: 8.5,
        frequency: 320,
      },
      envelope: {
        attack: 0.003,
        decay: 0.18,
        sustain: 0.1,
        release: 0.08,
      },
      filterEnvelope: {
        attack: 0.002,
        baseFrequency: 140,
        octaves: 3.5,
        decay: 0.18,
        sustain: 0.08,
        release: 0.08,
      },
    });
    this.acid.volume.value = -7;
    this.acid.chain(this.acidDist, this.acidHighpass, this.acidOut, this.output);
    this.acidFilter = ctx.createBiquadFilter();
    this.acidFilter.type = 'lowpass';
    this.acidFilter.frequency.value = this.acidCutoffHz;
    this.acidFilter.Q.value = 8.5;

    // 2. Rave Hoover Stab (fatsawtooth cluster saturado)
    this.hooverOut = new Tone.Gain(0.68);
    this.hooverBandpass = new Tone.Filter({
      type: 'bandpass',
      frequency: 1250,
      Q: 1.25,
    });
    this.hooverDist = new Tone.Distortion({ distortion: 0.68, oversample: '2x' });
    this.hoover = new Tone.PolySynth({
      maxPolyphony: 6,
      voice: Tone.Synth,
      options: {
        oscillator: {
          type: 'fatsawtooth',
          count: 3,
          spread: 44,
        },
        envelope: {
          attack: 0.006,
          decay: 0.28,
          sustain: 0.12,
          release: 0.32,
        },
      },
    });
    this.hoover.volume.value = -9;
    this.hoover.chain(this.hooverDist, this.hooverBandpass, this.hooverOut, this.output);
    this.acidVca = ctx.createGain();
    this.acidVca.gain.value = 0;

    this.acidPreDrive = ctx.createGain();
    this.acidPreDrive.gain.value = 1.6;
    this.acidShaper = ctx.createWaveShaper();
    this.acidShaper.curve = createWaveShaperCurve(0.85, 'tanh');
    this.acidShaper.oversample = 'none';

    const acidHp = ctx.createBiquadFilter();
    acidHp.type = 'highpass';
    acidHp.frequency.value = 85;

    this.acidOut = ctx.createGain();
    this.acidOut.gain.value = 0.52;

    this.acidOsc.connect(this.acidFilter);
    this.acidFilter.connect(this.acidVca);
    this.acidVca.connect(this.acidPreDrive);
    this.acidPreDrive.connect(this.acidShaper);
    this.acidShaper.connect(acidHp);
    acidHp.connect(this.acidOut);
    this.acidOut.connect(this.output);
    this.acidOsc.start();

    // 2. Rave Hoover Bus
    this.hooverBandpass = ctx.createBiquadFilter();
    this.hooverBandpass.type = 'bandpass';
    this.hooverBandpass.frequency.value = 1250;
    this.hooverBandpass.Q.value = 1.25;

    this.hooverShaper = ctx.createWaveShaper();
    this.hooverShaper.curve = createWaveShaperCurve(0.75, 'tanh');
    this.hooverShaper.oversample = 'none';

    this.hooverOut = ctx.createGain();
    this.hooverOut.gain.value = 0.56;

    this.hooverShaper.connect(this.hooverBandpass);
    this.hooverBandpass.connect(this.hooverOut);
    this.hooverOut.connect(this.output);
  }

  triggerAcidStep(freqHz: number, velocity01: number, slide: boolean, time: number): void {
    const safeTime = Math.max(this.lastAcidTime + 0.015, time);
    this.lastAcidTime = safeTime;
    const t = Math.max(this.ctx.currentTime, time);
    const safeFreq = Math.max(45, Math.min(880, freqHz));
    this.acid.portamento = slide ? 0.055 : 0.006;
    this.acid.triggerAttackRelease(safeFreq, slide ? '8n' : '16n', safeTime, velocity01);
    const vel = Math.max(0.2, Math.min(1, velocity01));

    this.acidOsc.frequency.setTargetAtTime(safeFreq, t, slide ? 0.032 : 0.004);

    // Envolvente de filtro 303 rápida
    const envPeak = Math.min(8500, this.acidCutoffHz * (1.8 + vel * 2.8));
    this.acidFilter.frequency.cancelScheduledValues(t);
    this.acidFilter.frequency.setValueAtTime(Math.max(95, this.acidCutoffHz), t);
    this.acidFilter.frequency.exponentialRampToValueAtTime(envPeak, t + 0.008);
    this.acidFilter.frequency.exponentialRampToValueAtTime(
      Math.max(85, this.acidCutoffHz * 0.65),
      t + this.acidDecaySec
    );

    // Envolvente VCA
    this.acidVca.gain.cancelScheduledValues(t);
    this.acidVca.gain.setValueAtTime(0.0001, t);
    this.acidVca.gain.linearRampToValueAtTime(vel * 0.85, t + 0.004);
    this.acidVca.gain.exponentialRampToValueAtTime(0.0001, t + this.acidDecaySec + 0.04);
  }

  setAcidCutoff(freqHz: number): void {
    const clamped = Math.max(95, Math.min(6200, freqHz));
    this.acid.filter.frequency.rampTo(clamped, 0.035);
    this.acid.filterEnvelope.baseFrequency = Math.max(70, clamped * 0.45);
    this.acidCutoffHz = Math.max(95, Math.min(5800, freqHz));
  }

  setAcidResonance(q: number): void {
    const clamped = Math.max(1, Math.min(16, q));
    this.acid.filter.Q.rampTo(clamped, 0.035);
    if (Math.abs(clamped - this.lastResonance) < 0.15) return;
    this.lastResonance = clamped;
    this.acidFilter.Q.setTargetAtTime(clamped, this.ctx.currentTime, 0.025);
  }

  setAcidDecay(sec: number): void {
    const clamped = Math.max(0.06, Math.min(0.6, sec));
    this.acid.envelope.decay = clamped;
    this.acid.filterEnvelope.decay = clamped;
    this.acidDecaySec = Math.max(0.06, Math.min(0.55, sec));
  }

  setDrive(drive01: number): void {
    const d = Math.max(0, Math.min(1, drive01));
    this.acidDist.distortion = 0.35 + d * 0.6;
    this.hooverDist.distortion = 0.3 + d * 0.62;
    if (Math.abs(d - this.lastDrive) < 0.01) return;
    this.lastDrive = d;
    this.acidPreDrive.gain.setTargetAtTime(0.9 + d * 2.0, this.ctx.currentTime, 0.03);
  }

  triggerRaveStab(baseFreqHz: number, velocity01: number, time?: number): boolean {
    const nowMs = performance.now();
    if (time === undefined && nowMs - this.lastManualStabMs < 95) return false;
    if (time === undefined) this.lastManualStabMs = nowMs;

    const t = Math.max(this.ctx.currentTime, time ?? this.ctx.currentTime);
    const safeFreq = Math.max(65, Math.min(520, baseFreqHz));
    const vel = Math.max(0.25, Math.min(1, velocity01));
    // Clúster oscuro: fundamental + 2ª menor (tensión industrial) + 5ª justa
    const chord = [safeFreq, safeFreq * 1.05946, safeFreq * 1.4983];
    this.hoover.releaseAll();
    this.hoover.triggerAttackRelease(chord, '8n', time ?? Tone.now(), vel);

    const vca = this.ctx.createGain();
    vca.gain.setValueAtTime(0.0001, t);
    vca.gain.linearRampToValueAtTime(vel * 0.55, t + 0.008);
    vca.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    vca.connect(this.hooverShaper);

    const ratios = [1, 1.05946, 1.4983];
    for (let i = 0; i < ratios.length; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(safeFreq * ratios[i], t);
      osc.detune.setValueAtTime((i - 1) * 14, t);
      osc.connect(vca);
      osc.start(t);
      osc.stop(t + 0.36);
    }
    return true;
  }

  releaseAll(): void {
    this.hoover.releaseAll();
    const now = this.ctx.currentTime;
    this.acidVca.gain.cancelScheduledValues(now);
    this.acidVca.gain.setTargetAtTime(0, now, 0.02);
  }

  dispose(): void {
    this.releaseAll();
    this.acid.dispose();
    this.acidDist.dispose();
    this.acidHighpass.dispose();
    this.acidOut.dispose();
    this.hoover.dispose();
    this.hooverDist.dispose();
    this.hooverBandpass.dispose();
    this.hooverOut.dispose();
    this.output.dispose();
    try {
      this.acidOsc.stop();
    } catch {
      // Ya detenido
    }
    this.output.disconnect();
  }
}
