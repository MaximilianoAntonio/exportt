import * as Tone from 'tone';

/**
 * Motor de texturas granulares / resonadores ambientales controlado por MotionGrid y postura.
 */
export class TextureDroneInstrument {
  readonly output: Tone.Gain;
  private readonly noise: Tone.Noise;
  private readonly bandpass: Tone.Filter;
  private readonly droneOsc: Tone.FatOscillator;
  private started = false;

  constructor(destination: Tone.InputNode) {
    this.output = new Tone.Gain(0);
    this.bandpass = new Tone.Filter({
      type: 'bandpass',
      frequency: 420,
      Q: 4.5,
    });

    this.noise = new Tone.Noise('pink');
    this.noise.volume.value = -14;

    this.droneOsc = new Tone.FatOscillator({
      frequency: 110,
      type: 'sine',
      spread: 24,
      count: 3,
    });
    this.droneOsc.volume.value = -18;

    this.noise.connect(this.bandpass);
    this.droneOsc.connect(this.bandpass);
    this.bandpass.chain(this.output, destination);
  }

  ensureStarted(): void {
    if (this.started) return;
    this.noise.start();
    this.droneOsc.start();
    this.started = true;
  }

  setGain(gain01: number): void {
    const clamped = Math.max(0, Math.min(0.85, gain01));
    if (clamped > 0.01) {
      this.ensureStarted();
    }
    this.output.gain.rampTo(clamped, 0.08);
  }

  setCenterFreq(freqHz: number): void {
    const clamped = Math.max(90, Math.min(3400, freqHz));
    this.bandpass.frequency.rampTo(clamped, 0.06);
    this.droneOsc.frequency.rampTo(Math.max(55, Math.min(440, clamped * 0.25)), 0.08);
  }

  releaseAll(): void {
    this.output.gain.rampTo(0, 0.06);
  }

  dispose(): void {
    if (this.started) {
      this.noise.stop();
      this.droneOsc.stop();
    }
    this.noise.dispose();
    this.droneOsc.dispose();
    this.bandpass.dispose();
    this.output.dispose();
  }
}
