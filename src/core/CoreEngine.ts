import { useAppStore } from '../store/useAppStore';
import type { InputSourceMode, VisionFrameResult, VisionMode } from '../types/engine.types';
import { AudioEngine } from './audio/AudioEngine';
import { MidiEngine } from './audio/MidiEngine';
import { BodyMetricsProcessor } from './kinematics/BodyMetrics';
import { GestureDetector } from './kinematics/GestureDetector';
import { MappingEngine } from './mapping/MappingEngine';
import { getPresetById } from './mapping/presets';
import { ScaleQuantizer } from './mapping/ScaleQuantizer';
import { MotionGrid } from './vision/MotionGrid';
import { SimulatedBodySource } from './vision/SimulatedBodySource';
import { VisionEngine } from './vision/VisionEngine';
import { CanvasRenderer } from './visuals/CanvasRenderer';

/**
 * Orquestador imperativo a 60 FPS fuera del ciclo de render de React.
 * Sincroniza Visión -> Cinemática -> Mapeo -> Audio/MIDI -> Canvas
 * y publica un resumen de telemetría a ~15 FPS para el HUD.
 */
export class CoreEngine {
  readonly vision = new VisionEngine();
  readonly motionGrid = new MotionGrid();
  readonly simulator = new SimulatedBodySource();
  readonly metricsProcessor = new BodyMetricsProcessor();
  readonly gestureDetector = new GestureDetector();
  readonly quantizer = new ScaleQuantizer('D', 'dorian');
  readonly audio = new AudioEngine();
  readonly midi = new MidiEngine();
  readonly mapping = new MappingEngine(this.quantizer);
  readonly renderer = new CanvasRenderer();

  private videoEl: HTMLVideoElement | null = null;
  private rafId: number | null = null;
  private running = false;
  private pausedByVisibility = false;

  private lastFrameMs = 0;
  private fpsSamples: number[] = [];
  private lastTelemetryEmitMs = 0;
  private lastInferenceMs = 0;
  private calibrationHoldMs = 0;

  private lastActivePresetId = '';
  private lastRootNote = '';
  private lastScaleName = '';

  constructor() {
    this.vision.setOnCameraDisconnect((reason) => {
      useAppStore.getState().setEngineStatus('error', reason);
      this.audio.releaseAllVoices();
    });

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  private handleVisibilityChange = (): void => {
    if (!this.running) return;
    const hidden = document.hidden;
    this.pausedByVisibility = hidden;
    this.audio.setBackgroundPause(hidden);
  };

  attachStage(video: HTMLVideoElement, canvas: HTMLCanvasElement): void {
    this.videoEl = video;
    this.renderer.attach(canvas);
  }

  async startExperience(sourceMode: InputSourceMode, withCalibration = true): Promise<void> {
    const store = useAppStore.getState();
    store.setEngineStatus('starting', null);
    store.setInputSourceMode(sourceMode);

    try {
      await this.audio.unlockAndInit();
      this.syncConfigFromStore();

      if (sourceMode === 'camera') {
        if (!this.videoEl) {
          throw new Error('No se encontró el elemento de video del escenario.');
        }
        await this.vision.startCamera(this.videoEl);
        await this.vision.initLandmarker(store.visionMode);
      } else {
        this.vision.stopCamera();
      }

      this.calibrationHoldMs = 0;
      store.setCalibrating(withCalibration && sourceMode === 'camera');
      store.setEngineStatus('running', null);
      this.startLoop();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo iniciar la cámara o el motor de audio.';
      store.setEngineStatus('error', msg);
    }
  }

  async switchInputSource(sourceMode: InputSourceMode): Promise<void> {
    const store = useAppStore.getState();
    store.setInputSourceMode(sourceMode);
    if (sourceMode === 'simulation') {
      this.vision.stopCamera();
      store.setCalibrating(false);
      store.setEngineStatus('running', null);
      if (!this.running) this.startLoop();
      return;
    }

    await this.startExperience('camera', true);
  }

  async switchVisionMode(mode: VisionMode): Promise<void> {
    const store = useAppStore.getState();
    store.setVisionMode(mode);
    if (store.inputSourceMode === 'camera' && store.engineStatus === 'running') {
      try {
        await this.vision.initLandmarker(mode);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error cambiando modelo de visión.';
        store.setEngineStatus('error', msg);
      }
    }
  }

  async enableMidi(enabled: boolean): Promise<void> {
    const store = useAppStore.getState();
    if (enabled) {
      const outputs = await this.midi.init();
      store.setMidiOutputs(outputs);
      const selected = store.selectedMidiOutputId ?? outputs[0]?.id ?? null;
      store.setSelectedMidiOutputId(selected);
      this.midi.setOutputById(selected);
    }
    this.midi.setEnabled(enabled);
    store.setMidiEnabled(enabled);
  }

  async toggleRecording(): Promise<void> {
    const store = useAppStore.getState();
    if (!store.isRecording) {
      const started = this.audio.startRecording();
      if (started) {
        store.setRecordingState(true, 0, store.lastRecordingUrl);
      }
      return;
    }

    const url = await this.audio.stopRecording();
    if (store.lastRecordingUrl) {
      URL.revokeObjectURL(store.lastRecordingUrl);
    }
    store.setRecordingState(false, 0, url);
  }

  private syncConfigFromStore(): void {
    const state = useAppStore.getState();
    this.audio.setMasterVolumeDb(state.masterVolumeDb);
    this.audio.setMuted(state.isMuted);

    if (state.activePresetId !== this.lastActivePresetId) {
      this.lastActivePresetId = state.activePresetId;
      const preset = getPresetById(state.activePresetId);
      this.mapping.setStillnessConfig(preset.stillnessThreshold, preset.stillnessHoldMs);
      this.mapping.reset();
      this.audio.releaseAllVoices();
    }

    if (state.rootNote !== this.lastRootNote || state.scaleName !== this.lastScaleName) {
      this.lastRootNote = state.rootNote;
      this.lastScaleName = state.scaleName;
      this.quantizer.setScale(state.rootNote, state.scaleName);
    }

    this.midi.setEnabled(state.midiEnabled);
    this.midi.setOutputById(state.selectedMidiOutputId);
    this.midi.setChannel(state.midiChannel);
  }

  private startLoop(): void {
    if (this.running) return;
    this.running = true;
    this.lastFrameMs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private loop = (nowMs: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.loop);

    if (this.pausedByVisibility) return;

    const dtMs = Math.max(1, nowMs - this.lastFrameMs);
    this.lastFrameMs = nowMs;

    this.fpsSamples.push(1000 / dtMs);
    if (this.fpsSamples.length > 24) this.fpsSamples.shift();

    this.syncConfigFromStore();
    const state = useAppStore.getState();

    let frame: VisionFrameResult | null = null;
    if (state.inputSourceMode === 'camera' && this.videoEl) {
      const detected = this.vision.detect(this.videoEl, nowMs);
      frame = detected.result;
      if (detected.inferenceMs > 0) {
        this.lastInferenceMs = detected.inferenceMs;
      }
    } else if (state.inputSourceMode === 'simulation') {
      frame = this.simulator.generateFrame(nowMs);
      this.lastInferenceMs = 0.4;
    }

    // Procesar cinemática solo cuando hay frame nuevo o usar último estado suavizado
    const effectiveFrame: VisionFrameResult = frame ?? {
      timestamp: nowMs,
      poseLandmarks: [],
      worldLandmarks: [],
      leftHandLandmarks: [],
      rightHandLandmarks: [],
      faceLandmarks: [],
    };

    const metrics = this.metricsProcessor.process(effectiveFrame, state.sensitivity);
    const motion =
      state.inputSourceMode === 'camera' && this.videoEl
        ? this.motionGrid.updateFromVideo(this.videoEl)
        : this.motionGrid.updateFromPose(effectiveFrame.poseLandmarks, metrics.kineticEnergy);

    const gestures = this.gestureDetector.detect(metrics, nowMs);
    const mappingSummary = this.mapping.processFrame(
      state.routes,
      metrics,
      motion,
      gestures,
      this.audio,
      this.midi,
      nowMs
    );

    for (const cue of mappingSummary.triggeredTargets) {
      this.renderer.addCue(cue.x, cue.y, cue.label);
    }

    // Calibración guiada
    let calibrationValid = false;
    if (state.isCalibrating) {
      const cl = metrics.calibrationChecklist;
      calibrationValid = cl.head && cl.hands && cl.hips && cl.optimalDistance;
      if (calibrationValid) {
        this.calibrationHoldMs += dtMs;
        if (this.calibrationHoldMs >= 2200) {
          state.setCalibrating(false);
        }
      } else {
        this.calibrationHoldMs = Math.max(0, this.calibrationHoldMs - dtMs * 0.5);
      }
    }

    this.renderer.render({
      mode: state.visualMode,
      video: this.videoEl,
      useCameraVideo: state.inputSourceMode === 'camera',
      poseLandmarks: effectiveFrame.poseLandmarks,
      leftHandLandmarks: effectiveFrame.leftHandLandmarks,
      rightHandLandmarks: effectiveFrame.rightHandLandmarks,
      metrics,
      motion,
      fftData: this.audio.getFftData(),
      waveformData: this.audio.getWaveformData(),
    });

    // Publicar telemetría resumida a <= 15 FPS
    if ((state.uiVisible || state.isCalibrating) && nowMs - this.lastTelemetryEmitMs >= 68) {
      this.lastTelemetryEmitMs = nowMs;
      const avgFps =
        this.fpsSamples.reduce((acc, v) => acc + v, 0) / Math.max(1, this.fpsSamples.length);

      if (state.isRecording) {
        state.setRecordingState(true, this.audio.getRecordingElapsedSeconds(), state.lastRecordingUrl);
      }

      state.setTelemetry({
        fps: Math.round(avgFps),
        inferenceMs: Math.round(this.lastInferenceMs * 10) / 10,
        delegate: state.inputSourceMode === 'camera' ? this.vision.getDelegate() : 'CPU',
        kineticEnergy: metrics.kineticEnergy,
        leftWristSpeed: metrics.joints.leftWrist.speed,
        rightWristSpeed: metrics.joints.rightWrist.speed,
        wingspan: metrics.wingspan,
        motionGlobal: motion.globalMotion,
        isStillSilent: mappingSummary.isStillSilent,
        activeNoteLabel: mappingSummary.activeNoteLabel,
        lastTriggerLabel: mappingSummary.lastTriggerLabel,
        calibrationValid,
        calibrationProgress: Math.min(100, Math.round((this.calibrationHoldMs / 2200) * 100)),
        calibrationChecklist: metrics.calibrationChecklist,
      });
    }
  };

  dispose(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    this.vision.dispose();
    this.audio.dispose();
    this.renderer.dispose();
  }
}

export const coreEngine = new CoreEngine();
