import * as Tone from 'tone';

/**
 * Pool polifónico de cuerdas/marimba pulsadas usando PolySynth(Synth) con envolvente percusiva cálida
 * (evita saturación y soporta polifonía limpia de hasta 8 voces).
 */
export class PluckInstrument {
  readonly output: Tone.Gain;
  private readonly synth: Tone.PolySynth<Tone.Synth>;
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
  }

  triggerNote(noteOrFreq: string | number, velocity01: number, minIntervalMs = 70): boolean {
    const nowMs = performance.now();
    if (nowMs - this.lastTriggerMs < minIntervalMs) return false;
    this.lastTriggerMs = nowMs;

    const vel = Math.max(0.15, Math.min(0.95, velocity01));
    this.synth.triggerAttackRelease(noteOrFreq, '8n', Tone.now(), vel);
    return true;
  }

  releaseAll(): void {
    this.synth.releaseAll();
  }

  dispose(): void {
    this.releaseAll();
    this.synth.dispose();
    this.output.dispose();
  }
}
