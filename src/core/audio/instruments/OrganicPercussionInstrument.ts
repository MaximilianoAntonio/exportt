import * as Tone from 'tone';

export class OrganicPercussionInstrument {
  readonly output: Tone.Gain;
  private readonly kick: Tone.MembraneSynth;
  private readonly tomLow: Tone.MembraneSynth;
  private readonly tomHigh: Tone.MembraneSynth;
  private readonly snare: Tone.NoiseSynth;
  private readonly hihat: Tone.NoiseSynth;
  private readonly hihatFilter: Tone.Filter;
  private readonly bell: Tone.MetalSynth;

  private lastHits: Record<string, number> = {};

  constructor(destination: Tone.InputNode) {
    this.output = new Tone.Gain(0.9);
    this.output.connect(destination);

    this.kick = new Tone.MembraneSynth({
      pitchDecay: 0.05,
      octaves: 6,
      envelope: { attack: 0.002, decay: 0.35, sustain: 0.01, release: 0.3 },
    });
    this.kick.volume.value = -4;
    this.kick.connect(this.output);

    this.tomLow = new Tone.MembraneSynth({
      pitchDecay: 0.03,
      octaves: 3,
      envelope: { attack: 0.003, decay: 0.25, sustain: 0.01, release: 0.25 },
    });
    this.tomLow.volume.value = -7;
    this.tomLow.connect(this.output);

    this.tomHigh = new Tone.MembraneSynth({
      pitchDecay: 0.025,
      octaves: 2.5,
      envelope: { attack: 0.003, decay: 0.2, sustain: 0.01, release: 0.2 },
    });
    this.tomHigh.volume.value = -7;
    this.tomHigh.connect(this.output);

    this.snare = new Tone.NoiseSynth({
      noise: { type: 'pink' },
      envelope: { attack: 0.002, decay: 0.16, sustain: 0 },
    });
    this.snare.volume.value = -9;
    this.snare.connect(this.output);

    this.hihatFilter = new Tone.Filter({ type: 'highpass', frequency: 6500 });
    this.hihat = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.001, decay: 0.06, sustain: 0 },
    });
    this.hihat.volume.value = -13;
    this.hihat.chain(this.hihatFilter, this.output);

    this.bell = new Tone.MetalSynth({
      harmonicity: 5.1,
      modulationIndex: 28,
      resonance: 3400,
      octaves: 1.4,
      envelope: { attack: 0.002, decay: 0.85, release: 0.3 },
    });
    this.bell.volume.value = -14;
    this.bell.connect(this.output);
  }

  private allow(key: string, minMs = 75): boolean {
    const now = performance.now();
    if (now - (this.lastHits[key] ?? -Infinity) < minMs) return false;
    this.lastHits[key] = now;
    return true;
  }

  triggerKick(vel01: number): boolean {
    if (!this.allow('kick', 90)) return false;
    this.kick.triggerAttackRelease('C1', '8n', Tone.now(), Math.max(0.25, Math.min(1, vel01)));
    return true;
  }

  triggerSnare(vel01: number): boolean {
    if (!this.allow('snare', 80)) return false;
    this.snare.triggerAttackRelease('16n', Tone.now(), Math.max(0.2, Math.min(1, vel01)));
    return true;
  }

  triggerTomLow(vel01: number): boolean {
    if (!this.allow('tomLow', 80)) return false;
    this.tomLow.triggerAttackRelease('G2', '8n', Tone.now(), Math.max(0.25, Math.min(1, vel01)));
    return true;
  }

  triggerTomHigh(vel01: number): boolean {
    if (!this.allow('tomHigh', 80)) return false;
    this.tomHigh.triggerAttackRelease('D3', '8n', Tone.now(), Math.max(0.25, Math.min(1, vel01)));
    return true;
  }

  triggerHiHat(vel01: number): boolean {
    if (!this.allow('hihat', 65)) return false;
    this.hihat.triggerAttackRelease('32n', Tone.now(), Math.max(0.15, Math.min(0.9, vel01)));
    return true;
  }

  triggerBell(vel01: number, freqHz = 520): boolean {
    if (!this.allow('bell', 95)) return false;
    this.bell.frequency.setValueAtTime(Math.max(180, Math.min(1600, freqHz)), Tone.now());
    this.bell.triggerAttackRelease('8n', Tone.now(), Math.max(0.2, Math.min(0.95, vel01)));
    return true;
  }

  dispose(): void {
    this.kick.dispose();
    this.tomLow.dispose();
    this.tomHigh.dispose();
    this.snare.dispose();
    this.hihat.dispose();
    this.hihatFilter.dispose();
    this.bell.dispose();
    this.output.dispose();
  }
}
