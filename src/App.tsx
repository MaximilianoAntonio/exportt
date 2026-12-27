import { useEffect } from 'react';
import { CalibrationOverlay } from './components/CalibrationOverlay';
import { ControlDock } from './components/ControlDock';
import { MappingEditor } from './components/MappingEditor';
import { OnboardingModal } from './components/OnboardingModal';
import { StageCanvas } from './components/StageCanvas';
import { coreEngine } from './core/CoreEngine';
import { getPresetsByCategory } from './core/mapping/presets';
import { useAppStore } from './store/useAppStore';

export function App() {
  useEffect(() => {
    const preloadTimer = window.setTimeout(() => {
      coreEngine.preloadVision();
    }, 400);

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      const state = useAppStore.getState();
      if (state.engineStatus !== 'running' || state.isMappingEditorOpen) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        state.toggleMuted();
      } else if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
        const idx = Number(e.key) - 1;
        const list = getPresetsByCategory(state.activeCategory);
        const preset = list[idx];
        if (preset) state.selectPreset(preset.id);
      } else if (e.key === 'b' || e.key === 'B') {
        state.toggleSequencerRunning();
      } else if (e.key === 'm' || e.key === 'M') {
        state.mutatePattern();
      } else if (e.key === 'v' || e.key === 'V') {
        state.cycleVisualMode();
      } else if (e.key === 'h' || e.key === 'H') {
        state.toggleUiVisible();
      } else if (e.key === 'd' || e.key === 'D') {
        state.toggleDebugHud();
      } else if (e.key === 'r' || e.key === 'R') {
        void coreEngine.toggleRecording();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(preloadTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return (
    <main className="relative h-[100dvh] w-full overflow-hidden bg-zinc-950 text-zinc-100">
      <StageCanvas />
      <CalibrationOverlay />
      <ControlDock />
      <OnboardingModal />
      <MappingEditor />
    </main>
  );
}

export default App;
