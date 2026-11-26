import type { Point3D, VisionFrameResult } from '../../types/engine.types';

/**
 * Fuente corporal simulada interactiva para probar el sistema sin webcam
 * usando el puntero del mouse o un movimiento armónico autónomo suave.
 */
export class SimulatedBodySource {
  private pointerActive = false;
  private pointerX = 0.72;
  private pointerY = 0.44;
  private smoothX = 0.72;
  private smoothY = 0.44;
  private burstEnergy = 0;
  private lastPointerMoveMs = 0;

  setPointer(normX: number, normY: number): void {
    this.pointerX = Math.max(0.05, Math.min(0.95, normX));
    this.pointerY = Math.max(0.05, Math.min(0.95, normY));
    this.pointerActive = true;
    this.lastPointerMoveMs = performance.now();
  }

  triggerImpulse(): void {
    this.burstEnergy = 1;
    this.lastPointerMoveMs = performance.now();
  }

  clearPointer(): void {
    this.pointerActive = false;
  }

  generateFrame(nowMs: number): VisionFrameResult {
    const t = nowMs * 0.001;
    const isInteractive = this.pointerActive && nowMs - this.lastPointerMoveMs < 6000;

    if (isInteractive) {
      this.smoothX += (this.pointerX - this.smoothX) * 0.25;
      this.smoothY += (this.pointerY - this.smoothY) * 0.25;
    } else {
      // Danza armónica sutil cuando no hay interacción directa
      this.smoothX = 0.72 + Math.sin(t * 1.1) * 0.14;
      this.smoothY = 0.44 + Math.cos(t * 0.85) * 0.16;
    }

    this.burstEnergy *= 0.86;

    const landmarks: Point3D[] = Array.from({ length: 33 }, () => ({
      x: 0.5,
      y: 0.5,
      z: 0,
      visibility: 0.95,
    }));

    const torsoShiftX = (this.smoothX - 0.5) * 0.14;
    const bobY = Math.sin(t * 1.4) * 0.015 + this.burstEnergy * 0.04;

    const headX = 0.5 + torsoShiftX * 0.6;
    const headY = 0.2 + bobY;

    const leftShoulderX = 0.41 + torsoShiftX * 0.4;
    const rightShoulderX = 0.59 + torsoShiftX * 0.4;
    const shoulderY = 0.34 + bobY;

    const leftHipX = 0.43 + torsoShiftX * 0.2;
    const rightHipX = 0.57 + torsoShiftX * 0.2;
    const hipY = 0.58 + bobY;

    // Mano derecha sigue al puntero; mano izquierda responde en contrapunto expresivo
    const rightWristX = this.smoothX;
    const rightWristY = this.smoothY - this.burstEnergy * 0.12;

    const leftWristX = isInteractive
      ? Math.max(0.06, Math.min(0.48, 0.92 - this.smoothX))
      : 0.26 + Math.cos(t * 0.95) * 0.12;
    const leftWristY = isInteractive
      ? Math.max(0.12, Math.min(0.75, 0.86 - this.smoothY * 0.7))
      : 0.46 + Math.sin(t * 1.2) * 0.15;

    const leftElbowX = (leftShoulderX + leftWristX) * 0.5 - 0.03;
    const leftElbowY = (shoulderY + leftWristY) * 0.5 + 0.04;
    const rightElbowX = (rightShoulderX + rightWristX) * 0.5 + 0.03;
    const rightElbowY = (shoulderY + rightWristY) * 0.5 + 0.04;

    const assign = (idx: number, x: number, y: number, z = 0) => {
      landmarks[idx] = { x, y, z, visibility: 0.98 };
    };

    // Cabeza y rostro básico
    assign(0, headX, headY, -0.1);
    assign(2, headX - 0.02, headY - 0.01, -0.1);
    assign(5, headX + 0.02, headY - 0.01, -0.1);
    assign(7, headX - 0.04, headY, -0.05);
    assign(8, headX + 0.04, headY, -0.05);
    assign(9, headX - 0.015, headY + 0.025, -0.1);
    assign(10, headX + 0.015, headY + 0.025, -0.1);

    // Torso superior
    assign(11, leftShoulderX, shoulderY, 0);
    assign(12, rightShoulderX, shoulderY, 0);
    assign(13, leftElbowX, leftElbowY, -0.05);
    assign(14, rightElbowX, rightElbowY, -0.05);
    assign(15, leftWristX, leftWristY, -0.12);
    assign(16, rightWristX, rightWristY, -0.12);
    assign(17, leftWristX - 0.02, leftWristY + 0.02, -0.12);
    assign(18, rightWristX + 0.02, rightWristY + 0.02, -0.12);
    assign(19, leftWristX - 0.015, leftWristY - 0.02, -0.12);
    assign(20, rightWristX + 0.015, rightWristY - 0.02, -0.12);

    // Caderas y piernas
    assign(23, leftHipX, hipY, 0);
    assign(24, rightHipX, hipY, 0);
    assign(25, leftHipX - 0.02, 0.74 + bobY * 0.5, 0);
    assign(26, rightHipX + 0.02, 0.74 + bobY * 0.5, 0);
    assign(27, leftHipX - 0.03, 0.9 + this.burstEnergy * 0.03, 0);
    assign(28, rightHipX + 0.03, 0.9 - this.burstEnergy * 0.06, 0);
    assign(29, leftHipX - 0.04, 0.93, 0.02);
    assign(30, rightHipX + 0.04, 0.93, 0.02);
    assign(31, leftHipX - 0.01, 0.94, -0.03);
    assign(32, rightHipX + 0.01, 0.94, -0.03);

    return {
      timestamp: nowMs,
      poseLandmarks: landmarks,
      worldLandmarks: landmarks.map((p) => ({
        x: (p.x - 0.5) * 1.6,
        y: (p.y - 0.5) * 1.6,
        z: p.z,
        visibility: p.visibility,
      })),
      leftHandLandmarks: [],
      rightHandLandmarks: [],
      faceLandmarks: [],
    };
  }
}
