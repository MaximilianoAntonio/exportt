export type VisionMode = 'pose' | 'holistic';

export type InputSourceMode = 'camera' | 'simulation';

export type VisualMode =
  | 'analytic'
  | 'rokeby-void'
  | 'spatial-zones'
  | 'industrial-strobe'
  | 'performance';

export type PresetCategory = 'industrial' | 'vns';

export type GrooveStyle = 'none' | 'bunker-152' | 'schranz-156' | 'acid-999' | 'ritual-snts';

export type EngineStatus = 'idle' | 'starting' | 'running' | 'error';

export type MappingCurve = 'linear' | 'exponential' | 'logarithmic' | 's-curve';

export type MappingMode = 'continuous' | 'trigger' | 'gate';

export interface Point3D {
  x: number;
  y: number;
  z: number;
  visibility: number;
}

export interface VisionFrameResult {
  timestamp: number;
  poseLandmarks: Point3D[];
  worldLandmarks: Point3D[];
  leftHandLandmarks: Point3D[];
  rightHandLandmarks: Point3D[];
  faceLandmarks: Point3D[];
}

export type JointName =
  | 'head'
  | 'leftWrist'
  | 'rightWrist'
  | 'leftElbow'
  | 'rightElbow'
  | 'leftShoulder'
  | 'rightShoulder'
  | 'hips'
  | 'leftAnkle'
  | 'rightAnkle';

export interface JointKinematics {
  x: number;
  y: number;
  z: number;
  height: number; // 1 - y (0 = fondo, 1 = arriba)
  vx: number;
  vy: number;
  vz: number;
  speed: number; // [0..1] normalizada respecto a ancho de hombros
  acceleration: number; // [0..1]
  jerk: number; // [0..1]
  visible: boolean;
}

export type ZoneId =
  | 'topLeft'
  | 'topRight'
  | 'midLeft'
  | 'midRight'
  | 'lowLeft'
  | 'lowRight';

export interface SpatialZoneDefinition {
  id: ZoneId;
  label: string;
  bounds: {
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
  };
  color: string;
}

export const SPATIAL_ZONES: SpatialZoneDefinition[] = [
  {
    id: 'topLeft',
    label: 'Arco Sup. Izq (Hi-Hat)',
    bounds: { xMin: 0.04, xMax: 0.44, yMin: 0.05, yMax: 0.36 },
    color: '#38bdf8',
  },
  {
    id: 'topRight',
    label: 'Arco Sup. Der (Campana)',
    bounds: { xMin: 0.56, xMax: 0.96, yMin: 0.05, yMax: 0.36 },
    color: '#f59e0b',
  },
  {
    id: 'midLeft',
    label: 'Zona Media Izq (Caja)',
    bounds: { xMin: 0.04, xMax: 0.42, yMin: 0.37, yMax: 0.68 },
    color: '#a78bfa',
  },
  {
    id: 'midRight',
    label: 'Zona Media Der (Tom Agudo)',
    bounds: { xMin: 0.58, xMax: 0.96, yMin: 0.37, yMax: 0.68 },
    color: '#34d399',
  },
  {
    id: 'lowLeft',
    label: 'Zona Baja Izq (Tom Grave)',
    bounds: { xMin: 0.06, xMax: 0.46, yMin: 0.69, yMax: 0.96 },
    color: '#fb7185',
  },
  {
    id: 'lowRight',
    label: 'Zona Baja Der (Bombo)',
    bounds: { xMin: 0.54, xMax: 0.94, yMin: 0.69, yMax: 0.96 },
    color: '#f97316',
  },
];

export interface SpatialZoneState {
  id: ZoneId;
  active: boolean;
  energy: number;
  justEntered: boolean;
  triggerVelocity: number;
}

export interface MotionGridSnapshot {
  cols: number;
  rows: number;
  cells: Float32Array;
  globalMotion: number;
  topLeft: number;
  topRight: number;
  bottomLeft: number;
  bottomRight: number;
  center: number;
}

export interface GestureEvents {
  rightSlash: number;
  leftSlash: number;
  clap: number;
  stomp: number;
  rightPinchTrigger: number;
  leftPinchTrigger: number;
}

export interface BodyMetricsSnapshot {
  timestamp: number;
  hasPose: boolean;
  shoulderWidth: number;
  joints: Record<JointName, JointKinematics>;
  kineticEnergy: number; // [0..1]
  wingspan: number; // [0..1]
  handsHeight: number; // [0..1]
  torsoTilt: number; // [-1..1]
  torsoTiltMagnitude: number; // [0..1]
  handToHandDist: number; // [0..1]
  rightHandToHeadDist: number; // [0..1]
  leftHandToHeadDist: number; // [0..1]
  hipDrop: number; // [0..1]
  leftPinch: number; // [0..1]
  rightPinch: number; // [0..1]
  mouthOpen: number; // [0..1]
  zones: Record<ZoneId, SpatialZoneState>;
  calibrationChecklist: {
    head: boolean;
    hands: boolean;
    hips: boolean;
    optimalDistance: boolean;
  };
}

export type BodyMetricKey =
  | 'rightWrist.speed'
  | 'rightWrist.height'
  | 'rightWrist.x'
  | 'rightWrist.acceleration'
  | 'rightWrist.jerk'
  | 'leftWrist.speed'
  | 'leftWrist.height'
  | 'leftWrist.x'
  | 'leftWrist.acceleration'
  | 'leftWrist.jerk'
  | 'head.x'
  | 'head.height'
  | 'head.speed'
  | 'hips.speed'
  | 'body.kineticEnergy'
  | 'body.wingspan'
  | 'body.handsHeight'
  | 'body.torsoTilt'
  | 'body.torsoTiltMagnitude'
  | 'body.handToHandDist'
  | 'body.rightHandToHeadDist'
  | 'body.leftHandToHeadDist'
  | 'body.hipDrop'
  | 'body.leftPinch'
  | 'body.rightPinch'
  | 'body.mouthOpen'
  | 'zone.topLeft'
  | 'zone.topRight'
  | 'zone.midLeft'
  | 'zone.midRight'
  | 'zone.lowLeft'
  | 'zone.lowRight'
  | 'motionGrid.global'
  | 'motionGrid.topLeft'
  | 'motionGrid.topRight'
  | 'motionGrid.bottomLeft'
  | 'motionGrid.bottomRight'
  | 'gesture.rightSlash'
  | 'gesture.leftSlash'
  | 'gesture.clap'
  | 'gesture.stomp'
  | 'gesture.rightPinch'
  | 'gesture.leftPinch';

export type AudioTargetKey =
  | 'pad.gain'
  | 'pad.filterCutoff'
  | 'pad.chordDegree'
  | 'pad.spread'
  | 'lead.pitch'
  | 'lead.gain'
  | 'lead.vibrato'
  | 'lead.harmonicity'
  | 'pluck.noteTrigger'
  | 'pluck.arpeggio'
  | 'perc.kick'
  | 'perc.snare'
  | 'perc.tomLow'
  | 'perc.tomHigh'
  | 'perc.bell'
  | 'perc.hihat'
  | 'texture.gain'
  | 'texture.centerFreq'
  | 'industrial.kickPunch'
  | 'industrial.rumbleAmount'
  | 'industrial.rumbleCutoff'
  | 'industrial.drive'
  | 'industrial.acidCutoff'
  | 'industrial.acidResonance'
  | 'industrial.acidDecay'
  | 'industrial.screechGain'
  | 'industrial.screechFreq'
  | 'industrial.anvilTrigger'
  | 'industrial.raveStab'
  | 'industrial.snareClap'
  | 'industrial.ratchetFill'
  | 'master.highpassCutoff'
  | 'master.reverbWet'
  | 'master.delayWet'
  | 'master.delayFeedback';

export interface MappingRoute {
  id: string;
  label: string;
  enabled: boolean;
  source: BodyMetricKey;
  target: AudioTargetKey;
  mode: MappingMode;
  inputRange: [number, number];
  outputRange: [number, number];
  curve: MappingCurve;
  threshold?: number;
  cooldownMs?: number;
  quantizeToScale?: boolean;
  midiCC?: number;
}

export interface PresetDefinition {
  id: string;
  category: PresetCategory;
  name: string;
  subtitle: string;
  description: string;
  defaultRoot: string;
  defaultScale: string;
  defaultBpm?: number;
  grooveStyle?: GrooveStyle;
  defaultVisualMode?: VisualMode;
  defaultBrutality?: number;
  stillnessThreshold: number;
  stillnessHoldMs: number;
  routes: MappingRoute[];
}

export interface MidiOutputDeviceInfo {
  id: string;
  name: string;
}

export interface TelemetrySnapshot {
  fps: number;
  inferenceMs: number;
  delegate: 'GPU' | 'CPU';
  visionReady: boolean;
  currentStep: number;
  kickPulse: number;
  tensionActive: boolean;
  kineticEnergy: number;
  leftWristSpeed: number;
  rightWristSpeed: number;
  wingspan: number;
  motionGlobal: number;
  isStillSilent: boolean;
  activeNoteLabel: string;
  lastTriggerLabel: string;
  calibrationValid: boolean;
  calibrationProgress: number;
  calibrationChecklist: {
    head: boolean;
    hands: boolean;
    hips: boolean;
    optimalDistance: boolean;
  };
}

export interface VisualCue {
  id: number;
  x: number;
  y: number;
  color: string;
  label: string;
  radius: number;
  alpha: number;
}
