import React, { useEffect, useRef, useState } from 'react';
import {
  Upload,
  X,
  MoveHorizontal,
  ZoomIn,
  Video,
  Crosshair,
  SlidersHorizontal,
  Zap,
  Download,
} from 'lucide-react';
import {
  type ActiveSource,
  type BezierControlPoints,
  computeTargetDimensions,
  type EditorConfig,
  type EditorKeyframe,
  type EnhancementParams,
  formatResolutionLabel,
  getKeyframeBezier,
  type KeyframeEasing,
  type ViewMode,
} from '../types';
import { drawEnhancedVideoFrame } from '../engine/videoProcessor';
import { WebGLVideoEnhancer } from '../engine/webglEnhancer';
import { evaluateFrameTransform, SubjectMotionTracker } from '../engine/keyframeEngine';
import { PWAInstallButton } from './PWAInstallButton';
import { TimelinePanel } from './TimelinePanel';

interface StudioViewportProps {
  source: ActiveSource | null;
  params: EnhancementParams;
  editorConfig: EditorConfig;
  viewMode: ViewMode;
  pickTrackingMode: boolean;
  onChangeViewMode: (mode: ViewMode) => void;
  onChangeEditorConfig: (patch: Partial<EditorConfig>) => void;
  onSetPickTrackingMode: (active: boolean) => void;
  onUploadFile: (file: File) => void;
  onImportCacFile: (file: File) => void;
  uploadError: string | null;
  onClearUploadError: () => void;
  isExporting: boolean;
  exportProgress: number;
  onCancelExport: () => void;
  mobileInspectorOpen: boolean;
  onToggleMobileInspector: () => void;
  onQuickUltraMaster: () => void;
  onExportVideo: () => void;
  keyframeRequestSeq: number;
  onKeyframeFeedback: (message: string) => void;
  videoPreviewCanvasRef?: React.MutableRefObject<HTMLCanvasElement | null>;
}

const VIEW_MODES: { id: ViewMode; label: string }[] = [
  { id: 'split', label: '스플릿' },
  { id: 'side', label: '좌우' },
  { id: 'after', label: '보정본' },
  { id: 'before', label: '원본' },
];

const ZOOM_OPTIONS = [1, 1.5, 2, 3, 4];

export function StudioViewport({
  source,
  params,
  editorConfig,
  viewMode,
  pickTrackingMode,
  onChangeViewMode,
  onChangeEditorConfig,
  onSetPickTrackingMode,
  onUploadFile,
  onImportCacFile,
  uploadError,
  onClearUploadError,
  isExporting,
  exportProgress,
  onCancelExport,
  mobileInspectorOpen,
  onToggleMobileInspector,
  onQuickUltraMaster,
  onExportVideo,
  keyframeRequestSeq,
  onKeyframeFeedback,
  videoPreviewCanvasRef,
}: StudioViewportProps) {
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [splitRatio, setSplitRatio] = useState(50);
  const [previewZoom, setPreviewZoom] = useState(1);
  const [draggingSplit, setDraggingSplit] = useState(false);
  const [dragOverUpload, setDragOverUpload] = useState(false);
  const [selectedKeyframeId, setSelectedKeyframeId] = useState<string | null>(null);
  const [trackedOverlay, setTrackedOverlay] = useState<{ x: number; y: number } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const viewportBoxRef = useRef<HTMLDivElement>(null);
  const beforeCanvasRef = useRef<HTMLCanvasElement>(null);
  const afterCanvasRef = useRef<HTMLCanvasElement>(null);
  const accumCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const webglRef = useRef<WebGLVideoEnhancer | null>(null);
  const trackerRef = useRef<SubjectMotionTracker | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const paramsRef = useRef(params);
  const editorRef = useRef(editorConfig);
  const isExportingRef = useRef(isExporting);
  const hasAccumRef = useRef(false);

  useEffect(() => {
    paramsRef.current = params;
  }, [params]);

  useEffect(() => {
    isExportingRef.current = isExporting;
    const vid = videoRef.current;
    if (!vid || !source) return;
    if (isExporting) {
      vid.pause();
    } else if (isPlaying) {
      void vid.play().catch(() => {});
    }
  }, [isExporting, isPlaying, source]);

  useEffect(() => {
    editorRef.current = editorConfig;
    if (trackerRef.current && !isPlaying) {
      trackerRef.current.setTarget(editorConfig.trackingTargetX, editorConfig.trackingTargetY);
    }
  }, [editorConfig, isPlaying]);

  useEffect(() => {
    if (videoPreviewCanvasRef) {
      videoPreviewCanvasRef.current = afterCanvasRef.current;
    }
  });

  useEffect(() => {
    hasAccumRef.current = false;
    webglRef.current?.resetTemporal();
    setCurrentTime(0);
    setSelectedKeyframeId(null);
    if (source) setIsPlaying(true);
  }, [source?.id]);

  // Reset tracker position when user manually picks a new target
  useEffect(() => {
    if (trackerRef.current) {
      trackerRef.current.setTarget(editorConfig.trackingTargetX, editorConfig.trackingTargetY);
    }
    setTrackedOverlay(
      editorConfig.trackingEnabled
        ? { x: editorConfig.trackingTargetX, y: editorConfig.trackingTargetY }
        : null,
    );
  }, [editorConfig.trackingTargetX, editorConfig.trackingTargetY, editorConfig.trackingEnabled]);

  // GPU WebGL full-resolution real-time rendering loop with keyframes, shake & tracking
  useEffect(() => {
    if (!source) return;

    if (!trackerRef.current) {
      trackerRef.current = new SubjectMotionTracker();
      trackerRef.current.setTarget(
        editorRef.current.trackingTargetX,
        editorRef.current.trackingTargetY,
      );
    }

    const aCanvas = afterCanvasRef.current;
    if (aCanvas && !webglRef.current) {
      try {
        webglRef.current = new WebGLVideoEnhancer(aCanvas);
      } catch {
        webglRef.current = null;
      }
    }

    const previewW = Math.min(
      1920,
      Math.max(960, Math.round((source.width * Math.min(params.upscaleFactor, 2)) / 2) * 2),
    );
    const aspect = source.height > 0 ? source.width / source.height : 16 / 9;
    const previewH = Math.max(180, Math.round(previewW / aspect / 2) * 2);

    if (!accumCanvasRef.current) {
      const ac = document.createElement('canvas');
      ac.width = Math.min(1280, previewW);
      ac.height = Math.min(720, previewH);
      accumCanvasRef.current = ac;
    }

    let rafId = 0;
    let lastFrameEmit = performance.now();
    let lastUiTimeSync = performance.now();

    const renderLoop = (now: number) => {
      // Pause preview GPU/CPU work during export to eliminate double-decoding & stutter
      if (isExportingRef.current) {
        rafId = requestAnimationFrame(renderLoop);
        return;
      }

      const p = paramsRef.current;
      const ed = editorRef.current;
      const minIntervalMs = p.targetFps === 24 ? 41 : p.targetFps === 30 ? 33 : 0;

      if (now - lastFrameEmit >= minIntervalMs) {
        lastFrameEmit = now;
        const vid = videoRef.current;
        const bCanvas = beforeCanvasRef.current;
        const activeAfter = afterCanvasRef.current;
        const bCtx = bCanvas?.getContext('2d');

        if (vid && vid.readyState >= 2 && bCanvas && activeAfter && bCtx) {
          const bW = Math.min(1920, source.width || previewW);
          const bH = Math.min(1080, source.height || previewH);
          if (bCanvas.width !== bW || bCanvas.height !== bH) {
            bCanvas.width = bW;
            bCanvas.height = bH;
          }
          bCtx.drawImage(vid, 0, 0, bW, bH);

          let trackedPt: { x: number; y: number } | null = null;
          if (ed.trackingEnabled && trackerRef.current) {
            trackedPt = trackerRef.current.update(
              vid,
              ed.trackingTargetX,
              ed.trackingTargetY,
              ed.trackingSmoothing,
            );
          }

          const evaluated = evaluateFrameTransform(vid.currentTime, p, ed, trackedPt);

          if (webglRef.current) {
            try {
              webglRef.current.render(vid, previewW, previewH, evaluated.effectiveParams, {
                zoom: evaluated.zoom,
                panX: evaluated.panX,
                panY: evaluated.panY,
                rotationRad: evaluated.rotationRad,
                fogOn: evaluated.fogOn,
                fogIntensity: evaluated.fogIntensity,
                fogBlurCount: evaluated.fogBlurCount,
              });
            } catch {
              webglRef.current.dispose();
              webglRef.current = null;
            }
          }
          if (!webglRef.current) {
            const aCtx = activeAfter.getContext('2d');
            if (aCtx && accumCanvasRef.current) {
              const fw = accumCanvasRef.current.width;
              const fh = accumCanvasRef.current.height;
              if (activeAfter.width !== fw || activeAfter.height !== fh) {
                activeAfter.width = fw;
                activeAfter.height = fh;
              }
              hasAccumRef.current = drawEnhancedVideoFrame(
                aCtx,
                vid,
                accumCanvasRef.current,
                fw,
                fh,
                evaluated.effectiveParams,
                hasAccumRef.current,
              );
            }
          }

          if (now - lastUiTimeSync > 110) {
            lastUiTimeSync = now;
            setCurrentTime(vid.currentTime);
            if (ed.trackingEnabled && trackedPt) {
              setTrackedOverlay({ x: trackedPt.x, y: trackedPt.y });
            }
          }
        }
      }

      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(rafId);
  }, [source?.id, source?.width, source?.height, params.upscaleFactor]);

  useEffect(() => {
    return () => {
      webglRef.current?.dispose();
      webglRef.current = null;
    };
  }, []);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !source || isExporting) return;
    if (isPlaying) {
      void vid.play().catch(() => setIsPlaying(false));
    } else {
      vid.pause();
    }
  }, [isPlaying, isExporting, source?.objectUrl]);

  const handleSplitPointerMove = (clientX: number) => {
    const el = viewportBoxRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitRatio(Math.min(98, Math.max(2, pct)));
  };

  useEffect(() => {
    if (!draggingSplit) return;
    const onMove = (e: PointerEvent) => handleSplitPointerMove(e.clientX);
    const onUp = () => setDraggingSplit(false);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [draggingSplit]);

  const handleSeek = (nextSec: number) => {
    if (!source) return;
    const clamped = Math.max(0, Math.min(source.durationSec || 1, nextSec));
    setCurrentTime(clamped);
    if (videoRef.current) {
      hasAccumRef.current = false;
      webglRef.current?.resetTemporal();
      videoRef.current.currentTime = clamped;
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOverUpload(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (file.name.toLowerCase().endsWith('.cac')) {
      onImportCacFile(file);
    } else {
      onUploadFile(file);
    }
  };

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!source || !pickTrackingMode) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / Math.max(1, rect.height)));
    trackerRef.current?.setTarget(x, y);
    onChangeEditorConfig({
      trackingEnabled: true,
      trackingTargetX: Number(x.toFixed(3)),
      trackingTargetY: Number(y.toFixed(3)),
    });
    onSetPickTrackingMode(false);
  };

  const handleAddOrUpdateKeyframe = (silent = false) => {
    if (!source) {
      if (!silent) onKeyframeFeedback('먼저 영상을 불러와 주세요.');
      return;
    }
    const curEditor = editorRef.current;
    const curParams = paramsRef.current;
    const t = Number(Math.max(0, Math.min(source.durationSec || 1, videoRef.current?.currentTime ?? currentTime)).toFixed(2));
    const existingIdx = curEditor.keyframes.findIndex((kf) => Math.abs(kf.timeSec - t) < 0.25);

    const snapshotFields = {
      zoom: curEditor.zoom,
      panX: curEditor.panX,
      panY: curEditor.panY,
      rotation: curEditor.rotation,
      shakeIntensity: curEditor.shakeIntensity,
      shakeFrequency: curEditor.shakeFrequency,
      shakeRotation: curEditor.shakeRotation,
      fogIntensity: curEditor.fogIntensity,
      fogBlurCount: curEditor.fogBlurCount,
      trackingZoom: curEditor.trackingZoom,
      sharpen: curParams.sharpen,
      denoise: curParams.denoise,
      detailRecovery: curParams.detailRecovery,
      deblock: curParams.deblock,
      contrast: curParams.contrast,
      saturation: curParams.saturation,
      motionBlurStrength: curParams.motionBlurStrength,
      shutterAngle: curParams.shutterAngle,
    };

    if (existingIdx >= 0) {
      const existing = curEditor.keyframes[existingIdx];
      const updated: EditorKeyframe = {
        ...existing,
        timeSec: t,
        ...snapshotFields,
      };
      const next = [...curEditor.keyframes];
      next[existingIdx] = updated;
      next.sort((a, b) => a.timeSec - b.timeSec);
      onChangeEditorConfig({ keyframes: next });
      setSelectedKeyframeId(updated.id);
      if (!silent) onKeyframeFeedback(`${t.toFixed(1)}초 키프레임을 현재 모든 효과 값으로 갱신했습니다.`);
      return;
    }

    const newKf: EditorKeyframe = {
      id: `kf_${Date.now()}_${Math.round(Math.random() * 999)}`,
      timeSec: t,
      ...snapshotFields,
      easing: 'easeInOut',
    };
    const next = [...curEditor.keyframes, newKf].sort((a, b) => a.timeSec - b.timeSec);
    onChangeEditorConfig({ keyframes: next });
    setSelectedKeyframeId(newKf.id);
    if (!silent) onKeyframeFeedback(`${t.toFixed(1)}초에 모든 효과 키프레임을 추가했습니다.`);
  };

  // Trigger keyframe capture whenever InspectorPanel clicks any section's ◆ KF button
  const lastKfSeqRef = useRef(keyframeRequestSeq);
  useEffect(() => {
    if (keyframeRequestSeq === lastKfSeqRef.current) return;
    lastKfSeqRef.current = keyframeRequestSeq;
    handleAddOrUpdateKeyframe(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyframeRequestSeq]);

  const handleUpdateKeyframeCurve = (
    id: string,
    easing: KeyframeEasing,
    bezier?: BezierControlPoints,
  ) => {
    const resolvedBezier = bezier ?? getKeyframeBezier(easing);
    const next = editorConfig.keyframes.map((kf) =>
      kf.id === id ? { ...kf, easing, bezier: resolvedBezier } : kf,
    );
    onChangeEditorConfig({ keyframes: next });
  };

  const handleDeleteKeyframe = (id: string) => {
    const next = editorConfig.keyframes.filter((kf) => kf.id !== id);
    onChangeEditorConfig({ keyframes: next });
    if (selectedKeyframeId === id) setSelectedKeyframeId(null);
  };

  const refWidth = source?.width ?? 1280;
  const refHeight = source?.height ?? 720;
  const targetDims = computeTargetDimensions(refWidth, refHeight, params.upscaleFactor);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-[#0B0D10]">
      {source && (
        <video
          ref={videoRef}
          src={source.objectUrl}
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          onLoadedData={() => {
            hasAccumRef.current = false;
            webglRef.current?.resetTemporal();
            if (isPlaying && videoRef.current) {
              void videoRef.current.play().catch(() => {});
            }
          }}
          className="pointer-events-none fixed -left-[9999px] top-0 h-px w-px opacity-0"
        />
      )}

      {/* Slim workspace toolbar */}
      <div className="flex shrink-0 items-center justify-between gap-2 overflow-x-auto border-b border-white/8 px-3 py-1.5 sm:px-4 sm:py-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#161B23] px-3 py-1.5 text-xs font-medium text-[#E5E7EB] transition-colors hover:border-[#38BDF8]/50 hover:bg-[#1C222C] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5 text-[#38BDF8]" />
            {source ? '다른 영상' : '영상 불러오기'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime,video/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadFile(file);
              e.target.value = '';
            }}
          />
          {source ? (
            <div className="hidden md:flex items-center gap-1.5 truncate text-[11px] text-[#9CA3AF]">
              <span className="max-w-[170px] truncate font-medium text-[#E5E7EB]">{source.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums whitespace-nowrap">
                {formatResolutionLabel(source.width, source.height)} →{' '}
                {formatResolutionLabel(targetDims.width, targetDims.height)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums whitespace-nowrap">{params.targetFps}fps</span>
            </div>
          ) : (
            <span className="hidden md:inline text-[11px] text-[#6B7280]">
              MP4 · WebM · MOV 영상 또는 .cac 프리셋 드래그 지원
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {source && editorConfig.trackingEnabled && (
            <button
              type="button"
              onClick={() => onSetPickTrackingMode(!pickTrackingMode)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                pickTrackingMode
                  ? 'border-[#38BDF8] bg-[#38BDF8]/20 text-[#7DD3FC]'
                  : 'border-white/10 bg-[#161B23] text-[#E5E7EB] hover:border-white/20'
              }`}
              title="화면에서 추적할 대상(얼굴·피사체) 클릭 지정"
            >
              <Crosshair className="h-3 w-3" />
              {pickTrackingMode ? '대상 클릭 대기' : '타깃 지정'}
            </button>
          )}

          <div className="flex items-center gap-0.5 rounded-md bg-[#161B23] p-0.5">
            {VIEW_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangeViewMode(m.id)}
                className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === m.id ? 'bg-[#0B0D10] text-white' : 'text-[#9CA3AF] hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              const nextIdx = (ZOOM_OPTIONS.indexOf(previewZoom) + 1) % ZOOM_OPTIONS.length;
              setPreviewZoom(ZOOM_OPTIONS[nextIdx]);
            }}
            className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#161B23] px-2 py-1.5 font-mono text-[11px] tabular-nums text-[#E5E7EB] transition-colors hover:border-white/20 whitespace-nowrap cursor-pointer"
            title="미리보기 확대 배율 전환"
          >
            <ZoomIn className="h-3 w-3 text-[#9CA3AF]" />
            {Math.round(previewZoom * 100)}%
          </button>

          <PWAInstallButton />
        </div>
      </div>

      {/* Inline upload error banner */}
      {uploadError && (
        <div className="mx-4 mt-2 flex items-center justify-between gap-3 rounded-md border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs text-red-200">
          <span>{uploadError}</span>
          <button
            type="button"
            onClick={onClearUploadError}
            className="text-red-300 hover:text-white cursor-pointer"
            aria-label="오류 닫기"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Stage + Multi-track Timeline */}
      <div
        className={`flex min-h-0 flex-1 flex-col items-center justify-center transition-[padding,gap] duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          mobileInspectorOpen
            ? 'gap-1.5 px-2.5 py-1.5 sm:gap-2 sm:px-4 sm:py-2 lg:gap-2.5 lg:px-4 lg:py-3'
            : 'gap-2 px-3 py-2 sm:gap-2.5 sm:px-4 sm:py-3'
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOverUpload(true);
        }}
        onDragLeave={() => setDragOverUpload(false)}
        onDrop={handleDrop}
      >
        <div
          ref={viewportBoxRef}
          onClick={handleStageClick}
          className={`relative flex w-full max-w-[1120px] flex-1 items-center justify-center overflow-hidden rounded-lg border bg-[#050608] transition-all duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            mobileInspectorOpen
              ? 'min-h-[120px] max-lg:landscape:min-h-[110px] lg:min-h-[260px]'
              : 'min-h-[200px] max-lg:landscape:min-h-[120px] sm:min-h-[260px]'
          } ${
            dragOverUpload
              ? 'border-[#38BDF8]'
              : pickTrackingMode
                ? 'border-[#38BDF8]/80 cursor-crosshair'
                : 'border-white/10'
          }`}
        >
          {source ? (
            <>
              {/* After (GPU WebGL Enhanced + Edited) Layer */}
              <div
                className={`absolute inset-0 flex items-center justify-center overflow-hidden ${
                  viewMode === 'side' ? 'left-1/2' : ''
                }`}
                style={{ display: viewMode === 'before' ? 'none' : 'flex' }}
              >
                <canvas
                  ref={afterCanvasRef}
                  className="h-full w-full object-contain transition-transform duration-150"
                  style={{ transform: `scale(${previewZoom})` }}
                />
              </div>

              {/* Before (Original) Layer */}
              <div
                className="absolute inset-0 overflow-hidden"
                style={{
                  display: viewMode === 'after' ? 'none' : 'block',
                  clipPath:
                    viewMode === 'split'
                      ? `inset(0 ${100 - splitRatio}% 0 0)`
                      : viewMode === 'side'
                        ? 'inset(0 50% 0 0)'
                        : undefined,
                }}
              >
                <canvas
                  ref={beforeCanvasRef}
                  className="h-full w-full object-contain transition-transform duration-150"
                  style={{ transform: `scale(${previewZoom})` }}
                />
              </div>

              {/* Face / Motion Tracking Reticle overlay (preview only, not exported) */}
              {editorConfig.trackingEnabled && trackedOverlay && !isExporting && (
                <div
                  className="pointer-events-none absolute z-10 h-14 w-14 -translate-x-1/2 -translate-y-1/2"
                  style={{
                    left: `${trackedOverlay.x * 100}%`,
                    top: `${trackedOverlay.y * 100}%`,
                  }}
                >
                  <span className="absolute left-0 top-0 h-3 w-3 border-l-2 border-t-2 border-[#38BDF8]" />
                  <span className="absolute right-0 top-0 h-3 w-3 border-r-2 border-t-2 border-[#38BDF8]" />
                  <span className="absolute bottom-0 left-0 h-3 w-3 border-b-2 border-l-2 border-[#38BDF8]" />
                  <span className="absolute bottom-0 right-0 h-3 w-3 border-b-2 border-r-2 border-[#38BDF8]" />
                  <span className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#38BDF8]" />
                </div>
              )}

              {/* Subtle corner captions */}
              <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/65 to-transparent px-3 py-2 text-[11px] font-medium text-white/90">
                <span>
                  {pickTrackingMode
                    ? '추적할 얼굴 또는 피사체 위치를 클릭하세요'
                    : viewMode === 'after'
                      ? ''
                      : '원본'}
                </span>
                <span>
                  {viewMode === 'before'
                    ? ''
                    : `보정 · ${formatResolutionLabel(targetDims.width, targetDims.height)} · ${params.targetFps}fps${
                        params.motionBlurEnabled ? ` · ${params.shutterAngle}°` : ''
                      }${editorConfig.shakeEnabled ? ' · Shake' : ''}${
                        editorConfig.trackingEnabled ? ' · 트래킹' : ''
                      }${editorConfig.fogEnabled ? ` · 안개 ${editorConfig.fogIntensity}%` : ''}`}
                </span>
              </div>

              {viewMode === 'side' && (
                <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-white/40" />
              )}

              {viewMode === 'split' && !pickTrackingMode && (
                <div
                  className="absolute inset-y-0 z-10 flex w-6 -translate-x-1/2 cursor-ew-resize items-center justify-center"
                  style={{ left: `${splitRatio}%` }}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setDraggingSplit(true);
                    handleSplitPointerMove(e.clientX);
                  }}
                  role="slider"
                  aria-label="원본과 보정본 비교 위치"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(splitRatio)}
                >
                  <div className="h-full w-px bg-white/80" />
                  <div className="absolute flex h-8 w-8 items-center justify-center rounded-full border border-white/30 bg-[#0B0D10]/85 text-white backdrop-blur-sm">
                    <MoveHorizontal className="h-3.5 w-3.5" />
                  </div>
                </div>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-full w-full flex-col items-center justify-center bg-[#0D1016] px-6 py-12 text-center transition-colors hover:bg-[#11161F] cursor-pointer"
            >
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-[#161B23]">
                <Video className="h-5 w-5 text-[#38BDF8]" />
              </div>
              <p className="font-display text-base font-semibold text-white">
                편집 · 보정할 영상을 불러오세요
              </p>
              <p className="mt-1.5 text-xs text-[#9CA3AF]">
                MP4 · WebM · MOV 영상 또는 .cac 프리셋 파일을 끌어다 놓으세요
              </p>
              <span className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-[#38BDF8] px-4 py-2 text-xs font-semibold text-[#0B0D10]">
                <Upload className="h-3.5 w-3.5" />
                영상 파일 선택
              </span>
            </button>
          )}

          {dragOverUpload && source && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#0B0D10]/85 text-center backdrop-blur-sm">
              <Upload className="mb-2 h-7 w-7 text-[#38BDF8]" />
              <p className="text-sm font-semibold text-white">영상 또는 .cac 프리셋 파일을 놓아주세요</p>
              <p className="mt-1 text-xs text-[#9CA3AF]">영상 교체 또는 프리셋 즉시 적용</p>
            </div>
          )}

          {isExporting && (
            <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#0B0D10]/88 p-6 text-center backdrop-blur-sm">
              <p className="font-display text-base font-semibold text-white">
                끊김 방지 최적화 인코딩 진행 중
              </p>
              <p className="mt-1 font-mono text-xs tabular-nums text-[#9CA3AF]">
                {targetDims.width}×{targetDims.height} · 최대 {Math.min(60, params.targetFps)}fps ·{' '}
                {params.motionBlurEnabled ? `셔터 ${params.shutterAngle}°` : '모션블러 끔'}
              </p>
              <p className="mt-1 text-[11px] text-[#6B7280]">
                성능 확보를 위해 미리보기를 잠시 멈추고 프레임 단위로 저장합니다
              </p>
              <div className="mt-4 h-1.5 w-60 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-[#38BDF8] transition-[width] duration-150"
                  style={{ width: `${exportProgress}%` }}
                />
              </div>
              <p className="mt-2 font-mono text-sm font-semibold tabular-nums text-[#38BDF8]">
                {exportProgress}%
              </p>
              <button
                type="button"
                onClick={onCancelExport}
                className="mt-4 rounded-md border border-white/15 px-4 py-1.5 text-xs font-medium text-[#E5E7EB] hover:bg-white/8 cursor-pointer"
              >
                취소
              </button>
            </div>
          )}
        </div>

        {/* Multi-track Timeline docked right under viewport */}
        <TimelinePanel
          hasSource={Boolean(source)}
          durationSec={source?.durationSec ?? 0}
          currentTime={currentTime}
          isPlaying={isPlaying}
          editorConfig={editorConfig}
          selectedKeyframeId={selectedKeyframeId}
          onSelectKeyframe={setSelectedKeyframeId}
          onTogglePlay={() => setIsPlaying((p) => !p)}
          onSeek={handleSeek}
          onAddOrUpdateKeyframe={() => handleAddOrUpdateKeyframe(false)}
          onUpdateKeyframeCurve={handleUpdateKeyframeCurve}
          onDeleteKeyframe={handleDeleteKeyframe}
        />

        {/* Mobile-only quick action bar (toggles smooth inline Inspector panel below/beside video) */}
        <div className="grid w-full max-w-[1120px] shrink-0 grid-cols-[1fr_auto_auto] gap-1.5 lg:hidden">
          <button
            type="button"
            onClick={onToggleMobileInspector}
            aria-expanded={mobileInspectorOpen}
            className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              mobileInspectorOpen
                ? 'border-[#38BDF8]/60 bg-[#38BDF8]/15 text-[#7DD3FC]'
                : 'border-white/12 bg-[#161B23] text-white hover:border-[#38BDF8]/50'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#38BDF8]" />
            {mobileInspectorOpen ? '세부 설정 접기' : '세부 설정 · 효과'}
          </button>
          <button
            type="button"
            onClick={onQuickUltraMaster}
            className="inline-flex h-9 items-center justify-center gap-1 rounded-md border border-[#38BDF8]/35 bg-[#38BDF8]/12 px-3 text-xs font-semibold text-[#7DD3FC] whitespace-nowrap cursor-pointer"
          >
            <Zap className="h-3.5 w-3.5" />
            극한
          </button>
          <button
            type="button"
            onClick={onExportVideo}
            disabled={isExporting || !source}
            className="inline-flex h-9 items-center justify-center gap-1 rounded-md bg-[#38BDF8] px-3.5 text-xs font-semibold text-[#0B0D10] disabled:opacity-45 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
          >
            <Download className="h-3.5 w-3.5" />
            내보내기
          </button>
        </div>
      </div>
    </div>
  );
}
