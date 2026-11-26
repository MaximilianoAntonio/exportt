import {
  FilesetResolver,
  HolisticLandmarker,
  PoseLandmarker,
  type HolisticLandmarkerResult,
  type NormalizedLandmark,
  type PoseLandmarkerResult,
} from '@mediapipe/tasks-vision';
import type { Point3D, VisionFrameResult, VisionMode } from '../../types/engine.types';

const LOCAL_WASM_PATH = '/wasm';
const CDN_WASM_PATH = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm';

const MODEL_PATHS: Record<VisionMode, { local: string; remote: string }> = {
  pose: {
    local: '/models/pose_landmarker_lite.task',
    remote:
      'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  },
  holistic: {
    local: '/models/holistic_landmarker.task',
    remote:
      'https://storage.googleapis.com/mediapipe-models/holistic_landmarker/holistic_landmarker/float16/latest/holistic_landmarker.task',
  },
};

function mirrorNormalizedList(list?: NormalizedLandmark[]): Point3D[] {
  if (!list || list.length === 0) return [];
  return list.map((lm) => ({
    x: 1 - lm.x,
    y: lm.y,
    z: lm.z,
    visibility: lm.visibility ?? 1,
  }));
}

function mirrorWorldList(list?: { x: number; y: number; z: number; visibility?: number }[]): Point3D[] {
  if (!list || list.length === 0) return [];
  return list.map((lm) => ({
    x: -lm.x,
    y: lm.y,
    z: lm.z,
    visibility: lm.visibility ?? 1,
  }));
}

export class VisionEngine {
  private poseLandmarker: PoseLandmarker | null = null;
  private holisticLandmarker: HolisticLandmarker | null = null;
  private visionFileset: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>> | null = null;

  private mode: VisionMode = 'pose';
  private activeDelegate: 'GPU' | 'CPU' = 'GPU';
  private stream: MediaStream | null = null;
  private lastVideoTime = -1;
  private lastTimestampMs = 0;
  private isInitializing = false;
  private onCameraDisconnectCallback: ((reason: string) => void) | null = null;

  getDelegate(): 'GPU' | 'CPU' {
    return this.activeDelegate;
  }

  getMode(): VisionMode {
    return this.mode;
  }

  setOnCameraDisconnect(cb: ((reason: string) => void) | null): void {
    this.onCameraDisconnectCallback = cb;
  }

  private async getFileset() {
    if (this.visionFileset) return this.visionFileset;
    try {
      this.visionFileset = await FilesetResolver.forVisionTasks(LOCAL_WASM_PATH);
    } catch {
      this.visionFileset = await FilesetResolver.forVisionTasks(CDN_WASM_PATH);
    }
    return this.visionFileset;
  }

  private async resolveModelPath(mode: VisionMode): Promise<string> {
    const candidate = MODEL_PATHS[mode];
    try {
      const res = await fetch(candidate.local, { method: 'HEAD' });
      if (res.ok) return candidate.local;
    } catch {
      // Fallback a CDN remoto si el asset local no existe
    }
    return candidate.remote;
  }

  async initLandmarker(mode: VisionMode): Promise<'GPU' | 'CPU'> {
    if (this.isInitializing) return this.activeDelegate;
    this.isInitializing = true;
    try {
      this.closeLandmarkers();
      this.mode = mode;

      const fileset = await this.getFileset();
      const modelAssetPath = await this.resolveModelPath(mode);

      for (const delegate of ['GPU', 'CPU'] as const) {
        try {
          if (mode === 'pose') {
            this.poseLandmarker = await PoseLandmarker.createFromOptions(fileset, {
              baseOptions: { modelAssetPath, delegate },
              runningMode: 'VIDEO',
              numPoses: 1,
              minPoseDetectionConfidence: 0.5,
              minPosePresenceConfidence: 0.5,
              minTrackingConfidence: 0.5,
            });
          } else {
            this.holisticLandmarker = await HolisticLandmarker.createFromOptions(fileset, {
              baseOptions: { modelAssetPath, delegate },
              runningMode: 'VIDEO',
              minPoseDetectionConfidence: 0.5,
              minPosePresenceConfidence: 0.5,
              minHandLandmarksConfidence: 0.5,
              minFaceDetectionConfidence: 0.5,
            });
          }
          this.activeDelegate = delegate;
          return delegate;
        } catch (err) {
          if (delegate === 'CPU') {
            throw err;
          }
        }
      }
      return this.activeDelegate;
    } finally {
      this.isInitializing = false;
    }
  }

  async startCamera(videoElement: HTMLVideoElement): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        'Este navegador no soporta getUserMedia o requiere conexión segura (https:// o localhost).'
      );
    }

    this.stopCamera();

    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 640 },
        height: { ideal: 480 },
        frameRate: { ideal: 60, min: 30 },
        facingMode: 'user',
      },
      audio: false,
    });

    this.stream = stream;
    const track = stream.getVideoTracks()[0];
    if (track) {
      track.addEventListener('ended', () => {
        this.onCameraDisconnectCallback?.(
          'La cámara se desconectó o fue revocada durante la sesión.'
        );
      });
    }

    videoElement.srcObject = stream;
    videoElement.muted = true;
    videoElement.playsInline = true;
    await videoElement.play();
    this.lastVideoTime = -1;
  }

  stopCamera(): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    this.lastVideoTime = -1;
  }

  detect(
    videoElement: HTMLVideoElement,
    nowMs: number
  ): { result: VisionFrameResult | null; inferenceMs: number } {
    if (this.isInitializing) return { result: null, inferenceMs: 0 };
    if (videoElement.readyState < 2 || videoElement.videoWidth === 0) {
      return { result: null, inferenceMs: 0 };
    }
    if (videoElement.currentTime === this.lastVideoTime) {
      return { result: null, inferenceMs: 0 };
    }
    this.lastVideoTime = videoElement.currentTime;

    const timestampMs = Math.max(this.lastTimestampMs + 1, Math.round(nowMs));
    this.lastTimestampMs = timestampMs;

    const t0 = performance.now();
    if (this.mode === 'pose' && this.poseLandmarker) {
      const raw: PoseLandmarkerResult = this.poseLandmarker.detectForVideo(
        videoElement,
        timestampMs
      );
      const inferenceMs = performance.now() - t0;
      return {
        inferenceMs,
        result: {
          timestamp: nowMs,
          poseLandmarks: mirrorNormalizedList(raw.landmarks[0]),
          worldLandmarks: mirrorWorldList(raw.worldLandmarks[0]),
          leftHandLandmarks: [],
          rightHandLandmarks: [],
          faceLandmarks: [],
        },
      };
    }

    if (this.mode === 'holistic' && this.holisticLandmarker) {
      const raw: HolisticLandmarkerResult = this.holisticLandmarker.detectForVideo(
        videoElement,
        timestampMs
      );
      const inferenceMs = performance.now() - t0;
      // Nota: Al espejar x -> 1-x, la mano izquierda en imagen espejada corresponde a la mano derecha del usuario
      return {
        inferenceMs,
        result: {
          timestamp: nowMs,
          poseLandmarks: mirrorNormalizedList(raw.poseLandmarks[0]),
          worldLandmarks: mirrorWorldList(raw.poseWorldLandmarks[0]),
          leftHandLandmarks: mirrorNormalizedList(raw.leftHandLandmarks[0]),
          rightHandLandmarks: mirrorNormalizedList(raw.rightHandLandmarks[0]),
          faceLandmarks: mirrorNormalizedList(raw.faceLandmarks[0]),
        },
      };
    }

    return { result: null, inferenceMs: 0 };
  }

  closeLandmarkers(): void {
    this.poseLandmarker?.close();
    this.poseLandmarker = null;
    this.holisticLandmarker?.close();
    this.holisticLandmarker = null;
  }

  dispose(): void {
    this.stopCamera();
    this.closeLandmarkers();
  }
}
