import { Midi } from 'tonal';
import * as Tone from 'tone';
import type { GrooveStyle } from '../../types/engine.types';
import { AcidAndHooverInstrument } from './instruments/industrial/AcidAndHooverInstrument';
import { IndustrialKickRumbleInstrument } from './instruments/industrial/IndustrialKickRumbleInstrument';
import { IndustrialNoiseAndMetalInstrument } from './instruments/industrial/IndustrialNoiseAndMetalInstrument';

export interface IndustrialPattern {
  kick: number[];
  rumblePump: number[];
  openHat: number[];
  closedHat: number[];
  snare: number[];
  anvil: number[];
  acidMidi: (number | null)[];
  acidAccent: boolean[];
  acidSlide: boolean[];
}

function seededRand(seed: number, idx: number): number {
  const x = Math.sin(seed * 127.1 + idx * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Generador determinista de patrones de 16 pasos para Hard Industrial Techno.
 */
export function generateIndustrialPattern(
  style: GrooveStyle,
  seed: number,
  scaleMidiPool: number[]
): IndustrialPattern {
  const kick = new Array<number>(16).fill(0);
  const rumblePump = new Array<number>(16).fill(0);
  const openHat = new Array<number>(16).fill(0);
  const closedHat = new Array<number>(16).fill(0);
  const snare = new Array<number>(16).fill(0);
  const anvil = new Array<number>(16).fill(0);
  const acidMidi = new Array<number | null>(16).fill(null);
  const acidAccent = new Array<boolean>(16).fill(false);
  const acidSlide = new Array<boolean>(16).fill(false);

  if (style === 'none') {
    return { kick, rumblePump, openHat, closedHat, snare, anvil, acidMidi, acidAccent, acidSlide };
  }

  const rootMidi = scaleMidiPool[0] ?? 41; // F2 por defecto
  const rootMidi = scaleMidiPool[0] ?? 41;
  const secondMidi = scaleMidiPool[1] ?? rootMidi + 1;
  const fifthMidi = scaleMidiPool[4] ?? rootMidi + 7;
  const octMidi = rootMidi + 12;

  for (let i = 0; i < 16; i++) {
    const r = seededRand(seed, i);
    const beatPos = i % 4;

    if (style === 'bunker-152') {
      if (beatPos === 0) kick[i] = 1.0;
      else if (i === 15 && seed % 2 === 0) kick[i] = 0.56;

      rumblePump[i] = beatPos === 0 ? 0 : beatPos === 1 ? 0.45 : beatPos === 2 ? 0.96 : 0.78;
      if (beatPos === 2) openHat[i] = 0.85;
      if (beatPos === 1 || beatPos === 3) closedHat[i] = 0.48 + r * 0.25;
      if (i === 4 || i === 12) snare[i] = 0.72;
      if ((i === 3 || i === 10 || i === 14) && r > 0.32) anvil[i] = 0.55 + r * 0.35;

      if (i % 2 === 0 || r > 0.55) {
        acidMidi[i] = i % 8 === 0 ? rootMidi : r > 0.65 ? secondMidi : r > 0.35 ? fifthMidi : rootMidi;
        acidAccent[i] = i === 6 || i === 14 || r > 0.8;
        acidSlide[i] = i === 7 || i === 15;
      }
    } else if (style === 'schranz-156') {
      if (beatPos === 0 || i === 3 || i === 11 || i === 14) {
        kick[i] = beatPos === 0 ? 1.0 : 0.72;
      }
      rumblePump[i] = beatPos === 0 ? 0.15 : 0.86;
      if (beatPos === 2) openHat[i] = 0.9;
      closedHat[i] = beatPos === 0 ? 0.3 : 0.68;
      if (i === 4 || i === 12 || (i === 7 && r > 0.45)) snare[i] = 0.88;
      if (i % 3 === 1 || r > 0.6) anvil[i] = 0.65 + r * 0.32;

      if (i % 2 === 1) {
        acidMidi[i] = r > 0.5 ? secondMidi : rootMidi;
        acidAccent[i] = r > 0.6;
      }
    } else if (style === 'acid-999') {
      if (beatPos === 0) kick[i] = 1.0;
      rumblePump[i] = beatPos === 0 ? 0 : beatPos === 2 ? 0.82 : 0.52;
      if (beatPos === 2) openHat[i] = 0.82;
      if (beatPos !== 0) closedHat[i] = 0.42 + r * 0.2;
      if (i === 4 || i === 12) snare[i] = 0.68;
      if (i === 11 && r > 0.4) anvil[i] = 0.52;

      // Secuencia ácida hipnótica de 16 pasos estilo 999999999
      const acidDegrees = [rootMidi, rootMidi, octMidi, secondMidi, fifthMidi, rootMidi, octMidi, secondMidi];
      const pick = acidDegrees[(i + seed) % acidDegrees.length];
      if (r > 0.14) {
        acidMidi[i] = pick;
        acidAccent[i] = i % 4 === 2 || r > 0.72;
        acidSlide[i] = i % 4 === 1 || i % 4 === 3;
      }
    } else if (style === 'ritual-snts') {
      // Ritmo roto industrial / broken-beat estilo SNTS
      if (i === 0 || i === 3 || i === 6 || i === 8 || i === 11 || i === 14) {
        kick[i] = i === 0 || i === 8 ? 1.0 : 0.76;
      }
      rumblePump[i] = kick[i] > 0.8 ? 0 : 0.9;
      if (i === 2 || i === 10) openHat[i] = 0.78;
      if (r > 0.4) closedHat[i] = 0.4 + r * 0.3;
      if (i === 4 || i === 12) snare[i] = 0.82;
      if (i === 5 || i === 13 || r > 0.74) anvil[i] = 0.75;

      if (i % 4 === 0 || i === 7 || i === 13) {
        acidMidi[i] = r > 0.5 ? secondMidi : rootMidi - 12;
        acidAccent[i] = i === 7;
        acidSlide[i] = true;
      }
    }
  }

  return { kick, rumblePump, openHat, closedHat, snare, anvil, acidMidi, acidAccent, acidSlide };
}

/**
 * Lookahead Web Audio Scheduler (25 ms tick, 90 ms ventana futura) sin dependencias externas.
 */
export class IndustrialGrooveEngine {
  private readonly ctx: AudioContext;
  private readonly kickRumble: IndustrialKickRumbleInstrument;
  private readonly acidHoover: AcidAndHooverInstrument;
  private readonly noiseMetal: IndustrialNoiseAndMetalInstrument;

  private style: GrooveStyle = 'none';
  private bpm = 152;
  private seed = 1;
  private subFreqHz = 43.65;
  private scaleMidiPool: number[] = [41, 42, 44, 46, 48, 49, 51];
  private pattern: IndustrialPattern = generateIndustrialPattern('none', 1, [41, 42, 44, 46, 48]);

  private running = false;
  private grooveGateGain = 1;
  private ratchetIntensity = 0;
  private stepIndex = 0;
  private currentVisibleStep = -1;
  private nextNoteTime = 0;
  private kickPulse = 0;
  private eventId: number | null = null;
  private transportScheduled = false;
  private timerId: number | null = null;

  constructor(
    ctx: AudioContext,
    kickRumble: IndustrialKickRumbleInstrument,
    acidHoover: AcidAndHooverInstrument,
    noiseMetal: IndustrialNoiseAndMetalInstrument
  ) {
    this.ctx = ctx;
    this.kickRumble = kickRumble;
    this.acidHoover = acidHoover;
    this.noiseMetal = noiseMetal;
  }

  configure(params: {
    running: boolean;
    style: GrooveStyle;
    bpm: number;
    seed: number;
    subFreqHz: number;
    scaleMidiPool: number[];
    grooveGateGain: number;
  }): void {
    const needPatternRebuild =
      params.style !== this.style ||
      params.seed !== this.seed ||
      params.scaleMidiPool[0] !== this.scaleMidiPool[0] ||
      params.scaleMidiPool[1] !== this.scaleMidiPool[1];

    this.style = params.style;
    this.seed = params.seed;
    this.subFreqHz = params.subFreqHz;
    this.scaleMidiPool = params.scaleMidiPool;
    this.grooveGateGain = Math.max(0, Math.min(1, params.grooveGateGain));
    this.bpm = Math.max(120, Math.min(185, params.bpm));

    if (needPatternRebuild) {
      this.pattern = generateIndustrialPattern(this.style, this.seed, this.scaleMidiPool);
    }

    const clampedBpm = Math.max(120, Math.min(185, params.bpm));
    if (Math.abs(clampedBpm - this.bpm) > 0.25) {
      this.bpm = clampedBpm;
      Tone.getTransport().bpm.rampTo(clampedBpm, 0.05);
    }

    const shouldPlay = params.running && this.style !== 'none';
    if (shouldPlay !== this.running) {
      this.setRunning(shouldPlay);
    }
  }

  setRatchetIntensity(val01: number): void {
    this.ratchetIntensity = Math.max(0, Math.min(1, val01));
  }

  private setRunning(shouldRun: boolean): void {
    const transport = Tone.getTransport();
    if (shouldRun) {
      if (!this.transportScheduled) {
        transport.bpm.value = this.bpm;
        this.eventId = transport.scheduleRepeat((time) => this.onStep(time), '16n');
        this.transportScheduled = true;
      }
      this.running = true;
      this.stepIndex = 0;
      if (transport.state !== 'started') {
        transport.start('+0.02');
      this.currentVisibleStep = 0;
      this.nextNoteTime = this.ctx.currentTime + 0.04;
      if (this.timerId === null) {
        this.timerId = window.setInterval(this.schedulerTick, 25);
      }
      this.running = true;
    } else {
      if (transport.state === 'started') {
        transport.stop();
      }
      this.running = false;
      this.currentVisibleStep = -1;
      this.kickPulse = 0;
      if (this.timerId !== null) {
        window.clearInterval(this.timerId);
        this.timerId = null;
      }
    }
  }

  private onStep(time: number): void {
    if (!this.running || this.style === 'none' || this.grooveGateGain <= 0.04) {
  private schedulerTick = (): void => {
    if (!this.running || this.style === 'none') return;
    const lookAheadSec = 0.09;
    const stepDurSec = 60 / this.bpm / 4;

    while (this.nextNoteTime < this.ctx.currentTime + lookAheadSec) {
      this.scheduleStep(this.stepIndex, this.nextNoteTime, stepDurSec);
      this.currentVisibleStep = this.stepIndex;
      this.stepIndex = (this.stepIndex + 1) % 16;
      return;
      this.nextNoteTime += stepDurSec;
    }
  };

    const s = this.stepIndex;
  private scheduleStep(s: number, time: number, stepDurSec: number): void {
    if (this.grooveGateGain <= 0.04) return;
    const g = this.grooveGateGain;
    const p = this.pattern;

    if (p.kick[s] > 0) {
      this.kickRumble.triggerKick(this.subFreqHz, p.kick[s] * g, time, false);
      this.kickPulse = Math.max(this.kickPulse, p.kick[s]);
    }

    if (p.rumblePump[s] > 0) {
      this.kickRumble.triggerRumblePulse(this.subFreqHz, p.rumblePump[s] * g, time);
    }

    if (p.openHat[s] > 0) {
      this.noiseMetal.triggerOpenHat(p.openHat[s] * g, time);
    }

    if (p.closedHat[s] > 0) {
      this.noiseMetal.triggerClosedHat(p.closedHat[s] * g, time);
    }

    if (p.snare[s] > 0) {
      this.noiseMetal.triggerSnareClap(p.snare[s] * g, time);
    }

    if (p.anvil[s] > 0) {
      const anvilFreq = 260 + ((s * 53 + this.seed * 37) % 320);
      this.noiseMetal.triggerAnvil(p.anvil[s] * g, anvilFreq, time);
    }

    const midiNote = p.acidMidi[s];
    if (midiNote !== null) {
      const freq = Midi.midiToFreq(midiNote);
      const vel = (p.acidAccent[s] ? 0.95 : 0.65) * g;
      this.acidHoover.triggerAcidStep(freq, vel, p.acidSlide[s], time);
    }

    // Ratchet / redoble 32n cuando hay energía corporal alta o tensión
    if (this.ratchetIntensity > 0.34) {
      const stepDur = Tone.Time('16n').toSeconds();
      const subTime = time + stepDur * 0.5;
      const subTime = time + stepDurSec * 0.5;
      if (s % 2 === 1) {
        this.noiseMetal.triggerClosedHat(0.55 * this.ratchetIntensity * g, subTime);
      }
      if (this.ratchetIntensity > 0.68 && (s === 12 || s === 14 || s === 15)) {
        this.noiseMetal.triggerSnareClap(0.65 * g, subTime);
      }
    }

    this.stepIndex = (s + 1) % 16;
  }

  consumeVisualState(dtMs: number): { currentStep: number; kickPulse: number } {
    this.kickPulse = Math.max(0, this.kickPulse - dtMs * 0.0055);
    return {
      currentStep: this.running ? this.stepIndex : -1,
      currentStep: this.running ? this.currentVisibleStep : -1,
      kickPulse: this.kickPulse,
    };
  }

  dispose(): void {
    this.setRunning(false);
    if (this.eventId !== null) {
      Tone.getTransport().clear(this.eventId);
      this.eventId = null;
      this.transportScheduled = false;
    }
  }
}
