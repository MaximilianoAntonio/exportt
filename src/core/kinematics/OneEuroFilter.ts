/**
 * Filtro 1€ (Casiez et al., 2012) para suavizar coordenadas de MediaPipe
 * eliminando el temblor en reposo sin añadir latencia en movimientos rápidos.
 */
export class OneEuroFilter {
  private readonly minCutoff: number;
  private readonly beta: number;
  private readonly dCutoff: number;

  private xPrev: number | null = null;
  private dxPrev = 0;

  constructor(minCutoff = 1.3, beta = 0.045, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
  }

  private alpha(dt: number, cutoff: number): number {
    const tau = 1.0 / (2.0 * Math.PI * cutoff);
    return 1.0 / (1.0 + tau / dt);
  }

  filter(value: number, dtSeconds: number): number {
    if (this.xPrev === null) {
      this.xPrev = value;
      this.dxPrev = 0;
      return value;
    }

    if (dtSeconds <= 0 || !Number.isFinite(dtSeconds)) {
      return this.xPrev;
    }

    // Si hubo pausa larga (ej. pestaña en segundo plano), reiniciar suavizado limpio
    if (dtSeconds > 0.5) {
      this.xPrev = value;
      this.dxPrev = 0;
      return value;
    }

    const dx = (value - this.xPrev) / dtSeconds;
    const alphaD = this.alpha(dtSeconds, this.dCutoff);
    const dxHat = alphaD * dx + (1 - alphaD) * this.dxPrev;

    const cutoff = this.minCutoff + this.beta * Math.abs(dxHat);
    const alphaX = this.alpha(dtSeconds, cutoff);
    const xHat = alphaX * value + (1 - alphaX) * this.xPrev;

    this.xPrev = xHat;
    this.dxPrev = dxHat;
    return xHat;
  }

  reset(): void {
    this.xPrev = null;
    this.dxPrev = 0;
  }
}

export class OneEuroFilter3D {
  private readonly fx: OneEuroFilter;
  private readonly fy: OneEuroFilter;
  private readonly fz: OneEuroFilter;

  constructor(minCutoff = 1.3, beta = 0.045, dCutoff = 1.0) {
    this.fx = new OneEuroFilter(minCutoff, beta, dCutoff);
    this.fy = new OneEuroFilter(minCutoff, beta, dCutoff);
    this.fz = new OneEuroFilter(minCutoff, beta, dCutoff);
  }

  filter(x: number, y: number, z: number, dtSeconds: number): [number, number, number] {
    return [
      this.fx.filter(x, dtSeconds),
      this.fy.filter(y, dtSeconds),
      this.fz.filter(z, dtSeconds),
    ];
  }

  reset(): void {
    this.fx.reset();
    this.fy.reset();
    this.fz.reset();
  }
}
