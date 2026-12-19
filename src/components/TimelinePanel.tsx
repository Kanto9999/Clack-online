import React, { useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Plus,
  Trash2,
  SkipBack,
  SkipForward,
  Diamond,
  Spline,
} from 'lucide-react';
import {
  type BezierControlPoints,
  type EditorConfig,
  type EditorKeyframe,
  EASING_LABELS,
  FIELD_LIMITS,
  formatTimecode,
  type KeyframeEasing,
} from '../types';
import { EasingGraphModal } from './EasingGraphModal';

interface TimelinePanelProps {
  hasSource: boolean;
  durationSec: number;
  currentTime: number;
  isPlaying: boolean;
  editorConfig: EditorConfig;
  selectedKeyframeId: string | null;
  onSelectKeyframe: (id: string | null) => void;
  onTogglePlay: () => void;
  onSeek: (timeSec: number) => void;
  onAddOrUpdateKeyframe: () => void;
  onUpdateKeyframeCurve: (id: string, easing: KeyframeEasing, bezier?: BezierControlPoints) => void;
  onDeleteKeyframe: (id: string) => void;
}

const EASING_OPTIONS: KeyframeEasing[] = [
  'quadOut',
  'quadIn',
  'easeOut',
  'easeIn',
  'easeInOut',
  'linear',
  'bounce',
  'custom',
];

export function TimelinePanel({
  hasSource,
  durationSec,
  currentTime,
  isPlaying,
  editorConfig,
  selectedKeyframeId,
  onSelectKeyframe,
  onTogglePlay,
  onSeek,
  onAddOrUpdateKeyframe,
  onUpdateKeyframeCurve,
  onDeleteKeyframe,
}: TimelinePanelProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [graphTargetId, setGraphTargetId] = useState<string | null>(null);

  const safeDuration = Math.max(0.1, durationSec || 1);
  const clampedTime = Math.max(0, Math.min(safeDuration, currentTime));
  const playheadPct = (clampedTime / safeDuration) * 100;

  const sortedKeyframes = useMemo(
    () => [...editorConfig.keyframes].sort((a, b) => a.timeSec - b.timeSec),
    [editorConfig.keyframes],
  );

  const selectedKeyframe: EditorKeyframe | null = useMemo(
    () => sortedKeyframes.find((kf) => kf.id === selectedKeyframeId) ?? null,
    [sortedKeyframes, selectedKeyframeId],
  );

  const nearbyKeyframe = useMemo(
    () => sortedKeyframes.find((kf) => Math.abs(kf.timeSec - clampedTime) < 0.25) ?? null,
    [sortedKeyframes, clampedTime],
  );

  // Active segment between keyframes under the playhead (or selected keyframe)
  const activeSegmentToId = useMemo(() => {
    if (sortedKeyframes.length < 2) return null;
    for (let i = 0; i < sortedKeyframes.length - 1; i++) {
      if (clampedTime >= sortedKeyframes[i].timeSec && clampedTime <= sortedKeyframes[i + 1].timeSec) {
        return sortedKeyframes[i + 1].id;
      }
    }
    const selIdx = sortedKeyframes.findIndex((kf) => kf.id === selectedKeyframeId);
    if (selIdx > 0) return sortedKeyframes[selIdx].id;
    return sortedKeyframes[1].id;
  }, [sortedKeyframes, clampedTime, selectedKeyframeId]);

  // Segment currently open in the 2-axis graph modal
  const graphSegment = useMemo(() => {
    if (!graphTargetId || sortedKeyframes.length < 2) return null;
    const idx = sortedKeyframes.findIndex((kf) => kf.id === graphTargetId);
    if (idx <= 0) return null;
    return {
      from: sortedKeyframes[idx - 1],
      to: sortedKeyframes[idx],
    };
  }, [graphTargetId, sortedKeyframes]);

  const scrubFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el || !hasSource) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    onSeek(ratio * safeDuration);
  };

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!hasSource) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    scrubFromClientX(e.clientX);
  };

  const handleTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!hasSource || e.buttons !== 1) return;
    scrubFromClientX(e.clientX);
  };

  const handleJumpPrev = () => {
    if (sortedKeyframes.length === 0) return;
    const prev = [...sortedKeyframes].reverse().find((kf) => kf.timeSec < clampedTime - 0.08);
    const target = prev ?? sortedKeyframes[0];
    onSeek(target.timeSec);
    onSelectKeyframe(target.id);
  };

  const handleJumpNext = () => {
    if (sortedKeyframes.length === 0) return;
    const next = sortedKeyframes.find((kf) => kf.timeSec > clampedTime + 0.08);
    const target = next ?? sortedKeyframes[sortedKeyframes.length - 1];
    onSeek(target.timeSec);
    onSelectKeyframe(target.id);
  };

  const handleOpenGraph = () => {
    if (sortedKeyframes.length < 2) return;
    const selIdx = sortedKeyframes.findIndex((kf) => kf.id === selectedKeyframeId);
    const targetId = selIdx > 0 ? sortedKeyframes[selIdx].id : activeSegmentToId ?? sortedKeyframes[1].id;
    onSelectKeyframe(targetId);
    setGraphTargetId(targetId);
  };

  const canAddMore =
    Boolean(nearbyKeyframe) || editorConfig.keyframes.length < FIELD_LIMITS.MAX_KEYFRAMES;
  const canOpenGraph = sortedKeyframes.length >= 2;

  return (
    <section className="w-full max-w-[1120px] shrink-0 rounded-lg border border-white/8 bg-[#11151B]">
      {/* Transport + Keyframe toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 px-3 py-1.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!hasSource}
            onClick={onTogglePlay}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-white/10 bg-[#161B23] text-white transition-colors hover:border-[#38BDF8]/50 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            aria-label={isPlaying ? '일시정지' : '재생'}
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 translate-x-[0.5px]" />}
          </button>
          <button
            type="button"
            disabled={!hasSource}
            onClick={() => onSeek(0)}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-white/10 bg-[#161B23] text-[#9CA3AF] transition-colors hover:border-white/20 hover:text-white disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            aria-label="처음으로 이동"
          >
            <RotateCcw className="h-3 w-3" />
          </button>

          <span className="ml-1 font-mono text-[11px] tabular-nums text-[#9CA3AF] whitespace-nowrap">
            <span className="text-[#E5E7EB]">{formatTimecode(clampedTime)}</span>
            <span className="mx-1 text-[#4B5563]">/</span>
            {formatTimecode(hasSource ? safeDuration : 0)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Selected keyframe quick editor */}
          {selectedKeyframe && (
            <div className="hidden sm:flex items-center gap-1.5 border-r border-white/10 pr-2">
              <span className="font-mono text-[10px] tabular-nums text-[#7DD3FC] whitespace-nowrap">
                KF {formatTimecode(selectedKeyframe.timeSec)}
              </span>
              <select
                value={selectedKeyframe.easing}
                onChange={(e) =>
                  onUpdateKeyframeCurve(selectedKeyframe.id, e.target.value as KeyframeEasing)
                }
                aria-label="키프레임 보간 곡선"
                className="h-6 rounded border border-white/10 bg-[#0B0D10] px-1.5 text-[10px] text-[#E5E7EB] focus:border-[#38BDF8] focus:outline-none"
              >
                {EASING_OPTIONS.map((ease) => (
                  <option key={ease} value={ease}>
                    {EASING_LABELS[ease]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => onDeleteKeyframe(selectedKeyframe.id)}
                className="flex h-6 w-6 items-center justify-center rounded text-[#9CA3AF] hover:bg-red-500/15 hover:text-red-300 cursor-pointer"
                aria-label="선택한 키프레임 삭제"
                title="키프레임 삭제"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={!canOpenGraph}
            onClick={handleOpenGraph}
            className={`inline-flex h-7 items-center gap-1 rounded border px-2 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed disabled:opacity-30 ${
              canOpenGraph
                ? 'border-amber-400/35 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20 hover:text-white'
                : 'border-white/10 bg-[#161B23] text-[#9CA3AF]'
            }`}
            title="키프레임 사이 속도 그래프 편집 (2축 베지어)"
          >
            <Spline className="h-3 w-3" />
            그래프
          </button>

          <button
            type="button"
            disabled={!hasSource || sortedKeyframes.length === 0}
            onClick={handleJumpPrev}
            className="flex h-7 w-7 items-center justify-center rounded border border-white/10 bg-[#161B23] text-[#9CA3AF] hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
            aria-label="이전 키프레임"
            title="이전 키프레임"
          >
            <SkipBack className="h-3 w-3" />
          </button>
          <button
            type="button"
            disabled={!hasSource || sortedKeyframes.length === 0}
            onClick={handleJumpNext}
            className="flex h-7 w-7 items-center justify-center rounded border border-white/10 bg-[#161B23] text-[#9CA3AF] hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
            aria-label="다음 키프레임"
            title="다음 키프레임"
          >
            <SkipForward className="h-3 w-3" />
          </button>
          <button
            type="button"
            disabled={!hasSource || !canAddMore}
            onClick={onAddOrUpdateKeyframe}
            className="inline-flex h-7 items-center gap-1 rounded border border-[#38BDF8]/40 bg-[#38BDF8]/12 px-2.5 text-[11px] font-medium text-[#7DD3FC] transition-colors hover:bg-[#38BDF8] hover:text-[#0B0D10] disabled:opacity-35 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
          >
            <Plus className="h-3 w-3" />
            {nearbyKeyframe ? '키프레임 갱신' : '키프레임 추가'}
          </button>
        </div>
      </div>

      {/* Multi-track lanes */}
      <div className="flex select-none">
        {/* Track Labels */}
        <div className="flex w-16 shrink-0 flex-col border-r border-white/8 bg-[#0E1217] text-[10px] font-medium text-[#9CA3AF]">
          <div className="flex h-6 items-center justify-end pr-2 border-b border-white/6">영상</div>
          <div className="flex h-5 items-center justify-end pr-2 border-b border-white/6">효과</div>
          <div className="flex h-7 items-center justify-end pr-2">
            KF <span className="ml-1 font-mono text-[9px] text-[#6B7280]">{sortedKeyframes.length}</span>
          </div>
        </div>

        {/* Interactive Scrub Area */}
        <div
          ref={trackRef}
          onPointerDown={handleTrackPointerDown}
          onPointerMove={handleTrackPointerMove}
          className={`relative flex min-w-0 flex-1 flex-col ${hasSource ? 'cursor-ew-resize' : 'cursor-default opacity-60'}`}
        >
          {/* Video Track */}
          <div className="relative h-6 border-b border-white/6 bg-[#0B0D10] px-0.5 py-0.5">
            {hasSource ? (
              <div className="flex h-full w-full items-center rounded-sm bg-[#182230] px-2 text-[10px] font-mono tabular-nums text-[#7DD3FC]/90">
                <span className="truncate">
                  클립 · {formatTimecode(safeDuration)}
                </span>
              </div>
            ) : (
              <div className="flex h-full items-center px-2 text-[10px] text-[#4B5563]">
                영상을 불러오면 타임라인이 활성화됩니다
              </div>
            )}
          </div>

          {/* Effects Track */}
          <div className="relative flex h-5 items-center border-b border-white/6 bg-[#0D1015] px-0.5">
            {editorConfig.shakeEnabled || editorConfig.fogEnabled || editorConfig.trackingEnabled ? (
              <div className="flex h-3.5 w-full items-center gap-1.5 overflow-hidden rounded-sm bg-amber-500/15 px-2 text-[9px] font-medium text-amber-300">
                {editorConfig.shakeEnabled && (
                  <span className="whitespace-nowrap">Shake {editorConfig.shakeIntensity}%</span>
                )}
                {editorConfig.fogEnabled && (
                  <span className="whitespace-nowrap text-sky-200">
                    밝은 안개 {editorConfig.fogIntensity}% · {editorConfig.fogBlurCount}개
                  </span>
                )}
                {editorConfig.trackingEnabled && (
                  <span className="whitespace-nowrap">트래킹 {editorConfig.trackingZoom.toFixed(2)}x</span>
                )}
              </div>
            ) : (
              <span className="px-2 text-[9px] text-[#4B5563]">효과 없음 (편집 탭에서 Shake · 안개 · 트래킹 활성)</span>
            )}
          </div>

          {/* Keyframes Track (clickable connecting curve bars + diamond markers) */}
          <div className="relative flex h-7 items-center bg-[#0B0D10]">
            {sortedKeyframes.length === 0 ? (
              <span className="px-2 text-[9px] text-[#4B5563]">
                원하는 위치로 이동 후 &apos;키프레임 추가&apos;를 눌러 줌·흔들림·화질 애니메이션을 만드세요
              </span>
            ) : (
              <>
                {/* Clickable curve bridge segments between adjacent keyframes */}
                {sortedKeyframes.slice(0, -1).map((fromKf, idx) => {
                  const toKf = sortedKeyframes[idx + 1];
                  const leftPct = Math.max(1, Math.min(99, (fromKf.timeSec / safeDuration) * 100));
                  const rightPct = Math.max(1, Math.min(99, (toKf.timeSec / safeDuration) * 100));
                  const widthPct = Math.max(0.5, rightPct - leftPct);
                  const isActiveSeg = toKf.id === activeSegmentToId || toKf.id === selectedKeyframeId;
                  return (
                    <button
                      key={`seg_${fromKf.id}_${toKf.id}`}
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onSelectKeyframe(toKf.id);
                        setGraphTargetId(toKf.id);
                      }}
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      title={`${formatTimecode(fromKf.timeSec)} → ${formatTimecode(toKf.timeSec)} · ${EASING_LABELS[toKf.easing]} (클릭하여 그래프 편집)`}
                      className={`group absolute top-1/2 flex h-3.5 -translate-y-1/2 items-center justify-center rounded-sm transition-colors cursor-pointer ${
                        isActiveSeg
                          ? 'bg-[#38BDF8]/18 hover:bg-[#38BDF8]/30'
                          : 'bg-amber-400/10 hover:bg-[#38BDF8]/24'
                      }`}
                      aria-label={`${formatTimecode(fromKf.timeSec)}에서 ${formatTimecode(toKf.timeSec)} 구간 속도 그래프 편집`}
                    >
                      <span
                        className={`h-[1.5px] w-full ${
                          isActiveSeg
                            ? 'bg-[#38BDF8]/70'
                            : 'bg-amber-300/40 group-hover:bg-[#38BDF8]/70'
                        }`}
                      />
                      {widthPct >= 11 && (
                        <span className="pointer-events-none absolute rounded-sm bg-[#0B0D10]/90 px-1 text-[8.5px] font-medium text-[#CBD5E1] whitespace-nowrap group-hover:text-white">
                          {EASING_LABELS[toKf.easing]}
                        </span>
                      )}
                    </button>
                  );
                })}

                {/* Diamond keyframe nodes */}
                {sortedKeyframes.map((kf) => {
                  const leftPct = Math.max(1, Math.min(99, (kf.timeSec / safeDuration) * 100));
                  const isSelected = kf.id === selectedKeyframeId;
                  return (
                    <button
                      key={kf.id}
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onSelectKeyframe(kf.id);
                        onSeek(kf.timeSec);
                      }}
                      style={{ left: `${leftPct}%` }}
                      title={`${formatTimecode(kf.timeSec)} · ${kf.zoom}x · ${EASING_LABELS[kf.easing]}`}
                      className={`absolute top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 p-1 transition-transform hover:scale-125 cursor-pointer ${
                        isSelected ? 'text-[#38BDF8] scale-125 z-20' : 'text-amber-300/90 hover:text-white'
                      }`}
                      aria-label={`${formatTimecode(kf.timeSec)} 키프레임`}
                    >
                      <Diamond className="h-3 w-3" fill="currentColor" />
                    </button>
                  );
                })}
              </>
            )}
          </div>

          {/* Playhead line */}
          {hasSource && (
            <div
              className="pointer-events-none absolute inset-y-0 z-20 w-px bg-[#38BDF8]"
              style={{ left: `${playheadPct}%` }}
            >
              <div className="absolute -top-0.5 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 bg-[#38BDF8]" />
            </div>
          )}
        </div>
      </div>

      {/* Alight Motion-style 2-axis Cubic-Bezier Graph Modal */}
      {graphSegment && (
        <EasingGraphModal
          fromKeyframe={graphSegment.from}
          toKeyframe={graphSegment.to}
          onClose={() => setGraphTargetId(null)}
          onApply={(easing, bezier) => {
            onUpdateKeyframeCurve(graphSegment.to.id, easing, bezier);
            setGraphTargetId(null);
          }}
        />
      )}
    </section>
  );
}

