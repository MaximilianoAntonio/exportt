import { Note, Scale } from 'tonal';

export interface QuantizedNote {
  note: string;
  freq: number;
  midi: number;
}

export const AVAILABLE_ROOTS = [
  'C',
  'C#',
  'D',
  'Eb',
  'E',
  'F',
  'F#',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
] as const;

export const AVAILABLE_SCALES = [
  { id: 'phrygian', label: 'Frigia (Oscura)' },
  { id: 'locrian', label: 'Locria (Industrial)' },
  { id: 'harmonic minor', label: 'Menor Armónica' },
  { id: 'minor pentatonic', label: 'Pentatónica Menor' },
  { id: 'major pentatonic', label: 'Pentatónica Mayor' },
  { id: 'dorian', label: 'Dórica' },
  { id: 'lydian', label: 'Lidia' },
  { id: 'hirajoshi', label: 'Hirajoshi' },
  { id: 'minor', label: 'Menor Natural' },
  { id: 'major', label: 'Mayor' },
] as const;

export class ScaleQuantizer {
  private root = 'D';
  private scaleName = 'dorian';
  private notePool: QuantizedNote[] = [];

  constructor(root = 'D', scaleName = 'dorian') {
    this.setScale(root, scaleName);
  }

  setScale(root: string, scaleName: string): void {
    this.root = root;
    this.scaleName = scaleName;
    this.rebuildPool();
  }

  getScaleInfo(): { root: string; scaleName: string } {
    return { root: this.root, scaleName: this.scaleName };
  }

  getRootSubFrequency(octave = 1): number {
    const freq = Note.freq(`${this.root}${octave}`) ?? 43.65;
    return Math.max(34, Math.min(65, freq));
  }

  getScaleMidiPool(minOctave = 2, maxOctave = 4): number[] {
    const minMidi = (minOctave + 1) * 12;
    const maxMidi = (maxOctave + 1) * 12 + 11;
    return this.notePool
      .filter((n) => n.midi >= minMidi && n.midi <= maxMidi)
      .map((n) => n.midi);
  }

  private rebuildPool(): void {
    const scaleData = Scale.get(`${this.root} ${this.scaleName}`);
    const pitchClasses = scaleData.notes.length > 0 ? scaleData.notes : ['C', 'D', 'E', 'G', 'A'];
    const pool: QuantizedNote[] = [];

    for (let octave = 2; octave <= 6; octave++) {
      for (const pc of pitchClasses) {
        const noteName = `${pc}${octave}`;
        const midi = Note.midi(noteName);
        const freq = Note.freq(noteName);
        if (midi !== null && freq !== null) {
          pool.push({ note: noteName, freq, midi });
        }
      }
    }

    pool.sort((a, b) => a.midi - b.midi);
    this.notePool = pool;
  }

  quantizeNormalized(value01: number, minOctave = 3, maxOctave = 5): QuantizedNote {
    const clamped = Math.max(0, Math.min(1, value01));
    const minMidi = (minOctave + 1) * 12;
    const maxMidi = (maxOctave + 1) * 12 + 11;
    const filtered = this.notePool.filter((n) => n.midi >= minMidi && n.midi <= maxMidi);
    const source = filtered.length > 0 ? filtered : this.notePool;

    if (source.length === 0) {
      return { note: 'A4', freq: 440, midi: 69 };
    }

    const index = Math.min(source.length - 1, Math.floor(clamped * source.length));
    return source[index];
  }

  getChordNotes(degree01: number, octave = 3, numVoices = 3): QuantizedNote[] {
    const minMidi = (octave + 1) * 12;
    const maxMidi = (octave + 2) * 12 + 11;
    const basePool = this.notePool.filter((n) => n.midi >= minMidi && n.midi <= maxMidi);
    const source = basePool.length >= numVoices ? basePool : this.notePool;
    if (source.length === 0) {
      return [{ note: 'D3', freq: 146.83, midi: 50 }];
    }

    const startIdx = Math.min(source.length - 1, Math.floor(Math.max(0, Math.min(1, degree01)) * source.length));
    const notes: QuantizedNote[] = [];
    for (let i = 0; i < numVoices; i++) {
      const idx = Math.min(this.notePool.length - 1, this.notePool.indexOf(source[startIdx]) + i * 2);
      if (idx >= 0) {
        notes.push(this.notePool[idx]);
      }
    }
    return notes;
  }
}
