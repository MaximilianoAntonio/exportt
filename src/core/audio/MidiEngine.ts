import { WebMidi, type Output } from 'webmidi';
import type { MidiOutputDeviceInfo } from '../../types/engine.types';

export class MidiEngine {
  private enabled = false;
  private initialized = false;
  private selectedOutput: Output | null = null;
  private channel = 1;
  private lastCCSentMs: Record<number, number> = {};
  private lastCCValue: Record<number, number> = {};

  async init(): Promise<MidiOutputDeviceInfo[]> {
    if (this.initialized) {
      return this.getOutputs();
    }
    try {
      await WebMidi.enable();
      this.initialized = true;
      const outputs = this.getOutputs();
      if (outputs.length > 0 && !this.selectedOutput) {
        this.selectedOutput = WebMidi.getOutputById(outputs[0].id) ?? null;
      }
      return outputs;
    } catch {
      return [];
    }
  }

  getOutputs(): MidiOutputDeviceInfo[] {
    if (!this.initialized) return [];
    return WebMidi.outputs.map((out) => ({
      id: out.id,
      name: out.name || out.id,
    }));
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  setOutputById(id: string | null): void {
    if (!this.initialized || !id) {
      this.selectedOutput = null;
      return;
    }
    this.selectedOutput = WebMidi.getOutputById(id) ?? null;
  }

  setChannel(ch: number): void {
    this.channel = Math.max(1, Math.min(16, Math.round(ch)));
  }

  sendNote(midiNote: number, velocity01: number, durationMs = 220): void {
    if (!this.enabled || !this.selectedOutput) return;
    const clampedNote = Math.max(24, Math.min(108, Math.round(midiNote)));
    const vel = Math.max(0.05, Math.min(1, velocity01));
    try {
      this.selectedOutput.channels[this.channel]?.playNote(clampedNote, {
        duration: durationMs,
        attack: vel,
      });
    } catch {
      // Ignorar puerto MIDI desconectado
    }
  }

  sendCC(cc: number, value01: number): void {
    if (!this.enabled || !this.selectedOutput) return;
    const now = performance.now();
    if (now - (this.lastCCSentMs[cc] ?? -Infinity) < 28) return;

    const val7 = Math.max(0, Math.min(127, Math.round(value01 * 127)));
    if (this.lastCCValue[cc] === val7) return;

    this.lastCCSentMs[cc] = now;
    this.lastCCValue[cc] = val7;

    try {
      this.selectedOutput.channels[this.channel]?.sendControlChange(cc, val7);
    } catch {
      // Ignorar puerto MIDI desconectado
    }
  }
}
