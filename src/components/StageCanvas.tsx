import { useEffect, useRef } from 'react';
import { coreEngine } from '../core/CoreEngine';
import { useAppStore } from '../store/useAppStore';

export function StageCanvas() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const inputSourceMode = useAppStore((s) => s.inputSourceMode);

  useEffect(() => {
    if (videoRef.current && canvasRef.current) {
      coreEngine.attachStage(videoRef.current, canvasRef.current);
    }
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (inputSourceMode !== 'simulation') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    coreEngine.simulator.setPointer(
      (e.clientX - rect.left) / rect.width,
      (e.clientY - rect.top) / rect.height
    );
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (inputSourceMode !== 'simulation') return;
    handlePointerMove(e);
    coreEngine.simulator.triggerImpulse();
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-zinc-950">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="pointer-events-none fixed -top-[9999px] left-0 h-px w-px opacity-0"
      />
      <canvas
        ref={canvasRef}
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerDown}
        onPointerLeave={() => {
          if (inputSourceMode === 'simulation') coreEngine.simulator.clearPointer();
        }}
        className="block h-full w-full touch-none"
        aria-label="Escenario visual interactivo de síntesis corporal"
      />
      {inputSourceMode === 'simulation' && (
        <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 rounded-full border border-amber-500/30 bg-zinc-900/80 px-3 py-1 text-xs text-amber-200">
          Modo Simulador Corporal: mueve el puntero y haz clic para generar impulsos
        </div>
      )}
    </div>
  );
}
