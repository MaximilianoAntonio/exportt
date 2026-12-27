import { useAppStore } from '../store/useAppStore';
import type {
  BodyMetricsSnapshot,
  InputSourceMode,
  MotionGridSnapshot,
  VisionFrameResult,
  VisionMode,
} from '../types/engine.types';
import { AudioEngine } from './audio/AudioEngine';
import { MidiEngine } from './audio/MidiEngine';
import { BodyMetricsProcessor } from './kinematics/BodyMetrics';
import { GestureDetector } from './kinematics/GestureDetector';
import { MappingEngine, type MappingFrameSummary } from './mapping/MappingEngine';
import { getPresetById } from './mapping/presets';
import { ScaleQuantizer } from './mapping/ScaleQuantizer';
import { MotionGrid } from './vision/MotionGrid';
import { SimulatedBodySource } from './vision/SimulatedBodySource';
import { VisionEngine } from './vision/VisionEngine';
import { CanvasRenderer } from './visuals/CanvasRenderer';

const EMPTY_ANALYSER = new Float32Array(0);

/**
 * Orquestador imperativo a 60 FPS fuera del ciclo de render de React.
 * Sincroniza Visión -> Cinemática -> Mapeo -> Audio/MIDI/Groove -> Canvas
 * y publica un resumen de telemetría a ~15 FPS para el HUD.
 * Optimizado para cero stalls GPU->CPU, diffing estricto de parámetros y cero GC por cuadro.
 */
export class CoreEngine {
  readonly vision = new VisionEngine();
  readonly motionGrid = new MotionGrid();
  readonly simulator = new SimulatedBodySource();
  readonly metricsProcessor = new BodyMetricsProcessor();
  readonly gestureDetector = new GestureDetector();
  readonly quantizer = new ScaleQuantizer('F', 'phrygian');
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
  private lastAnalyserSampleMs = 0;
  private lastInferenceMs = 0;
  private calibrationHoldMs = 0;

  private lastCameraFrame: VisionFrameResult | null = null;
  private lastMetrics: BodyMetricsSnapshot | null = null;
  private lastMotion: MotionGridSnapshot | null = null;
  private lastMotionVideoTime = -1;
  private lastMotionVideoWallMs = 0;
  private lastMappingSummary: MappingFrameSummary = {
    isStillSilent: false,
    activeNoteLabel: '—',
    lastTriggerLabel: '—',
    triggeredTargets: [],
  };

  private lastFftData: Float32Array = EMPTY_ANALYSER;
  private lastWaveData: Float32Array = EMPTY_ANALYSER;

  private tensionActive = false;
  private lastActivePresetId = '';
  private lastRootNote = '';
  private lastScaleName = '';
  private lastMasterVolumeDb = Number.NaN;
  private lastIsMuted: boolean | null = null;
  private lastBrutalityDrive = Number.NaN;
  private lastMidiEnabled: boolean | null = null;
  private lastMidiOutputId: string | null | undefined = undefined;
  private lastMidiChannel = -1;
  private lastGrooveConfigKey = '';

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

  preloadVision(): void {
    const mode = useAppStore.getState().visionMode;
    void this.vision.initLandmarker(mode).catch(() => {});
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
        this.lastCameraFrame = null;
        this.lastMotionVideoTime = -1;
        void this.vision.initLandmarker(store.visionMode).catch((err) => {
          const msg =
            err instanceof Error ? err.message : 'No se pudo cargar el modelo de visión.';
          useAppStore.getState().setEngineStatus('error', msg);
        });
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
      this.lastCameraFrame = null;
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
    this.audio.setBrutalityDrive(state.brutalityDrive);

    if (state.masterVolumeDb !== this.lastMasterVolumeDb) {
      this.lastMasterVolumeDb = state.masterVolumeDb;
      this.audio.setMasterVolumeDb(state.masterVolumeDb);
    }
    if (state.isMuted !== this.lastIsMuted) {
      this.lastIsMuted = state.isMuted;
      this.audio.setMuted(state.isMuted);
    }
    if (state.brutalityDrive !== this.lastBrutalityDrive) {
      this.lastBrutalityDrive = state.brutalityDrive;
      this.audio.setBrutalityDrive(state.brutalityDrive);
    }

    if (state.activePresetId !== this.lastActivePresetId) {
      this.lastActivePresetId = state.activePresetId;
      const preset = getPresetById(state.activePresetId);
      this.mapping.setStillnessConfig(preset.stillnessThreshold, preset.stillnessHoldMs);
      this.mapping.reset();
      this.audio.releaseAllVoices();
      this.tensionActive = false;
      this.audio.applyContinuous('master.highpassCutoff', 20);
    }

    if (state.rootNote !== this.lastRootNote || state.scaleName !== this.lastScaleName) {
      this.lastRootNote = state.rootNote;
      this.lastScaleName = state.scaleName;
      this.quantizer.setScale(state.rootNote, state.scaleName);
    }

    this.midi.setEnabled(state.midiEnabled);
    this.midi.setOutputById(state.selectedMidiOutputId);
    this.midi.setChannel(state.midiChannel);
    if (state.midiEnabled !== this.lastMidiEnabled) {
      this.lastMidiEnabled = state.midiEnabled;
      this.midi.setEnabled(state.midiEnabled);
    }
    if (state.selectedMidiOutputId !== this.lastMidiOutputId) {
      this.lastMidiOutputId = state.selectedMidiOutputId;
      this.midi.setOutputById(state.selectedMidiOutputId);
    }
    if (state.midiChannel !== this.lastMidiChannel) {
      this.lastMidiChannel = state.midiChannel;
      this.midi.setChannel(state.midiChannel);
    }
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
    const preset = getPresetById(state.activePresetId);

    let hasNewSample = false;
    let activeFrame: VisionFrameResult;
    let motion: MotionGridSnapshot;

    if (state.inputSourceMode === 'camera' && this.videoEl) {
      const detected = this.vision.detect(this.videoEl, nowMs);
      if (detected.result) {
        this.lastCameraFrame = detected.result;
        hasNewSample = true;
        if (detected.inferenceMs > 0) {
          this.lastInferenceMs = detected.inferenceMs;
        }
      }

      if (this.videoEl.readyState >= 2 && this.videoEl.currentTime !== this.lastMotionVideoTime) {
        this.lastMotionVideoTime = this.videoEl.currentTime;
        this.lastMotion = this.motionGrid.updateFromVideo(this.videoEl);
        if (!this.lastCameraFrame) {
          hasNewSample = true;
      const hasPoseLandmarks = (this.lastCameraFrame?.poseLandmarks.length ?? 0) > 0;
      const needsPixelGrid = !hasPoseLandmarks || preset.id === 'granular-chamber';

      if (needsPixelGrid) {
        const minInterval = hasPoseLandmarks ? 85 : 120;
        if (
          this.videoEl.readyState >= 2 &&
          this.videoEl.currentTime !== this.lastMotionVideoTime &&
          nowMs - this.lastMotionVideoWallMs >= minInterval
        ) {
          this.lastMotionVideoTime = this.videoEl.currentTime;
          this.lastMotionVideoWallMs = nowMs;
          this.lastMotion = this.motionGrid.updateFromVideo(this.videoEl);
          if (!hasPoseLandmarks) hasNewSample = true;
        }
      } else if (hasNewSample && this.lastCameraFrame) {
        // Derivar MotionGrid desde el esqueleto sin provocar GPU->CPU readback de getImageData
        this.lastMotion = this.motionGrid.updateFromPose(
          this.lastCameraFrame.poseLandmarks,
          this.lastMetrics?.kineticEnergy ?? 0
        );
      }

      activeFrame = this.lastCameraFrame ?? {
        timestamp: nowMs,
        poseLandmarks: [],
        worldLandmarks: [],
        leftHandLandmarks: [],
        rightHandLandmarks: [],
        faceLandmarks: [],
      };
      motion =
        this.lastMotion ??
        this.motionGrid.updateFromPose(activeFrame.poseLandmarks, 0);
    } else {
      activeFrame = this.simulator.generateFrame(nowMs);
      this.lastInferenceMs = 0.4;
      hasNewSample = true;
      motion = this.motionGrid.updateFromPose(
        activeFrame.poseLandmarks,
        this.lastMetrics?.kineticEnergy ?? 0
      );
    }

    if (hasNewSample || !this.lastMetrics) {
      this.lastMetrics = this.metricsProcessor.process(activeFrame, state.sensitivity);
      const gestures = this.gestureDetector.detect(this.lastMetrics, nowMs);
      this.lastMappingSummary = this.mapping.processFrame(
        state.routes,
        this.lastMetrics,
        motion,
        gestures,
        this.audio,
        this.midi,
        nowMs
      );
      for (const cue of this.lastMappingSummary.triggeredTargets) {
        const isIndustrial = cue.target.startsWith('industrial.');
        this.renderer.addCue(cue.x, cue.y, cue.label, isIndustrial ? '#ef4444' : '#f59e0b');
      }
    }

    const metrics = this.lastMetrics;
    const mappingSummary = this.lastMappingSummary;

    // Sincronizar secuenciador Hard Techno de 16 pasos
    // Sincronizar secuenciador Hard Techno solo cuando cambia algún parámetro
    const grooveStyle = preset.grooveStyle ?? 'none';
    const subFreqHz = this.quantizer.getRootSubFrequency(1);
    const grooveGateGain = state.grooveLatch
      ? 1
      : Math.max(0, Math.min(1, Math.max(metrics.kineticEnergy, motion.globalMotion) * 2.5));
    const grooveRunning = state.sequencerRunning && preset.category === 'industrial';
    const grooveKey = `${grooveRunning}|${grooveStyle}|${state.bpm}|${state.patternSeed}|${state.rootNote}|${state.scaleName}|${grooveGateGain.toFixed(2)}`;

    this.audio.configureGroove({
      running: state.sequencerRunning && preset.category === 'industrial',
      style: grooveStyle,
      bpm: state.bpm,
      seed: state.patternSeed,
      subFreqHz,
      scaleMidiPool: this.quantizer.getScaleMidiPool(2, 4),
      grooveGateGain,
    });
    if (grooveKey !== this.lastGrooveConfigKey) {
      this.lastGrooveConfigKey = grooveKey;
      this.audio.configureGroove({
        running: grooveRunning,
        style: grooveStyle,
        bpm: state.bpm,
        seed: state.patternSeed,
        subFreqHz,
        scaleMidiPool: this.quantizer.getScaleMidiPool(2, 4),
        grooveGateGain,
      });
    }

    // Macro Corporal de Tensión / Drop (Brazos en alto -> Highpass Sweep + Riser; bajar brazos -> SLAM DROP)
    if (preset.category === 'industrial' && state.sequencerRunning) {
    // Macro Corporal de Tensión / Drop
    if (grooveRunning) {
      const handsUp = metrics.hasPose && metrics.handsHeight > 0.78 && metrics.wingspan > 0.42;
      if (handsUp) {
        this.tensionActive = true;
        this.audio.applyContinuous('master.highpassCutoff', 410);
        this.audio.applyContinuous('industrial.screechGain', 0.56);
        this.audio.applyContinuous('industrial.ratchetFill', 0.88);
      } else if (this.tensionActive) {
        this.tensionActive = false;
        this.audio.applyContinuous('master.highpassCutoff', 20);
        this.audio.applyContinuous('industrial.ratchetFill', 0.1);
        this.audio.triggerTarget('industrial.kickPunch', 1.0);
        this.audio.triggerTarget('industrial.raveStab', 0.96, { freqHz: subFreqHz * 2.5 });
        this.renderer.addCue(0.5, 0.5, 'DROP', '#ef4444');
      } else {
        this.audio.applyContinuous('master.highpassCutoff', 20);
      }
    } else if (this.tensionActive) {
      this.tensionActive = false;
      this.audio.applyContinuous('master.highpassCutoff', 20);
    }

    const grooveVis = this.audio.consumeGrooveVisualState(dtMs);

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

    const needsAnalyser =
      state.visualMode === 'industrial-strobe' ||
      state.visualMode === 'rokeby-void' ||
      state.visualMode === 'performance';
    if (needsAnalyser) {
      if (nowMs - this.lastAnalyserSampleMs >= 32) {
        this.lastAnalyserSampleMs = nowMs;
        this.lastFftData = this.audio.getFftData();
        this.lastWaveData = this.audio.getWaveformData();
      }
    } else {
      this.lastFftData = EMPTY_ANALYSER;
      this.lastWaveData = EMPTY_ANALYSER;
    }

    this.renderer.render({
      mode: state.visualMode,
      video: this.videoEl,
      useCameraVideo: state.inputSourceMode === 'camera',
      poseLandmarks: activeFrame.poseLandmarks,
      leftHandLandmarks: activeFrame.leftHandLandmarks,
      rightHandLandmarks: activeFrame.rightHandLandmarks,
      metrics,
      motion,
      fftData: this.audio.getFftData(),
      waveformData: this.audio.getWaveformData(),
      fftData: this.lastFftData,
      waveformData: this.lastWaveData,
      kickPulse: grooveVis.kickPulse,
      tensionActive: this.tensionActive,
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
        visionReady: state.inputSourceMode === 'simulation' || this.vision.isReady(),
        currentStep: grooveVis.currentStep,
        kickPulse: grooveVis.kickPulse,
        tensionActive: this.tensionActive,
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
