export type ViewRoute = 'studio' | 'history' | 'presets';
export type ViewMode = 'split' | 'side' | 'after' | 'before';
export type OutputFormat = 'webm' | 'mp4';
export type JobStatus = 'completed' | 'draft' | 'failed';
export type SourceType = 'upload' | 'sample';
export type PresetCategory = 'cinema' | 'anime' | 'gaming' | 'lowlight' | 'custom';
export type UpscaleFactor = 1 | 1.5 | 2 | 4;
export type TargetFps = 24 | 30 | 60 | 120 | 144 | 240;
export type KeyframeEasing =
  | 'linear'
  | 'easeIn'
  | 'easeOut'
  | 'easeInOut'
  | 'quadIn'
  | 'quadOut'
  | 'bounce'
  | 'custom';

export type BezierControlPoints = [number, number, number, number];

export interface EnhancementParams {
  upscaleFactor: UpscaleFactor;
  sharpen: number;
  denoise: number;
  detailRecovery: number;
  deblock: number;
  contrast: number;
  saturation: number;
  targetFps: TargetFps;
  frameBlending: boolean;
  motionBlurEnabled: boolean;
  motionBlurStrength: number;
  shutterAngle: number;
  blurSamples: number;
  motionSensitivity: number;
  edgeProtection: number;
}

export interface EditorKeyframe {
  id: string;
  timeSec: number;
  zoom: number; // 1..4
  panX: number; // -100..100
  panY: number; // -100..100
  rotation: number; // -45..45 deg
  shakeIntensity: number; // 0..100
  shakeFrequency?: number; // 1..30 Hz
  shakeRotation?: number; // 0..20 deg
  fogIntensity?: number; // 0..100 (brightening + haze blur strength)
  fogBlurCount?: number; // 1..16 (number of blurred haze layers/objects)
  trackingZoom?: number; // 1..3
  sharpen: number; // 0..100
  denoise?: number; // 0..100
  detailRecovery?: number; // 0..100
  deblock?: number; // 0..100
  contrast?: number; // 50..150
  saturation?: number; // 0..200
  motionBlurStrength: number; // 0..100
  shutterAngle?: number; // 0..360
  easing: KeyframeEasing;
  bezier?: BezierControlPoints;
}

export interface EditorConfig {
  zoom: number; // 1..4
  panX: number; // -100..100
  panY: number; // -100..100
  rotation: number; // -45..45 deg
  shakeEnabled: boolean;
  shakeIntensity: number; // 0..100
  shakeFrequency: number; // 1..30 Hz
  shakeRotation: number; // 0..20 deg
  fogEnabled: boolean;
  fogIntensity: number; // 0..100 (brightening + haze blur strength)
  fogBlurCount: number; // 1..16 (blur object / sample count)
  trackingEnabled: boolean;
  trackingSmoothing: number; // 0..100
  trackingZoom: number; // 1..3
  trackingTargetX: number; // 0..1 normalized
  trackingTargetY: number; // 0..1 normalized
  keyframes: EditorKeyframe[];
}

export interface UserSettingsDoc {
  ownerId: string;
  params: EnhancementParams;
  editorConfig?: EditorConfig;
  viewMode: ViewMode;
  outputFormat: OutputFormat;
  activePresetId?: string;
  activeSampleId?: string;
  updatedAt?: Date;
}

export interface ProcessingJob {
  id: string;
  ownerId: string;
  title: string;
  sourceName: string;
  sourceType: SourceType;
  sourceWidth: number;
  sourceHeight: number;
  sourceFps: number;
  targetWidth: number;
  targetHeight: number;
  targetFps: TargetFps;
  durationSec: number;
  outputFormat: OutputFormat;
  fileSizeBytes: number;
  renderTimeMs: number;
  status: JobStatus;
  isFavorite: boolean;
  presetName?: string;
  notes?: string;
  thumbnailUrl?: string;
  params: EnhancementParams;
  editorConfig?: EditorConfig;
  createdAt: Date;
  updatedAt: Date;
}

export interface EnhancementPreset {
  id: string;
  ownerId: string;
  name: string;
  description?: string;
  category: PresetCategory;
  params: EnhancementParams;
  editorConfig?: EditorConfig;
  usageCount: number;
  createdAt: Date;
  updatedAt: Date;
  isBuiltIn?: boolean;
}

export interface PublicPresetPack {
  id: string;
  ownerId: string;
  authorName: string;
  name: string;
  description?: string;
  category: PresetCategory;
  isPublic: boolean;
  params: EnhancementParams;
  editorConfig?: EditorConfig;
  likesCount: number;
  downloadsCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ActiveSource {
  type: SourceType;
  id: string;
  name: string;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  objectUrl: string;
}

export const FIELD_LIMITS = {
  JOB_TITLE_MAX: 120,
  SOURCE_NAME_MAX: 180,
  PRESET_NAME_MAX: 60,
  PRESET_DESC_MAX: 200,
  PUBLIC_DESC_MAX: 240,
  PRESET_LABEL_MAX: 80,
  AUTHOR_NAME_MAX: 60,
  NOTES_MAX: 500,
  THUMBNAIL_MAX: 45000,
  DISPLAY_NAME_MAX: 100,
  MAX_KEYFRAMES: 40,
} as const;

export const DEFAULT_PARAMS: EnhancementParams = {
  upscaleFactor: 2,
  sharpen: 58,
  denoise: 24,
  detailRecovery: 52,
  deblock: 26,
  contrast: 112,
  saturation: 110,
  targetFps: 60,
  frameBlending: true,
  motionBlurEnabled: true,
  motionBlurStrength: 42,
  shutterAngle: 180,
  blurSamples: 8,
  motionSensitivity: 58,
  edgeProtection: 72,
};

export const ULTRA_MASTER_PARAMS: EnhancementParams = {
  upscaleFactor: 4,
  sharpen: 86,
  denoise: 28,
  detailRecovery: 82,
  deblock: 42,
  contrast: 116,
  saturation: 114,
  targetFps: 120,
  frameBlending: true,
  motionBlurEnabled: true,
  motionBlurStrength: 36,
  shutterAngle: 180,
  blurSamples: 12,
  motionSensitivity: 64,
  edgeProtection: 84,
};

export const DEFAULT_EDITOR_CONFIG: EditorConfig = {
  zoom: 1,
  panX: 0,
  panY: 0,
  rotation: 0,
  shakeEnabled: false,
  shakeIntensity: 32,
  shakeFrequency: 10,
  shakeRotation: 3,
  fogEnabled: false,
  fogIntensity: 35,
  fogBlurCount: 8,
  trackingEnabled: false,
  trackingSmoothing: 72,
  trackingZoom: 1.35,
  trackingTargetX: 0.5,
  trackingTargetY: 0.42,
  keyframes: [],
};

export const BUILT_IN_PRESETS: EnhancementPreset[] = [
  {
    id: 'builtin_ultra_master',
    ownerId: 'system',
    name: '극한 마스터 4K · 120fps',
    description: 'GPU 적응형 CAS 샤프닝, 미세 디테일 복원, 윤곽 보호 노이즈 억제 극대화',
    category: 'cinema',
    usageCount: 0,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    isBuiltIn: true,
    params: { ...ULTRA_MASTER_PARAMS },
    editorConfig: { ...DEFAULT_EDITOR_CONFIG },
  },
  {
    id: 'builtin_cinema_180',
    ownerId: 'system',
    name: '시네마 2x · 셔터 180°',
    description: '자연스러운 필름 셔터 블러와 균형 잡힌 디테일 복원',
    category: 'cinema',
    usageCount: 0,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    isBuiltIn: true,
    params: {
      upscaleFactor: 2,
      sharpen: 38,
      denoise: 24,
      detailRecovery: 42,
      deblock: 18,
      contrast: 108,
      saturation: 105,
      targetFps: 60,
      frameBlending: true,
      motionBlurEnabled: true,
      motionBlurStrength: 52,
      shutterAngle: 180,
      blurSamples: 6,
      motionSensitivity: 55,
      edgeProtection: 64,
    },
    editorConfig: { ...DEFAULT_EDITOR_CONFIG },
  },
  {
    id: 'builtin_gaming_rsmb',
    ownerId: 'system',
    name: '게임 클립 고속 120fps · Shake',
    description: '부드러운 고속 모션 잔상과 강렬한 카메라 쉐이크 편집 세팅',
    category: 'gaming',
    usageCount: 0,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    isBuiltIn: true,
    params: {
      upscaleFactor: 2,
      sharpen: 64,
      denoise: 12,
      detailRecovery: 52,
      deblock: 28,
      contrast: 112,
      saturation: 114,
      targetFps: 120,
      frameBlending: true,
      motionBlurEnabled: true,
      motionBlurStrength: 76,
      shutterAngle: 270,
      blurSamples: 10,
      motionSensitivity: 72,
      edgeProtection: 42,
    },
    editorConfig: {
      ...DEFAULT_EDITOR_CONFIG,
      shakeEnabled: true,
      shakeIntensity: 38,
      shakeFrequency: 14,
      shakeRotation: 4,
    },
  },
  {
    id: 'builtin_anime_4k',
    ownerId: 'system',
    name: '애니메이션 4K 클린',
    description: '압축 노이즈를 줄이고 깔끔한 선화와 색감 유지',
    category: 'anime',
    usageCount: 0,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    isBuiltIn: true,
    params: {
      upscaleFactor: 4,
      sharpen: 58,
      denoise: 52,
      detailRecovery: 44,
      deblock: 58,
      contrast: 106,
      saturation: 112,
      targetFps: 60,
      frameBlending: true,
      motionBlurEnabled: false,
      motionBlurStrength: 18,
      shutterAngle: 90,
      blurSamples: 4,
      motionSensitivity: 40,
      edgeProtection: 82,
    },
    editorConfig: { ...DEFAULT_EDITOR_CONFIG },
  },
  {
    id: 'builtin_lowlight_restore',
    ownerId: 'system',
    name: '야간 저조도 복원',
    description: '거친 노이즈를 억제하고 어두운 영역의 질감을 살림',
    category: 'lowlight',
    usageCount: 0,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    isBuiltIn: true,
    params: {
      upscaleFactor: 2,
      sharpen: 32,
      denoise: 68,
      detailRecovery: 56,
      deblock: 48,
      contrast: 110,
      saturation: 104,
      targetFps: 30,
      frameBlending: false,
      motionBlurEnabled: true,
      motionBlurStrength: 34,
      shutterAngle: 150,
      blurSamples: 5,
      motionSensitivity: 48,
      edgeProtection: 72,
    },
    editorConfig: { ...DEFAULT_EDITOR_CONFIG },
  },
];

export const CATEGORY_LABELS: Record<PresetCategory, string> = {
  cinema: '시네마',
  anime: '애니메이션',
  gaming: '게임',
  lowlight: '저조도',
  custom: '사용자',
};

export const STATUS_LABELS: Record<JobStatus, string> = {
  completed: '완료',
  draft: '임시저장',
  failed: '실패',
};

export const EASING_TEMPLATES: Record<Exclude<KeyframeEasing, 'custom'>, BezierControlPoints> = {
  quadOut: [0.25, 0.46, 0.45, 0.94],
  quadIn: [0.55, 0.09, 0.68, 0.53],
  easeOut: [0.16, 1.0, 0.3, 1.0],
  easeIn: [0.7, 0.0, 0.84, 0.0],
  easeInOut: [0.42, 0.0, 0.58, 1.0],
  linear: [0.0, 0.0, 1.0, 1.0],
  bounce: [0.34, 1.56, 0.64, 1.0],
};

export const EASING_LABELS: Record<KeyframeEasing, string> = {
  quadOut: '쿼드 아웃',
  quadIn: '쿼드 인',
  easeOut: '이즈 아웃',
  easeIn: '이즈 인',
  easeInOut: '이즈 인·아웃',
  linear: '선형',
  bounce: '탄성',
  custom: '커스텀',
};

export function sanitizeBezier(raw: unknown): BezierControlPoints | undefined {
  if (!Array.isArray(raw) || raw.length !== 4) return undefined;
  const vals = raw.map(Number);
  if (vals.some((v) => !Number.isFinite(v))) return undefined;
  return [
    Number(clampNumber(vals[0], 0, 1, 0.42).toFixed(3)),
    Number(clampNumber(vals[1], -0.5, 1.6, 0).toFixed(3)),
    Number(clampNumber(vals[2], 0, 1, 0.58).toFixed(3)),
    Number(clampNumber(vals[3], -0.5, 1.6, 1).toFixed(3)),
  ];
}

export function getKeyframeBezier(
  easing: KeyframeEasing,
  bezier?: BezierControlPoints,
): BezierControlPoints {
  if (bezier) {
    const clean = sanitizeBezier(bezier);
    if (clean) return clean;
  }
  if (easing !== 'custom' && EASING_TEMPLATES[easing]) {
    return [...EASING_TEMPLATES[easing]] as BezierControlPoints;
  }
  return [...EASING_TEMPLATES.easeInOut] as BezierControlPoints;
}

export function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function sanitizeParams(input: Partial<EnhancementParams> | undefined | null): EnhancementParams {
  const src = input ?? {};
  const validScales: UpscaleFactor[] = [1, 1.5, 2, 4];
  const validFps: TargetFps[] = [24, 30, 60, 120, 144, 240];
  const upscaleFactor = validScales.includes(src.upscaleFactor as UpscaleFactor)
    ? (src.upscaleFactor as UpscaleFactor)
    : DEFAULT_PARAMS.upscaleFactor;
  const targetFps = validFps.includes(src.targetFps as TargetFps)
    ? (src.targetFps as TargetFps)
    : DEFAULT_PARAMS.targetFps;

  return {
    upscaleFactor,
    sharpen: Math.round(clampNumber(Number(src.sharpen), 0, 100, DEFAULT_PARAMS.sharpen)),
    denoise: Math.round(clampNumber(Number(src.denoise), 0, 100, DEFAULT_PARAMS.denoise)),
    detailRecovery: Math.round(clampNumber(Number(src.detailRecovery), 0, 100, DEFAULT_PARAMS.detailRecovery)),
    deblock: Math.round(clampNumber(Number(src.deblock), 0, 100, DEFAULT_PARAMS.deblock)),
    contrast: Math.round(clampNumber(Number(src.contrast), 50, 150, DEFAULT_PARAMS.contrast)),
    saturation: Math.round(clampNumber(Number(src.saturation), 0, 200, DEFAULT_PARAMS.saturation)),
    targetFps,
    frameBlending: typeof src.frameBlending === 'boolean' ? src.frameBlending : DEFAULT_PARAMS.frameBlending,
    motionBlurEnabled:
      typeof src.motionBlurEnabled === 'boolean' ? src.motionBlurEnabled : DEFAULT_PARAMS.motionBlurEnabled,
    motionBlurStrength: Math.round(
      clampNumber(Number(src.motionBlurStrength), 0, 100, DEFAULT_PARAMS.motionBlurStrength),
    ),
    shutterAngle: Math.round(clampNumber(Number(src.shutterAngle), 0, 360, DEFAULT_PARAMS.shutterAngle)),
    blurSamples: Math.round(clampNumber(Number(src.blurSamples), 1, 12, DEFAULT_PARAMS.blurSamples)),
    motionSensitivity: Math.round(
      clampNumber(Number(src.motionSensitivity), 0, 100, DEFAULT_PARAMS.motionSensitivity),
    ),
    edgeProtection: Math.round(clampNumber(Number(src.edgeProtection), 0, 100, DEFAULT_PARAMS.edgeProtection)),
  };
}

export function sanitizeKeyframe(raw: Partial<EditorKeyframe> | undefined | null, idx = 0): EditorKeyframe {
  const src = raw ?? {};
  const validEasings: KeyframeEasing[] = [
    'linear',
    'easeIn',
    'easeOut',
    'easeInOut',
    'quadIn',
    'quadOut',
    'bounce',
    'custom',
  ];
  const easing = validEasings.includes(src.easing as KeyframeEasing) ? (src.easing as KeyframeEasing) : 'easeInOut';
  const bezier = sanitizeBezier(src.bezier);
  return {
    id: typeof src.id === 'string' && src.id.length > 0 ? src.id.slice(0, 48) : `kf_${idx}_${Math.round(Number(src.timeSec || 0) * 100)}`,
    timeSec: Number(clampNumber(Number(src.timeSec), 0, 86400, 0).toFixed(2)),
    zoom: Number(clampNumber(Number(src.zoom), 1, 4, 1).toFixed(2)),
    panX: Math.round(clampNumber(Number(src.panX), -100, 100, 0)),
    panY: Math.round(clampNumber(Number(src.panY), -100, 100, 0)),
    rotation: Number(clampNumber(Number(src.rotation), -45, 45, 0).toFixed(1)),
    shakeIntensity: Math.round(clampNumber(Number(src.shakeIntensity), 0, 100, 0)),
    shakeFrequency: Math.round(clampNumber(Number(src.shakeFrequency), 1, 30, DEFAULT_EDITOR_CONFIG.shakeFrequency)),
    shakeRotation: Number(clampNumber(Number(src.shakeRotation), 0, 20, DEFAULT_EDITOR_CONFIG.shakeRotation).toFixed(1)),
    fogIntensity: Math.round(clampNumber(Number(src.fogIntensity), 0, 100, 0)),
    fogBlurCount: Math.round(clampNumber(Number(src.fogBlurCount), 1, 16, DEFAULT_EDITOR_CONFIG.fogBlurCount)),
    trackingZoom: Number(clampNumber(Number(src.trackingZoom), 1, 3, DEFAULT_EDITOR_CONFIG.trackingZoom).toFixed(2)),
    sharpen: Math.round(clampNumber(Number(src.sharpen), 0, 100, DEFAULT_PARAMS.sharpen)),
    denoise: Math.round(clampNumber(Number(src.denoise), 0, 100, DEFAULT_PARAMS.denoise)),
    detailRecovery: Math.round(clampNumber(Number(src.detailRecovery), 0, 100, DEFAULT_PARAMS.detailRecovery)),
    deblock: Math.round(clampNumber(Number(src.deblock), 0, 100, DEFAULT_PARAMS.deblock)),
    contrast: Math.round(clampNumber(Number(src.contrast), 50, 150, DEFAULT_PARAMS.contrast)),
    saturation: Math.round(clampNumber(Number(src.saturation), 0, 200, DEFAULT_PARAMS.saturation)),
    motionBlurStrength: Math.round(clampNumber(Number(src.motionBlurStrength), 0, 100, DEFAULT_PARAMS.motionBlurStrength)),
    shutterAngle: Math.round(clampNumber(Number(src.shutterAngle), 0, 360, DEFAULT_PARAMS.shutterAngle)),
    easing,
    ...(bezier ? { bezier } : {}),
  };
}

export function sanitizeEditorConfig(input: Partial<EditorConfig> | undefined | null): EditorConfig {
  const src = input ?? {};
  const rawKfs = Array.isArray(src.keyframes) ? src.keyframes : [];
  const keyframes = rawKfs
    .slice(0, FIELD_LIMITS.MAX_KEYFRAMES)
    .map((kf, i) => sanitizeKeyframe(kf as Partial<EditorKeyframe>, i))
    .sort((a, b) => a.timeSec - b.timeSec);

  return {
    zoom: Number(clampNumber(Number(src.zoom), 1, 4, DEFAULT_EDITOR_CONFIG.zoom).toFixed(2)),
    panX: Math.round(clampNumber(Number(src.panX), -100, 100, DEFAULT_EDITOR_CONFIG.panX)),
    panY: Math.round(clampNumber(Number(src.panY), -100, 100, DEFAULT_EDITOR_CONFIG.panY)),
    rotation: Number(clampNumber(Number(src.rotation), -45, 45, DEFAULT_EDITOR_CONFIG.rotation).toFixed(1)),
    shakeEnabled: typeof src.shakeEnabled === 'boolean' ? src.shakeEnabled : DEFAULT_EDITOR_CONFIG.shakeEnabled,
    shakeIntensity: Math.round(clampNumber(Number(src.shakeIntensity), 0, 100, DEFAULT_EDITOR_CONFIG.shakeIntensity)),
    shakeFrequency: Math.round(clampNumber(Number(src.shakeFrequency), 1, 30, DEFAULT_EDITOR_CONFIG.shakeFrequency)),
    shakeRotation: Number(clampNumber(Number(src.shakeRotation), 0, 20, DEFAULT_EDITOR_CONFIG.shakeRotation).toFixed(1)),
    fogEnabled: typeof src.fogEnabled === 'boolean' ? src.fogEnabled : DEFAULT_EDITOR_CONFIG.fogEnabled,
    fogIntensity: Math.round(clampNumber(Number(src.fogIntensity), 0, 100, DEFAULT_EDITOR_CONFIG.fogIntensity)),
    fogBlurCount: Math.round(clampNumber(Number(src.fogBlurCount), 1, 16, DEFAULT_EDITOR_CONFIG.fogBlurCount)),
    trackingEnabled: typeof src.trackingEnabled === 'boolean' ? src.trackingEnabled : DEFAULT_EDITOR_CONFIG.trackingEnabled,
    trackingSmoothing: Math.round(clampNumber(Number(src.trackingSmoothing), 0, 100, DEFAULT_EDITOR_CONFIG.trackingSmoothing)),
    trackingZoom: Number(clampNumber(Number(src.trackingZoom), 1, 3, DEFAULT_EDITOR_CONFIG.trackingZoom).toFixed(2)),
    trackingTargetX: Number(clampNumber(Number(src.trackingTargetX), 0, 1, DEFAULT_EDITOR_CONFIG.trackingTargetX).toFixed(3)),
    trackingTargetY: Number(clampNumber(Number(src.trackingTargetY), 0, 1, DEFAULT_EDITOR_CONFIG.trackingTargetY).toFixed(3)),
    keyframes,
  };
}

export function formatResolutionLabel(width: number, height: number): string {
  const maxDim = Math.max(width, height);
  if (maxDim >= 3800) return '4K';
  if (maxDim >= 2500) return 'QHD';
  if (maxDim >= 1900) return 'FHD';
  if (maxDim >= 1200) return 'HD';
  return `${width}×${height}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00.0';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function formatDateTime(date: Date): string {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '-';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}.${m}.${d} ${hh}:${mm}`;
}

export function formatTimeShort(date: Date): string {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}`;
}

export function computeTargetDimensions(width: number, height: number, factor: UpscaleFactor) {
  const w = Math.max(16, Math.min(15360, Math.round((width * factor) / 2) * 2));
  const h = Math.max(16, Math.min(15360, Math.round((height * factor) / 2) * 2));
  return { width: w, height: h };
}
