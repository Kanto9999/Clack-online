import {
  type BezierControlPoints,
  type EditorConfig,
  type EnhancementParams,
  getKeyframeBezier,
  type KeyframeEasing,
} from '../types';

export interface EvaluatedTransform {
  zoom: number; // 1..4
  panX: number; // normalized offset -0.5..0.5
  panY: number; // normalized offset -0.5..0.5
  rotationRad: number;
  fogOn: boolean;
  fogIntensity: number; // 0..1
  fogBlurCount: number; // 1..16
  effectiveParams: EnhancementParams;
}

/**
 * Evaluates a cubic-bezier(x1, y1, x2, y2) curve at normalized time t in [0, 1].
 * Supports overshoot/undershoot on y1, y2 via Newton-Raphson + bisection fallback.
 */
export function solveCubicBezier(
  t: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const targetX = Math.max(0, Math.min(1, t));
  if (targetX === 0) return 0;
  if (targetX === 1) return 1;
  if (x1 === y1 && x2 === y2) return targetX;

  const sampleX = (u: number) =>
    ((1 - 3 * x2 + 3 * x1) * u + (3 * x2 - 6 * x1)) * u * u + 3 * x1 * u;
  const sampleDX = (u: number) =>
    (3 * (1 - 3 * x2 + 3 * x1) * u + 2 * (3 * x2 - 6 * x1)) * u + 3 * x1;
  const sampleY = (u: number) =>
    ((1 - 3 * y2 + 3 * y1) * u + (3 * y2 - 6 * y1)) * u * u + 3 * y1 * u;

  // Newton-Raphson iterations
  let u = targetX;
  for (let i = 0; i < 8; i++) {
    const err = sampleX(u) - targetX;
    if (Math.abs(err) < 1e-5) {
      return sampleY(u);
    }
    const dx = sampleDX(u);
    if (Math.abs(dx) < 1e-6) break;
    u -= err / dx;
    if (u < 0 || u > 1) break;
  }

  // Bisection fallback guarantees monotonic convergence for steep vertical curves
  let lo = 0;
  let hi = 1;
  u = targetX;
  for (let i = 0; i < 14; i++) {
    const x = sampleX(u);
    if (Math.abs(x - targetX) < 1e-5) break;
    if (x < targetX) lo = u;
    else hi = u;
    u = (lo + hi) * 0.5;
  }

  return sampleY(u);
}

function applyEasing(
  t: number,
  easing: KeyframeEasing,
  bezier?: BezierControlPoints,
): number {
  const [x1, y1, x2, y2] = getKeyframeBezier(easing, bezier);
  return solveCubicBezier(t, x1, y1, x2, y2);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Evaluates keyframes, camera shake, bright fog haze, and smoothed subject/face tracking offset at timeSec.
 */
export function evaluateFrameTransform(
  timeSec: number,
  params: EnhancementParams,
  editor: EditorConfig,
  trackedPoint: { x: number; y: number } | null,
): EvaluatedTransform {
  let zoom = editor.zoom;
  let panX = editor.panX;
  let panY = editor.panY;
  let rotationDeg = editor.rotation;
  let shakeInt = editor.shakeIntensity;
  let shakeFreq = editor.shakeFrequency;
  let shakeRot = editor.shakeRotation;
  let fogInt = editor.fogIntensity;
  let fogCount = editor.fogBlurCount;
  let trackingZoom = editor.trackingZoom;

  let sharpen = params.sharpen;
  let denoise = params.denoise;
  let detailRecovery = params.detailRecovery;
  let deblock = params.deblock;
  let contrast = params.contrast;
  let saturation = params.saturation;
  let motionBlurStrength = params.motionBlurStrength;
  let shutterAngle = params.shutterAngle;

  const applySingleKf = (k: EditorConfig['keyframes'][number]) => {
    zoom = k.zoom;
    panX = k.panX;
    panY = k.panY;
    rotationDeg = k.rotation;
    shakeInt = k.shakeIntensity;
    if (k.shakeFrequency !== undefined) shakeFreq = k.shakeFrequency;
    if (k.shakeRotation !== undefined) shakeRot = k.shakeRotation;
    if (k.fogIntensity !== undefined) fogInt = k.fogIntensity;
    if (k.fogBlurCount !== undefined) fogCount = k.fogBlurCount;
    if (k.trackingZoom !== undefined) trackingZoom = k.trackingZoom;
    sharpen = k.sharpen;
    if (k.denoise !== undefined) denoise = k.denoise;
    if (k.detailRecovery !== undefined) detailRecovery = k.detailRecovery;
    if (k.deblock !== undefined) deblock = k.deblock;
    if (k.contrast !== undefined) contrast = k.contrast;
    if (k.saturation !== undefined) saturation = k.saturation;
    motionBlurStrength = k.motionBlurStrength;
    if (k.shutterAngle !== undefined) shutterAngle = k.shutterAngle;
  };

  // 1. Keyframe interpolation across ALL effects & quality params
  const kfs = editor.keyframes;
  if (kfs.length === 1) {
    applySingleKf(kfs[0]);
  } else if (kfs.length >= 2) {
    if (timeSec <= kfs[0].timeSec) {
      applySingleKf(kfs[0]);
    } else if (timeSec >= kfs[kfs.length - 1].timeSec) {
      applySingleKf(kfs[kfs.length - 1]);
    } else {
      for (let i = 0; i < kfs.length - 1; i++) {
        const a = kfs[i];
        const b = kfs[i + 1];
        if (timeSec >= a.timeSec && timeSec <= b.timeSec) {
          const span = Math.max(0.0001, b.timeSec - a.timeSec);
          const rawT = (timeSec - a.timeSec) / span;
          const t = applyEasing(rawT, b.easing, b.bezier);
          zoom = lerp(a.zoom, b.zoom, t);
          panX = lerp(a.panX, b.panX, t);
          panY = lerp(a.panY, b.panY, t);
          rotationDeg = lerp(a.rotation, b.rotation, t);
          shakeInt = lerp(a.shakeIntensity, b.shakeIntensity, t);
          shakeFreq = lerp(a.shakeFrequency ?? editor.shakeFrequency, b.shakeFrequency ?? editor.shakeFrequency, t);
          shakeRot = lerp(a.shakeRotation ?? editor.shakeRotation, b.shakeRotation ?? editor.shakeRotation, t);
          fogInt = lerp(a.fogIntensity ?? editor.fogIntensity, b.fogIntensity ?? editor.fogIntensity, t);
          fogCount = Math.round(lerp(a.fogBlurCount ?? editor.fogBlurCount, b.fogBlurCount ?? editor.fogBlurCount, t));
          trackingZoom = lerp(a.trackingZoom ?? editor.trackingZoom, b.trackingZoom ?? editor.trackingZoom, t);
          sharpen = Math.round(lerp(a.sharpen, b.sharpen, t));
          denoise = Math.round(lerp(a.denoise ?? params.denoise, b.denoise ?? params.denoise, t));
          detailRecovery = Math.round(lerp(a.detailRecovery ?? params.detailRecovery, b.detailRecovery ?? params.detailRecovery, t));
          deblock = Math.round(lerp(a.deblock ?? params.deblock, b.deblock ?? params.deblock, t));
          contrast = Math.round(lerp(a.contrast ?? params.contrast, b.contrast ?? params.contrast, t));
          saturation = Math.round(lerp(a.saturation ?? params.saturation, b.saturation ?? params.saturation, t));
          motionBlurStrength = Math.round(lerp(a.motionBlurStrength, b.motionBlurStrength, t));
          shutterAngle = Math.round(lerp(a.shutterAngle ?? params.shutterAngle, b.shutterAngle ?? params.shutterAngle, t));
          break;
        }
      }
    }
  }

  // Convert percentage pan (-100..100) into UV space offset (-0.45..0.45)
  let offsetX = (panX / 100) * 0.42;
  let offsetY = (panY / 100) * 0.42;

  // 2. Face / Motion tracking camera lock
  if (editor.trackingEnabled && trackedPoint) {
    zoom = Math.max(zoom, trackingZoom);
    offsetX += trackedPoint.x - 0.5;
    offsetY += trackedPoint.y - 0.5;
  }

  // 3. Deterministic organic camera Shake effect
  if (editor.shakeEnabled && shakeInt > 0) {
    const freq = Math.max(1, shakeFreq);
    const amp = (shakeInt / 100) * 0.048;
    const t = timeSec * freq * 2.0 * Math.PI * 0.5;
    const sx = Math.sin(t * 1.13) * 0.6 + Math.sin(t * 2.71 + 1.3) * 0.28 + Math.cos(t * 4.9) * 0.12;
    const sy = Math.cos(t * 0.97 + 0.4) * 0.6 + Math.sin(t * 2.33 + 2.1) * 0.28 + Math.sin(t * 5.2) * 0.12;
    const sr = Math.sin(t * 1.37 + 0.9) * 0.7 + Math.cos(t * 3.1) * 0.3;

    offsetX += sx * amp;
    offsetY += sy * amp;
    rotationDeg += sr * shakeRot * (shakeInt / 100);
    zoom = Math.max(zoom, 1 + amp * 2.8 + Math.abs(shakeRot * (shakeInt / 100)) * 0.014);
  }

  const clampedFogInt = Math.max(0, Math.min(100, fogInt));
  const clampedFogCount = Math.max(1, Math.min(16, Math.round(fogCount)));

  return {
    zoom: Math.max(1, Math.min(4.5, zoom)),
    panX: Math.max(-0.5, Math.min(0.5, offsetX)),
    panY: Math.max(-0.5, Math.min(0.5, offsetY)),
    rotationRad: (rotationDeg * Math.PI) / 180,
    fogOn: editor.fogEnabled && clampedFogInt > 0.2,
    fogIntensity: clampedFogInt / 100,
    fogBlurCount: clampedFogCount,
    effectiveParams: {
      ...params,
      sharpen: Math.max(0, Math.min(100, sharpen)),
      denoise: Math.max(0, Math.min(100, denoise)),
      detailRecovery: Math.max(0, Math.min(100, detailRecovery)),
      deblock: Math.max(0, Math.min(100, deblock)),
      contrast: Math.max(50, Math.min(150, contrast)),
      saturation: Math.max(0, Math.min(200, saturation)),
      motionBlurStrength: Math.max(0, Math.min(100, motionBlurStrength)),
      shutterAngle: Math.max(0, Math.min(360, shutterAngle)),
    },
  };
}

interface NativeFaceDetectorResult {
  boundingBox: DOMRectReadOnly;
}

interface NativeFaceDetector {
  detect(source: CanvasImageSource): Promise<NativeFaceDetectorResult[]>;
}

/**
 * Real-time Face & Motion Subject Tracker:
 * - Prefers Chromium native FaceDetector API when available
 * - Falls back automatically to fast centroid/skin/luminance patch tracking on a tiny 96x54 buffer
 */
export class SubjectMotionTracker {
  private workCanvas: HTMLCanvasElement;
  private workCtx: CanvasRenderingContext2D | null;
  private smoothedX = 0.5;
  private smoothedY = 0.42;
  private detector: NativeFaceDetector | null = null;
  private detectingAsync = false;
  private lastAsyncDetectAt = 0;

  constructor() {
    this.workCanvas = document.createElement('canvas');
    this.workCanvas.width = 96;
    this.workCanvas.height = 54;
    this.workCtx = this.workCanvas.getContext('2d', { willReadFrequently: true });

    const win = window as unknown as {
      FaceDetector?: new (opts: { maxDetectedFaces: number; fastMode: boolean }) => NativeFaceDetector;
    };
    if (typeof win.FaceDetector === 'function') {
      try {
        this.detector = new win.FaceDetector({ maxDetectedFaces: 1, fastMode: true });
      } catch {
        this.detector = null;
      }
    }
  }

  public setTarget(x: number, y: number) {
    this.smoothedX = Math.max(0.05, Math.min(0.95, x));
    this.smoothedY = Math.max(0.05, Math.min(0.95, y));
  }

  public getPosition(): { x: number; y: number } {
    return { x: this.smoothedX, y: this.smoothedY };
  }

  public update(video: HTMLVideoElement, targetX: number, targetY: number, smoothing: number): { x: number; y: number } {
    const now = performance.now();
    const alpha = Math.max(0.04, Math.min(0.55, 1 - (smoothing / 100) * 0.88));

    // Attempt native FaceDetector periodically (non-blocking)
    if (this.detector && !this.detectingAsync && now - this.lastAsyncDetectAt > 90) {
      this.detectingAsync = true;
      this.lastAsyncDetectAt = now;
      this.detector
        .detect(video)
        .then((faces) => {
          if (faces && faces.length > 0 && video.videoWidth > 0 && video.videoHeight > 0) {
            const box = faces[0].boundingBox;
            const cx = (box.x + box.width * 0.5) / video.videoWidth;
            const cy = (box.y + box.height * 0.5) / video.videoHeight;
            this.smoothedX += (cx - this.smoothedX) * alpha;
            this.smoothedY += (cy - this.smoothedY) * alpha;
          }
        })
        .catch(() => {
          this.detector = null;
        })
        .finally(() => {
          this.detectingAsync = false;
        });
      return { x: this.smoothedX, y: this.smoothedY };
    }

    // Fast skin/luminance weighted centroid tracking around last target position
    const ctx = this.workCtx;
    if (!ctx) {
      this.smoothedX += (targetX - this.smoothedX) * alpha;
      this.smoothedY += (targetY - this.smoothedY) * alpha;
      return { x: this.smoothedX, y: this.smoothedY };
    }

    const w = this.workCanvas.width;
    const h = this.workCanvas.height;
    ctx.drawImage(video, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;

    const searchCx = Math.round(this.smoothedX * w);
    const searchCy = Math.round(this.smoothedY * h);
    const rx = 18;
    const ry = 13;

    let sumX = 0;
    let sumY = 0;
    let sumW = 0;

    for (let y = Math.max(0, searchCy - ry); y < Math.min(h, searchCy + ry); y++) {
      for (let x = Math.max(0, searchCx - rx); x < Math.min(w, searchCx + rx); x++) {
        const idx = (y * w + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];

        // Skin-tone likelihood heuristic + soft distance bias toward user-picked target
        const isSkin = r > 75 && g > 38 && b > 20 && r > g && r > b && Math.abs(r - g) > 12;
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const dist = Math.hypot((x - searchCx) / rx, (y - searchCy) / ry);
        const spatialW = Math.max(0, 1 - dist * dist);
        const weight = spatialW * (isSkin ? 3.2 : 0.35 + lum * 0.45);

        sumX += x * weight;
        sumY += y * weight;
        sumW += weight;
      }
    }

    if (sumW > 0.01) {
      const detectedX = Math.max(0.08, Math.min(0.92, sumX / sumW / w));
      const detectedY = Math.max(0.08, Math.min(0.92, sumY / sumW / h));
      this.smoothedX += (detectedX - this.smoothedX) * alpha;
      this.smoothedY += (detectedY - this.smoothedY) * alpha;
    }

    return { x: this.smoothedX, y: this.smoothedY };
  }
}
