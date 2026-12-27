import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    target: 'esnext',
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'zustand', 'lucide-react'],
          'vendor-audio': ['tone', 'tonal', 'webmidi'],
          'vendor-audio': ['tonal', 'webmidi'],
          'vendor-vision': ['@mediapipe/tasks-vision'],
        },
      },
    },
  },
});
