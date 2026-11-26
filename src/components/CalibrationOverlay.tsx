import { CheckCircle2, Circle, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export function CalibrationOverlay() {
  const isCalibrating = useAppStore((s) => s.isCalibrating);
  const engineStatus = useAppStore((s) => s.engineStatus);
  const telemetry = useAppStore((s) => s.telemetry);
  const setCalibrating = useAppStore((s) => s.setCalibrating);

  if (!isCalibrating || engineStatus !== 'running') return null;

  const { head, hands, hips, optimalDistance } = telemetry.calibrationChecklist;

  const items = [
    { label: 'Cabeza visible', ok: head },
    { label: 'Ambas manos dentro del encuadre', ok: hands },
    { label: 'Cadera visible', ok: hips },
    { label: 'Distancia óptima (~1.8 – 2.5 m)', ok: optimalDistance },
  ];

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center p-4"
      aria-live="polite"
    >
      {/* Silueta guía central */}
      <svg
        viewBox="0 0 240 360"
        className="h-[min(62vh,26rem)] w-auto opacity-35"
        aria-hidden="true"
      >
        <circle
          cx="120"
          cy="56"
          r="26"
          fill="none"
          stroke={head ? '#34d399' : '#f59e0b'}
          strokeWidth="2"
          strokeDasharray="6 4"
        />
        <path
          d="M65 130 C65 98, 175 98, 175 130 L195 215 L170 218 L156 155 L154 250 L165 340 L134 340 L124 255 L116 255 L106 340 L75 340 L86 250 L84 155 L70 218 L45 215 Z"
          fill="none"
          stroke={telemetry.calibrationValid ? '#34d399' : '#e4e4e7'}
          strokeWidth="2"
          strokeDasharray="6 4"
        />
      </svg>

      {/* Tarjeta de estado de calibración */}
      <div className="pointer-events-auto absolute bottom-28 left-1/2 w-[min(92vw,24rem)] -translate-x-1/2 rounded-2xl border border-white/15 bg-zinc-950/90 p-4 shadow-xl backdrop-blur-md">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">Calibración Rápida</h2>
            <p className="text-xs text-zinc-400">
              Ubícate frente a la cámara hasta completar la silueta
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCalibrating(false)}
            aria-label="Omitir calibración"
            className="cursor-pointer rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-zinc-100 focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <ul className="mt-3 space-y-1.5 text-xs">
          {items.map((item) => (
            <li key={item.label} className="flex items-center gap-2">
              {item.ok ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
              ) : (
                <Circle className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
              )}
              <span className={item.ok ? 'text-zinc-100' : 'text-zinc-400'}>{item.label}</span>
            </li>
          ))}
        </ul>

        <div className="mt-3 flex items-center gap-3">
          <progress
            value={telemetry.calibrationProgress}
            max={100}
            className="h-1.5 flex-1 overflow-hidden rounded-full"
            aria-label="Progreso de calibración"
          />
          <span className="tabular-nums text-xs font-medium text-amber-400">
            {telemetry.calibrationProgress}%
          </span>
        </div>

        <button
          type="button"
          onClick={() => setCalibrating(false)}
          className="mt-3 w-full cursor-pointer rounded-lg border border-white/10 bg-zinc-900 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 focus-visible:ring-2 focus-visible:ring-amber-400"
        >
          Omitir calibración
        </button>
      </div>
    </div>
  );
}
