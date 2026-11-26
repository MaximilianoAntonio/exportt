import * as Tone from 'tone';
import type { AudioTargetKey } from '../../types/engine.types';
import { AmbientPadInstrument } from './instruments/AmbientPadInstrument';
import { ExpressiveLeadInstrument } from './instruments/ExpressiveLeadInstrument';
import { OrganicPercussionInstrument } from './instruments/OrganicPercussionInstrument';
import { PluckInstrument } from './instruments/PluckInstrument';
import { TextureDroneInstrument } from './instruments/TextureDroneInstrument';

export class AudioEngine {
  private initialized = false;
  private isMuted = false;
  private masterVolumeDb = -4;

  private instrumentsBus: Tone.Gain | null = null;
  private stereoDelay: Tone.PingPongDelay | null = null;
  private masterReverb: Tone.Reverb | null = null;
  private compressor: Tone.Compressor | null = null;
  private limiter: Tone.Limiter | null = null;
  private masterGain: Tone.Gain | null = null;
  private fftAnalyser: Tone.Analyser | null = null;
  private waveformAnalyser: Tone.Analyser | null = null;

  private pad: AmbientPadInstrument | null = null;
  private lead: ExpressiveLeadInstrument | null = null;
  private pluck: PluckInstrument | null = null;
  private percussion: OrganicPercussionInstrument | null = null;
  private texture: TextureDroneInstrument | null = null;

  private mediaStreamDest: MediaStreamAudioDestinationNode | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private recordingStartMs = 0;

  async unlockAndInit(): Promise<void> {
    await Tone.start();
    const rawCtx = Tone.getContext().rawContext;
    if (rawCtx.state === 'suspended') {
      await rawCtx.resume();
    }

    if (this.initialized) return;

    this.instrumentsBus = new Tone.Gain(1);
    this.stereoDelay = new Tone.PingPongDelay({
      delayTime: '8n.',
      feedback: 0.25,
      wet: 0.16,
    });
    this.masterReverb = new Tone.Reverb({
      decay: 2.8,
      wet: 0.28,
    });
    this.compressor = new Tone.Compressor({
      threshold: -18,
      ratio: 3.5,
      attack: 0.01,
      release: 0.2,
    });
    // Limiter obligatorio de seguridad auditiva a -1 dB
    this.limiter = new Tone.Limiter(-1);
    this.masterGain = new Tone.Gain(this.dbToLinear(this.masterVolumeDb));

    this.fftAnalyser = new Tone.Analyser('fft', 64);
    this.waveformAnalyser = new Tone.Analyser('waveform', 128);

    this.instrumentsBus.chain(
      this.stereoDelay,
      this.masterReverb,
      this.compressor,
      this.limiter,
      this.masterGain
    );
    this.masterGain.toDestination();
    this.masterGain.connect(this.fftAnalyser);
    this.masterGain.connect(this.waveformAnalyser);

    if ('createMediaStreamDestination' in rawCtx) {
      this.mediaStreamDest = (rawCtx as AudioContext).createMediaStreamDestination();
      Tone.connect(this.masterGain, this.mediaStreamDest);
    }

    this.pad = new AmbientPadInstrument(this.instrumentsBus);
    this.lead = new ExpressiveLeadInstrument(this.instrumentsBus);
    this.pluck = new PluckInstrument(this.instrumentsBus);
    this.percussion = new OrganicPercussionInstrument(this.instrumentsBus);
    this.texture = new TextureDroneInstrument(this.instrumentsBus);

    this.initialized = true;
  }

  private dbToLinear(db: number): number {
    if (this.isMuted || db <= -58) return 0;
    return Math.pow(10, db / 20);
  }

  setMasterVolumeDb(db: number): void {
    this.masterVolumeDb = Math.max(-60, Math.min(0, db));
    this.applyMasterGain();
  }

  setMuted(muted: boolean): void {
    this.isMuted = muted;
    this.applyMasterGain();
  }

  setBackgroundPause(paused: boolean): void {
    if (!this.masterGain) return;
    const target = paused ? 0 : this.dbToLinear(this.masterVolumeDb);
    this.masterGain.gain.rampTo(target, 0.08);
    if (paused) {
      this.releaseAllVoices();
    }
  }

  private applyMasterGain(): void {
    if (!this.masterGain) return;
    this.masterGain.gain.rampTo(this.dbToLinear(this.masterVolumeDb), 0.04);
  }

  applyContinuous(
    target: AudioTargetKey,
    value: number,
    options?: { chordNotes?: string[]; freqHz?: number }
  ): void {
    if (!this.initialized) return;

    switch (target) {
      case 'pad.gain':
        this.pad?.setGain(value);
        break;
      case 'pad.filterCutoff':
        this.pad?.setFilterCutoff(value);
        break;
      case 'pad.spread':
        this.pad?.setSpread(value);
        break;
      case 'pad.chordDegree':
        if (options?.chordNotes) {
          this.pad?.setChord(options.chordNotes);
        }
        break;
      case 'lead.pitch':
        this.lead?.setPitch(options?.freqHz ?? value);
        break;
      case 'lead.gain':
        this.lead?.setGain(value);
        break;
      case 'lead.vibrato':
        this.lead?.setVibrato(value);
        break;
      case 'lead.harmonicity':
        this.lead?.setHarmonicity(value);
        break;
      case 'texture.gain':
        this.texture?.setGain(value);
        break;
      case 'texture.centerFreq':
        this.texture?.setCenterFreq(value);
        break;
      case 'master.reverbWet':
        this.masterReverb?.wet.rampTo(Math.max(0, Math.min(0.9, value)), 0.05);
        break;
      case 'master.delayWet':
        this.stereoDelay?.wet.rampTo(Math.max(0, Math.min(0.8, value)), 0.05);
        break;
      case 'master.delayFeedback':
        this.stereoDelay?.feedback.rampTo(Math.max(0, Math.min(0.75, value)), 0.05);
        break;
      default:
        break;
    }
  }

  triggerTarget(
    target: AudioTargetKey,
    velocity01: number,
    options?: { noteName?: string; freqHz?: number }
  ): boolean {
    if (!this.initialized) return false;

    switch (target) {
      case 'pluck.noteTrigger':
      case 'pluck.arpeggio':
        return this.pluck?.triggerNote(options?.noteName ?? options?.freqHz ?? 'D4', velocity01) ?? false;
      case 'perc.kick':
        return this.percussion?.triggerKick(velocity01) ?? false;
      case 'perc.snare':
        return this.percussion?.triggerSnare(velocity01) ?? false;
      case 'perc.tomLow':
        return this.percussion?.triggerTomLow(velocity01) ?? false;
      case 'perc.tomHigh':
        return this.percussion?.triggerTomHigh(velocity01) ?? false;
      case 'perc.hihat':
        return this.percussion?.triggerHiHat(velocity01) ?? false;
      case 'perc.bell':
        return this.percussion?.triggerBell(velocity01, options?.freqHz ?? 520) ?? false;
      default:
        return false;
    }
  }

  silenceContinuousVoices(): void {
    this.pad?.setGain(0);
    this.lead?.setGain(0);
    this.texture?.setGain(0);
  }

  releaseAllVoices(): void {
    this.pad?.releaseAll();
    this.lead?.releaseAll();
    this.pluck?.releaseAll();
    this.texture?.releaseAll();
  }

  getFftData(): Float32Array {
    if (!this.fftAnalyser) return new Float32Array(0);
    const val = this.fftAnalyser.getValue();
    return val instanceof Float32Array ? val : val[0] ?? new Float32Array(0);
  }

  getWaveformData(): Float32Array {
    if (!this.waveformAnalyser) return new Float32Array(0);
    const val = this.waveformAnalyser.getValue();
    return val instanceof Float32Array ? val : val[0] ?? new Float32Array(0);
  }

  startRecording(): boolean {
    if (!this.mediaStreamDest || typeof MediaRecorder === 'undefined') return false;
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') return false;

    this.recordedChunks = [];
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm';

    this.mediaRecorder = new MediaRecorder(this.mediaStreamDest.stream, { mimeType });
    this.mediaRecorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) this.recordedChunks.push(ev.data);
    };
    this.mediaRecorder.start(250);
    this.recordingStartMs = performance.now();
    return true;
  }

  async stopRecording(): Promise<string | null> {
    const recorder = this.mediaRecorder;
    if (!recorder || recorder.state === 'inactive') return null;

    return new Promise((resolve) => {
      recorder.onstop = () => {
        const blob = new Blob(this.recordedChunks, { type: recorder.mimeType || 'audio/webm' });
        const url = URL.createObjectURL(blob);
        this.recordedChunks = [];
        this.mediaRecorder = null;
        resolve(url);
      };
      recorder.stop();
    });
  }

  getRecordingElapsedSeconds(): number {
    if (!this.mediaRecorder || this.mediaRecorder.state !== 'recording') return 0;
    return (performance.now() - this.recordingStartMs) / 1000;
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  dispose(): void {
    this.releaseAllVoices();
    this.pad?.dispose();
    this.lead?.dispose();
    this.pluck?.dispose();
    this.percussion?.dispose();
    this.texture?.dispose();
    this.instrumentsBus?.dispose();
    this.stereoDelay?.dispose();
    this.masterReverb?.dispose();
    this.compressor?.dispose();
    this.limiter?.dispose();
    this.masterGain?.dispose();
    this.fftAnalyser?.dispose();
    this.waveformAnalyser?.dispose();
    this.initialized = false;
  }
}
