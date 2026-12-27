import { Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { useAppStore } from '../store/useAppStore';
import type {
  AudioTargetKey,
  BodyMetricKey,
  MappingCurve,
  MappingMode,
  MappingRoute,
} from '../types/engine.types';

const METRIC_SOURCES: { value: BodyMetricKey; label: string }[] = [
  { value: 'body.kineticEnergy', label: 'Energía Cinética Global' },
  { value: 'body.wingspan', label: 'Apertura Corporal (Wingspan)' },
  { value: 'body.handsHeight', label: 'Altura Promedio Manos' },
  { value: 'body.torsoTiltMagnitude', label: 'Inclinación del Torso' },
  { value: 'body.rightHandToHeadDist', label: 'Distancia Mano Der - Cabeza' },
  { value: 'rightWrist.speed', label: 'Mano Der · Velocidad' },
  { value: 'rightWrist.height', label: 'Mano Der · Altura' },
  { value: 'rightWrist.acceleration', label: 'Mano Der · Aceleración' },
  { value: 'leftWrist.speed', label: 'Mano Izq · Velocidad' },
  { value: 'leftWrist.height', label: 'Mano Izq · Altura' },
  { value: 'leftWrist.x', label: 'Mano Izq · Posición X' },
  { value: 'head.height', label: 'Cabeza · Altura' },
  { value: 'motionGrid.global', label: 'MotionGrid · Global' },
  { value: 'motionGrid.topRight', label: 'MotionGrid · Sup. Der' },
  { value: 'gesture.rightSlash', label: 'Gesto · Corte Mano Der' },
  { value: 'gesture.leftSlash', label: 'Gesto · Corte Mano Izq' },
  { value: 'gesture.clap', label: 'Gesto · Palma' },
  { value: 'gesture.stomp', label: 'Gesto · Pisada / Cadera' },
  { value: 'zone.topLeft', label: 'Zona · Arco Sup. Izq' },
  { value: 'zone.topRight', label: 'Zona · Arco Sup. Der' },
  { value: 'zone.midLeft', label: 'Zona · Media Izq' },
  { value: 'zone.midRight', label: 'Zona · Media Der' },
  { value: 'zone.lowLeft', label: 'Zona · Baja Izq' },
  { value: 'zone.lowRight', label: 'Zona · Baja Der' },
];

const AUDIO_TARGETS: { value: AudioTargetKey; label: string }[] = [
  { value: 'industrial.rumbleAmount', label: 'Industrial · Nivel Sub Rumble' },
  { value: 'industrial.rumbleCutoff', label: 'Industrial · Cutoff Sub Rumble (Hz)' },
  { value: 'industrial.drive', label: 'Industrial · Saturación / Drive' },
  { value: 'industrial.acidCutoff', label: 'Industrial · Cutoff Ácido 303 (Hz)' },
  { value: 'industrial.acidResonance', label: 'Industrial · Resonancia 303 (Q)' },
  { value: 'industrial.acidDecay', label: 'Industrial · Decay Ácido 303 (s)' },
  { value: 'industrial.screechGain', label: 'Industrial · Nivel Screech FM' },
  { value: 'industrial.screechFreq', label: 'Industrial · Frecuencia Screech (Hz)' },
  { value: 'industrial.ratchetFill', label: 'Industrial · Redobles 32n' },
  { value: 'industrial.kickPunch', label: 'Industrial · Slam Kick (Trigger)' },
  { value: 'industrial.anvilTrigger', label: 'Industrial · Yunque Metálico (Trigger)' },
  { value: 'industrial.raveStab', label: 'Industrial · Rave Hoover Stab (Trigger)' },
  { value: 'industrial.snareClap', label: 'Industrial · Caja Industrial (Trigger)' },
  { value: 'master.highpassCutoff', label: 'Master · DJ Highpass Sweep (Hz)' },
  { value: 'pad.gain', label: 'Pad · Volumen' },
  { value: 'pad.filterCutoff', label: 'Pad · Filtro Cutoff (Hz)' },
  { value: 'pad.chordDegree', label: 'Pad · Grado Acorde' },
  { value: 'pad.spread', label: 'Pad · Chorus Spread' },
  { value: 'lead.pitch', label: 'Lead FM · Tono' },
  { value: 'lead.gain', label: 'Lead FM · Expresión' },
  { value: 'lead.vibrato', label: 'Lead FM · Vibrato' },
  { value: 'pluck.noteTrigger', label: 'Marimba / Pluck · Nota' },
  { value: 'pluck.arpeggio', label: 'Marimba / Pluck · Destello' },
  { value: 'perc.kick', label: 'Percusión · Bombo' },
  { value: 'perc.snare', label: 'Percusión · Caja' },
  { value: 'perc.tomLow', label: 'Percusión · Tom Grave' },
  { value: 'perc.tomHigh', label: 'Percusión · Tom Agudo' },
  { value: 'perc.hihat', label: 'Percusión · Hi-Hat' },
  { value: 'perc.bell', label: 'Percusión · Campana' },
  { value: 'texture.gain', label: 'Textura · Nivel' },
  { value: 'texture.centerFreq', label: 'Textura · Resonador (Hz)' },
  { value: 'master.reverbWet', label: 'Master · Reverb Wet' },
  { value: 'master.delayWet', label: 'Master · Stereo Delay Wet' },
];

export function MappingEditor() {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  const isOpen = useAppStore((s) => s.isMappingEditorOpen);
  const routes = useAppStore((s) => s.routes);
  const setOpen = useAppStore((s) => s.setMappingEditorOpen);
  const toggleRouteEnabled = useAppStore((s) => s.toggleRouteEnabled);
  const updateRoute = useAppStore((s) => s.updateRoute);
  const addRoute = useAppStore((s) => s.addRoute);
  const removeRoute = useAppStore((s) => s.removeRoute);
  const resetPresetRoutes = useAppStore((s) => s.resetPresetRoutes);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Fallback para navegadores sin soporte nativo de closedby="any"
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  const handleAddRoute = () => {
    const route: MappingRoute = {
      id: `custom-${Date.now()}`,
      label: 'Nueva ruta personalizada',
      enabled: true,
      source: 'rightWrist.speed',
      target: 'master.reverbWet',
      mode: 'continuous',
      inputRange: [0.05, 0.9],
      outputRange: [0.15, 0.75],
      curve: 'linear',
    };
    addRoute(route);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={(e) => {
        e.currentTarget.returnValue = '';
        setOpen(false);
      }}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="m-auto max-h-[86vh] w-[min(94vw,56rem)] rounded-2xl border border-white/15 bg-zinc-950 p-5 text-zinc-100 shadow-2xl"
    >
      <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div>
          <h1 id={titleId} className="text-lg font-semibold text-zinc-50">
            Editor de Rutas de Mapeo
          </h1>
          <p className="text-xs text-zinc-400">
            Conecta métricas corporales en tiempo real con parámetros sonoros y MIDI CC.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={resetPresetRoutes}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800 focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Restablecer
          </button>

          <button
            type="button"
            onClick={handleAddRoute}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400 focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Añadir ruta
          </button>

          <button
            type="button"
            autoFocus
            onClick={() => dialogRef.current?.close()}
            aria-label="Cerrar editor de rutas"
            className="cursor-pointer rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-zinc-100 focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto pr-1">
        {routes.map((route) => (
          <div
            key={route.id}
            className={`grid grid-cols-1 items-center gap-2.5 rounded-xl border p-3 text-xs md:grid-cols-12 ${
              route.enabled
                ? 'border-white/10 bg-zinc-900/75'
                : 'border-white/5 bg-zinc-900/30 opacity-60'
            }`}
          >
            <div className="flex items-center gap-2 md:col-span-3">
              <label htmlFor={`en-${route.id}`} className="checkbox-fallback inline-flex items-center gap-2">
                <input
                  id={`en-${route.id}`}
                  type="checkbox"
                  checked={route.enabled}
                  onChange={() => toggleRouteEnabled(route.id)}
                  className="visually-hidden"
                />
                <span className="font-medium text-zinc-200">{route.label}</span>
              </label>
            </div>

            <div className="md:col-span-3">
              <label htmlFor={`src-${route.id}`} className="sr-only">
                Fuente corporal
              </label>
              <select
                id={`src-${route.id}`}
                value={route.source}
                onChange={(e) =>
                  updateRoute(route.id, { source: e.target.value as BodyMetricKey })
                }
                className="w-full rounded-lg border border-white/10 bg-zinc-950 px-2 py-1.5 text-zinc-200"
              >
                {METRIC_SOURCES.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label htmlFor={`tgt-${route.id}`} className="sr-only">
                Destino sonoro
              </label>
              <select
                id={`tgt-${route.id}`}
                value={route.target}
                onChange={(e) =>
                  updateRoute(route.id, { target: e.target.value as AudioTargetKey })
                }
                className="w-full rounded-lg border border-white/10 bg-zinc-950 px-2 py-1.5 text-zinc-200"
              >
                {AUDIO_TARGETS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 md:col-span-2">
              <select
                aria-label="Modo de mapeo"
                value={route.mode}
                onChange={(e) =>
                  updateRoute(route.id, { mode: e.target.value as MappingMode })
                }
                className="w-1/2 rounded-lg border border-white/10 bg-zinc-950 px-1.5 py-1.5 text-zinc-200"
              >
                <option value="continuous">Cont.</option>
                <option value="trigger">Trig.</option>
                <option value="gate">Gate</option>
              </select>

              <select
                aria-label="Curva de respuesta"
                value={route.curve}
                onChange={(e) =>
                  updateRoute(route.id, { curve: e.target.value as MappingCurve })
                }
                className="w-1/2 rounded-lg border border-white/10 bg-zinc-950 px-1.5 py-1.5 text-zinc-200"
              >
                <option value="linear">Lin</option>
                <option value="exponential">Exp</option>
                <option value="logarithmic">Log</option>
                <option value="s-curve">S-Curve</option>
              </select>
            </div>

            <div className="flex justify-end md:col-span-1">
              <button
                type="button"
                onClick={() => removeRoute(route.id)}
                aria-label={`Eliminar ruta ${route.label}`}
                className="cursor-pointer rounded-lg p-1.5 text-zinc-400 hover:bg-rose-500/20 hover:text-rose-300 focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </dialog>
  );
}
