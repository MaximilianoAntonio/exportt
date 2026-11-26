import * as Tone from 'tone';

export class ExpressiveLeadInstrument {
  readonly output: Tone.Gain;
  private readonly synth: Tone.FMSynth;
  private readonly vibrato: Tone.Vibrato;
  private isNoteActive = false;
  private currentFreq = 220;
  private lastGainTarget = 0;

  constructor(destination: Tone.InputNode) {
    this.output = new Tone.Gain(0);
    this.vibrato = new Tone.Vibrato({
      frequency: 5.2,
      depth: 0.08,
    });

    this.synth = new Tone.FMSynth({
      harmonicity: 2,
      modulationIndex: 3.2,
      portamento: 0.045,
      oscillator: { type: 'sine' },
      modulation: { type: 'triangle' },
      envelope: {
        attack: 0.04,
        decay: 0.25,
        sustain: 0.8,
        release: 0.35,
      },
      modulationEnvelope: {
        attack: 0.05,
        decay: 0.2,
        sustain: 0.65,
        release: 0.3,
      },
    });

    this.synth.volume.value = -11;
    this.synth.chain(this.vibrato, this.output, destination);
  }

  setPitch(freqHz: number): void {
    const safeFreq = Math.max(65, Math.min(2200, freqHz));
    this.currentFreq = safeFreq;

    if (this.lastGainTarget > 0.03) {
      if (!this.isNoteActive) {
        this.synth.triggerAttack(safeFreq, Tone.now(), 0.7);
        this.isNoteActive = true;
      } else {
        this.synth.frequency.rampTo(safeFreq, 0.04);
      }
    }
  }

  setGain(gain01: number): void {
    const clamped = Math.max(0, Math.min(0.85, gain01));
    this.lastGainTarget = clamped;
    this.output.gain.rampTo(clamped, 0.045);

    if (clamped <= 0.02 && this.isNoteActive) {
      this.synth.triggerRelease(Tone.now());
      this.isNoteActive = false;
    } else if (clamped > 0.04 && !this.isNoteActive) {
      this.synth.triggerAttack(this.currentFreq, Tone.now(), 0.7);
      this.isNoteActive = true;
    }
  }

  setVibrato(depth01: number): void {
    const clamped = Math.max(0, Math.min(0.6, depth01));
    this.vibrato.depth.rampTo(clamped, 0.05);
  }

  setHarmonicity(value: number): void {
    const clamped = Math.max(0.5, Math.min(6, value));
    this.synth.harmonicity.rampTo(clamped, 0.05);
  }

  releaseAll(): void {
    if (this.isNoteActive) {
      this.synth.triggerRelease(Tone.now());
      this.isNoteActive = false;
    }
    this.output.gain.rampTo(0, 0.05);
    this.lastGainTarget = 0;
  }

  dispose(): void {
    this.releaseAll();
    this.synth.dispose();
    this.vibrato.dispose();
    this.output.dispose();
  }
}
