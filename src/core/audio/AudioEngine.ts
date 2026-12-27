import * as Tone from 'tone';
import type { AudioTargetKey, GrooveStyle } from '../../types/engine.types';
import {
  createDarkWarehouseImpulse,
  createSafetyLimiterCurve,
  createWaveShaperCurve,
} from './dsp/proceduralBuffers';
import { IndustrialGrooveEngine } from './IndustrialGrooveEngine';
import { AmbientPadInstrument } from './instruments/AmbientPadInstrument';
import { ExpressiveLeadInstrument } from './instruments/ExpressiveLeadInstrument';
import { AcidAndHooverInstrument } from './instruments/industrial/AcidAndHooverInstrument';
import { IndustrialKickRumbleInstrument } from './instruments/industrial/IndustrialKickRumbleInstrument';
import { IndustrialNoiseAndMetalInstrument } from './instruments/industrial/IndustrialNoiseAndMetalInstrument';
import { OrganicPercussionInstrument } from './instruments/OrganicPercussionInstrument';
import { PluckInstrument } from './instruments/PluckInstrument';
import { TextureDroneInstrument } from './instruments/TextureDroneInstrument';

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | void> {
  return Promise.race([
    promise,
    new Promise<void>((resolve) => {
      setTimeout(resolve, ms);
    }),
  ]);
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private initialized = false;
  private isMuted = false;
  private masterVolumeDb = -4;
  private subFreqHz = 43.65;
  private brutalityDrive = 0.72;

  private instrumentsBus: Tone.Gain | null = null;
  private djHighpass: Tone.Filter | null = null;
  private masterDistortion: Tone.Distortion | null = null;
  private stereoDelay: Tone.PingPongDelay | null = null;
  private masterReverb: Tone.Freeverb | null = null;
  private compressor: Tone.Compressor | null = null;
  private limiter: Tone.Limiter | null = null;
  private masterGain: Tone.Gain | null = null;
  private fftAnalyser: Tone.Analyser | null = null;
  private waveformAnalyser: Tone.Analyser | null = null;
  private instrumentsBus: GainNode | null = null;
  private djHighpass: BiquadFilterNode | null = null;
  private masterPreDrive: GainNode | null = null;
  private masterShaper: WaveShaperNode | null = null;

  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private delayWet: GainNode | null = null;

  private convolverNode: ConvolverNode | null = null;
  private reverbWet: GainNode | null = null;

  private compressor: DynamicsCompressorNode | null = null;
  private safetyLimiter: WaveShaperNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;

  // Buffers pre-alojados (cero asignaciones GC en el loop de 60 FPS)
  private readonly fftBuffer = new Float32Array(64);
  private readonly waveBuffer = new Float32Array(128);
  private readonly lastValues = new Map<string, number>();

  private pad: AmbientPadInstrument | null = null;
  private lead: ExpressiveLeadInstrument | null = null;
  private pluck: PluckInstrument | null = null;
  private percussion: OrganicPercussionInstrument | null = null;
  private texture: TextureDroneInstrument | null = null;

  private industrialKickRumble: IndustrialKickRumbleInstrument | null = null;
  private acidHoover: AcidAndHooverInstrument | null = null;
  private industrialNoiseMetal: IndustrialNoiseAndMetalInstrument | null = null;
  private groove: IndustrialGrooveEngine | null = null;

  private mediaStreamDest: MediaStreamAudioDestinationNode | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private recordingStartMs = 0;

  async unlockAndInit(): Promise<void> {
    await withTimeout(Tone.start(), 1500);
    const rawCtx = Tone.getContext().rawContext;
    if (rawCtx.state === 'suspended') {
      await withTimeout(rawCtx.resume(), 1500);
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
    }
    if (this.ctx.state === 'suspended') {
      await withTimeout(this.ctx.resume(), 1500);
    }

    if (this.initialized) return;
    const ctx = this.ctx;

    this.instrumentsBus = new Tone.Gain(1);
    this.djHighpass = new Tone.Filter({
      type: 'highpass',
      frequency: 20,
      rolloff: -24,
      Q: 1.5,
    });
    this.masterDistortion = new Tone.Distortion({
      distortion: 0.3,
      wet: 0.18,
      oversample: '2x',
    });
    this.stereoDelay = new Tone.PingPongDelay({
      delayTime: '8n.',
      feedback: 0.25,
      wet: 0.14,
    });
    this.masterReverb = new Tone.Freeverb({
      roomSize: 0.78,
      dampening: 3000,
      wet: 0.24,
    });
    this.compressor = new Tone.Compressor({
      threshold: -16,
      ratio: 4.0,
      attack: 0.008,
      release: 0.16,
    });
    // Limiter obligatorio de seguridad auditiva a -1 dB
    this.limiter = new Tone.Limiter(-1);
    this.masterGain = new Tone.Gain(this.dbToLinear(this.masterVolumeDb));
    this.instrumentsBus = ctx.createGain();
    this.instrumentsBus.gain.value = 1;

    this.fftAnalyser = new Tone.Analyser('fft', 64);
    this.waveformAnalyser = new Tone.Analyser('waveform', 128);
    this.djHighpass = ctx.createBiquadFilter();
    this.djHighpass.type = 'highpass';
    this.djHighpass.frequency.value = 20;
    this.djHighpass.Q.value = 1.4;

    this.instrumentsBus.chain(
      this.djHighpass,
      this.masterDistortion,
      this.stereoDelay,
      this.masterReverb,
      this.compressor,
      this.limiter,
      this.masterGain
    );
    this.masterGain.toDestination();
    this.masterGain.connect(this.fftAnalyser);
    this.masterGain.connect(this.waveformAnalyser);
    this.masterPreDrive = ctx.createGain();
    this.masterPreDrive.gain.value = 1.15;
    this.masterShaper = ctx.createWaveShaper();
    this.masterShaper.curve = createWaveShaperCurve(0.45, 'tanh');
    this.masterShaper.oversample = 'none';

    if ('createMediaStreamDestination' in rawCtx) {
      this.mediaStreamDest = (rawCtx as AudioContext).createMediaStreamDestination();
      Tone.connect(this.masterGain, this.mediaStreamDest);
    // Bus FX en paralelo (Delay estéreo + Convolver oscuro nativo C++)
    this.delayNode = ctx.createDelay(1.0);
    this.delayNode.delayTime.value = 0.28;
    this.delayFeedback = ctx.createGain();
    this.delayFeedback.gain.value = 0.25;
    this.delayWet = ctx.createGain();
    this.delayWet.gain.value = 0.14;
    this.delayNode.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    this.delayNode.connect(this.delayWet);

    this.convolverNode = ctx.createConvolver();
    this.convolverNode.buffer = createDarkWarehouseImpulse(ctx, 0.72);
    this.reverbWet = ctx.createGain();
    this.reverbWet.gain.value = 0.22;
    this.convolverNode.connect(this.reverbWet);

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -16;
    this.compressor.knee.value = 8;
    this.compressor.ratio.value = 4;
    this.compressor.attack.value = 0.006;
    this.compressor.release.value = 0.16;

    // Limitador de seguridad auditiva a -1 dBFS (0.891)
    this.safetyLimiter = ctx.createWaveShaper();
    this.safetyLimiter.curve = createSafetyLimiterCurve(0.891);
    this.safetyLimiter.oversample = 'none';

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.dbToLinear(this.masterVolumeDb);

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 128;
    this.analyser.smoothingTimeConstant = 0.75;

    // Ruteo maestro
    this.instrumentsBus.connect(this.djHighpass);
    this.djHighpass.connect(this.masterPreDrive);
    this.masterPreDrive.connect(this.masterShaper);

    // Dry + Sends -> Compressor -> Safety Limiter -> Master Gain -> Destination
    this.masterShaper.connect(this.compressor);
    this.masterShaper.connect(this.delayNode);
    this.delayWet.connect(this.compressor);
    this.masterShaper.connect(this.convolverNode);
    this.reverbWet.connect(this.compressor);

    this.compressor.connect(this.safetyLimiter);
    this.safetyLimiter.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);
    this.masterGain.connect(this.analyser);

    if ('createMediaStreamDestination' in ctx) {
      this.mediaStreamDest = ctx.createMediaStreamDestination();
      this.masterGain.connect(this.mediaStreamDest);
    }

    this.pad = new AmbientPadInstrument(this.instrumentsBus);
    this.lead = new ExpressiveLeadInstrument(this.instrumentsBus);
    this.pluck = new PluckInstrument(this.instrumentsBus);
    this.percussion = new OrganicPercussionInstrument(this.instrumentsBus);
    this.texture = new TextureDroneInstrument(this.instrumentsBus);
    this.pad = new AmbientPadInstrument(ctx, this.instrumentsBus);
    this.lead = new ExpressiveLeadInstrument(ctx, this.instrumentsBus);
    this.pluck = new PluckInstrument(ctx, this.instrumentsBus);
    this.percussion = new OrganicPercussionInstrument(ctx, this.instrumentsBus);
    this.texture = new TextureDroneInstrument(ctx, this.instrumentsBus);

    this.industrialKickRumble = new IndustrialKickRumbleInstrument(this.instrumentsBus);
    this.acidHoover = new AcidAndHooverInstrument(this.instrumentsBus);
    this.industrialNoiseMetal = new IndustrialNoiseAndMetalInstrument(this.instrumentsBus);
    this.industrialKickRumble = new IndustrialKickRumbleInstrument(ctx, this.instrumentsBus);
    this.acidHoover = new AcidAndHooverInstrument(ctx, this.instrumentsBus);
    this.industrialNoiseMetal = new IndustrialNoiseAndMetalInstrument(ctx, this.instrumentsBus);
    this.groove = new IndustrialGrooveEngine(
      ctx,
      this.industrialKickRumble,
      this.acidHoover,
      this.industrialNoiseMetal
    );

    this.setBrutalityDrive(this.brutalityDrive);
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

  setSubFreqHz(hz: number): void {
    this.subFreqHz = Math.max(34, Math.min(65, hz));
  }

  setBrutalityDrive(drive01: number): void {
    const d = Math.max(0, Math.min(1, drive01));
    this.brutalityDrive = d;
    if (!this.initialized) return;
    if (!this.initialized || !this.ctx) return;
    this.industrialKickRumble?.setDrive(d);
    this.acidHoover?.setDrive(d);
    this.industrialNoiseMetal?.setDrive(d);
    if (this.masterDistortion) {
      this.masterDistortion.distortion = 0.12 + d * 0.45;
      this.masterDistortion.wet.rampTo(d * 0.34, 0.05);
    }
    this.masterPreDrive?.gain.setTargetAtTime(0.9 + d * 0.85, this.ctx.currentTime, 0.03);
  }

  configureGroove(params: {
    running: boolean;
    style: GrooveStyle;
    bpm: number;
    seed: number;
    subFreqHz: number;
    scaleMidiPool: number[];
    grooveGateGain: number;
  }): void {
    this.subFreqHz = params.subFreqHz;
    this.groove?.configure(params);
  }

  consumeGrooveVisualState(dtMs: number): { currentStep: number; kickPulse: number } {
    return this.groove?.consumeVisualState(dtMs) ?? { currentStep: -1, kickPulse: 0 };
  }

  setBackgroundPause(paused: boolean): void {
    if (!this.masterGain) return;
    if (!this.masterGain || !this.ctx) return;
    const target = paused ? 0 : this.dbToLinear(this.masterVolumeDb);
    this.masterGain.gain.rampTo(target, 0.08);
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
    if (paused) {
      this.releaseAllVoices();
    }
  }

  private applyMasterGain(): void {
    if (!this.masterGain) return;
    this.masterGain.gain.rampTo(this.dbToLinear(this.masterVolumeDb), 0.04);
    if (!this.masterGain || !this.ctx) return;
    this.masterGain.gain.setTargetAtTime(
      this.dbToLinear(this.masterVolumeDb),
      this.ctx.currentTime,
      0.025
    );
  }

  private changed(key: string, value: number, epsilon: number): boolean {
    const prev = this.lastValues.get(key);
    if (prev !== undefined && Math.abs(value - prev) < epsilon) {
      return false;
    }
    this.lastValues.set(key, value);
    return true;
  }

  applyContinuous(
    target: AudioTargetKey,
    value: number,
    options?: { chordNotes?: string[]; freqHz?: number }
  ): void {
    if (!this.initialized) return;
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;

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
      case 'industrial.rumbleAmount':
        this.industrialKickRumble?.setRumbleAmount(value);
        break;
      case 'industrial.rumbleCutoff':
        this.industrialKickRumble?.setRumbleCutoff(value);
        break;
      case 'industrial.drive':
        this.setBrutalityDrive(Math.max(this.brutalityDrive * 0.4, value));
        if (this.changed(target, value, 0.015)) {
          this.setBrutalityDrive(Math.max(this.brutalityDrive * 0.4, value));
        }
        break;
      case 'industrial.acidCutoff':
        this.acidHoover?.setAcidCutoff(value);
        if (this.changed(target, value, 12)) {
          this.acidHoover?.setAcidCutoff(value);
        }
        break;
      case 'industrial.acidResonance':
        this.acidHoover?.setAcidResonance(value);
        break;
      case 'industrial.acidDecay':
        this.acidHoover?.setAcidDecay(value);
        break;
      case 'industrial.screechGain':
        this.industrialNoiseMetal?.setScreechGain(value);
        break;
      case 'industrial.screechFreq':
        this.industrialNoiseMetal?.setScreechFreq(value);
        break;
      case 'industrial.ratchetFill':
        this.groove?.setRatchetIntensity(value);
        if (this.changed(target, value, 0.02)) {
          this.groove?.setRatchetIntensity(value);
        }
        break;
      case 'master.highpassCutoff':
        this.djHighpass?.frequency.rampTo(Math.max(20, Math.min(2400, value)), 0.04);
        if (this.changed(target, value, 4)) {
          this.djHighpass?.frequency.setTargetAtTime(
            Math.max(20, Math.min(2400, value)),
            now,
            0.03
          );
        }
        break;
      case 'master.reverbWet':
        this.masterReverb?.wet.rampTo(Math.max(0, Math.min(0.9, value)), 0.05);
        if (this.changed(target, value, 0.01)) {
          this.reverbWet?.gain.setTargetAtTime(Math.max(0, Math.min(0.85, value)), now, 0.035);
        }
        break;
      case 'master.delayWet':
        this.stereoDelay?.wet.rampTo(Math.max(0, Math.min(0.8, value)), 0.05);
        if (this.changed(target, value, 0.01)) {
          this.delayWet?.gain.setTargetAtTime(Math.max(0, Math.min(0.75, value)), now, 0.035);
        }
        break;
      case 'master.delayFeedback':
        this.stereoDelay?.feedback.rampTo(Math.max(0, Math.min(0.75, value)), 0.05);
        if (this.changed(target, value, 0.01)) {
          this.delayFeedback?.gain.setTargetAtTime(
            Math.max(0, Math.min(0.7, value)),
            now,
            0.035
          );
        }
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
        return (
          this.pluck?.triggerNote(options?.noteName ?? options?.freqHz ?? 'D4', velocity01) ?? false
        );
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
      case 'industrial.kickPunch':
        return this.industrialKickRumble?.triggerKick(this.subFreqHz, velocity01, undefined, true) ?? false;
        return (
          this.industrialKickRumble?.triggerKick(this.subFreqHz, velocity01, undefined, true) ??
          false
        );
      case 'industrial.anvilTrigger':
        return this.industrialNoiseMetal?.triggerAnvil(velocity01, options?.freqHz ?? 360) ?? false;
      case 'industrial.raveStab':
        return this.acidHoover?.triggerRaveStab(options?.freqHz ?? 140, velocity01) ?? false;
      case 'industrial.snareClap':
        return this.industrialNoiseMetal?.triggerSnareClap(velocity01) ?? false;
      default:
        return false;
    }
  }

  silenceContinuousVoices(): void {
    this.pad?.setGain(0);
    this.lead?.setGain(0);
    this.texture?.setGain(0);
    this.industrialNoiseMetal?.silenceContinuous();
  }

  releaseAllVoices(): void {
    this.pad?.releaseAll();
    this.lead?.releaseAll();
    this.pluck?.releaseAll();
    this.texture?.releaseAll();
    this.acidHoover?.releaseAll();
    this.industrialNoiseMetal?.silenceContinuous();
  }

  getFftData(): Float32Array {
    if (!this.fftAnalyser) return new Float32Array(0);
    const val = this.fftAnalyser.getValue();
    return val instanceof Float32Array ? val : val[0] ?? new Float32Array(0);
    if (!this.analyser) return this.fftBuffer;
    this.analyser.getFloatFrequencyData(this.fftBuffer);
    return this.fftBuffer;
  }

  getWaveformData(): Float32Array {
    if (!this.waveformAnalyser) return new Float32Array(0);
    const val = this.waveformAnalyser.getValue();
    return val instanceof Float32Array ? val : val[0] ?? new Float32Array(0);
    if (!this.analyser) return this.waveBuffer;
    this.analyser.getFloatTimeDomainData(this.waveBuffer);
    return this.waveBuffer;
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
    this.groove?.dispose();
    this.releaseAllVoices();
    this.pad?.dispose();
    this.lead?.dispose();
    this.pluck?.dispose();
    this.percussion?.dispose();
    this.texture?.dispose();
    this.industrialKickRumble?.dispose();
    this.acidHoover?.dispose();
    this.industrialNoiseMetal?.dispose();
    this.instrumentsBus?.dispose();
    this.djHighpass?.dispose();
    this.masterDistortion?.dispose();
    this.stereoDelay?.dispose();
    this.masterReverb?.dispose();
    this.compressor?.dispose();
    this.limiter?.dispose();
    this.masterGain?.dispose();
    this.fftAnalyser?.dispose();
    this.waveformAnalyser?.dispose();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.initialized = false;
  }
}
