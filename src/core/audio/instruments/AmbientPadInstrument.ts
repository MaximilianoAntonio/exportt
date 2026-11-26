import * as Tone from 'tone';

export class AmbientPadInstrument {
  readonly output: Tone.Gain;
  private readonly synth: Tone.PolySynth<Tone.AMSynth>;
  private readonly filter: Tone.Filter;
  private readonly chorus: Tone.Chorus;
  private activeChordNotes: string[] = [];
  private isPlaying = false;
  private lastGainTarget = 0;

  constructor(destination: Tone.InputNode) {
    this.output = new Tone.Gain(0);
    this.filter = new Tone.Filter({
      type: 'lowpass',
      frequency: 900,
      rolloff: -24,
      Q: 1.5,
    });
    this.chorus = new Tone.Chorus({
      frequency: 0.6,
      delayTime: 3.5,
      depth: 0.55,
      wet: 0.45,
    }).start();

    this.synth = new Tone.PolySynth({
      maxPolyphony: 8,
      voice: Tone.AMSynth,
      options: {
        harmonicity: 1.5,
        oscillator: { type: 'sine' },
        modulation: { type: 'triangle' },
        envelope: {
          attack: 0.45,
          decay: 0.8,
          sustain: 0.75,
          release: 1.4,
        },
        modulationEnvelope: {
          attack: 0.6,
          decay: 0.5,
          sustain: 0.6,
          release: 1.2,
        },
      },
    });

    this.synth.volume.value = -10;
    this.synth.chain(this.filter, this.chorus, this.output, destination);
  }

  setGain(gain01: number): void {
    const clamped = Math.max(0, Math.min(0.85, gain01));
    this.lastGainTarget = clamped;
    this.output.gain.rampTo(clamped, 0.08);
    if (clamped < 0.015 && this.isPlaying) {
      this.releaseAll();
    }
  }

  setFilterCutoff(freqHz: number): void {
    const clamped = Math.max(120, Math.min(6500, freqHz));
    this.filter.frequency.rampTo(clamped, 0.05);
  }

  setSpread(wet01: number): void {
    const clamped = Math.max(0, Math.min(1, wet01));
    this.chorus.wet.rampTo(clamped, 0.08);
  }

  setChord(notes: string[]): void {
    if (notes.length === 0) return;
    if (this.lastGainTarget < 0.02) {
      if (this.isPlaying) this.releaseAll();
      return;
    }

    const same =
      notes.length === this.activeChordNotes.length &&
      notes.every((n, i) => n === this.activeChordNotes[i]);
    if (same && this.isPlaying) return;

    this.synth.releaseAll();
    this.synth.triggerAttack(notes, Tone.now(), 0.55);
    this.activeChordNotes = [...notes];
    this.isPlaying = true;
  }

  releaseAll(): void {
    if (this.isPlaying) {
      this.synth.releaseAll();
      this.activeChordNotes = [];
      this.isPlaying = false;
    }
  }

  dispose(): void {
    this.releaseAll();
    this.synth.dispose();
    this.filter.dispose();
    this.chorus.dispose();
    this.output.dispose();
  }
}
