import {
  type ActiveSource,
  computeTargetDimensions,
  type EditorConfig,
  type EnhancementParams,
  FIELD_LIMITS,
  type OutputFormat,
} from '../types';
import { WebGLVideoEnhancer } from './webglEnhancer';
import { evaluateFrameTransform, SubjectMotionTracker } from './keyframeEngine';

export interface ProcessedExportResult {
  blob: Blob;
  mimeType: string;
  fileName: string;
  outputWidth: number;
  outputHeight: number;
  renderTimeMs: number;
  thumbnailUrl?: string;
}

/**
 * Generates a lightweight JPEG thumbnail constrained safely under Firestore's payload cap.
 */
export function captureCompactThumbnail(sourceCanvas: HTMLCanvasElement): string | undefined {
  try {
    const thumbW = 280;
    const aspect = sourceCanvas.height > 0 ? sourceCanvas.width / sourceCanvas.height : 16 / 9;
    const thumbH = Math.max(80, Math.round(thumbW / aspect));
    const c = document.createElement('canvas');
    c.width = thumbW;
    c.height = thumbH;
    const ctx = c.getContext('2d');
    if (!ctx) return undefined;
    ctx.drawImage(sourceCanvas, 0, 0, thumbW, thumbH);
    const dataUrl = c.toDataURL('image/jpeg', 0.62);
    if (dataUrl.length <= FIELD_LIMITS.THUMBNAIL_MAX) {
      return dataUrl;
    }
    const lowerUrl = c.toDataURL('image/jpeg', 0.42);
    return lowerUrl.length <= FIELD_LIMITS.THUMBNAIL_MAX ? lowerUrl : undefined;
  } catch {
    return undefined;
  }
}

/**
 * CPU fallback unsharp mask + local contrast recovery + edge-aware denoise (only used when WebGL is unavailable).
 */
export function applySharpenAndDetail(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  sharpen: number,
  detailRecovery: number,
  edgeProtection: number,
  denoise: number,
  deblock: number,
) {
  const effectiveSharp = sharpen * 0.011 + detailRecovery * 0.0055;
  const effectiveSoft = denoise * 0.004 + deblock * 0.0032;
  if (effectiveSharp < 0.02 && effectiveSoft < 0.02) return;
  if (w * h > 1280 * 720) return;

  const imgData = ctx.getImageData(0, 0, w, h);
  const src = imgData.data;
  const out = new Uint8ClampedArray(src);
  const stride = w * 4;
  const edgeProtectThreshold = 14 + edgeProtection * 0.55;

  for (let y = 1; y < h - 1; y++) {
    const row = y * stride;
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x * 4;
      const cR = src[idx];
      const cG = src[idx + 1];
      const cB = src[idx + 2];

      const nR = (src[idx - stride] + src[idx + stride] + src[idx - 4] + src[idx + 4]) * 0.25;
      const nG = (src[idx - stride + 1] + src[idx + stride + 1] + src[idx - 3] + src[idx + 5]) * 0.25;
      const nB = (src[idx - stride + 2] + src[idx + stride + 2] + src[idx - 2] + src[idx + 6]) * 0.25;

      const dR = cR - nR;
      const dG = cG - nG;
      const dB = cB - nB;
      const diffMag = Math.abs(dR) + Math.abs(dG) + Math.abs(dB);

      let blend = 0;
      if (effectiveSoft > 0 && diffMag < edgeProtectThreshold) {
        blend = -Math.min(0.65, effectiveSoft * (1 - diffMag / edgeProtectThreshold));
      }

      let boost = effectiveSharp;
      if (diffMag > 160) {
        boost *= 0.45;
      }

      const factor = boost + blend;
      out[idx] = cR + dR * factor;
      out[idx + 1] = cG + dG * factor;
      out[idx + 2] = cB + dB * factor;
    }
  }

  imgData.data.set(out);
  ctx.putImageData(imgData, 0, 0);
}

/**
 * Fallback 2D renderer when WebGL is unavailable.
 */
export function drawEnhancedVideoFrame(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  accumCanvas: HTMLCanvasElement,
  w: number,
  h: number,
  params: EnhancementParams,
  hasAccumFrame: boolean,
): boolean {
  const accumCtx = accumCanvas.getContext('2d');
  if (!accumCtx) return false;

  const contrastPct = params.contrast;
  const satPct = params.saturation;
  const brightnessPct = 100 + params.detailRecovery * 0.05;
  const filterStr = `contrast(${contrastPct}%) saturate(${satPct}%) brightness(${brightnessPct}%)`;

  if (params.motionBlurEnabled && params.motionBlurStrength > 0 && hasAccumFrame) {
    const shutterRatio = (params.shutterAngle / 360) * (params.motionBlurStrength / 100);
    const sensitivityFactor = 0.6 + (params.motionSensitivity / 100) * 0.5;
    const sampleSmooth = 0.85 + Math.min(12, Math.max(1, params.blurSamples)) * 0.025;
    const decayAlpha = Math.max(0.14, Math.min(0.92, 1 - shutterRatio * 0.78 * sensitivityFactor * sampleSmooth));
    accumCtx.save();
    accumCtx.globalAlpha = decayAlpha;
    accumCtx.filter = filterStr;
    accumCtx.drawImage(video, 0, 0, w, h);
    accumCtx.restore();
  } else {
    accumCtx.save();
    accumCtx.globalAlpha = 1;
    accumCtx.filter = filterStr;
    accumCtx.drawImage(video, 0, 0, w, h);
    accumCtx.restore();
  }

  ctx.save();
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(accumCanvas, 0, 0, w, h);
  ctx.restore();

  applySharpenAndDetail(
    ctx,
    w,
    h,
    params.sharpen,
    params.detailRecovery,
    params.edgeProtection,
    params.denoise,
    params.deblock,
  );
  return true;
}

function chooseSupportedMimeType(preferred: OutputFormat): string {
  if (typeof MediaRecorder === 'undefined') return 'video/webm';
  // Prefer hardware-accelerated H.264/AVC codecs first to minimize real-time encoding lag
  const candidates =
    preferred === 'mp4'
      ? [
          'video/mp4;codecs=avc1.42E01E',
          'video/mp4;codecs=avc1.640028',
          'video/mp4;codecs=avc1',
          'video/mp4',
          'video/webm;codecs=vp8',
          'video/webm;codecs=vp9',
          'video/webm',
        ]
      : [
          'video/webm;codecs=h264',
          'video/webm;codecs=vp8',
          'video/webm;codecs=vp9',
          'video/webm',
          'video/mp4',
        ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return 'video/webm';
}

function isLowPowerOrSoftwareDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isMobile = /Android|iPhone|iPad|iPod/i.test(ua);
  const lowCores = typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4;
  return isMobile || lowCores;
}

interface CaptureTrack extends MediaStreamTrack {
  requestFrame?: () => void;
}

/**
 * Exports a smooth GPU-enhanced & edited video (WebM or MP4) with keyframes, shake, fog & tracking baked in.
 * Uses frame-synchronized captureStream(0) + requestFrame() when supported to avoid duplicate/dropped frames.
 */
export async function exportProcessedVideo(options: {
  source: ActiveSource;
  params: EnhancementParams;
  editorConfig: EditorConfig;
  outputFormat: OutputFormat;
  onProgress: (pct: number) => void;
  signal: AbortSignal;
}): Promise<ProcessedExportResult> {
  const { source, params, editorConfig, outputFormat, onProgress, signal } = options;
  const startedAt = performance.now();

  const targetDims = computeTargetDimensions(source.width, source.height, params.upscaleFactor);
  // Prevent real-time MediaRecorder choking on mobile/low-core devices while preserving high fidelity
  const lowPower = isLowPowerOrSoftwareDevice();
  const maxExportWidth = lowPower
    ? 1920
    : params.upscaleFactor >= 4
      ? 2560
      : 1920;
  const scaleDown = targetDims.width > maxExportWidth ? maxExportWidth / targetDims.width : 1;
  const renderW = Math.max(320, Math.round((targetDims.width * scaleDown) / 2) * 2);
  const renderH = Math.max(180, Math.round((targetDims.height * scaleDown) / 2) * 2);

  // Cap real-time encoder fps to 60 so browser MediaRecorder doesn't drop frames or freeze
  const captureFps = Math.min(60, Math.max(24, params.targetFps));

  // Scale shader cost slightly on very high resolutions so each frame finishes well inside its frame budget
  const exportParams: EnhancementParams =
    renderW >= 2200
      ? {
          ...params,
          blurSamples: Math.min(params.blurSamples, 6),
        }
      : {
          ...params,
          blurSamples: Math.min(params.blurSamples, 8),
        };

  const canvas = document.createElement('canvas');
  canvas.width = renderW;
  canvas.height = renderH;

  let webglEnhancer: WebGLVideoEnhancer | null = null;
  let fallbackCtx: CanvasRenderingContext2D | null = null;
  let accumCanvas: HTMLCanvasElement | null = null;
  const tracker = new SubjectMotionTracker();
  tracker.setTarget(editorConfig.trackingTargetX, editorConfig.trackingTargetY);

  try {
    // preserveDrawingBuffer: false avoids full-frame GPU copies on every frame
    webglEnhancer = new WebGLVideoEnhancer(canvas, { preserveDrawingBuffer: false });
  } catch {
    fallbackCtx = canvas.getContext('2d');
    if (!fallbackCtx) {
      throw new Error('캔버스 렌더링 컨텍스트를 생성할 수 없습니다.');
    }
    accumCanvas = document.createElement('canvas');
    accumCanvas.width = renderW;
    accumCanvas.height = renderH;
  }

  const exportDurationSec = Math.max(0.5, Math.min(source.durationSec, 180));
  const mimeType = chooseSupportedMimeType(outputFormat);
  const tempStream = canvas.captureStream(0);
  const videoTrack = tempStream.getVideoTracks()[0] as CaptureTrack | undefined;
  const supportsManualFrame = typeof videoTrack?.requestFrame === 'function';
  const stream = supportsManualFrame ? tempStream : canvas.captureStream(captureFps);
  if (!supportsManualFrame) {
    tempStream.getTracks().forEach((t) => t.stop());
  }

  const chunks: BlobPart[] = [];
  const pixels = renderW * renderH;
  const targetBitrate =
    pixels >= 2560 * 1440
      ? 16_000_000
      : pixels >= 1920 * 1080
        ? 10_000_000
        : pixels >= 1280 * 720
          ? 7_000_000
          : 5_000_000;

  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: targetBitrate,
  });

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const hiddenVideo = document.createElement('video');
  hiddenVideo.src = source.objectUrl;
  hiddenVideo.muted = true;
  hiddenVideo.playsInline = true;
  hiddenVideo.preload = 'auto';
  hiddenVideo.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    if (hiddenVideo.readyState >= 2) {
      resolve();
      return;
    }
    hiddenVideo.onloadeddata = () => resolve();
    hiddenVideo.onerror = () => reject(new Error('업로드된 영상을 읽을 수 없습니다.'));
  });
  hiddenVideo.currentTime = 0;

  let thumbnailUrl: string | undefined;

  return new Promise<ProcessedExportResult>((resolve, reject) => {
    let rafId = 0;
    let rvfcId = 0;
    let watchdogId = 0;
    let settled = false;
    let hasAccum = false;
    let lastRenderedVidTime = -1;
    let lastTrackTime = -1;
    let cachedTrackedPos: { x: number; y: number } | null = editorConfig.trackingEnabled
      ? tracker.getPosition()
      : null;
    let lastPct = -1;
    let lastProgressEmitAt = 0;
    const exportStart = performance.now();
    const safetyTimeoutSec = exportDurationSec * 2.5 + 10;

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (watchdogId) window.clearInterval(watchdogId);
      if (rvfcId && typeof hiddenVideo.cancelVideoFrameCallback === 'function') {
        hiddenVideo.cancelVideoFrameCallback(rvfcId);
      }
      hiddenVideo.onended = null;
      stream.getTracks().forEach((t) => t.stop());
      hiddenVideo.pause();
      hiddenVideo.src = '';
      webglEnhancer?.dispose();
    };

    const handleAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      if (recorder.state !== 'inactive') recorder.stop();
      reject(new DOMException('내보내기가 취소되었습니다.', 'AbortError'));
    };

    signal.addEventListener('abort', handleAbort, { once: true });

    recorder.onstop = () => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', handleAbort);
      cleanup();
      const blob = new Blob(chunks, { type: mimeType });
      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
      const baseName = source.name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9가-힣_\-]/g, '_');
      resolve({
        blob,
        mimeType,
        fileName: `${baseName}_${renderW}x${renderH}_${captureFps}fps_master.${ext}`,
        outputWidth: renderW,
        outputHeight: renderH,
        renderTimeMs: Math.round(performance.now() - startedAt),
        thumbnailUrl,
      });
    };

    recorder.onerror = () => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', handleAbort);
      cleanup();
      reject(new Error('영상 인코딩 중 오류가 발생했습니다.'));
    };

    const emitProgress = (vidTime: number) => {
      const now = performance.now();
      const pct = Math.min(99, Math.round((vidTime / exportDurationSec) * 100));
      if (pct !== lastPct && now - lastProgressEmitAt >= 150) {
        lastPct = pct;
        lastProgressEmitAt = now;
        onProgress(pct);
      }
    };

    const renderCurrentFrame = () => {
      const vidTime = hiddenVideo.currentTime;
      const shouldRender =
        lastRenderedVidTime < 0 ||
        Math.abs(vidTime - lastRenderedVidTime) > 0.001 ||
        editorConfig.shakeEnabled;

      if (shouldRender && hiddenVideo.readyState >= 2) {
        lastRenderedVidTime = vidTime;

        // Throttle CPU getImageData subject tracking to ~15Hz for smooth export speed
        if (editorConfig.trackingEnabled && (lastTrackTime < 0 || vidTime - lastTrackTime >= 0.066)) {
          lastTrackTime = vidTime;
          cachedTrackedPos = tracker.update(
            hiddenVideo,
            editorConfig.trackingTargetX,
            editorConfig.trackingTargetY,
            editorConfig.trackingSmoothing,
          );
        }

        const evaluated = evaluateFrameTransform(vidTime, exportParams, editorConfig, cachedTrackedPos);

        if (webglEnhancer) {
          webglEnhancer.render(hiddenVideo, renderW, renderH, evaluated.effectiveParams, {
            zoom: evaluated.zoom,
            panX: evaluated.panX,
            panY: evaluated.panY,
            rotationRad: evaluated.rotationRad,
            fogOn: evaluated.fogOn,
            fogIntensity: evaluated.fogIntensity,
            fogBlurCount: evaluated.fogBlurCount,
          });
        } else if (fallbackCtx && accumCanvas) {
          hasAccum = drawEnhancedVideoFrame(
            fallbackCtx,
            hiddenVideo,
            accumCanvas,
            renderW,
            renderH,
            evaluated.effectiveParams,
            hasAccum,
          );
        }

        if (supportsManualFrame && videoTrack?.requestFrame) {
          videoTrack.requestFrame();
        }

        // Capture thumbnail synchronously right after draw while framebuffer is valid
        if (!thumbnailUrl && vidTime >= Math.min(1.2, exportDurationSec * 0.2)) {
          thumbnailUrl = captureCompactThumbnail(canvas);
        }
      }

      emitProgress(vidTime);
    };

    const finishIfDone = (): boolean => {
      const elapsedSec = (performance.now() - exportStart) / 1000;
      const vidTime = hiddenVideo.currentTime;
      if (
        hiddenVideo.ended ||
        vidTime >= exportDurationSec - 0.04 ||
        elapsedSec >= safetyTimeoutSec
      ) {
        if (watchdogId) {
          window.clearInterval(watchdogId);
          watchdogId = 0;
        }
        onProgress(100);
        if (!thumbnailUrl) thumbnailUrl = captureCompactThumbnail(canvas);
        if (recorder.state !== 'inactive') recorder.stop();
        return true;
      }
      return false;
    };

    hiddenVideo.onended = () => {
      if (settled) return;
      renderCurrentFrame();
      finishIfDone();
    };

    watchdogId = window.setInterval(() => {
      if (settled) return;
      finishIfDone();
    }, 400);

    const useRvfc = typeof hiddenVideo.requestVideoFrameCallback === 'function';

    const onVideoFrame = () => {
      if (settled) return;
      renderCurrentFrame();
      if (finishIfDone()) return;
      rvfcId = hiddenVideo.requestVideoFrameCallback!(onVideoFrame);
    };

    const onRafStep = () => {
      if (settled) return;
      renderCurrentFrame();
      if (finishIfDone()) return;
      rafId = requestAnimationFrame(onRafStep);
    };

    // Use 1000ms timeslice to cut GC/IPC stalls by 5x compared to 200ms
    recorder.start(1000);
    void hiddenVideo.play().catch(() => {
      /* ignore autoplay restriction for muted offscreen playback */
    });

    if (useRvfc) {
      renderCurrentFrame();
      rvfcId = hiddenVideo.requestVideoFrameCallback!(onVideoFrame);
    } else {
      rafId = requestAnimationFrame(onRafStep);
    }
  });
}
