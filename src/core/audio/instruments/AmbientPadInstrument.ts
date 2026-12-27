import * as Tone from 'tone';
import { Note } from 'tonal';

interface PadVoice {
  osc: OscillatorNode;
  gain: GainNode;
}

/**
 * Pad polifónico cálido en Web Audio nativo (máx 4 voces simultáneas).
 */
export class AmbientPadInstrument {
  readonly output: Tone.Gain;
  private readonly synth: Tone.PolySynth<Tone.AMSynth>;
  private readonly filter: Tone.Filter;
  private readonly chorus: Tone.Chorus;
  private readonly ctx: AudioContext;
  private readonly output: GainNode;
  private readonly filter: BiquadFilterNode;

  private voices: PadVoice[] = [];
  private activeChordNotes: string[] = [];
  private isPlaying = false;
  private lastGainTarget = 0;
  private lastCutoff = -1;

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
  constructor(ctx: AudioContext, destination: AudioNode) {
    this.ctx = ctx;
    this.output = ctx.createGain();
    this.output.gain.value = 0;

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
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 900;
    this.filter.Q.value = 1.4;

    this.synth.volume.value = -10;
    this.synth.chain(this.filter, this.chorus, this.output, destination);
    this.filter.connect(this.output);
    this.output.connect(destination);
  }

  setGain(gain01: number): void {
    const clamped = Math.max(0, Math.min(0.85, gain01));
    const clamped = Math.max(0, Math.min(0.75, gain01));
    if (Math.abs(clamped - this.lastGainTarget) < 0.01) return;
    this.lastGainTarget = clamped;
    this.output.gain.rampTo(clamped, 0.08);
    if (clamped < 0.015 && this.isPlaying) {
    this.output.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.05);
    if (clamped < 0.015 && this.voices.length > 0) {
      this.releaseAll();
    }
  }

  setFilterCutoff(freqHz: number): void {
    const clamped = Math.max(120, Math.min(6500, freqHz));
    this.filter.frequency.rampTo(clamped, 0.05);
    if (Math.abs(clamped - this.lastCutoff) < 10) return;
    this.lastCutoff = clamped;
    this.filter.frequency.setTargetAtTime(clamped, this.ctx.currentTime, 0.04);
  }

  setSpread(wet01: number): void {
    const clamped = Math.max(0, Math.min(1, wet01));
    this.chorus.wet.rampTo(clamped, 0.08);
  setSpread(_wet01: number): void {
    // Mantenido por compatibilidad de rutas sin coste adicional de chorus
  }

  setChord(notes: string[]): void {
    if (notes.length === 0) return;
    if (this.lastGainTarget < 0.02) {
      if (this.isPlaying) this.releaseAll();
      if (this.voices.length > 0) this.releaseAll();
      return;
    }

    const same =
      notes.length === this.activeChordNotes.length &&
      notes.every((n, i) => n === this.activeChordNotes[i]);
    if (same && this.isPlaying) return;
    if (same && this.voices.length > 0) return;

    this.synth.releaseAll();
    this.synth.triggerAttack(notes, Tone.now(), 0.55);
    this.activeChordNotes = [...notes];
    this.isPlaying = true;
    this.releaseAll();
    const now = this.ctx.currentTime;
    const sliced = notes.slice(0, 4);
    for (let i = 0; i < sliced.length; i++) {
      const freq = Note.freq(sliced[i]) ?? 220;
      const osc = this.ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((i - 1) * 7, now);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.22, now + 0.25);

      osc.connect(g);
      g.connect(this.filter);
      osc.start(now);
      this.voices.push({ osc, gain: g });
    }
    this.activeChordNotes = [...sliced];
  }

  releaseAll(): void {
    if (this.isPlaying) {
      this.synth.releaseAll();
      this.activeChordNotes = [];
      this.isPlaying = false;
    if (this.voices.length === 0) return;
    const now = this.ctx.currentTime;
    for (const v of this.voices) {
      try {
        v.gain.gain.cancelScheduledValues(now);
        v.gain.gain.setTargetAtTime(0.0001, now, 0.06);
        v.osc.stop(now + 0.25);
      } catch {
        // Ignorar si ya detuvo
      }
    }
    this.voices = [];
    this.activeChordNotes = [];
  }

  dispose(): void {
    this.releaseAll();
    this.synth.dispose();
    this.filter.dispose();
    this.chorus.dispose();
    this.output.dispose();
    this.output.disconnect();
  }
}
