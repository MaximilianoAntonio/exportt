import type {
  BodyMetricKey,
  BodyMetricsSnapshot,
  GestureEvents,
  MappingCurve,
  MappingRoute,
  MotionGridSnapshot,
} from '../../types/engine.types';
import { AudioEngine } from '../audio/AudioEngine';
import { MidiEngine } from '../audio/MidiEngine';
import { ScaleQuantizer } from './ScaleQuantizer';

interface RouteTriggerState {
  armed: boolean;
  lastTriggerMs: number;
}

export function applyCurve(norm01: number, curve: MappingCurve): number {
  const x = Math.max(0, Math.min(1, norm01));
  switch (curve) {
    case 'exponential':
      return x * x;
    case 'logarithmic':
      return Math.sqrt(x);
    case 's-curve':
      return x * x * (3 - 2 * x);
    case 'linear':
    default:
      return x;
  }
}

export function mapRange(
  rawValue: number,
  inputRange: [number, number],
  outputRange: [number, number],
  curve: MappingCurve
): { normalized: number; scaled: number } {
  const [inMin, inMax] = inputRange;
  const [outMin, outMax] = outputRange;
  const span = Math.max(1e-5, inMax - inMin);
  const norm = Math.max(0, Math.min(1, (rawValue - inMin) / span));
  const curved = applyCurve(norm, curve);
  return {
    normalized: curved,
    scaled: outMin + curved * (outMax - outMin),
  };
}

export function readMetricValue(
  source: BodyMetricKey,
  metrics: BodyMetricsSnapshot,
  motion: MotionGridSnapshot,
  gestures: GestureEvents
): number {
  switch (source) {
    case 'rightWrist.speed':
      return metrics.joints.rightWrist.speed;
    case 'rightWrist.height':
      return metrics.joints.rightWrist.height;
    case 'rightWrist.x':
      return metrics.joints.rightWrist.x;
    case 'rightWrist.acceleration':
      return metrics.joints.rightWrist.acceleration;
    case 'rightWrist.jerk':
      return metrics.joints.rightWrist.jerk;
    case 'leftWrist.speed':
      return metrics.joints.leftWrist.speed;
    case 'leftWrist.height':
      return metrics.joints.leftWrist.height;
    case 'leftWrist.x':
      return metrics.joints.leftWrist.x;
    case 'leftWrist.acceleration':
      return metrics.joints.leftWrist.acceleration;
    case 'leftWrist.jerk':
      return metrics.joints.leftWrist.jerk;
    case 'head.x':
      return metrics.joints.head.x;
    case 'head.height':
      return metrics.joints.head.height;
    case 'head.speed':
      return metrics.joints.head.speed;
    case 'hips.speed':
      return metrics.joints.hips.speed;
    case 'body.kineticEnergy':
      return metrics.kineticEnergy;
    case 'body.wingspan':
      return metrics.wingspan;
    case 'body.handsHeight':
      return metrics.handsHeight;
    case 'body.torsoTilt':
      return (metrics.torsoTilt + 1) * 0.5;
    case 'body.torsoTiltMagnitude':
      return metrics.torsoTiltMagnitude;
    case 'body.handToHandDist':
      return metrics.handToHandDist;
    case 'body.rightHandToHeadDist':
      return metrics.rightHandToHeadDist;
    case 'body.leftHandToHeadDist':
      return metrics.leftHandToHeadDist;
    case 'body.hipDrop':
      return metrics.hipDrop;
    case 'body.leftPinch':
      return metrics.leftPinch;
    case 'body.rightPinch':
      return metrics.rightPinch;
    case 'body.mouthOpen':
      return metrics.mouthOpen;
    case 'zone.topLeft':
      return metrics.zones.topLeft.triggerVelocity;
    case 'zone.topRight':
      return metrics.zones.topRight.triggerVelocity;
    case 'zone.midLeft':
      return metrics.zones.midLeft.triggerVelocity;
    case 'zone.midRight':
      return metrics.zones.midRight.triggerVelocity;
    case 'zone.lowLeft':
      return metrics.zones.lowLeft.triggerVelocity;
    case 'zone.lowRight':
      return metrics.zones.lowRight.triggerVelocity;
    case 'motionGrid.global':
      return motion.globalMotion;
    case 'motionGrid.topLeft':
      return motion.topLeft;
    case 'motionGrid.topRight':
      return motion.topRight;
    case 'motionGrid.bottomLeft':
      return motion.bottomLeft;
    case 'motionGrid.bottomRight':
      return motion.bottomRight;
    case 'gesture.rightSlash':
      return gestures.rightSlash;
    case 'gesture.leftSlash':
      return gestures.leftSlash;
    case 'gesture.clap':
      return gestures.clap;
    case 'gesture.stomp':
      return gestures.stomp;
    case 'gesture.rightPinch':
      return gestures.rightPinchTrigger;
    case 'gesture.leftPinch':
      return gestures.leftPinchTrigger;
    default:
      return 0;
  }
}

export interface MappingFrameSummary {
  isStillSilent: boolean;
  activeNoteLabel: string;
  lastTriggerLabel: string;
  triggeredTargets: { target: string; x: number; y: number; label: string }[];
}

export class MappingEngine {
  private readonly quantizer: ScaleQuantizer;
  private readonly triggerStates = new Map<string, RouteTriggerState>();
  private stillnessStartMs: number | null = null;
  private stillnessThreshold = 0.04;
  private stillnessHoldMs = 1500;
  private isStillSilent = false;
  private activeNoteLabel = '—';
  private lastTriggerLabel = '—';

  constructor(quantizer: ScaleQuantizer) {
    this.quantizer = quantizer;
  }

  setStillnessConfig(threshold: number, holdMs: number): void {
    this.stillnessThreshold = threshold;
    this.stillnessHoldMs = holdMs;
  }

  evaluateRouteTrigger(route: MappingRoute, rawValue: number, nowMs: number): number | null {
    const threshold = route.threshold ?? 0.5;
    const cooldownMs = Math.max(80, route.cooldownMs ?? 120);
    let state = this.triggerStates.get(route.id);
    if (!state) {
      state = { armed: true, lastTriggerMs: -Infinity };
      this.triggerStates.set(route.id, state);
    }

    if (!state.armed) {
      if (rawValue < threshold * 0.75) {
        state.armed = true;
      }
      return null;
    }

    if (rawValue >= threshold && nowMs - state.lastTriggerMs >= cooldownMs) {
      state.armed = false;
      state.lastTriggerMs = nowMs;
      const mapped = mapRange(rawValue, route.inputRange, route.outputRange, route.curve);
      return mapped.scaled;
    }

    return null;
  }

  processFrame(
    routes: MappingRoute[],
    metrics: BodyMetricsSnapshot,
    motion: MotionGridSnapshot,
    gestures: GestureEvents,
    audio: AudioEngine,
    midi: MidiEngine,
    nowMs: number
  ): MappingFrameSummary {
    const combinedEnergy = Math.max(metrics.kineticEnergy, motion.globalMotion * 0.8);
    if (combinedEnergy < this.stillnessThreshold) {
      if (this.stillnessStartMs === null) {
        this.stillnessStartMs = nowMs;
      } else if (nowMs - this.stillnessStartMs >= this.stillnessHoldMs) {
        this.isStillSilent = true;
      }
    } else {
      this.stillnessStartMs = null;
      this.isStillSilent = false;
    }

    const triggeredTargets: { target: string; x: number; y: number; label: string }[] = [];

    if (this.isStillSilent) {
      audio.silenceContinuousVoices();
    }

    for (const route of routes) {
      if (!route.enabled) continue;
      const rawValue = readMetricValue(route.source, metrics, motion, gestures);

      if (route.mode === 'continuous') {
        if (
          this.isStillSilent &&
          (route.target.endsWith('.gain') ||
            route.target === 'lead.pitch' ||
            route.target === 'industrial.screechGain')
        ) {
          continue;
        }
        const { normalized, scaled } = mapRange(
          rawValue,
          route.inputRange,
          route.outputRange,
          route.curve
        );

        if (route.midiCC !== undefined) {
          midi.sendCC(route.midiCC, normalized);
        }

        if (route.target === 'pad.chordDegree') {
          const chord = this.quantizer.getChordNotes(normalized, 3, 3);
          audio.applyContinuous('pad.chordDegree', scaled, {
            chordNotes: chord.map((c) => c.note),
          });
        } else if (route.target === 'lead.pitch' && route.quantizeToScale) {
          const q = this.quantizer.quantizeNormalized(normalized, 3, 5);
          this.activeNoteLabel = q.note;
          audio.applyContinuous('lead.pitch', scaled, { freqHz: q.freq });
        } else {
          audio.applyContinuous(route.target, scaled);
        }
      } else if (route.mode === 'gate') {
        const threshold = route.threshold ?? 0.35;
        const gateVal = rawValue >= threshold ? route.outputRange[1] : route.outputRange[0];
        audio.applyContinuous(route.target, gateVal);
      } else if (route.mode === 'trigger') {
        const triggerVel = this.evaluateRouteTrigger(route, rawValue, nowMs);
        if (triggerVel !== null) {
          const heightSeed =
            route.source.startsWith('left') || route.source.includes('Left')
              ? metrics.joints.leftWrist.height
              : metrics.joints.rightWrist.height;
          const qNote = this.quantizer.quantizeNormalized(heightSeed, 3, 5);
          const fired = audio.triggerTarget(route.target, triggerVel, {
            noteName: qNote.note,
            freqHz: qNote.freq,
          });

          if (fired) {
            this.lastTriggerLabel = route.target.replace('.', ' · ');
            if (route.quantizeToScale) {
              this.activeNoteLabel = qNote.note;
              midi.sendNote(qNote.midi, triggerVel, 220);
            }
            const cuePos = this.resolveVisualOrigin(route.source, metrics);
            triggeredTargets.push({
              target: route.target,
              x: cuePos.x,
              y: cuePos.y,
              label: route.quantizeToScale ? qNote.note : route.target.split('.')[1],
            });
          }
        }
      }
    }

    return {
      isStillSilent: this.isStillSilent,
      activeNoteLabel: this.activeNoteLabel,
      lastTriggerLabel: this.lastTriggerLabel,
      triggeredTargets,
    };
  }

  private resolveVisualOrigin(
    source: BodyMetricKey,
    metrics: BodyMetricsSnapshot
  ): { x: number; y: number } {
    if (source.includes('left') || source.includes('Left')) {
      return { x: metrics.joints.leftWrist.x, y: metrics.joints.leftWrist.y };
    }
    if (source.includes('stomp') || source.includes('lowRight')) {
      return { x: metrics.joints.rightAnkle.x, y: metrics.joints.rightAnkle.y };
    }
    if (source.includes('lowLeft')) {
      return { x: metrics.joints.leftAnkle.x, y: metrics.joints.leftAnkle.y };
    }
    return { x: metrics.joints.rightWrist.x, y: metrics.joints.rightWrist.y };
  }

  reset(): void {
    this.triggerStates.clear();
    this.stillnessStartMs = null;
    this.isStillSilent = false;
    this.activeNoteLabel = '—';
    this.lastTriggerLabel = '—';
  }
}
