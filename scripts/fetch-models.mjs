import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const publicWasmDir = path.join(rootDir, 'public', 'wasm');
const publicModelsDir = path.join(rootDir, 'public', 'models');
const nodeModulesWasmDir = path.join(
  rootDir,
  'node_modules',
  '@mediapipe',
  'tasks-vision',
  'wasm'
);

const MODELS = [
  {
    name: 'pose_landmarker_lite.task',
    url: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  },
  {
    name: 'holistic_landmarker.task',
    url: 'https://storage.googleapis.com/mediapipe-models/holistic_landmarker/holistic_landmarker/float16/latest/holistic_landmarker.task',
  },
];

function copyWasmFiles() {
  if (!fs.existsSync(nodeModulesWasmDir)) {
    throw new Error(`No se encontró ${nodeModulesWasmDir}. Ejecuta npm install primero.`);
  }
  fs.mkdirSync(publicWasmDir, { recursive: true });
  const entries = fs.readdirSync(nodeModulesWasmDir);
  for (const file of entries) {
    const src = path.join(nodeModulesWasmDir, file);
    const dst = path.join(publicWasmDir, file);
    if (fs.statSync(src).isFile()) {
      fs.copyFileSync(src, dst);
    }
  }
  console.log(`[setup:models] Copiados ${entries.length} archivos WASM a public/wasm/`);
}

async function downloadModels() {
  fs.mkdirSync(publicModelsDir, { recursive: true });
  for (const model of MODELS) {
    const targetPath = path.join(publicModelsDir, model.name);
    if (fs.existsSync(targetPath) && fs.statSync(targetPath).size > 1024) {
      console.log(`[setup:models] ${model.name} ya existe, omitiendo descarga.`);
      continue;
    }
    console.log(`[setup:models] Descargando ${model.name}...`);
    const response = await fetch(model.url);
    if (!response.ok) {
      throw new Error(`Error descargando ${model.url}: ${response.status} ${response.statusText}`);
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    fs.writeFileSync(targetPath, buffer);
    console.log(
      `[setup:models] Guardado ${model.name} (${(buffer.byteLength / (1024 * 1024)).toFixed(2)} MB)`
    );
  }
}

async function main() {
  copyWasmFiles();
  await downloadModels();
}

main().catch((err) => {
  console.error('[setup:models] Error:', err);
  process.exitCode = 1;
});
