# Plan Maestro de Implementación: Sistema de Síntesis Corporal Interactivo (Inspirado en Very Nervous System)

Este documento está estructurado como especificación técnica ejecutable del sistema **exportt**, inspirado en la obra *Very Nervous System* (1982–1991) de David Rokeby.

## 1. Filosofía de Diseño: Cómo lograr el efecto Very Nervous System

El error más común al unir MediaPipe con audio es construir "botones invisibles en el aire" (si tocas aquí, suena un Do). Eso resulta rígido y poco musical. La obra pionera de David Rokeby funciona porque traduce gestos físicos, velocidad y ubicación en tiempo real dentro de un bucle de retroalimentación íntimo (*feedback loop*) donde el cuerpo reacciona al sonido y el sonido reacciona al cuerpo casi sin latencia consciente.

Principios rectores:
- **Dinámica sobre posición estática**: El sonido depende de velocidad, aceleración, *jerk* y energía cinética global. Al quedarse quieto, el sistema respira, decae y vuelve al silencio.
- **Latencia imperceptible (< 40 ms)**: Pipeline directo sin re-renders de React y suavizado `rampTo` en Web Audio.
- **Armonía garantizada (Cuantización musical)**: Toda señal continua o discreta que controle tonos pasa por un cuantizador de escalas musicales (`tonal`).
- **Doble capa de percepción**: Esqueleto 3D de MediaPipe (`PoseLandmarker` / `HolisticLandmarker`) combinado con zonas espaciales virtuales y una grilla de flujo de movimiento por píxeles (`MotionGrid`).

## 2. Stack Tecnológico

- **Core Web**: Vite + React 19 + TypeScript (`strict`)
- **Estilos y UI**: Tailwind CSS v4 + Lucide Icons (tema oscuro minimalista)
- **Estado UI**: Zustand (solo configuración y telemetría resumida a ~15 FPS)
- **Visión (IA)**: `@mediapipe/tasks-vision` (`PoseLandmarker` y `HolisticLandmarker`, delegado GPU con fallback a CPU)
- **Síntesis de Audio**: Tone.js + Web Audio API nativa (`Limiter(-1 dB)` obligatorio)
- **Teoría Musical**: `tonal`
- **Conexión Externa**: Web MIDI API (`webmidi`)
- **Visualización**: HTML5 Canvas 2D a 60 FPS

## 3. Arquitectura del Sistema y Flujo de Datos

**Regla de Oro de Rendimiento**: Nunca guardar landmarks ni señales de 60 FPS en el estado de React (`useState` / Zustand). Toda la tubería de tiempo real vive en un motor imperativo de TypeScript (`CoreEngine`) ejecutado dentro de `requestAnimationFrame`.

```text
[Webcam 60fps (640x480 / 720p)]
       │
       ▼
[1. VisionEngine] ──► @mediapipe/tasks-vision (GPU Delegate: PoseLandmarker / HolisticLandmarker)
       │               + Capa MotionGrid (32x24 px diferencia de cuadros estilo Rokeby)
       ▼
[2. SignalProcessor] ──► Filtro 1€ (One Euro Filter) anti-jitter
       │                  + Cinemática: Velocidad, Aceleración, Jerk,
       │                    Energía Cinética, Apertura Corporal, Distancias y Zonas
       ▼
[3. MappingEngine] ──► Rutas declarativas + Curvas (linear, exponential, logarithmic, s-curve)
       │                + Cuantizador de Escalas (Tonal) + Histéresis/Cooldown
       ├──────────────────────────────────────────┐
       ▼                                          ▼
[4A. AudioEngine (Tone.js)]               [4B. MidiEngine (Web MIDI)]
 • Pad, Lead FM, Pluck, Percusión          • NoteOn/Off y CC#
 • Suavizado rampTo (40 ms)
 • Master: Reverb → Delay → Compressor → Limiter(-1 dB) → Analyser / Recorder
       │
       ▼
[5. CanvasRenderer (Canvas 2D)] ──► 4 modos visuales reactivos a FFT y energía cinética
```

## 4. Estructura del Proyecto

- `src/core/CoreEngine.ts`: Orquestador del loop `requestAnimationFrame` (60 FPS), manejo de `visibilitychange`, calibración y telemetría a 15 FPS.
- `src/core/vision/`: `VisionEngine.ts`, `MotionGrid.ts`, `SimulatedBodySource.ts`.
- `src/core/kinematics/`: `OneEuroFilter.ts`, `BodyMetrics.ts`, `GestureDetector.ts`.
- `src/core/mapping/`: `MappingEngine.ts`, `ScaleQuantizer.ts`, `presets/index.ts`.
- `src/core/audio/`: `AudioEngine.ts`, `MidiEngine.ts`, `instruments/`.
- `src/core/visuals/`: `CanvasRenderer.ts`.
- `src/store/useAppStore.ts`: Estado UI/Zustand.
- `src/components/`: `StageCanvas.tsx`, `OnboardingModal.tsx`, `ControlDock.tsx`, `MappingEditor.tsx`, `CalibrationOverlay.tsx`.
- `src/types/engine.types.ts`: Interfaces estrictas.

## 5. Presets Iniciales

1. **VNS Classic (Espacio Cinético)** (`D dorian`): Nube sonora reactiva; quietud → silencio en 1.5 s.
2. **Sintetizador Escultórico (Pad + Lead FM)** (`A minor pentatonic`): Mano izquierda controla filtro del Pad y apertura espacial; mano derecha controla Lead FM cuantizado y vibrato.
3. **Batería y Percusión Aérea (Zonas + Jerk)** (`E phrygian`): 6 zonas espaciales + aceleración/jerk para bombo, caja, toms, hi-hats y campanas.
4. **Cámara Granular / Texturas Ambientales** (`F hirajoshi`): `MotionGrid` y postura de cabeza/torso esculpen texturas resonantes y drones espaciales.

## 6. Atajos de Teclado

- `Espacio`: Mute / Unmute de emergencia
- `1` – `4`: Cambiar Preset
- `V`: Cambiar modo visual
- `H`: Ocultar / Mostrar interfaz (Modo Performance)
- `R`: Grabar / Detener audio de sesión (`.webm`)
- `D`: Mostrar / Ocultar HUD de depuración cinemática
