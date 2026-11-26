import {
  Activity,
  Camera,
  Cpu,
  Download,
  Eye,
  EyeOff,
  Gauge,
  Radio,
  SlidersHorizontal,
  Square,
  Target,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useId } from 'react';
import { coreEngine } from '../core/CoreEngine';
import { PRESETS } from '../core/mapping/presets';
import { AVAILABLE_ROOTS, AVAILABLE_SCALES } from '../core/mapping/ScaleQuantizer';
import { useAppStore } from '../store/useAppStore';
import type { VisualMode } from '../types/engine.types';

const VISUAL_MODES: { id: VisualMode; label: string }[] = [
  { id: 'analytic', label: 'Espejo' },
  { id: 'rokeby-void', label: 'Vacío Rokeby' },
  { id: 'spatial-zones', label: 'Zonas' },
  { id: 'performance', label: 'Performance' },
];

export function ControlDock() {
  const rootId = useId();
  const scaleId = useId();
  const sensId = useId();
  const volId = useId();
  const midiToggleId = useId();
  const midiOutId = useId();

  const state = useAppStore();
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
            {telemetry.fps} FPS · {telemetry.inferenceMs} ms ({telemetry.delegate})
          </span>
          <span className="text-zinc-600" aria-hidden="true">
            |
          </span>
          <span className="tabular-nums text-zinc-300">
            Nota: <strong className="text-amber-400">{telemetry.activeNoteLabel}</strong>
          </span>
          {telemetry.isStillSilent && (
            <span className="rounded-md border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[11px] text-zinc-400">
              Quietud · Silencio
            </span>
          )}
        </div>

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

      {/* Dock inferior de Presets, Escalas, Visión, MIDI y Editor */}
      <nav
        aria-label="Panel de control del sintetizador corporal"
        className="fixed inset-x-0 bottom-0 z-20 p-3 sm:p-4"
      >
        <div className="mx-auto flex max-w-6xl flex-col gap-3 rounded-2xl border border-white/10 bg-zinc-950/90 p-3.5 shadow-2xl backdrop-blur-md">
          {/* Fila 1: Presets + Modos Visuales */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Presets musicales">
              {PRESETS.map((preset, idx) => {
                const active = state.activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => state.selectPreset(preset.id)}
                    aria-pressed={active}
                    className={`cursor-pointer rounded-xl border px-3 py-1.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-amber-400 ${
                      active
                        ? 'border-amber-500/60 bg-amber-500/15 text-amber-100'
                        : 'border-white/10 bg-zinc-900/70 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    <div className="text-xs font-semibold">
                      {idx + 1}. {preset.name}
                    </div>
                    <div className="text-[11px] text-zinc-400">{preset.subtitle}</div>
                  </button>
                );
              })}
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
                    className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-amber-400 ${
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

          {/* Fila 2: Escala, Sensibilidad, Volumen, Pose/Holistic, MIDI y Editor */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-2.5 text-xs">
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

              <label htmlFor={midiToggleId} className="checkbox-fallback inline-flex cursor-pointer items-center gap-1.5 text-zinc-300">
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
