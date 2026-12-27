import * as Tone from 'tone';
import { createNoiseBuffer, createWaveShaperCurve } from '../../dsp/proceduralBuffers';

/**
 * Bombo Hard Techno / Schranz saturado + Sub Rumble sidechaineado de almacén berlinés.
 * Usa únicamente nodos síncronos nativos (MembraneSynth, NoiseSynth, Distortion, WaveShaper).
 * Bombo Hard Techno / Schranz + Sub Rumble sidechaineado en Web Audio puro.
 * Cero osciladores en reposo y curva WaveShaper estática (sin recalcular en runtime).
 */
export class IndustrialKickRumbleInstrument {
  readonly output: Tone.Gain;
  private readonly kickOut: Tone.Gain;
  private readonly rumbleOut: Tone.Gain;
  private readonly ctx: AudioContext;
  private readonly output: GainNode;
  private readonly kickPreDrive: GainNode;
  private readonly kickShaper: WaveShaperNode;
  private readonly kickOut: GainNode;

  private readonly kickBody: Tone.MembraneSynth;
  private readonly kickClick: Tone.NoiseSynth;
  private readonly kickClickFilter: Tone.Filter;
  private readonly kickDist: Tone.Distortion;
  private readonly kickClip: Tone.WaveShaper;
  private readonly rumblePreDrive: GainNode;
  private readonly rumbleShaper: WaveShaperNode;
  private readonly rumbleFilter: BiquadFilterNode;
  private readonly rumbleOut: GainNode;

  private readonly rumbleSub: Tone.MembraneSynth;
  private readonly rumbleDist: Tone.Distortion;
  private readonly rumbleFilter: Tone.Filter;

  private readonly clickBuffer: AudioBuffer;
  private lastManualKickMs = -Infinity;
  private lastRumbleAmt = -1;
  private lastRumbleCutoff = -1;
  private lastDrive = -1;

  constructor(destination: Tone.InputNode) {
    this.output = new Tone.Gain(1.0);
  constructor(ctx: AudioContext, destination: AudioNode) {
    this.ctx = ctx;
    this.output = ctx.createGain();
    this.output.gain.value = 1.0;
    this.output.connect(destination);

    // 1. Kick principal: cuerpo con barrido rápido + transiente metálico + saturación tanh
    this.kickOut = new Tone.Gain(0.95);
    this.kickClip = new Tone.WaveShaper((x) => Math.tanh(x * 2.35), 2048);
    this.kickDist = new Tone.Distortion({ distortion: 0.56, oversample: '2x' });
    this.clickBuffer = createNoiseBuffer(ctx, 'white', 0.04);

    this.kickBody = new Tone.MembraneSynth({
      pitchDecay: 0.036,
      octaves: 6.5,
      oscillator: { type: 'sine' },
      envelope: {
        attack: 0.001,
        decay: 0.28,
        sustain: 0,
        release: 0.08,
      },
    });
    this.kickBody.volume.value = -2;
    // Cadena Kick
    this.kickPreDrive = ctx.createGain();
    this.kickPreDrive.gain.value = 1.6;
    this.kickShaper = ctx.createWaveShaper();
    this.kickShaper.curve = createWaveShaperCurve(0.8, 'tanh');
    this.kickShaper.oversample = 'none';
    this.kickOut = ctx.createGain();
    this.kickOut.gain.value = 0.92;
    this.kickPreDrive.connect(this.kickShaper);
    this.kickShaper.connect(this.kickOut);
    this.kickOut.connect(this.output);

    this.kickClickFilter = new Tone.Filter({
      type: 'bandpass',
      frequency: 2650,
      Q: 2.0,
    });
    this.kickClick = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: {
        attack: 0.001,
        decay: 0.014,
        sustain: 0,
      },
    });
    this.kickClick.volume.value = -7;

    this.kickBody.connect(this.kickDist);
    this.kickClick.chain(this.kickClickFilter, this.kickDist);
    this.kickDist.chain(this.kickClip, this.kickOut, this.output);

    // 2. Rumble subterráneo: sub-bajo distorsionado y filtrado a < 180 Hz
    this.rumbleOut = new Tone.Gain(0.72);
    this.rumbleFilter = new Tone.Filter({
      type: 'lowpass',
      frequency: 135,
      rolloff: -24,
      Q: 2.2,
    });
    this.rumbleDist = new Tone.Distortion({ distortion: 0.74, oversample: '2x' });
    this.rumbleSub = new Tone.MembraneSynth({
      pitchDecay: 0.02,
      octaves: 2.2,
      oscillator: { type: 'triangle' },
      envelope: {
        attack: 0.016,
        decay: 0.16,
        sustain: 0.08,
        release: 0.1,
      },
    });
    this.rumbleSub.volume.value = -6;
    this.rumbleSub.chain(this.rumbleDist, this.rumbleFilter, this.rumbleOut, this.output);
    // Cadena Rumble
    this.rumblePreDrive = ctx.createGain();
    this.rumblePreDrive.gain.value = 1.75;
    this.rumbleShaper = ctx.createWaveShaper();
    this.rumbleShaper.curve = createWaveShaperCurve(0.95, 'tanh');
    this.rumbleShaper.oversample = 'none';
    this.rumbleFilter = ctx.createBiquadFilter();
    this.rumbleFilter.type = 'lowpass';
    this.rumbleFilter.frequency.value = 135;
    this.rumbleFilter.Q.value = 2.0;
    this.rumbleOut = ctx.createGain();
    this.rumbleOut.gain.value = 0.72;
    this.rumblePreDrive.connect(this.rumbleShaper);
    this.rumbleShaper.connect(this.rumbleFilter);
    this.rumbleFilter.connect(this.rumbleOut);
    this.rumbleOut.connect(this.output);
  }

  triggerKick(subFreqHz: number, velocity01: number, time?: number, isManual = false): boolean {
    if (isManual) {
      const nowMs = performance.now();
      if (nowMs - this.lastManualKickMs < 95) return false;
      this.lastManualKickMs = nowMs;
    }

    const t = time ?? Tone.now();
    const t = Math.max(this.ctx.currentTime, time ?? this.ctx.currentTime);
    const vel = Math.max(0.35, Math.min(1, velocity01));
    const safeSub = Math.max(34, Math.min(68, subFreqHz));

    this.kickBody.triggerAttackRelease(safeSub, '8n', t, vel);
    this.kickClick.triggerAttackRelease('32n', t, vel * 0.9);
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(safeSub * 4.4, t);
    osc.frequency.exponentialRampToValueAtTime(safeSub, t + 0.042);

    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(vel * 0.95, t + 0.002);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);

    osc.connect(amp);
    amp.connect(this.kickPreDrive);
    osc.start(t);
    osc.stop(t + 0.29);

    // Transiente de clic 909/Schranz
    const click = this.ctx.createBufferSource();
    click.buffer = this.clickBuffer;
    const clickGain = this.ctx.createGain();
    clickGain.gain.setValueAtTime(vel * 0.36, t);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.014);
    click.connect(clickGain);
    clickGain.connect(this.kickPreDrive);
    click.start(t);
    click.stop(t + 0.018);

    return true;
  }

  triggerRumblePulse(subFreqHz: number, pumpGain01: number, time: number): void {
    const safePump = Math.max(0, Math.min(1, pumpGain01));
    if (safePump <= 0.08) return;

    const t = Math.max(this.ctx.currentTime, time);
    const safeSub = Math.max(32, Math.min(64, subFreqHz));
    this.rumbleSub.triggerAttackRelease(safeSub * 0.92, '16n', time, safePump * 0.88);

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(safeSub * 1.45, t);
    osc.frequency.exponentialRampToValueAtTime(safeSub * 0.92, t + 0.04);

    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(safePump * 0.68, t + 0.014);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);

    osc.connect(amp);
    amp.connect(this.rumblePreDrive);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  setRumbleAmount(amount01: number): void {
    const clamped = Math.max(0, Math.min(1.05, amount01));
    this.rumbleOut.gain.rampTo(clamped, 0.04);
    if (Math.abs(clamped - this.lastRumbleAmt) < 0.008) return;
    this.lastRumbleAmt = clamped;
    this.rumbleOut.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.025);
  }

  setRumbleCutoff(freqHz: number): void {
    const clamped = Math.max(70, Math.min(280, freqHz));
    this.rumbleFilter.frequency.rampTo(clamped, 0.04);
    if (Math.abs(clamped - this.lastRumbleCutoff) < 1.5) return;
    this.lastRumbleCutoff = clamped;
    this.rumbleFilter.frequency.setTargetAtTime(clamped, this.ctx.currentTime, 0.025);
  }

  setDrive(drive01: number): void {
    const d = Math.max(0, Math.min(1, drive01));
    this.kickDist.distortion = 0.25 + d * 0.68;
    this.rumbleDist.distortion = 0.4 + d * 0.56;
    if (Math.abs(d - this.lastDrive) < 0.01) return;
    this.lastDrive = d;
    const now = this.ctx.currentTime;
    this.kickPreDrive.gain.setTargetAtTime(0.95 + d * 1.9, now, 0.03);
    this.rumblePreDrive.gain.setTargetAtTime(1.1 + d * 2.1, now, 0.03);
  }

  dispose(): void {
    this.kickBody.dispose();
    this.kickClick.dispose();
    this.kickClickFilter.dispose();
    this.kickDist.dispose();
    this.kickClip.dispose();
    this.kickOut.dispose();
    this.rumbleSub.dispose();
    this.rumbleDist.dispose();
    this.rumbleFilter.dispose();
    this.rumbleOut.dispose();
    this.output.dispose();
    this.output.disconnect();
  }
}
