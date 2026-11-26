import { create } from 'zustand';
import { getPresetById, PRESETS } from '../core/mapping/presets';
import type {
  EngineStatus,
  InputSourceMode,
  MappingRoute,
  MidiOutputDeviceInfo,
  TelemetrySnapshot,
  VisionMode,
  VisualMode,
} from '../types/engine.types';

const INITIAL_PRESET = PRESETS[0];

const INITIAL_TELEMETRY: TelemetrySnapshot = {
  fps: 0,
  inferenceMs: 0,
  delegate: 'GPU',
  kineticEnergy: 0,
  leftWristSpeed: 0,
  rightWristSpeed: 0,
  wingspan: 0,
  motionGlobal: 0,
  isStillSilent: false,
  activeNoteLabel: '—',
  lastTriggerLabel: '—',
  calibrationValid: false,
  calibrationProgress: 0,
  calibrationChecklist: {
    head: false,
    hands: false,
    hips: false,
    optimalDistance: false,
  },
};

export interface AppState {
  engineStatus: EngineStatus;
  errorMessage: string | null;
  inputSourceMode: InputSourceMode;
  visionMode: VisionMode;
  visualMode: VisualMode;
  activePresetId: string;
  routes: MappingRoute[];
  rootNote: string;
  scaleName: string;
  sensitivity: number;
  masterVolumeDb: number;
  isMuted: boolean;
  uiVisible: boolean;
  showDebugHud: boolean;
  isCalibrating: boolean;
  isMappingEditorOpen: boolean;
  isRecording: boolean;
  recordingSeconds: number;
  lastRecordingUrl: string | null;
  midiEnabled: boolean;
  midiOutputs: MidiOutputDeviceInfo[];
  selectedMidiOutputId: string | null;
  midiChannel: number;
  telemetry: TelemetrySnapshot;

  setEngineStatus: (status: EngineStatus, errorMessage?: string | null) => void;
  setInputSourceMode: (mode: InputSourceMode) => void;
  setVisionMode: (mode: VisionMode) => void;
  setVisualMode: (mode: VisualMode) => void;
  cycleVisualMode: () => void;
  selectPreset: (presetId: string) => void;
  setRoutes: (routes: MappingRoute[]) => void;
  toggleRouteEnabled: (routeId: string) => void;
  updateRoute: (routeId: string, patch: Partial<MappingRoute>) => void;
  addRoute: (route: MappingRoute) => void;
  removeRoute: (routeId: string) => void;
  resetPresetRoutes: () => void;
  setScale: (rootNote: string, scaleName: string) => void;
  setSensitivity: (val: number) => void;
  setMasterVolumeDb: (db: number) => void;
  toggleMuted: () => void;
  setUiVisible: (visible: boolean) => void;
  toggleUiVisible: () => void;
  setShowDebugHud: (show: boolean) => void;
  toggleDebugHud: () => void;
  setCalibrating: (calibrating: boolean) => void;
  setMappingEditorOpen: (open: boolean) => void;
  setRecordingState: (isRecording: boolean, seconds?: number, url?: string | null) => void;
  setMidiEnabled: (enabled: boolean) => void;
  setMidiOutputs: (outputs: MidiOutputDeviceInfo[]) => void;
  setSelectedMidiOutputId: (id: string | null) => void;
  setMidiChannel: (ch: number) => void;
  setTelemetry: (telemetry: TelemetrySnapshot) => void;
}

const VISUAL_MODES_ORDER: VisualMode[] = [
  'analytic',
  'rokeby-void',
  'spatial-zones',
  'performance',
];

export const useAppStore = create<AppState>((set, get) => ({
  engineStatus: 'idle',
  errorMessage: null,
  inputSourceMode: 'camera',
  visionMode: 'pose',
  visualMode: 'analytic',
  activePresetId: INITIAL_PRESET.id,
  routes: INITIAL_PRESET.routes.map((r) => ({ ...r })),
  rootNote: INITIAL_PRESET.defaultRoot,
  scaleName: INITIAL_PRESET.defaultScale,
  sensitivity: 1.0,
  masterVolumeDb: -4,
  isMuted: false,
  uiVisible: true,
  showDebugHud: false,
  isCalibrating: false,
  isMappingEditorOpen: false,
  isRecording: false,
  recordingSeconds: 0,
  lastRecordingUrl: null,
  midiEnabled: false,
  midiOutputs: [],
  selectedMidiOutputId: null,
  midiChannel: 1,
  telemetry: INITIAL_TELEMETRY,

  setEngineStatus: (engineStatus, errorMessage = null) => set({ engineStatus, errorMessage }),
  setInputSourceMode: (inputSourceMode) => set({ inputSourceMode }),
  setVisionMode: (visionMode) => set({ visionMode }),
  setVisualMode: (visualMode) =>
    set({
      visualMode,
      uiVisible: visualMode === 'performance' ? false : get().uiVisible,
    }),
  cycleVisualMode: () => {
    const idx = VISUAL_MODES_ORDER.indexOf(get().visualMode);
    const next = VISUAL_MODES_ORDER[(idx + 1) % VISUAL_MODES_ORDER.length];
    set({
      visualMode: next,
      uiVisible: next === 'performance' ? false : true,
    });
  },
  selectPreset: (presetId) => {
    const preset = getPresetById(presetId);
    set({
      activePresetId: preset.id,
      routes: preset.routes.map((r) => ({ ...r })),
      rootNote: preset.defaultRoot,
      scaleName: preset.defaultScale,
    });
  },
  setRoutes: (routes) => set({ routes }),
  toggleRouteEnabled: (routeId) =>
    set({
      routes: get().routes.map((r) => (r.id === routeId ? { ...r, enabled: !r.enabled } : r)),
    }),
  updateRoute: (routeId, patch) =>
    set({
      routes: get().routes.map((r) => (r.id === routeId ? { ...r, ...patch } : r)),
    }),
  addRoute: (route) => set({ routes: [...get().routes, route] }),
  removeRoute: (routeId) => set({ routes: get().routes.filter((r) => r.id !== routeId) }),
  resetPresetRoutes: () => {
    const preset = getPresetById(get().activePresetId);
    set({ routes: preset.routes.map((r) => ({ ...r })) });
  },
  setScale: (rootNote, scaleName) => set({ rootNote, scaleName }),
  setSensitivity: (sensitivity) => set({ sensitivity }),
  setMasterVolumeDb: (masterVolumeDb) => set({ masterVolumeDb }),
  toggleMuted: () => set({ isMuted: !get().isMuted }),
  setUiVisible: (uiVisible) => set({ uiVisible }),
  toggleUiVisible: () => set({ uiVisible: !get().uiVisible }),
  setShowDebugHud: (showDebugHud) => set({ showDebugHud }),
  toggleDebugHud: () => set({ showDebugHud: !get().showDebugHud }),
  setCalibrating: (isCalibrating) => set({ isCalibrating }),
  setMappingEditorOpen: (isMappingEditorOpen) => set({ isMappingEditorOpen }),
  setRecordingState: (isRecording, recordingSeconds = 0, lastRecordingUrl = get().lastRecordingUrl) =>
    set({ isRecording, recordingSeconds, lastRecordingUrl }),
  setMidiEnabled: (midiEnabled) => set({ midiEnabled }),
  setMidiOutputs: (midiOutputs) => set({ midiOutputs }),
  setSelectedMidiOutputId: (selectedMidiOutputId) => set({ selectedMidiOutputId }),
  setMidiChannel: (midiChannel) => set({ midiChannel }),
  setTelemetry: (telemetry) => set({ telemetry }),
}));
