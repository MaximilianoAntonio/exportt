import {
  Activity,
  Camera,
  Cpu,
  Download,
  Eye,
  EyeOff,
  Flame,
  Gauge,
  Pause,
  Play,
  Radio,
  Shuffle,
  SlidersHorizontal,
  Square,
  Target,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useId } from 'react';
import { memo, useId } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { coreEngine } from '../core/CoreEngine';
import { getPresetsByCategory } from '../core/mapping/presets';
import { AVAILABLE_ROOTS, AVAILABLE_SCALES } from '../core/mapping/ScaleQuantizer';
import { useAppStore } from '../store/useAppStore';
import type { VisualMode } from '../types/engine.types';

const VISUAL_MODES: { id: VisualMode; label: string }[] = [
  { id: 'industrial-strobe', label: 'Búnker' },
  { id: 'analytic', label: 'Espejo' },
  { id: 'rokeby-void', label: 'Vacío Rokeby' },
  { id: 'spatial-zones', label: 'Zonas' },
  { id: 'performance', label: 'Performance' },
];

const TopTelemetryStatus = memo(function TopTelemetryStatus({
  isCameraMode,
  isIndustrial,
}: {
  isCameraMode: boolean;
  isIndustrial: boolean;
}) {
  const telemetry = useAppStore((s) => s.telemetry);

  return (
    <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-zinc-950/85 px-3 py-2 text-xs backdrop-blur-md">
      <span className="font-semibold tracking-tight text-zinc-100">exportt</span>
      <span className="text-zinc-600" aria-hidden="true">
        |
      </span>
      <span className="tabular-nums text-emerald-400">
        {isCameraMode && !telemetry.visionReady
          ? `${telemetry.fps} FPS · Cargando IA…`
          : `${telemetry.fps} FPS · ${telemetry.inferenceMs} ms (${telemetry.delegate})`}
      </span>
      <span className="text-zinc-600" aria-hidden="true">
        |
      </span>
      <span className="tabular-nums text-zinc-300">
        Nota: <strong className="text-amber-400">{telemetry.activeNoteLabel}</strong>
      </span>
      {telemetry.tensionActive && (
        <span className="rounded-md border border-amber-500/50 bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-semibold text-amber-200">
          TENSIÓN · DROP LISTO
        </span>
      )}
      {telemetry.isStillSilent && !isIndustrial && (
        <span className="rounded-md border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[11px] text-zinc-400">
          Quietud · Silencio
        </span>
      )}
    </div>
  );
});

const RecordActionGroup = memo(function RecordActionGroup() {
  const { isRecording, recordingSeconds, lastRecordingUrl } = useAppStore(
    useShallow((s) => ({
      isRecording: s.isRecording,
      recordingSeconds: s.recordingSeconds,
      lastRecordingUrl: s.lastRecordingUrl,
    }))
  );

  return (
    <>
      <button
        type="button"
        onClick={() => void coreEngine.toggleRecording()}
        aria-pressed={isRecording}
        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium tabular-nums focus-visible:ring-2 focus-visible:ring-amber-400 ${
          isRecording ? 'bg-rose-500/25 text-rose-200' : 'text-zinc-200 hover:bg-white/10'
        }`}
      >
        {isRecording ? (
          <>
            <Square className="h-3.5 w-3.5 fill-rose-400 text-rose-400" aria-hidden="true" />
            <span>Detener ({recordingSeconds.toFixed(0)}s)</span>
          </>
        ) : (
          <>
            <Radio className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
            <span>Grabar (R)</span>
          </>
        )}
      </button>

      {lastRecordingUrl && !isRecording && (
        <a
          href={lastRecordingUrl}
          download={`exportt-${Date.now()}.webm`}
          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25 focus-visible:ring-2 focus-visible:ring-amber-400"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Descargar</span>
        </a>
      )}
    </>
  );
});

const SequencerStepLeds = memo(function SequencerStepLeds() {
  const currentStep = useAppStore((s) => s.telemetry.currentStep);
  return (
    <div className="hidden items-center gap-1 sm:flex" aria-label="Secuenciador de 16 pasos">
      {Array.from({ length: 16 }, (_, step) => {
        const active = currentStep === step;
        const isDownbeat = step % 4 === 0;
        return (
          <span
            key={step}
            className={`h-2.5 w-2 rounded-xs ${
              active
                ? isDownbeat
                  ? 'bg-rose-400'
                  : 'bg-amber-400'
                : isDownbeat
                  ? 'bg-zinc-600'
                  : 'bg-zinc-800'
            }`}
          />
        );
      })}
    </div>
  );
});

const DebugKinematicsPanel = memo(function DebugKinematicsPanel() {
  const telemetry = useAppStore((s) => s.telemetry);
  return (
    <aside
      aria-label="Telemetría cinemática en tiempo real"
      className="fixed top-20 left-4 z-20 w-64 rounded-xl border border-white/10 bg-zinc-950/88 p-3.5 text-xs backdrop-blur-md"
    >
      <div className="mb-2.5 flex items-center justify-between text-zinc-300">
        <span className="flex items-center gap-1.5 font-semibold">
          <Activity className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
          Cinemática 1€
        </span>
        <span className="tabular-nums text-[11px] text-zinc-400">
          Trigger: {telemetry.lastTriggerLabel}
        </span>
      </div>
      <div className="space-y-2">
        <MeterBar label="Energía Global" value={telemetry.kineticEnergy} color="bg-amber-400" />
        <MeterBar label="Vel. Mano Izq" value={telemetry.leftWristSpeed} color="bg-sky-400" />
        <MeterBar label="Vel. Mano Der" value={telemetry.rightWristSpeed} color="bg-amber-500" />
        <MeterBar label="Apertura (Wingspan)" value={telemetry.wingspan} color="bg-emerald-400" />
        <MeterBar label="MotionGrid (Píxeles)" value={telemetry.motionGlobal} color="bg-violet-400" />
      </div>
    </aside>
  );
});

export function ControlDock() {
  const rootId = useId();
  const scaleId = useId();
  const sensId = useId();
  const volId = useId();
  const bpmId = useId();
  const driveId = useId();
  const midiToggleId = useId();
  const midiOutId = useId();

  const state = useAppStore();
  // Suscripción selectiva sin telemetry ni recordingSeconds -> cero re-renders a 15 FPS
  const state = useAppStore(
    useShallow((s) => ({
      engineStatus: s.engineStatus,
      uiVisible: s.uiVisible,
      inputSourceMode: s.inputSourceMode,
      visionMode: s.visionMode,
      visualMode: s.visualMode,
      activeCategory: s.activeCategory,
      activePresetId: s.activePresetId,
      rootNote: s.rootNote,
      scaleName: s.scaleName,
      sequencerRunning: s.sequencerRunning,
      bpm: s.bpm,
      brutalityDrive: s.brutalityDrive,
      grooveLatch: s.grooveLatch,
      sensitivity: s.sensitivity,
      masterVolumeDb: s.masterVolumeDb,
      isMuted: s.isMuted,
      showDebugHud: s.showDebugHud,
      midiEnabled: s.midiEnabled,
      midiOutputs: s.midiOutputs,
      selectedMidiOutputId: s.selectedMidiOutputId,
      enabledRouteCount: s.routes.filter((r) => r.enabled).length,
      setUiVisible: s.setUiVisible,
      setCalibrating: s.setCalibrating,
      toggleDebugHud: s.toggleDebugHud,
      toggleMuted: s.toggleMuted,
      setActiveCategory: s.setActiveCategory,
      setVisualMode: s.setVisualMode,
      selectPreset: s.selectPreset,
      toggleSequencerRunning: s.toggleSequencerRunning,
      setBpm: s.setBpm,
      setBrutalityDrive: s.setBrutalityDrive,
      mutatePattern: s.mutatePattern,
      toggleGrooveLatch: s.toggleGrooveLatch,
      setScale: s.setScale,
      setSensitivity: s.setSensitivity,
      setMasterVolumeDb: s.setMasterVolumeDb,
      setSelectedMidiOutputId: s.setSelectedMidiOutputId,
      setMappingEditorOpen: s.setMappingEditorOpen,
    }))
  );

  if (state.engineStatus !== 'running') return null;

  if (!state.uiVisible) {
    return (
      <button
        type="button"
        onClick={() => state.setUiVisible(true)}
        aria-label="Mostrar controles (Tecla H)"
        className="fixed top-4 right-4 z-30 inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/15 bg-zinc-950/75 px-3 py-1.5 text-xs font-medium text-zinc-200 backdrop-blur-md hover:bg-zinc-900 focus-visible:ring-2 focus-visible:ring-amber-400"
      >
        <Eye className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
        Mostrar UI (H)
      </button>
    );
  }

  const { telemetry } = state;
  const visiblePresets = getPresetsByCategory(state.activeCategory);
  const isIndustrial = state.activeCategory === 'industrial';

  return (
    <>
      {/* Barra superior de telemetría y acciones rápidas */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex flex-wrap items-center justify-between gap-2 p-3 sm:p-4">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-zinc-950/85 px-3 py-2 text-xs backdrop-blur-md">
          <span className="font-semibold tracking-tight text-zinc-100">exportt</span>
          <span className="text-zinc-600" aria-hidden="true">
            |
          </span>
          <span className="tabular-nums text-emerald-400">
            {state.inputSourceMode === 'camera' && !telemetry.visionReady
              ? `${telemetry.fps} FPS · Cargando IA…`
              : `${telemetry.fps} FPS · ${telemetry.inferenceMs} ms (${telemetry.delegate})`}
          </span>
          <span className="text-zinc-600" aria-hidden="true">
            |
          </span>
          <span className="tabular-nums text-zinc-300">
            Nota: <strong className="text-amber-400">{telemetry.activeNoteLabel}</strong>
          </span>
          {telemetry.tensionActive && (
            <span className="rounded-md border border-amber-500/50 bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-semibold text-amber-200">
              TENSIÓN · DROP LISTO
            </span>
          )}
          {telemetry.isStillSilent && !isIndustrial && (
            <span className="rounded-md border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[11px] text-zinc-400">
              Quietud · Silencio
            </span>
          )}
        </div>
        <TopTelemetryStatus
          isCameraMode={state.inputSourceMode === 'camera'}
          isIndustrial={isIndustrial}
        />

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-zinc-950/85 p-1.5 backdrop-blur-md">
          <button
            type="button"
            onClick={() =>
              void coreEngine.switchInputSource(
                state.inputSourceMode === 'camera' ? 'simulation' : 'camera'
              )
            }
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-amber-400"
            title="Alternar entre Webcam y Simulador"
          >
            {state.inputSourceMode === 'camera' ? (
              <>
                <Camera className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <span>Cámara</span>
              </>
            ) : (
              <>
                <Cpu className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                <span>Simulador</span>
              </>
            )}
          </button>

          {state.inputSourceMode === 'camera' && (
            <button
              type="button"
              onClick={() => state.setCalibrating(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <Target className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
              <span>Calibrar</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => state.toggleDebugHud()}
            aria-pressed={state.showDebugHud}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium focus-visible:ring-2 focus-visible:ring-amber-400 ${
              state.showDebugHud
                ? 'bg-amber-500/20 text-amber-300'
                : 'text-zinc-300 hover:bg-white/10'
            }`}
          >
            <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
            <span>HUD (D)</span>
          </button>

          <button
            type="button"
            onClick={() => void coreEngine.toggleRecording()}
            aria-pressed={state.isRecording}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium tabular-nums focus-visible:ring-2 focus-visible:ring-amber-400 ${
              state.isRecording
                ? 'bg-rose-500/25 text-rose-200'
                : 'text-zinc-200 hover:bg-white/10'
            }`}
          >
            {state.isRecording ? (
              <>
                <Square className="h-3.5 w-3.5 fill-rose-400 text-rose-400" aria-hidden="true" />
                <span>Detener ({state.recordingSeconds.toFixed(0)}s)</span>
              </>
            ) : (
              <>
                <Radio className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
                <span>Grabar (R)</span>
              </>
            )}
          </button>
          <RecordActionGroup />

          {state.lastRecordingUrl && !state.isRecording && (
            <a
              href={state.lastRecordingUrl}
              download={`exportt-${Date.now()}.webm`}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25 focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Descargar</span>
            </a>
          )}

          <button
            type="button"
            onClick={() => state.toggleMuted()}
            aria-label={state.isMuted ? 'Reactivar audio (Espacio)' : 'Silenciar audio (Espacio)'}
            aria-pressed={state.isMuted}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium focus-visible:ring-2 focus-visible:ring-amber-400 ${
              state.isMuted ? 'bg-rose-500/25 text-rose-200' : 'text-zinc-200 hover:bg-white/10'
            }`}
          >
            {state.isMuted ? (
              <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            )}
            <span>{state.isMuted ? 'Mute' : 'Audio'}</span>
          </button>

          <button
            type="button"
            onClick={() => state.setUiVisible(false)}
            aria-label="Ocultar interfaz (Tecla H)"
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-zinc-400 hover:bg-white/10 hover:text-zinc-100 focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* HUD opcional de depuración cinemática */}
      {state.showDebugHud && (
        <aside
          aria-label="Telemetría cinemática en tiempo real"
          className="fixed top-20 left-4 z-20 w-64 rounded-xl border border-white/10 bg-zinc-950/88 p-3.5 text-xs backdrop-blur-md"
        >
          <div className="mb-2.5 flex items-center justify-between text-zinc-300">
            <span className="flex items-center gap-1.5 font-semibold">
              <Activity className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              Cinemática 1€
            </span>
            <span className="tabular-nums text-[11px] text-zinc-400">
              Trigger: {telemetry.lastTriggerLabel}
            </span>
          </div>
          <div className="space-y-2">
            <MeterBar label="Energía Global" value={telemetry.kineticEnergy} color="bg-amber-400" />
            <MeterBar label="Vel. Mano Izq" value={telemetry.leftWristSpeed} color="bg-sky-400" />
            <MeterBar label="Vel. Mano Der" value={telemetry.rightWristSpeed} color="bg-amber-500" />
            <MeterBar label="Apertura (Wingspan)" value={telemetry.wingspan} color="bg-emerald-400" />
            <MeterBar label="MotionGrid (Píxeles)" value={telemetry.motionGlobal} color="bg-violet-400" />
          </div>
        </aside>
      )}
      {state.showDebugHud && <DebugKinematicsPanel />}

      {/* Dock inferior de Presets, Secuenciador Techno, Escalas, Visión, MIDI y Editor */}
      <nav
        aria-label="Panel de control del sintetizador corporal"
        className="fixed inset-x-0 bottom-0 z-20 p-3 sm:p-4"
      >
        <div className="mx-auto flex max-w-6xl flex-col gap-2.5 rounded-2xl border border-white/10 bg-zinc-950/92 p-3.5 shadow-2xl backdrop-blur-md">
          {/* Fila 0: Banco (Hard Industrial vs VNS) + Modos Visuales */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl border border-white/10 bg-zinc-900 p-0.5" role="group" aria-label="Banco de sonidos">
            <div
              className="inline-flex rounded-xl border border-white/10 bg-zinc-900 p-0.5"
              role="group"
              aria-label="Banco de sonidos"
            >
              <button
                type="button"
                onClick={() => state.setActiveCategory('industrial')}
                aria-pressed={isIndustrial}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  isIndustrial
                    ? 'bg-rose-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-100'
                  isIndustrial ? 'bg-rose-600 text-white' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                Industrial Hard Techno
              </button>
              <button
                type="button"
                onClick={() => state.setActiveCategory('vns')}
                aria-pressed={!isIndustrial}
                className={`cursor-pointer rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  !isIndustrial
                    ? 'bg-amber-500 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-100'
                  !isIndustrial ? 'bg-amber-500 text-zinc-950' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                VNS Experimental
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Modos visuales">
              {VISUAL_MODES.map((vm) => {
                const active = state.visualMode === vm.id;
                return (
                  <button
                    key={vm.id}
                    type="button"
                    onClick={() => state.setVisualMode(vm.id)}
                    aria-pressed={active}
                    className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-amber-400 ${
                      active
                        ? 'bg-zinc-100 text-zinc-950'
                        : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    {vm.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Fila 1: 4 Presets del banco activo */}
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4" role="group" aria-label="Presets musicales">
          <div
            className="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
            role="group"
            aria-label="Presets musicales"
          >
            {visiblePresets.map((preset, idx) => {
              const active = state.activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => state.selectPreset(preset.id)}
                  aria-pressed={active}
                  className={`cursor-pointer rounded-xl border px-3 py-1.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    active
                      ? isIndustrial
                        ? 'border-rose-500/70 bg-rose-500/15 text-rose-100'
                        : 'border-amber-500/60 bg-amber-500/15 text-amber-100'
                      : 'border-white/10 bg-zinc-900/70 text-zinc-300 hover:bg-zinc-800'
                  }`}
                >
                  <div className="truncate text-xs font-semibold">
                    {idx + 1}. {preset.name}
                  </div>
                  <div className="truncate text-[11px] text-zinc-400">{preset.subtitle}</div>
                </button>
              );
            })}
          </div>

          {/* Fila 1B: Secuenciador Techno de 16 pasos + Brutalidad */}
          {isIndustrial && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/20 bg-zinc-900/65 px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => state.toggleSequencerRunning()}
                  aria-pressed={state.sequencerRunning}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    state.sequencerRunning
                      ? 'bg-rose-600 text-white hover:bg-rose-500'
                      : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                  }`}
                >
                  {state.sequencerRunning ? (
                    <>
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Beat ON (B)</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Beat OFF (B)</span>
                    </>
                  )}
                </button>

                {/* Tira LED de 16 pasos */}
                <div className="hidden items-center gap-1 sm:flex" aria-label="Secuenciador de 16 pasos">
                  {Array.from({ length: 16 }, (_, step) => {
                    const active = telemetry.currentStep === step;
                    const isDownbeat = step % 4 === 0;
                    return (
                      <span
                        key={step}
                        className={`h-2.5 w-2 rounded-xs ${
                          active
                            ? isDownbeat
                              ? 'bg-rose-400'
                              : 'bg-amber-400'
                            : isDownbeat
                              ? 'bg-zinc-600'
                              : 'bg-zinc-800'
                        }`}
                      />
                    );
                  })}
                </div>
                <SequencerStepLeds />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <label htmlFor={bpmId} className="text-zinc-400">
                    BPM
                  </label>
                  <input
                    id={bpmId}
                    type="range"
                    min={125}
                    max={175}
                    step={1}
                    value={state.bpm}
                    onChange={(e) => state.setBpm(parseFloat(e.target.value))}
                    className="w-20 cursor-pointer"
                  />
                  <span className="w-8 tabular-nums font-semibold text-rose-300">{state.bpm}</span>
                </div>

                <div className="flex items-center gap-2">
                  <label htmlFor={driveId} className="text-zinc-400">
                    Brutalidad
                  </label>
                  <input
                    id={driveId}
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={state.brutalityDrive}
                    onChange={(e) => state.setBrutalityDrive(parseFloat(e.target.value))}
                    className="w-20 cursor-pointer"
                  />
                  <span className="w-9 tabular-nums text-amber-300">
                    {Math.round(state.brutalityDrive * 100)}%
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => state.mutatePattern()}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-zinc-950 px-2.5 py-1 text-zinc-200 hover:bg-zinc-800 focus-visible:ring-2 focus-visible:ring-amber-400"
                >
                  <Shuffle className="h-3 w-3 text-amber-400" aria-hidden="true" />
                  <span>Mutar Riff (M)</span>
                </button>

                <button
                  type="button"
                  onClick={() => state.toggleGrooveLatch()}
                  aria-pressed={state.grooveLatch}
                  className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                    state.grooveLatch
                      ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                      : 'border-white/10 bg-zinc-950 text-zinc-400'
                  }`}
                  title="Si está activo, el bombo continúa mientras esculpes con las manos; si se apaga, la quietud frena el beat"
                >
                  {state.grooveLatch ? 'Groove Fijo' : 'Groove por Movimiento'}
                </button>
              </div>
            </div>
          )}

          {/* Fila 2: Escala, Sensibilidad, Volumen, Pose/Holistic, MIDI y Editor */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-2 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5">
                <label htmlFor={rootId} className="text-zinc-400">
                  Raíz
                </label>
                <select
                  id={rootId}
                  value={state.rootNote}
                  onChange={(e) => state.setScale(e.target.value, state.scaleName)}
                  className="rounded-lg border border-white/10 bg-zinc-900 px-2 py-1 text-zinc-100 focus-visible:ring-2 focus-visible:ring-amber-400"
                >
                  {AVAILABLE_ROOTS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <label htmlFor={scaleId} className="text-zinc-400">
                  Escala
                </label>
                <select
                  id={scaleId}
                  value={state.scaleName}
                  onChange={(e) => state.setScale(state.rootNote, e.target.value)}
                  className="rounded-lg border border-white/10 bg-zinc-900 px-2 py-1 text-zinc-100 focus-visible:ring-2 focus-visible:ring-amber-400"
                >
                  {AVAILABLE_SCALES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor={sensId} className="text-zinc-400">
                  Sensibilidad
                </label>
                <input
                  id={sensId}
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.05}
                  value={state.sensitivity}
                  onChange={(e) => state.setSensitivity(parseFloat(e.target.value))}
                  className="w-20 cursor-pointer"
                />
                <span className="w-8 tabular-nums text-zinc-300">{state.sensitivity.toFixed(2)}</span>
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor={volId} className="text-zinc-400">
                  Volumen
                </label>
                <input
                  id={volId}
                  type="range"
                  min={-48}
                  max={0}
                  step={1}
                  value={state.masterVolumeDb}
                  onChange={(e) => state.setMasterVolumeDb(parseFloat(e.target.value))}
                  className="w-20 cursor-pointer"
                />
                <span className="w-11 tabular-nums text-zinc-300">{state.masterVolumeDb}&nbsp;dB</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {state.inputSourceMode === 'camera' && (
                <div className="inline-flex rounded-lg border border-white/10 bg-zinc-900 p-0.5">
                  <button
                    type="button"
                    onClick={() => void coreEngine.switchVisionMode('pose')}
                    className={`cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium ${
                      state.visionMode === 'pose'
                        ? 'bg-amber-500 text-zinc-950'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    Pose (33p)
                  </button>
                  <button
                    type="button"
                    onClick={() => void coreEngine.switchVisionMode('holistic')}
                    className={`cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium ${
                      state.visionMode === 'holistic'
                        ? 'bg-amber-500 text-zinc-950'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    Holistic (Manos+Cara)
                  </button>
                </div>
              )}

              <label
                htmlFor={midiToggleId}
                className="checkbox-fallback inline-flex cursor-pointer items-center gap-1.5 text-zinc-300"
              >
                <input
                  id={midiToggleId}
                  type="checkbox"
                  checked={state.midiEnabled}
                  onChange={(e) => void coreEngine.enableMidi(e.target.checked)}
                  className="visually-hidden rounded"
                />
                <span>Web MIDI</span>
              </label>

              {state.midiEnabled && (
                <select
                  id={midiOutId}
                  aria-label="Puerto de salida MIDI"
                  value={state.selectedMidiOutputId ?? ''}
                  onChange={(e) => {
                    const id = e.target.value || null;
                    state.setSelectedMidiOutputId(id);
                    coreEngine.midi.setOutputById(id);
                  }}
                  className="max-w-36 rounded-lg border border-white/10 bg-zinc-900 px-2 py-1 text-zinc-100"
                >
                  {state.midiOutputs.length === 0 ? (
                    <option value="">Sin puertos MIDI</option>
                  ) : (
                    state.midiOutputs.map((out) => (
                      <option key={out.id} value={out.id}>
                        {out.name}
                      </option>
                    ))
                  )}
                </select>
              )}

              <button
                type="button"
                onClick={() => state.setMappingEditorOpen(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-900 px-3 py-1.5 font-medium text-zinc-100 hover:bg-zinc-800 focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <span>Rutas de Mapeo ({state.routes.filter((r) => r.enabled).length})</span>
                <span>Rutas de Mapeo ({state.enabledRouteCount})</span>
              </button>
            </div>
          </div>
        </div>
      </nav>
    </>
  );
}

function MeterBar({ label, value, color }: { label: string; value: number; color: string }) {
  const pct = Math.min(100, Math.max(0, Math.round(value * 100)));
  return (
    <div>
      <div className="mb-0.5 flex justify-between text-[11px] text-zinc-400">
        <span>{label}</span>
        <span className="tabular-nums text-zinc-200">{pct}%</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
        <div className={`h-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
