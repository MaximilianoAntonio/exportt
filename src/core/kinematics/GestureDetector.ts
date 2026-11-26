import type { BodyMetricsSnapshot, GestureEvents } from '../../types/engine.types';

interface TriggerChannelState {
  armed: boolean;
  lastTriggerMs: number;
}

/**
 * Detector de impulsos con histéresis y cooldown mínimo para evitar disparos repetidos.
 */
export class GestureDetector {
  private readonly channels: Record<keyof GestureEvents, TriggerChannelState> = {
    rightSlash: { armed: true, lastTriggerMs: -Infinity },
    leftSlash: { armed: true, lastTriggerMs: -Infinity },
    clap: { armed: true, lastTriggerMs: -Infinity },
    stomp: { armed: true, lastTriggerMs: -Infinity },
    rightPinchTrigger: { armed: true, lastTriggerMs: -Infinity },
    leftPinchTrigger: { armed: true, lastTriggerMs: -Infinity },
  };

  private prevHandDist = 1;

  detect(metrics: BodyMetricsSnapshot, nowMs: number): GestureEvents {
    const events: GestureEvents = {
      rightSlash: 0,
      leftSlash: 0,
      clap: 0,
      stomp: 0,
      rightPinchTrigger: 0,
      leftPinchTrigger: 0,
    };

    if (!metrics.hasPose) {
      return events;
    }

    const rw = metrics.joints.rightWrist;
    const lw = metrics.joints.leftWrist;
    const la = metrics.joints.leftAnkle;
    const ra = metrics.joints.rightAnkle;

    // 1. Corte rápido (Slash) mano derecha / izquierda
    events.rightSlash = this.evalChannel(
      'rightSlash',
      rw.visible ? rw.speed * 0.65 + rw.acceleration * 0.45 : 0,
      0.56,
      0.34,
      130,
      nowMs
    );

    events.leftSlash = this.evalChannel(
      'leftSlash',
      lw.visible ? lw.speed * 0.65 + lw.acceleration * 0.45 : 0,
      0.56,
      0.34,
      130,
      nowMs
    );

    // 2. Palma (Clap): manos acercándose rápidamente a corta distancia
    const closingRate = Math.max(0, this.prevHandDist - metrics.handToHandDist);
    this.prevHandDist = metrics.handToHandDist;
    const clapScore =
      rw.visible && lw.visible && metrics.handToHandDist < 0.22
        ? Math.min(1, (1 - metrics.handToHandDist / 0.22) * 0.6 + closingRate * 6)
        : 0;

    events.clap = this.evalChannel('clap', clapScore, 0.58, 0.25, 220, nowMs);

    // 3. Pisada / descenso brusco (Stomp)
    const stompScore = Math.max(
      metrics.hipDrop * 0.8 + metrics.joints.hips.speed * 0.4,
      la.visible ? la.acceleration * 0.9 : 0,
      ra.visible ? ra.acceleration * 0.9 : 0
    );
    events.stomp = this.evalChannel('stomp', stompScore, 0.54, 0.28, 180, nowMs);

    // 4. Pinza de dedos (Holistic)
    events.rightPinchTrigger = this.evalChannel(
      'rightPinchTrigger',
      metrics.rightPinch,
      0.78,
      0.45,
      140,
      nowMs
    );
    events.leftPinchTrigger = this.evalChannel(
      'leftPinchTrigger',
      metrics.leftPinch,
      0.78,
      0.45,
      140,
      nowMs
    );

    return events;
  }

  private evalChannel(
    key: keyof GestureEvents,
    signal: number,
    highThreshold: number,
    lowThreshold: number,
    cooldownMs: number,
    nowMs: number
  ): number {
    const ch = this.channels[key];

    if (!ch.armed) {
      if (signal <= lowThreshold) {
        ch.armed = true;
      }
      return 0;
    }

    if (signal >= highThreshold && nowMs - ch.lastTriggerMs >= cooldownMs) {
      ch.armed = false;
      ch.lastTriggerMs = nowMs;
      return Math.min(1, Math.max(0.25, signal));
    }

    return 0;
  }

  reset(): void {
    for (const ch of Object.values(this.channels)) {
      ch.armed = true;
      ch.lastTriggerMs = -Infinity;
    }
    this.prevHandDist = 1;
  }
}
