import * as Tone from 'tone';

/**
 * Lead expresivo FM en Web Audio nativo (1 par carrier + modulator persistente).
 */
export class ExpressiveLeadInstrument {
  readonly output: Tone.Gain;
  private readonly synth: Tone.FMSynth;
  private readonly vibrato: Tone.Vibrato;
  private isNoteActive = false;
  private currentFreq = 220;
  private lastGainTarget = 0;
  private readonly ctx: AudioContext;
  private readonly output: GainNode;
  private readonly carrier: OscillatorNode;
  private readonly modulator: OscillatorNode;
  private readonly modGain: GainNode;
  private readonly lfo: OscillatorNode;
  private readonly lfoGain: GainNode;

  constructor(destination: Tone.InputNode) {
    this.output = new Tone.Gain(0);
    this.vibrato = new Tone.Vibrato({
      frequency: 5.2,
      depth: 0.08,
    });
  private started = false;
  private lastGain = -1;
  private lastFreq = -1;
  private lastVibrato = -1;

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
  constructor(ctx: AudioContext, destination: AudioNode) {
    this.ctx = ctx;
    this.output = ctx.createGain();
    this.output.gain.value = 0;

    this.synth.volume.value = -11;
    this.synth.chain(this.vibrato, this.output, destination);
    this.carrier = ctx.createOscillator();
    this.carrier.type = 'sine';
    this.carrier.frequency.value = 220;

    this.modulator = ctx.createOscillator();
    this.modulator.type = 'triangle';
    this.modulator.frequency.value = 440;

    this.modGain = ctx.createGain();
    this.modGain.gain.value = 140;

    this.lfo = ctx.createOscillator();
    this.lfo.type = 'sine';
    this.lfo.frequency.value = 5.2;
    this.lfoGain = ctx.createGain();
    this.lfoGain.gain.value = 0;

    this.modulator.connect(this.modGain);
    this.modGain.connect(this.carrier.frequency);
    this.lfo.connect(this.lfoGain);
    this.lfoGain.connect(this.carrier.frequency);
    this.carrier.connect(this.output);
    this.output.connect(destination);
  }

  private ensureStarted(): void {
    if (this.started) return;
    this.started = true;
    this.carrier.start();
    this.modulator.start();
    this.lfo.start();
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
    if (Math.abs(safeFreq - this.lastFreq) < 0.5) return;
    this.lastFreq = safeFreq;
    const now = this.ctx.currentTime;
    this.carrier.frequency.setTargetAtTime(safeFreq, now, 0.025);
    this.modulator.frequency.setTargetAtTime(safeFreq * 2, now, 0.025);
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
    const clamped = Math.max(0, Math.min(0.65, gain01));
    if (Math.abs(clamped - this.lastGain) < 0.01) return;
    this.lastGain = clamped;
    if (clamped > 0.01) this.ensureStarted();
    this.output.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.03);
  }

  setVibrato(depth01: number): void {
    const clamped = Math.max(0, Math.min(0.6, depth01));
    this.vibrato.depth.rampTo(clamped, 0.05);
    if (Math.abs(clamped - this.lastVibrato) < 0.01) return;
    this.lastVibrato = clamped;
    this.lfoGain.gain.setTargetAtTime(clamped * 18, this.ctx.currentTime, 0.03);
  }

  setHarmonicity(value: number): void {
    const clamped = Math.max(0.5, Math.min(6, value));
    this.synth.harmonicity.rampTo(clamped, 0.05);
    if (this.lastFreq > 0) {
      this.modulator.frequency.setTargetAtTime(this.lastFreq * clamped, this.ctx.currentTime, 0.03);
    }
  }

  releaseAll(): void {
    if (this.isNoteActive) {
      this.synth.triggerRelease(Tone.now());
      this.isNoteActive = false;
    }
    this.output.gain.rampTo(0, 0.05);
    this.lastGainTarget = 0;
    this.lastGain = 0;
    this.output.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
  }

  dispose(): void {
    this.releaseAll();
    this.synth.dispose();
    this.vibrato.dispose();
    this.output.dispose();
    if (this.started) {
      try {
        this.carrier.stop();
        this.modulator.stop();
        this.lfo.stop();
      } catch {
        // Ya detenido
      }
    }
    this.output.disconnect();
  }
}
