import {
  SPATIAL_ZONES,
  type BodyMetricsSnapshot,
  type JointKinematics,
  type JointName,
  type Point3D,
  type SpatialZoneState,
  type VisionFrameResult,
  type ZoneId,
} from '../../types/engine.types';
import { OneEuroFilter3D } from './OneEuroFilter';

const MAX_NORM_SPEED = 3.2; // anchos de hombro / segundo = velocidad 1.0
const MAX_NORM_ACCEL = 18.0;
const MAX_NORM_JERK = 120.0;

const JOINT_INDICES: Record<JointName, number | 'hips'> = {
  head: 0,
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
  hips: 'hips',
  leftAnkle: 27,
  rightAnkle: 28,
};

function createEmptyJoint(): JointKinematics {
  return {
    x: 0.5,
    y: 0.5,
    z: 0,
    height: 0.5,
    vx: 0,
    vy: 0,
    vz: 0,
    speed: 0,
    acceleration: 0,
    jerk: 0,
    visible: false,
  };
}

function createInitialZones(): Record<ZoneId, SpatialZoneState> {
  return {
    topLeft: { id: 'topLeft', active: false, energy: 0, justEntered: false, triggerVelocity: 0 },
    topRight: { id: 'topRight', active: false, energy: 0, justEntered: false, triggerVelocity: 0 },
    midLeft: { id: 'midLeft', active: false, energy: 0, justEntered: false, triggerVelocity: 0 },
    midRight: { id: 'midRight', active: false, energy: 0, justEntered: false, triggerVelocity: 0 },
    lowLeft: { id: 'lowLeft', active: false, energy: 0, justEntered: false, triggerVelocity: 0 },
    lowRight: { id: 'lowRight', active: false, energy: 0, justEntered: false, triggerVelocity: 0 },
  };
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function computePinch(hand: Point3D[]): number {
  if (hand.length < 21) return 0;
  const wrist = hand[0];
  const middleMcp = hand[9];
  const thumbTip = hand[4];
  const indexTip = hand[8];
  const handSize = Math.max(0.03, Math.hypot(middleMcp.x - wrist.x, middleMcp.y - wrist.y));
  const dist = Math.hypot(thumbTip.x - indexTip.x, thumbTip.y - indexTip.y);
  // Cuando distancia <= 0.25 * handSize -> pinch = 1; >= 0.85 * handSize -> pinch = 0
  return clamp01(1 - (dist / handSize - 0.22) / 0.65);
}

export class BodyMetricsProcessor {
  private readonly filters: Record<JointName, OneEuroFilter3D>;
  private joints: Record<JointName, JointKinematics>;
  private zones: Record<ZoneId, SpatialZoneState>;

  private lastTimestampMs: number | null = null;
  private smoothedShoulderWidth = 0.18;
  private shoulderInitialized = false;
  private kineticEnergy = 0;
  private baselineHipY: number | null = null;
  private prevAccel: Record<JointName, number>;
  private prevSpeed: Record<JointName, number>;

  constructor() {
    const names = Object.keys(JOINT_INDICES) as JointName[];
    this.filters = {} as Record<JointName, OneEuroFilter3D>;
    this.joints = {} as Record<JointName, JointKinematics>;
    this.prevAccel = {} as Record<JointName, number>;
    this.prevSpeed = {} as Record<JointName, number>;

    for (const name of names) {
      this.filters[name] = new OneEuroFilter3D(1.3, 0.045, 1.0);
      this.joints[name] = createEmptyJoint();
      this.prevAccel[name] = 0;
      this.prevSpeed[name] = 0;
    }
    this.zones = createInitialZones();
  }

  process(frame: VisionFrameResult, sensitivity = 1.0): BodyMetricsSnapshot {
    const dt =
      this.lastTimestampMs === null
        ? 1 / 60
        : Math.max(1 / 120, (frame.timestamp - this.lastTimestampMs) / 1000);
    this.lastTimestampMs = frame.timestamp;

    const pose = frame.poseLandmarks;
    const hasPose = pose.length >= 29;

    if (!hasPose) {
      this.decayAll();
      return this.buildSnapshot(frame, false);
    }

    // Actualizar ancho de hombros para invarianza a la distancia
    const ls = pose[11];
    const rs = pose[12];
    if (ls && rs && ls.visibility >= 0.5 && rs.visibility >= 0.5) {
      const measuredWidth = Math.hypot(rs.x - ls.x, rs.y - ls.y);
      const clampedWidth = Math.max(0.08, Math.min(0.55, measuredWidth));
      if (!this.shoulderInitialized) {
        this.smoothedShoulderWidth = clampedWidth;
        this.shoulderInitialized = true;
      } else {
        this.smoothedShoulderWidth = this.smoothedShoulderWidth * 0.9 + clampedWidth * 0.1;
      }
    }

    const scale = this.smoothedShoulderWidth;
    const names = Object.keys(JOINT_INDICES) as JointName[];

    for (const name of names) {
      const prev = this.joints[name];
      const rawPoint = this.extractRawPoint(pose, JOINT_INDICES[name]);

      if (!rawPoint || rawPoint.visibility < 0.5) {
        // Congelar posición suavemente y decaer derivadas para evitar saltos por oclusión
        prev.visible = false;
        prev.vx *= 0.8;
        prev.vy *= 0.8;
        prev.vz *= 0.8;
        prev.speed *= 0.8;
        prev.acceleration *= 0.75;
        prev.jerk *= 0.7;
        continue;
      }

      const [fx, fy, fz] = this.filters[name].filter(rawPoint.x, rawPoint.y, rawPoint.z, dt);
      const vx = (fx - prev.x) / dt / scale;
      const vy = (fy - prev.y) / dt / scale;
      const vz = (fz - prev.z) / dt / scale;

      const rawSpeedNorm = clamp01((Math.hypot(vx, vy) / MAX_NORM_SPEED) * sensitivity);
      const smoothedSpeed = prev.speed * 0.35 + rawSpeedNorm * 0.65;

      const rawAccel = Math.abs(smoothedSpeed * MAX_NORM_SPEED - this.prevSpeed[name]) / dt;
      const normAccel = clamp01((rawAccel / MAX_NORM_ACCEL) * sensitivity);
      const smoothedAccel = prev.acceleration * 0.4 + normAccel * 0.6;

      const rawJerk = Math.abs(smoothedAccel * MAX_NORM_ACCEL - this.prevAccel[name]) / dt;
      const normJerk = clamp01((rawJerk / MAX_NORM_JERK) * sensitivity);

      this.prevSpeed[name] = smoothedSpeed * MAX_NORM_SPEED;
      this.prevAccel[name] = smoothedAccel * MAX_NORM_ACCEL;

      this.joints[name] = {
        x: fx,
        y: fy,
        z: fz,
        height: clamp01(1 - fy),
        vx,
        vy,
        vz,
        speed: smoothedSpeed,
        acceleration: smoothedAccel,
        jerk: normJerk,
        visible: true,
      };
    }

    // Energía cinética global con seguidor de envolvente asimétrico (ataque 20ms, caída 400ms)
    const weightedEnergy =
      this.joints.rightWrist.speed * 0.3 +
      this.joints.leftWrist.speed * 0.3 +
      this.joints.rightElbow.speed * 0.1 +
      this.joints.leftElbow.speed * 0.1 +
      this.joints.head.speed * 0.1 +
      this.joints.hips.speed * 0.05 +
      (this.joints.leftAnkle.speed + this.joints.rightAnkle.speed) * 0.025;

    const targetEnergy = clamp01(weightedEnergy * 1.35);
    const tau = targetEnergy > this.kineticEnergy ? 0.02 : 0.4;
    const alphaEnv = 1 - Math.exp(-dt / tau);
    this.kineticEnergy = this.kineticEnergy + alphaEnv * (targetEnergy - this.kineticEnergy);
    if (this.kineticEnergy < 0.002) this.kineticEnergy = 0;

    // Actualizar zonas espaciales virtuales (usando muñecas y tobillos)
    const trackingLimbs: JointKinematics[] = [
      this.joints.leftWrist,
      this.joints.rightWrist,
      this.joints.leftAnkle,
      this.joints.rightAnkle,
    ];

    for (const def of SPATIAL_ZONES) {
      const zState = this.zones[def.id];
      let insideMaxSpeed = 0;
      let isInside = false;

      for (const limb of trackingLimbs) {
        if (!limb.visible) continue;
        if (
          limb.x >= def.bounds.xMin &&
          limb.x <= def.bounds.xMax &&
          limb.y >= def.bounds.yMin &&
          limb.y <= def.bounds.yMax
        ) {
          isInside = true;
          const impulse = clamp01(limb.speed * 0.65 + limb.acceleration * 0.45);
          if (impulse > insideMaxSpeed) insideMaxSpeed = impulse;
        }
      }

      const wasActive = zState.active;
      zState.active = isInside;
      zState.justEntered = !wasActive && isInside;
      zState.triggerVelocity = zState.justEntered ? Math.max(0.25, insideMaxSpeed) : 0;
      zState.energy = isInside
        ? Math.max(zState.energy * 0.85, Math.max(0.2, insideMaxSpeed))
        : zState.energy * 0.88;
    }

    return this.buildSnapshot(frame, true);
  }

  private extractRawPoint(pose: Point3D[], index: number | 'hips'): Point3D | null {
    if (index === 'hips') {
      const lh = pose[23];
      const rh = pose[24];
      if (!lh || !rh) return null;
      return {
        x: (lh.x + rh.x) * 0.5,
        y: (lh.y + rh.y) * 0.5,
        z: (lh.z + rh.z) * 0.5,
        visibility: Math.min(lh.visibility, rh.visibility),
      };
    }
    return pose[index] ?? null;
  }

  private decayAll(): void {
    const names = Object.keys(this.joints) as JointName[];
    for (const name of names) {
      const j = this.joints[name];
      j.visible = false;
      j.speed *= 0.8;
      j.acceleration *= 0.75;
      j.jerk *= 0.7;
    }
    this.kineticEnergy *= 0.85;
    if (this.kineticEnergy < 0.002) this.kineticEnergy = 0;
    for (const def of SPATIAL_ZONES) {
      const z = this.zones[def.id];
      z.active = false;
      z.justEntered = false;
      z.triggerVelocity = 0;
      z.energy *= 0.85;
    }
  }

  private buildSnapshot(frame: VisionFrameResult, hasPose: boolean): BodyMetricsSnapshot {
    const lw = this.joints.leftWrist;
    const rw = this.joints.rightWrist;
    const ls = this.joints.leftShoulder;
    const rs = this.joints.rightShoulder;
    const head = this.joints.head;
    const hips = this.joints.hips;
    const scale = this.smoothedShoulderWidth;

    const handToHandRaw = Math.hypot(rw.x - lw.x, rw.y - lw.y) / scale;
    const wingspan = clamp01((handToHandRaw - 0.4) / 3.8);
    const handToHandDist = clamp01(handToHandRaw / 3.5);

    const rightHandToHeadDist = clamp01(Math.hypot(rw.x - head.x, rw.y - head.y) / scale / 3.0);
    const leftHandToHeadDist = clamp01(Math.hypot(lw.x - head.x, lw.y - head.y) / scale / 3.0);
    const handsHeight = (lw.height + rw.height) * 0.5;

    const torsoTilt =
      ls.visible && rs.visible
        ? Math.max(-1, Math.min(1, ((rs.y - ls.y) / scale) * 2.5))
        : 0;

    if (hips.visible) {
      if (this.baselineHipY === null) {
        this.baselineHipY = hips.y;
      } else {
        this.baselineHipY = this.baselineHipY * 0.985 + hips.y * 0.015;
      }
    }
    const hipDrop =
      hips.visible && this.baselineHipY !== null
        ? clamp01(((hips.y - this.baselineHipY) / scale) * 2.5)
        : 0;

    // En coordenadas espejadas, holistic leftHand corresponde a la derecha visual o viceversa; calculamos ambos
    const leftPinch = computePinch(frame.leftHandLandmarks);
    const rightPinch = computePinch(frame.rightHandLandmarks);

    let mouthOpen = 0;
    if (frame.faceLandmarks.length > 14) {
      const upperLip = frame.faceLandmarks[13];
      const lowerLip = frame.faceLandmarks[14];
      mouthOpen = clamp01((Math.abs(lowerLip.y - upperLip.y) / scale) * 6.0);
    }

    const optimalDistance = scale >= 0.1 && scale <= 0.46;

    return {
      timestamp: frame.timestamp,
      hasPose,
      shoulderWidth: scale,
      joints: this.joints,
      kineticEnergy: this.kineticEnergy,
      wingspan,
      handsHeight,
      torsoTilt,
      torsoTiltMagnitude: Math.abs(torsoTilt),
      handToHandDist,
      rightHandToHeadDist,
      leftHandToHeadDist,
      hipDrop,
      leftPinch,
      rightPinch,
      mouthOpen,
      zones: this.zones,
      calibrationChecklist: {
        head: head.visible,
        hands: lw.visible && rw.visible,
        hips: hips.visible,
        optimalDistance,
      },
    };
  }

  reset(): void {
    const names = Object.keys(this.filters) as JointName[];
    for (const name of names) {
      this.filters[name].reset();
      this.joints[name] = createEmptyJoint();
      this.prevAccel[name] = 0;
      this.prevSpeed[name] = 0;
    }
    this.zones = createInitialZones();
    this.lastTimestampMs = null;
    this.smoothedShoulderWidth = 0.18;
    this.shoulderInitialized = false;
    this.kineticEnergy = 0;
    this.baselineHipY = null;
  }
}
