import { describe, expect, it } from 'vitest';
import { generateIndustrialPattern } from '../audio/IndustrialGrooveEngine';
import { BodyMetricsProcessor } from '../kinematics/BodyMetrics';
import { OneEuroFilter } from '../kinematics/OneEuroFilter';
import { applyCurve, MappingEngine, mapRange } from '../mapping/MappingEngine';
import { getPresetsByCategory, PRESETS } from '../mapping/presets';
import { ScaleQuantizer } from '../mapping/ScaleQuantizer';
import type { MappingRoute, Point3D, VisionFrameResult } from '../../types/engine.types';

function makePose(scale = 1, wristOffsetX = 0.25, visibility = 0.99): Point3D[] {
  const cx = 0.5;
  const cy = 0.5;
  const pts: Point3D[] = Array.from({ length: 33 }, () => ({
    x: cx,
    y: cy,
    z: 0,
    visibility: 0.99,
  }));

  const put = (idx: number, dx: number, dy: number, vis = 0.99) => {
    pts[idx] = { x: cx + dx * scale, y: cy + dy * scale, z: 0, visibility: vis };
  };

  put(0, 0, -0.3);
  put(11, -0.1, -0.16);
  put(12, 0.1, -0.16);
  put(13, -0.18, -0.05);
  put(14, 0.18, -0.05);
  put(15, -wristOffsetX, 0.02);
  put(16, wristOffsetX, 0.02, visibility);
  put(23, -0.07, 0.08);
  put(24, 0.07, 0.08);
  put(27, -0.08, 0.35);
  put(28, 0.08, 0.35);
  return pts;
}

function makeFrame(timestamp: number, poseLandmarks: Point3D[]): VisionFrameResult {
  return {
    timestamp,
    poseLandmarks,
    worldLandmarks: poseLandmarks,
    leftHandLandmarks: [],
    rightHandLandmarks: [],
    faceLandmarks: [],
  };
}

describe('OneEuroFilter', () => {
  it('suaviza jitter en reposo y responde rápido a saltos grandes', () => {
    const filter = new OneEuroFilter(1.2, 0.05, 1.0);
    // Estabilizar en 0.5 con jitter de +-0.015
    const jitterSamples: number[] = [];
    for (let i = 0; i < 30; i++) {
      const noisy = 0.5 + (i % 2 === 0 ? 0.015 : -0.015);
      jitterSamples.push(filter.filter(noisy, 1 / 60));
    }
    const lastJitterDiff = Math.abs(jitterSamples[jitterSamples.length - 1] - 0.5);
    expect(lastJitterDiff).toBeLessThan(0.012);

    // Salto rápido a 0.9 (8 frames ~ 133 ms)
    let stepped = 0.5;
    for (let i = 0; i < 8; i++) {
      stepped = filter.filter(0.9, 1 / 60);
    }
    expect(stepped).toBeGreaterThan(0.75);
  });

  it('maneja dt <= 0 sin producir NaN', () => {
    const filter = new OneEuroFilter();
    expect(filter.filter(0.4, 1 / 60)).toBe(0.4);
    expect(filter.filter(0.8, 0)).toBe(0.4);
    expect(filter.filter(0.8, -0.1)).toBe(0.4);
  });
});

describe('BodyMetricsProcessor', () => {
  it('converge a energía 0 en quietud', () => {
    const proc = new BodyMetricsProcessor();
    let t = 0;
    let snap = proc.process(makeFrame(t, makePose(1, 0.25)), 1);
    // Generar movimiento inicial
    t += 16;
    snap = proc.process(makeFrame(t, makePose(1, 0.42)), 1);
    expect(snap.kineticEnergy).toBeGreaterThan(0.05);

    // Mantener quietud durante 2.4 segundos
    for (let i = 0; i < 145; i++) {
      t += 16.67;
      snap = proc.process(makeFrame(t, makePose(1, 0.42)), 1);
    }
    expect(snap.kineticEnergy).toBeLessThan(0.02);
  });

  it('mantiene invariancia de distancia para wingspan al escalar el cuerpo', () => {
    const procNear = new BodyMetricsProcessor();
    const procFar = new BodyMetricsProcessor();

    const nearSnap = procNear.process(makeFrame(16, makePose(1.5, 0.28)), 1);
    const farSnap = procFar.process(makeFrame(16, makePose(0.65, 0.28)), 1);

    expect(Math.abs(nearSnap.wingspan - farSnap.wingspan)).toBeLessThan(0.08);
  });

  it('congela la posición y decae velocidad si visibility < 0.5', () => {
    const proc = new BodyMetricsProcessor();
    const first = proc.process(makeFrame(16, makePose(1, 0.25, 0.95)), 1);
    const occluded = proc.process(makeFrame(32, makePose(1, 0.49, 0.2)), 1);

    expect(occluded.joints.rightWrist.visible).toBe(false);
    expect(occluded.joints.rightWrist.x).toBeCloseTo(first.joints.rightWrist.x, 4);
  });
});

describe('ScaleQuantizer', () => {
  it('cuantiza valores [0..1] a notas válidas de A minor pentatonic, D dorian y F hirajoshi', () => {
    const q = new ScaleQuantizer('A', 'minor pentatonic');
    const nLow = q.quantizeNormalized(0, 3, 5);
    const nHigh = q.quantizeNormalized(1, 3, 5);
    expect(['A', 'C', 'D', 'E', 'G']).toContain(nLow.note.replace(/\d+/, ''));
    expect(nHigh.freq).toBeGreaterThan(nLow.freq);

    q.setScale('D', 'dorian');
    const chord = q.getChordNotes(0.25, 3, 3);
    expect(chord).toHaveLength(3);

    q.setScale('F', 'hirajoshi');
    const hNote = q.quantizeNormalized(0.5, 3, 5);
    expect(['F', 'G', 'Ab', 'C', 'Db']).toContain(hNote.note.replace(/\d+/, ''));

    q.setScale('E', 'locrian');
    const subHz = q.getRootSubFrequency(1);
    expect(subHz).toBeGreaterThanOrEqual(34);
    expect(subHz).toBeLessThanOrEqual(65);
  });
});

describe('IndustrialGrooveEngine & Presets', () => {
  it('genera patrones de 16 pasos con bombos, rumble sidechain y mutación por semilla', () => {
    const midiPool = [41, 42, 44, 46, 48, 49, 51];
    for (const style of ['bunker-152', 'schranz-156', 'acid-999', 'ritual-snts'] as const) {
      const p1 = generateIndustrialPattern(style, 1, midiPool);
      const p2 = generateIndustrialPattern(style, 2, midiPool);

      expect(p1.kick).toHaveLength(16);
      expect(p1.rumblePump).toHaveLength(16);
      expect(p1.acidMidi).toHaveLength(16);
      expect(p1.kick[0]).toBe(1.0);
      expect(p1.rumblePump.some((v) => v > 0.5)).toBe(true);
      expect(JSON.stringify(p1)).not.toBe(JSON.stringify(p2));
    }
  });

  it('expone 4 presets Hard Industrial Techno y 4 presets VNS con rutas válidas', () => {
    const industrial = getPresetsByCategory('industrial');
    const vns = getPresetsByCategory('vns');
    expect(industrial).toHaveLength(4);
    expect(vns).toHaveLength(4);

    const ids = new Set(PRESETS.map((p) => p.id));
    expect(ids.size).toBe(8);
    for (const preset of PRESETS) {
      expect(preset.routes.length).toBeGreaterThan(0);
    }
  });
});

describe('MappingEngine', () => {
  it('aplica deadzone y curvas correctamente', () => {
    expect(applyCurve(0.5, 'linear')).toBe(0.5);
    expect(applyCurve(0.5, 'exponential')).toBe(0.25);
    expect(applyCurve(0.25, 'logarithmic')).toBe(0.5);
    expect(applyCurve(0.5, 's-curve')).toBe(0.5);

    const clamped = mapRange(0.02, [0.05, 0.85], [200, 2000], 'linear');
    expect(clamped.scaled).toBe(200);
  });

  it('respeta histéresis de flanco ascendente y cooldown de 120 ms', () => {
    const engine = new MappingEngine(new ScaleQuantizer('D', 'dorian'));
    const route: MappingRoute = {
      id: 'test-trig',
      label: 'Test',
      enabled: true,
      source: 'rightWrist.speed',
      target: 'perc.snare',
      mode: 'trigger',
      inputRange: [0.2, 1.0],
      outputRange: [0.3, 1.0],
      curve: 'linear',
      threshold: 0.65,
      cooldownMs: 120,
    };

    // Primer cruce sobre umbral -> dispara
    expect(engine.evaluateRouteTrigger(route, 0.8, 100)).not.toBeNull();
    // Sigue sobre umbral -> NO dispara de nuevo
    expect(engine.evaluateRouteTrigger(route, 0.85, 130)).toBeNull();
    // Baja por debajo de histéresis (0.65 * 0.75 = 0.4875) pero dentro de cooldown (< 220ms) -> NO dispara
    expect(engine.evaluateRouteTrigger(route, 0.3, 150)).toBeNull();
    expect(engine.evaluateRouteTrigger(route, 0.8, 180)).toBeNull();
    // Baja de histéresis y pasa cooldown -> vuelve a disparar
    expect(engine.evaluateRouteTrigger(route, 0.3, 230)).toBeNull();
    expect(engine.evaluateRouteTrigger(route, 0.82, 240)).not.toBeNull();
  });
});
