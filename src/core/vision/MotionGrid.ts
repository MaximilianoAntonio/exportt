import type { MotionGridSnapshot, Point3D } from '../../types/engine.types';

const GRID_COLS = 32;
const GRID_ROWS = 24;
const NOISE_FLOOR = 18; // umbral anti-ruido de sensor (0..255)

/**
 * Capa auxiliar estilo Very Nervous System (David Rokeby):
 * grilla de baja resolución (32x24) que detecta variación visual por píxel
 * para captar micro-gestos, telas o cabello independientemente del esqueleto.
 */
export class MotionGrid {
  private readonly cols = GRID_COLS;
  private readonly rows = GRID_ROWS;
  private readonly canvas: HTMLCanvasElement | null = null;
  private readonly ctx: CanvasRenderingContext2D | null = null;
  private prevLuma: Float32Array;
  private cells: Float32Array;

  constructor() {
    const size = this.cols * this.rows;
    this.prevLuma = new Float32Array(size);
    this.cells = new Float32Array(size);

    if (typeof document !== 'undefined') {
      this.canvas = document.createElement('canvas');
      this.canvas.width = this.cols;
      this.canvas.height = this.rows;
      this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    }
  }

  updateFromVideo(videoElement: HTMLVideoElement): MotionGridSnapshot {
    if (!this.ctx || videoElement.readyState < 2 || videoElement.videoWidth === 0) {
      return this.decayAndSummarize();
    }

    this.ctx.save();
    this.ctx.translate(this.cols, 0);
    this.ctx.scale(-1, 1);
    this.ctx.drawImage(videoElement, 0, 0, this.cols, this.rows);
    this.ctx.restore();

    const frame = this.ctx.getImageData(0, 0, this.cols, this.rows).data;
    const total = this.cols * this.rows;

    for (let i = 0; i < total; i++) {
      const offset = i * 4;
      const luma = 0.299 * frame[offset] + 0.587 * frame[offset + 1] + 0.114 * frame[offset + 2];
      const rawDiff = Math.abs(luma - this.prevLuma[i]);
      this.prevLuma[i] = luma;

      const cleanDiff = rawDiff > NOISE_FLOOR ? Math.min(1, (rawDiff - NOISE_FLOOR) / 68) : 0;
      this.cells[i] = Math.max(cleanDiff, this.cells[i] * 0.8);
    }

    return this.summarize();
  }

  /**
   * En modo simulador sin cámara, proyecta energía de movimiento alrededor de las extremidades.
   */
  updateFromPose(landmarks: Point3D[], kineticEnergy: number): MotionGridSnapshot {
    for (let i = 0; i < this.cells.length; i++) {
      this.cells[i] *= 0.82;
    }

    if (landmarks.length >= 29 && kineticEnergy > 0.02) {
      const activeIndices = [0, 13, 14, 15, 16, 27, 28];
      for (const idx of activeIndices) {
        const pt = landmarks[idx];
        if (!pt || pt.visibility < 0.5) continue;
        const cx = Math.floor(pt.x * this.cols);
        const cy = Math.floor(pt.y * this.rows);
        const radius = 2;
        for (let dy = -radius; dy <= radius; dy++) {
          for (let dx = -radius; dx <= radius; dx++) {
            const x = cx + dx;
            const y = cy + dy;
            if (x < 0 || x >= this.cols || y < 0 || y >= this.rows) continue;
            const dist = Math.hypot(dx, dy);
            if (dist <= radius) {
              const boost = kineticEnergy * (1 - dist / (radius + 0.5));
              const cellIdx = y * this.cols + x;
              this.cells[cellIdx] = Math.min(1, Math.max(this.cells[cellIdx], boost));
            }
          }
        }
      }
    }

    return this.summarize();
  }

  private decayAndSummarize(): MotionGridSnapshot {
    for (let i = 0; i < this.cells.length; i++) {
      this.cells[i] *= 0.82;
    }
    return this.summarize();
  }

  private summarize(): MotionGridSnapshot {
    const halfCols = this.cols / 2;
    const halfRows = this.rows / 2;
    let sumGlobal = 0;
    let sumTL = 0;
    let sumTR = 0;
    let sumBL = 0;
    let sumBR = 0;
    let sumCenter = 0;
    let centerCount = 0;

    const quarter = (this.cols * this.rows) / 4;

    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const v = this.cells[y * this.cols + x];
        sumGlobal += v;
        if (y < halfRows) {
          if (x < halfCols) sumTL += v;
          else sumTR += v;
        } else {
          if (x < halfCols) sumBL += v;
          else sumBR += v;
        }

        if (x >= 10 && x <= 21 && y >= 7 && y <= 16) {
          sumCenter += v;
          centerCount++;
        }
      }
    }

    const gain = 2.6;
    return {
      cols: this.cols,
      rows: this.rows,
      cells: this.cells,
      globalMotion: Math.min(1, (sumGlobal / this.cells.length) * gain),
      topLeft: Math.min(1, (sumTL / quarter) * gain),
      topRight: Math.min(1, (sumTR / quarter) * gain),
      bottomLeft: Math.min(1, (sumBL / quarter) * gain),
      bottomRight: Math.min(1, (sumBR / quarter) * gain),
      center: Math.min(1, (sumCenter / Math.max(1, centerCount)) * gain),
    };
  }

  reset(): void {
    this.prevLuma.fill(0);
    this.cells.fill(0);
  }
}
