import * as Tone from 'tone';
import { createNoiseBuffer } from '../dsp/proceduralBuffers';

/**
 * Motor de texturas granulares / resonadores ambientales controlado por MotionGrid y postura.
 * Motor de texturas ambientales en Web Audio nativo (activado bajo demanda).
 */
export class TextureDroneInstrument {
  readonly output: Tone.Gain;
  private readonly noise: Tone.Noise;
  private readonly bandpass: Tone.Filter;
  private readonly droneOsc: Tone.FatOscillator;
  private readonly ctx: AudioContext;
  private readonly output: GainNode;
  private readonly bandpass: BiquadFilterNode;
  private readonly droneOsc: OscillatorNode;
  private readonly noiseBuffer: AudioBuffer;
  private noiseSrc: AudioBufferSourceNode | null = null;
  private started = false;
  private lastGain = -1;
  private lastFreq = -1;

  constructor(destination: Tone.InputNode) {
    this.output = new Tone.Gain(0);
    this.bandpass = new Tone.Filter({
      type: 'bandpass',
      frequency: 420,
      Q: 4.5,
    });
  constructor(ctx: AudioContext, destination: AudioNode) {
    this.ctx = ctx;
    this.output = ctx.createGain();
    this.output.gain.value = 0;

    this.noise = new Tone.Noise('pink');
    this.noise.volume.value = -14;
    this.bandpass = ctx.createBiquadFilter();
    this.bandpass.type = 'bandpass';
    this.bandpass.frequency.value = 420;
    this.bandpass.Q.value = 4.5;

    this.droneOsc = new Tone.FatOscillator({
      frequency: 110,
      type: 'sine',
      spread: 24,
      count: 3,
    });
    this.droneOsc.volume.value = -18;
    this.noiseBuffer = createNoiseBuffer(ctx, 'pink', 2);

    this.noise.connect(this.bandpass);
    this.droneOsc.connect(this.bandpass);
    this.bandpass.chain(this.output, destination);
    this.droneOsc = ctx.createOscillator();
    this.droneOsc.type = 'sine';
    this.droneOsc.frequency.value = 110;

    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.22;
    this.droneOsc.connect(droneGain);
    droneGain.connect(this.bandpass);

    this.bandpass.connect(this.output);
    this.output.connect(destination);
  }

  ensureStarted(): void {
  private ensureStarted(): void {
    if (this.started) return;
    this.noise.start();
    this.started = true;
    this.noiseSrc = this.ctx.createBufferSource();
    this.noiseSrc.buffer = this.noiseBuffer;
    this.noiseSrc.loop = true;
    const ng = this.ctx.createGain();
    ng.gain.value = 0.4;
    this.noiseSrc.connect(ng);
    ng.connect(this.bandpass);
    this.noiseSrc.start();
    this.droneOsc.start();
    this.started = true;
  }

  setGain(gain01: number): void {
    const clamped = Math.max(0, Math.min(0.85, gain01));
    if (clamped > 0.01) {
      this.ensureStarted();
    }
    this.output.gain.rampTo(clamped, 0.08);
    const clamped = Math.max(0, Math.min(0.75, gain01));
    if (Math.abs(clamped - this.lastGain) < 0.01) return;
    this.lastGain = clamped;
    if (clamped > 0.01) this.ensureStarted();
    this.output.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.05);
  }

  setCenterFreq(freqHz: number): void {
    const clamped = Math.max(90, Math.min(3400, freqHz));
    this.bandpass.frequency.rampTo(clamped, 0.06);
    this.droneOsc.frequency.rampTo(Math.max(55, Math.min(440, clamped * 0.25)), 0.08);
    if (Math.abs(clamped - this.lastFreq) < 6) return;
    this.lastFreq = clamped;
    const now = this.ctx.currentTime;
    this.bandpass.frequency.setTargetAtTime(clamped, now, 0.04);
    this.droneOsc.frequency.setTargetAtTime(
      Math.max(55, Math.min(440, clamped * 0.25)),
      now,
      0.05
    );
  }

  releaseAll(): void {
    this.output.gain.rampTo(0, 0.06);
    this.lastGain = 0;
    this.output.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
  }

  dispose(): void {
    if (this.started) {
      this.noise.stop();
      this.droneOsc.stop();
      try {
        this.noiseSrc?.stop();
        this.droneOsc.stop();
      } catch {
        // Ya detenido
      }
    }
    this.noise.dispose();
    this.droneOsc.dispose();
    this.bandpass.dispose();
    this.output.dispose();
    this.output.disconnect();
  }
}
