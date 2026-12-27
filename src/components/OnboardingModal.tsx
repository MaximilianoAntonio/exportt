import { Camera, Cpu, ShieldCheck, Sparkles, Volume2 } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { coreEngine } from '../core/CoreEngine';
import { useAppStore } from '../store/useAppStore';

export function OnboardingModal() {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const engineStatus = useAppStore((s) => s.engineStatus);
  const errorMessage = useAppStore((s) => s.errorMessage);

  const shouldShow =
    engineStatus === 'idle' || engineStatus === 'starting' || engineStatus === 'error';

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (shouldShow && !dialog.open) {
      dialog.showModal();
    } else if (!shouldShow && dialog.open) {
      dialog.close();
    }
  }, [shouldShow]);

  const isStarting = engineStatus === 'starting';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => e.preventDefault()}
      {...({ closedby: 'none' } as Record<string, string>)}
      className="m-auto w-[min(92vw,36rem)] rounded-2xl border border-white/10 bg-zinc-950/95 p-6 text-zinc-100 shadow-2xl"
    >
      <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <p className="text-xs font-medium tracking-wider text-amber-400 uppercase">
            Hard Industrial Techno · Very Nervous System
          </p>
          <h1 id={titleId} className="mt-1 text-2xl font-semibold tracking-tight text-zinc-50">
            exportt
          </h1>
        </div>
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
          <Sparkles className="h-5 w-5" aria-hidden="true" />
        </div>
      </div>

      <p className="mt-4 text-sm leading-relaxed text-zinc-300">
        Esculpe bombos Schranz a 152 BPM, rumble subgrave, ácido 303, yunques metálicos y drops con
        el movimiento de tu cuerpo, o cambia al banco VNS Experimental cuando quieras texturas puras.
      </p>

      <ul className="mt-4 space-y-2.5 text-xs text-zinc-400">
        <li className="flex items-start gap-2.5">
          <Camera className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
          <span>
            Procesamiento local 100% en tu navegador mediante{' '}
            <code className="text-zinc-200">@mediapipe/tasks-vision</code> (sin enviar video a ningún
            servidor).
          </span>
        </li>
        <li className="flex items-start gap-2.5">
          <Volume2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
          <span>
            Motor de audio Tone.js con suavizado anti-clicks y limitador maestro a{' '}
            <code className="text-zinc-200">-1 dB</code> para proteger tus oídos.
          </span>
        </li>
        <li className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
          <span>
            Si no tienes webcam conectada ahora, puedes explorar todos los presets con el simulador
            corporal interactivo.
          </span>
        </li>
      </ul>

      {errorMessage && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-rose-500/40 bg-rose-950/50 p-3 text-xs leading-relaxed text-rose-200"
        >
          <p className="font-semibold text-rose-100">No se pudo acceder a la cámara</p>
          <p className="mt-1">{errorMessage}</p>
          <p className="mt-1 text-rose-300/90">
            Verifica los permisos del navegador y asegúrate de abrir la app en{' '}
            <code>localhost</code> o <code>https://</code>.
          </p>
        </div>
      )}

      <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
        <button
          type="button"
          autoFocus
          disabled={isStarting}
          onClick={() => void coreEngine.startExperience('camera', true)}
          className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-400 active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 disabled:cursor-wait disabled:opacity-60"
        >
          <Camera className="h-4 w-4" aria-hidden="true" />
          {isStarting ? 'Iniciando motores…' : 'Iniciar Cámara y Audio'}
        </button>

        <button
          type="button"
          disabled={isStarting}
          onClick={() => void coreEngine.startExperience('simulation', false)}
          className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/15 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-100 transition-colors hover:bg-zinc-800 active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 disabled:opacity-60"
        >
          <Cpu className="h-4 w-4" aria-hidden="true" />
          Probar con Simulador
        </button>
      </div>
    </dialog>
  );
}
