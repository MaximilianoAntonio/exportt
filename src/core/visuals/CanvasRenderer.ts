import {
  SPATIAL_ZONES,
  type BodyMetricsSnapshot,
  type MotionGridSnapshot,
  type Point3D,
  type VisualCue,
  type VisualMode,
} from '../../types/engine.types';

const POSE_BONES: [number, number][] = [
  [11, 12],
  [11, 23],
  [12, 24],
  [23, 24],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
  [15, 17],
  [15, 19],
  [16, 18],
  [16, 20],
  [27, 29],
  [27, 31],
  [28, 30],
  [28, 32],
];

interface TrailPoint {
  x: number;
  y: number;
  energy: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export class CanvasRenderer {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private logicalWidth = 1280;
  private logicalHeight = 720;
  private dpr = 1;

  private readonly trails: Record<'leftWrist' | 'rightWrist' | 'head', TrailPoint[]> = {
    leftWrist: [],
    rightWrist: [],
    head: [],
  };
  private particles: Particle[] = [];
  private cues: VisualCue[] = [];
  private nextCueId = 1;
  private reducedMotion = false;

  attach(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.updateSize();

    if (typeof window !== 'undefined' && window.matchMedia) {
      this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.updateSize());
      this.resizeObserver.observe(canvas);
    }
  }

  private updateSize(): void {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.logicalWidth = rect.width;
    this.logicalHeight = rect.height;
    this.canvas.width = Math.round(rect.width * this.dpr);
    this.canvas.height = Math.round(rect.height * this.dpr);
  }

  addCue(x: number, y: number, label: string, color = '#f59e0b'): void {
    this.cues.push({
      id: this.nextCueId++,
      x,
      y,
      label,
      color,
      radius: 10,
      alpha: 0.95,
    });
    if (this.cues.length > 18) {
      this.cues.shift();
    }
  }

  render(params: {
    mode: VisualMode;
    video: HTMLVideoElement | null;
    useCameraVideo: boolean;
    poseLandmarks: Point3D[];
    leftHandLandmarks: Point3D[];
    rightHandLandmarks: Point3D[];
    metrics: BodyMetricsSnapshot;
    motion: MotionGridSnapshot;
    fftData: Float32Array;
    waveformData: Float32Array;
  }): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const w = this.logicalWidth;
    const h = this.logicalHeight;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Calcular caja cover para alinear video y landmarks sin distorsión
    const box = this.computeStageBox(params.video, params.useCameraVideo, w, h);

    // Fondo base
    ctx.fillStyle = params.mode === 'rokeby-void' || params.mode === 'performance' ? '#050507' : '#09090b';
    ctx.fillRect(0, 0, w, h);

    // Video espejado si corresponde
    if (params.useCameraVideo && params.video && params.video.readyState >= 2) {
      const videoAlpha =
        params.mode === 'analytic'
          ? 0.44
          : params.mode === 'spatial-zones'
            ? 0.24
            : params.mode === 'performance'
              ? 0.1
              : 0;

      if (videoAlpha > 0) {
        ctx.save();
        ctx.globalAlpha = videoAlpha;
        ctx.translate(box.x + box.w, box.y);
        ctx.scale(-1, 1);
        ctx.drawImage(params.video, 0, 0, box.w, box.h);
        ctx.restore();
      }
    }

    // Capa MotionGrid (sutil en analytic, luminosa en rokeby-void)
    if (params.mode === 'rokeby-void' || params.mode === 'analytic') {
      this.drawMotionGrid(ctx, params.motion, box, params.mode === 'rokeby-void' ? 0.55 : 0.2);
    }

    // Capa Zonas Espaciales
    if (params.mode === 'spatial-zones') {
      this.drawSpatialZones(ctx, params.metrics, box);
    }

    // Estelas cinéticas y partículas
    this.updateAndDrawTrails(ctx, params.metrics, box, params.mode);
    if (params.mode === 'rokeby-void' || params.mode === 'performance') {
      this.updateAndDrawParticles(ctx, params.metrics, params.fftData, box);
      this.drawWaveformHorizon(ctx, params.waveformData, params.metrics.kineticEnergy, w, h);
    }

    // Esqueleto y vectores de velocidad
    if (params.poseLandmarks.length > 0 && params.mode !== 'rokeby-void') {
      this.drawSkeleton(
        ctx,
        params.poseLandmarks,
        params.leftHandLandmarks,
        params.rightHandLandmarks,
        params.metrics,
        box,
        params.mode === 'performance' ? 0.45 : 0.92
      );
    } else if (params.poseLandmarks.length > 0 && params.mode === 'rokeby-void') {
      this.drawSkeleton(
        ctx,
        params.poseLandmarks,
        params.leftHandLandmarks,
        params.rightHandLandmarks,
        params.metrics,
        box,
        0.22
      );
    }

    // Anillos de disparo / triggers
    this.updateAndDrawCues(ctx, box);

    ctx.restore();
  }

  private computeStageBox(
    video: HTMLVideoElement | null,
    useCameraVideo: boolean,
    w: number,
    h: number
  ): { x: number; y: number; w: number; h: number } {
    const srcW = useCameraVideo && video && video.videoWidth > 0 ? video.videoWidth : 640;
    const srcH = useCameraVideo && video && video.videoHeight > 0 ? video.videoHeight : 480;
    const srcRatio = srcW / srcH;
    const dstRatio = w / h;

    if (dstRatio > srcRatio) {
      const drawW = w;
      const drawH = w / srcRatio;
      return { x: 0, y: (h - drawH) * 0.5, w: drawW, h: drawH };
    }
    const drawH = h;
    const drawW = h * srcRatio;
    return { x: (w - drawW) * 0.5, y: 0, w: drawW, h: drawH };
  }

  private drawMotionGrid(
    ctx: CanvasRenderingContext2D,
    motion: MotionGridSnapshot,
    box: { x: number; y: number; w: number; h: number },
    maxAlpha: number
  ): void {
    const cellW = box.w / motion.cols;
    const cellH = box.h / motion.rows;

    for (let row = 0; row < motion.rows; row++) {
      for (let col = 0; col < motion.cols; col++) {
        const val = motion.cells[row * motion.cols + col];
        if (val < 0.06) continue;
        ctx.fillStyle = `rgba(245, 158, 11, ${(val * maxAlpha).toFixed(3)})`;
        ctx.fillRect(box.x + col * cellW + 1, box.y + row * cellH + 1, cellW - 2, cellH - 2);
      }
    }
  }

  private drawSpatialZones(
    ctx: CanvasRenderingContext2D,
    metrics: BodyMetricsSnapshot,
    box: { x: number; y: number; w: number; h: number }
  ): void {
    ctx.save();
    ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif';
    ctx.textBaseline = 'top';

    for (const def of SPATIAL_ZONES) {
      const state = metrics.zones[def.id];
      const zx = box.x + def.bounds.xMin * box.w;
      const zy = box.y + def.bounds.yMin * box.h;
      const zw = (def.bounds.xMax - def.bounds.xMin) * box.w;
      const zh = (def.bounds.yMax - def.bounds.yMin) * box.h;

      const fillAlpha = state.active ? 0.22 + state.energy * 0.25 : 0.05 + state.energy * 0.14;
      ctx.fillStyle = this.hexToRgba(def.color, fillAlpha);
      ctx.strokeStyle = this.hexToRgba(def.color, state.active ? 0.9 : 0.32);
      ctx.lineWidth = state.active ? 2 : 1;

      ctx.beginPath();
      ctx.roundRect(zx, zy, zw, zh, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = this.hexToRgba('#f4f4f5', state.active ? 0.95 : 0.65);
      ctx.fillText(def.label, zx + 10, zy + 10);
    }
    ctx.restore();
  }

  private drawSkeleton(
    ctx: CanvasRenderingContext2D,
    pose: Point3D[],
    leftHand: Point3D[],
    rightHand: Point3D[],
    metrics: BodyMetricsSnapshot,
    box: { x: number; y: number; w: number; h: number },
    opacity: number
  ): void {
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = 'rgba(228, 228, 231, 0.72)';

    for (const [aIdx, bIdx] of POSE_BONES) {
      const a = pose[aIdx];
      const b = pose[bIdx];
      if (!a || !b || a.visibility < 0.45 || b.visibility < 0.45) continue;
      ctx.beginPath();
      ctx.moveTo(box.x + a.x * box.w, box.y + a.y * box.h);
      ctx.lineTo(box.x + b.x * box.w, box.y + b.y * box.h);
      ctx.stroke();
    }

    // Puntos de articulación
    for (let i = 0; i < pose.length; i++) {
      const p = pose[i];
      if (!p || p.visibility < 0.45) continue;
      const isWrist = i === 15 || i === 16;
      const isHead = i === 0;
      ctx.fillStyle = isWrist ? '#f59e0b' : isHead ? '#38bdf8' : '#e4e4e7';
      ctx.beginPath();
      ctx.arc(box.x + p.x * box.w, box.y + p.y * box.h, isWrist ? 5 : 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Manos Holistic si están presentes
    for (const hand of [leftHand, rightHand]) {
      if (hand.length < 21) continue;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.85)';
      for (const pt of hand) {
        ctx.beginPath();
        ctx.arc(box.x + pt.x * box.w, box.y + pt.y * box.h, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Vectores de velocidad en muñecas
    for (const wrist of [metrics.joints.leftWrist, metrics.joints.rightWrist]) {
      if (!wrist.visible || wrist.speed < 0.05) continue;
      const sx = box.x + wrist.x * box.w;
      const sy = box.y + wrist.y * box.h;
      const scaleVec = 26;
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + wrist.vx * scaleVec, sy + wrist.vy * scaleVec);
      ctx.stroke();
    }

    ctx.restore();
  }

  private updateAndDrawTrails(
    ctx: CanvasRenderingContext2D,
    metrics: BodyMetricsSnapshot,
    box: { x: number; y: number; w: number; h: number },
    mode: VisualMode
  ): void {
    const keys: ('leftWrist' | 'rightWrist' | 'head')[] = ['leftWrist', 'rightWrist', 'head'];
    const maxLen = this.reducedMotion ? 6 : mode === 'rokeby-void' ? 28 : 16;

    for (const key of keys) {
      const j = metrics.joints[key];
      const list = this.trails[key];
      if (j.visible && metrics.hasPose) {
        list.push({
          x: box.x + j.x * box.w,
          y: box.y + j.y * box.h,
          energy: Math.max(0.15, j.speed),
        });
      }
      if (list.length > maxLen) {
        list.shift();
      }
      if (list.length < 2) continue;

      const baseColor = key === 'rightWrist' ? '#f59e0b' : key === 'leftWrist' ? '#38bdf8' : '#a1a1aa';
      for (let i = 1; i < list.length; i++) {
        const prev = list[i - 1];
        const curr = list[i];
        const progress = i / list.length;
        ctx.strokeStyle = this.hexToRgba(baseColor, progress * (mode === 'rokeby-void' ? 0.85 : 0.45));
        ctx.lineWidth = 1.5 + progress * curr.energy * 6;
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(curr.x, curr.y);
        ctx.stroke();
      }
    }
  }

  private updateAndDrawParticles(
    ctx: CanvasRenderingContext2D,
    metrics: BodyMetricsSnapshot,
    fftData: Float32Array,
    box: { x: number; y: number; w: number; h: number }
  ): void {
    if (this.reducedMotion) return;

    let bassBoost = 0;
    if (fftData.length > 6) {
      const avgDb = (fftData[0] + fftData[1] + fftData[2] + fftData[3]) / 4;
      bassBoost = Math.max(0, Math.min(1, (avgDb + 90) / 65));
    }

    if (metrics.hasPose && metrics.kineticEnergy > 0.08) {
      for (const limb of [metrics.joints.leftWrist, metrics.joints.rightWrist]) {
        if (!limb.visible || limb.speed < 0.12) continue;
        const count = limb.speed > 0.45 ? 3 : 1;
        for (let i = 0; i < count; i++) {
          this.particles.push({
            x: box.x + limb.x * box.w,
            y: box.y + limb.y * box.h,
            vx: limb.vx * 18 + (Math.random() - 0.5) * 2.4,
            vy: limb.vy * 18 + (Math.random() - 0.5) * 2.4,
            life: 1,
            maxLife: 0.55 + Math.random() * 0.45,
            size: 1.8 + limb.speed * 3.5 + bassBoost * 2.5,
            color: limb === metrics.joints.rightWrist ? '#f59e0b' : '#38bdf8',
          });
        }
      }
    }

    if (this.particles.length > 220) {
      this.particles.splice(0, this.particles.length - 220);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * 0.08;
      p.y += p.vy * 0.08;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= 0.022 / p.maxLife;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      ctx.fillStyle = this.hexToRgba(p.color, p.life * 0.8);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawWaveformHorizon(
    ctx: CanvasRenderingContext2D,
    waveform: Float32Array,
    kineticEnergy: number,
    w: number,
    h: number
  ): void {
    if (waveform.length === 0) return;
    const baseY = h * 0.88;
    const amp = 24 + kineticEnergy * 48;

    ctx.save();
    ctx.strokeStyle = `rgba(245, 158, 11, ${0.15 + kineticEnergy * 0.45})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < waveform.length; i++) {
      const x = (i / (waveform.length - 1)) * w;
      const y = baseY + waveform[i] * amp;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  private updateAndDrawCues(
    ctx: CanvasRenderingContext2D,
    box: { x: number; y: number; w: number; h: number }
  ): void {
    ctx.save();
    ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';

    for (let i = this.cues.length - 1; i >= 0; i--) {
      const c = this.cues[i];
      c.radius += this.reducedMotion ? 1 : 2.2;
      c.alpha -= 0.032;
      if (c.alpha <= 0) {
        this.cues.splice(i, 1);
        continue;
      }
      const cx = box.x + c.x * box.w;
      const cy = box.y + c.y * box.h;
      ctx.strokeStyle = this.hexToRgba(c.color, c.alpha);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, c.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = this.hexToRgba('#fafafa', c.alpha);
      ctx.fillText(c.label, cx, cy - c.radius - 6);
    }
    ctx.restore();
  }

  private hexToRgba(hex: string, alpha: number): string {
    const clean = hex.replace('#', '');
    const num = parseInt(clean, 16);
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
  }

  dispose(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.canvas = null;
    this.ctx = null;
  }
}
