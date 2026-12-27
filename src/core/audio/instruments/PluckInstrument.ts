import * as Tone from 'tone';
import { Note } from 'tonal';

/**
 * Pool polifónico de cuerdas/marimba pulsadas usando PolySynth(Synth) con envolvente percusiva cálida
 * (evita saturación y soporta polifonía limpia de hasta 8 voces).
 * Marimba / cuerda pulsada ligera sin límite de polifonía pesado.
 */
export class PluckInstrument {
  readonly output: Tone.Gain;
  private readonly synth: Tone.PolySynth<Tone.Synth>;
  private readonly ctx: AudioContext;
  private readonly output: GainNode;
  private lastTriggerMs = -Infinity;

  constructor(destination: Tone.InputNode) {
    this.output = new Tone.Gain(0.85);
    this.synth = new Tone.PolySynth({
      maxPolyphony: 8,
      voice: Tone.Synth,
      options: {
        oscillator: { type: 'triangle8' },
        envelope: {
          attack: 0.004,
          decay: 0.42,
          sustain: 0.04,
          release: 0.75,
        },
      },
    });
    this.synth.volume.value = -8;
    this.synth.chain(this.output, destination);
  constructor(ctx: AudioContext, destination: AudioNode) {
    this.ctx = ctx;
    this.output = ctx.createGain();
    this.output.gain.value = 0.55;
    this.output.connect(destination);
  }

  triggerNote(noteOrFreq: string | number, velocity01: number, minIntervalMs = 70): boolean {
    const nowMs = performance.now();
    if (nowMs - this.lastTriggerMs < minIntervalMs) return false;
    this.lastTriggerMs = nowMs;

    const freq =
      typeof noteOrFreq === 'number' ? noteOrFreq : (Note.freq(noteOrFreq) ?? 293.66);
    const vel = Math.max(0.15, Math.min(0.95, velocity01));
    this.synth.triggerAttackRelease(noteOrFreq, '8n', Tone.now(), vel);
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(Math.max(60, Math.min(2400, freq)), t);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vel * 0.65, t + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);

    osc.connect(env);
    env.connect(this.output);
    osc.start(t);
    osc.stop(t + 0.46);
    return true;
  }

  releaseAll(): void {
    this.synth.releaseAll();
    // Notas one-shot auto-liberan
  }

  dispose(): void {
    this.releaseAll();
    this.synth.dispose();
    this.output.dispose();
    this.output.disconnect();
  }
}
