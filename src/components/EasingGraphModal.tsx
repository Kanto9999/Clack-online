import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, RotateCcw, Pause, Play } from 'lucide-react';
import {
  type BezierControlPoints,
  EASING_LABELS,
  EASING_TEMPLATES,
  type EditorKeyframe,
  formatTimecode,
  getKeyframeBezier,
  type KeyframeEasing,
} from '../types';
import { solveCubicBezier } from '../engine/keyframeEngine';

interface EasingGraphModalProps {
  fromKeyframe: EditorKeyframe;
  toKeyframe: EditorKeyframe;
  onClose: () => void;
  onApply: (easing: KeyframeEasing, bezier: BezierControlPoints) => void;
}

type TemplateKey = Exclude<KeyframeEasing, 'custom'>;

const PRIMARY_TEMPLATES: TemplateKey[] = ['quadOut', 'quadIn', 'easeOut', 'easeIn'];
const SECONDARY_TEMPLATES: TemplateKey[] = ['easeInOut', 'linear', 'bounce'];

// Graph coordinate bounds — vertical range extends past [0,1] for bounce / overshoot handles
const Y_MIN = -0.45;
const Y_MAX = 1.55;
const Y_SPAN = Y_MAX - Y_MIN;

const SVG_W = 320;
const SVG_H = 260;
const PAD_X = 28;
const PAD_Y = 20;
const PLOT_W = SVG_W - PAD_X * 2;
const PLOT_H = SVG_H - PAD_Y * 2;

function toSvgX(x: number): number {
  return PAD_X + x * PLOT_W;
}

function toSvgY(y: number): number {
  const norm = (y - Y_MIN) / Y_SPAN;
  return PAD_Y + (1 - norm) * PLOT_H;
}

function fromSvgPoint(px: number, py: number): [number, number] {
  const x = (px - PAD_X) / PLOT_W;
  const normY = 1 - (py - PAD_Y) / PLOT_H;
  const y = Y_MIN + normY * Y_SPAN;
  return [
    Number(Math.max(0, Math.min(1, x)).toFixed(2)),
    Number(Math.max(-0.5, Math.min(1.6, y)).toFixed(2)),
  ];
}

function buildCurvePath(bezier: BezierControlPoints): string {
  const [x1, y1, x2, y2] = bezier;
  return `M ${toSvgX(0).toFixed(1)} ${toSvgY(0).toFixed(1)} C ${toSvgX(x1).toFixed(1)} ${toSvgY(y1).toFixed(1)}, ${toSvgX(x2).toFixed(1)} ${toSvgY(y2).toFixed(1)}, ${toSvgX(1).toFixed(1)} ${toSvgY(1).toFixed(1)}`;
}

function MiniCurvePreview({ bezier, active }: { bezier: BezierControlPoints; active: boolean }) {
  const [x1, y1, x2, y2] = bezier;
  const mapX = (x: number) => 4 + x * 24;
  const mapY = (y: number) => 20 - y * 14;
  const d = `M ${mapX(0)} ${mapY(0)} C ${mapX(x1)} ${mapY(y1)}, ${mapX(x2)} ${mapY(y2)}, ${mapX(1)} ${mapY(1)}`;
  return (
    <svg viewBox="0 0 32 24" className="h-5 w-7 shrink-0 overflow-visible" aria-hidden="true">
      <line x1="4" y1="20" x2="28" y2="6" stroke="currentColor" strokeOpacity="0.2" strokeWidth="1" strokeDasharray="2 2" />
      <path
        d={d}
        fill="none"
        stroke={active ? '#38BDF8' : 'currentColor'}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function EasingGraphModal({
  fromKeyframe,
  toKeyframe,
  onClose,
  onApply,
}: EasingGraphModalProps) {
  const initialBezier = useMemo(
    () => getKeyframeBezier(toKeyframe.easing, toKeyframe.bezier),
    [toKeyframe.easing, toKeyframe.bezier],
  );
  const [easing, setEasing] = useState<KeyframeEasing>(toKeyframe.easing);
  const [bezier, setBezier] = useState<BezierControlPoints>(initialBezier);
  const [draggingHandle, setDraggingHandle] = useState<1 | 2 | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(true);
  const [previewT, setPreviewT] = useState(0);

  const svgRef = useRef<SVGSVGElement>(null);
  const bezierRef = useRef(bezier);
  bezierRef.current = bezier;

  // Live animated motion preview dot looping across [0, 1] with a brief rest at ends
  useEffect(() => {
    if (!previewPlaying) return;
    let raf = 0;
    const cycleMs = 1550;
    const moveMs = 1050;
    const start = performance.now();

    const tick = (now: number) => {
      const elapsed = (now - start) % cycleMs;
      const t = elapsed <= moveMs ? elapsed / moveMs : 1;
      setPreviewT(t);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [previewPlaying]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const updateHandleFromClient = (clientX: number, clientY: number, handle: 1 | 2) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const px = ((clientX - rect.left) / Math.max(1, rect.width)) * SVG_W;
    const py = ((clientY - rect.top) / Math.max(1, rect.height)) * SVG_H;
    const [nx, ny] = fromSvgPoint(px, py);

    setBezier((prev) => {
      const next: BezierControlPoints =
        handle === 1 ? [nx, ny, prev[2], prev[3]] : [prev[0], prev[1], nx, ny];
      return next;
    });
    setEasing('custom');
  };

  const handlePointerDown = (handle: 1 | 2) => (e: React.PointerEvent<SVGGElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingHandle(handle);
    updateHandleFromClient(e.clientX, e.clientY, handle);
  };

  const handlePointerMove = (handle: 1 | 2) => (e: React.PointerEvent<SVGGElement>) => {
    if (draggingHandle !== handle) return;
    updateHandleFromClient(e.clientX, e.clientY, handle);
  };

  const handlePointerUp = () => {
    setDraggingHandle(null);
  };

  const handleSelectTemplate = (key: TemplateKey) => {
    setEasing(key);
    setBezier([...EASING_TEMPLATES[key]] as BezierControlPoints);
  };

  const handleReset = () => {
    setEasing(toKeyframe.easing);
    setBezier(initialBezier);
  };

  const [x1, y1, x2, y2] = bezier;
  const p0 = { x: toSvgX(0), y: toSvgY(0) };
  const p1 = { x: toSvgX(x1), y: toSvgY(y1) };
  const p2 = { x: toSvgX(x2), y: toSvgY(y2) };
  const p3 = { x: toSvgX(1), y: toSvgY(1) };

  const curveD = buildCurvePath(bezier);
  const easedVal = solveCubicBezier(previewT, x1, y1, x2, y2);
  const dotX = toSvgX(previewT);
  const dotY = toSvgY(easedVal);
  const segSpan = Math.max(0.01, toKeyframe.timeSec - fromKeyframe.timeSec);

  const unitTop = toSvgY(1);
  const unitBottom = toSvgY(0);
  const unitLeft = toSvgX(0);
  const unitRight = toSvgX(1);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="키프레임 속도 그래프 편집기"
    >
      <div
        className="flex w-full max-w-[420px] flex-col overflow-hidden rounded-xl border border-white/12 bg-[#11151B] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/8 px-4 py-2.5">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-white">키프레임 속도 그래프</h2>
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#9CA3AF]">
              {formatTimecode(fromKeyframe.timeSec)} → {formatTimecode(toKeyframe.timeSec)}
              <span className="ml-1.5 text-[#6B7280]">({segSpan.toFixed(1)}초 구간)</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#9CA3AF] hover:bg-white/8 hover:text-white cursor-pointer"
            aria-label="그래프 닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Graph Canvas + Live Motion Preview */}
        <div className="px-4 pt-3 pb-2.5">
          <div className="overflow-hidden rounded-lg border border-white/8 bg-[#0B0D10]">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              className="block w-full select-none touch-none"
              style={{ maxHeight: '250px' }}
            >
              {/* Overshoot zones above y=1 and below y=0 */}
              <rect
                x={unitLeft}
                y={PAD_Y}
                width={PLOT_W}
                height={Math.max(0, unitTop - PAD_Y)}
                fill="#FBBF24"
                fillOpacity="0.045"
              />
              <rect
                x={unitLeft}
                y={unitBottom}
                width={PLOT_W}
                height={Math.max(0, SVG_H - PAD_Y - unitBottom)}
                fill="#38BDF8"
                fillOpacity="0.045"
              />

              {/* Unit square subtle grid */}
              {[0.25, 0.5, 0.75].map((step) => (
                <React.Fragment key={step}>
                  <line
                    x1={toSvgX(step)}
                    y1={unitTop}
                    x2={toSvgX(step)}
                    y2={unitBottom}
                    stroke="#FFFFFF"
                    strokeOpacity="0.06"
                    strokeWidth="1"
                  />
                  <line
                    x1={unitLeft}
                    y1={toSvgY(step)}
                    x2={unitRight}
                    y2={toSvgY(step)}
                    stroke="#FFFFFF"
                    strokeOpacity="0.06"
                    strokeWidth="1"
                  />
                </React.Fragment>
              ))}

              {/* Main 0..1 boundary box */}
              <rect
                x={unitLeft}
                y={unitTop}
                width={PLOT_W}
                height={unitBottom - unitTop}
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity="0.16"
                strokeWidth="1"
              />

              {/* Axis labels */}
              <text x={unitLeft - 6} y={unitTop + 3} textAnchor="end" fontSize="9" fill="#6B7280" fontFamily="monospace">
                1.0
              </text>
              <text x={unitLeft - 6} y={unitBottom + 3} textAnchor="end" fontSize="9" fill="#6B7280" fontFamily="monospace">
                0.0
              </text>
              <text x={unitLeft} y={SVG_H - 5} textAnchor="middle" fontSize="8.5" fill="#6B7280" fontFamily="monospace">
                시작
              </text>
              <text x={unitRight} y={SVG_H - 5} textAnchor="middle" fontSize="8.5" fill="#6B7280" fontFamily="monospace">
                끝
              </text>

              {/* Diagonal linear reference */}
              <line
                x1={p0.x}
                y1={p0.y}
                x2={p3.x}
                y2={p3.y}
                stroke="#FFFFFF"
                strokeOpacity="0.14"
                strokeWidth="1"
                strokeDasharray="4 4"
              />

              {/* Axis 1 & Axis 2 tangent arms */}
              <line
                x1={p0.x}
                y1={p0.y}
                x2={p1.x}
                y2={p1.y}
                stroke="#38BDF8"
                strokeOpacity="0.7"
                strokeWidth="1.75"
              />
              <line
                x1={p3.x}
                y1={p3.y}
                x2={p2.x}
                y2={p2.y}
                stroke="#FBBF24"
                strokeOpacity="0.7"
                strokeWidth="1.75"
              />

              {/* Primary bezier curve */}
              <path
                d={curveD}
                fill="none"
                stroke="#E0F2FE"
                strokeWidth="2.5"
                strokeLinecap="round"
              />

              {/* Live curve preview indicator */}
              <line
                x1={dotX}
                y1={unitBottom}
                x2={dotX}
                y2={dotY}
                stroke="#38BDF8"
                strokeOpacity="0.28"
                strokeWidth="1"
                strokeDasharray="2 2"
              />
              <circle cx={dotX} cy={dotY} r="4" fill="#FFFFFF" stroke="#38BDF8" strokeWidth="1.5" />

              {/* Endpoint anchors */}
              <circle cx={p0.x} cy={p0.y} r="3.5" fill="#0B0D10" stroke="#9CA3AF" strokeWidth="1.5" />
              <circle cx={p3.x} cy={p3.y} r="3.5" fill="#0B0D10" stroke="#9CA3AF" strokeWidth="1.5" />

              {/* Draggable Handle 1 (Axis 1 - Launch / Out) */}
              <g
                onPointerDown={handlePointerDown(1)}
                onPointerMove={handlePointerMove(1)}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="cursor-grab active:cursor-grabbing"
                role="slider"
                aria-label="축 1 출발 핸들 P1"
              >
                <circle cx={p1.x} cy={p1.y} r="22" fill="transparent" />
                <circle
                  cx={p1.x}
                  cy={p1.y}
                  r={draggingHandle === 1 ? 10 : 8}
                  fill="#38BDF8"
                  fillOpacity="0.22"
                />
                <circle
                  cx={p1.x}
                  cy={p1.y}
                  r="5.5"
                  fill="#38BDF8"
                  stroke="#0B0D10"
                  strokeWidth="1.75"
                />
              </g>

              {/* Draggable Handle 2 (Axis 2 - Landing / In) */}
              <g
                onPointerDown={handlePointerDown(2)}
                onPointerMove={handlePointerMove(2)}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="cursor-grab active:cursor-grabbing"
                role="slider"
                aria-label="축 2 도착 핸들 P2"
              >
                <circle cx={p2.x} cy={p2.y} r="22" fill="transparent" />
                <circle
                  cx={p2.x}
                  cy={p2.y}
                  r={draggingHandle === 2 ? 10 : 8}
                  fill="#FBBF24"
                  fillOpacity="0.22"
                />
                <circle
                  cx={p2.x}
                  cy={p2.y}
                  r="5.5"
                  fill="#FBBF24"
                  stroke="#0B0D10"
                  strokeWidth="1.75"
                />
              </g>
            </svg>

            {/* Horizontal live speed preview strip */}
            <div className="flex items-center gap-2.5 border-t border-white/8 bg-[#0E1217] px-3 py-2">
              <button
                type="button"
                onClick={() => setPreviewPlaying((p) => !p)}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-white/10 bg-[#161B23] text-[#E5E7EB] hover:border-[#38BDF8]/50 cursor-pointer"
                aria-label={previewPlaying ? '움직임 미리보기 일시정지' : '움직임 미리보기 재생'}
              >
                {previewPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3 translate-x-[0.5px]" />}
              </button>
              <div className="relative h-4 flex-1 rounded-sm bg-[#0B0D10] px-2">
                <div className="absolute inset-x-4 top-1/2 h-px -translate-y-1/2 bg-white/12" />
                <div
                  className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#38BDF8] shadow-[0_0_8px_rgba(56,189,248,0.65)]"
                  style={{ left: `${14 + easedVal * 72}%` }}
                />
              </div>
              <span className="shrink-0 text-[10px] text-[#9CA3AF]">속도 미리보기</span>
            </div>
          </div>

          {/* 2-Axis coordinate readout */}
          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-md border border-white/8 bg-[#0E1217] px-2.5 py-1.5 font-mono text-[10px] tabular-nums">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1.5 text-[#7DD3FC]">
                <span className="h-2 w-2 rounded-full bg-[#38BDF8]" />
                축1 ({x1.toFixed(2)}, {y1.toFixed(2)})
              </span>
              <span className="flex items-center gap-1.5 text-amber-300">
                <span className="h-2 w-2 rounded-full bg-[#FBBF24]" />
                축2 ({x2.toFixed(2)}, {y2.toFixed(2)})
              </span>
            </div>
            <span className="text-[#9CA3AF]">{EASING_LABELS[easing]}</span>
          </div>

          {/* Template selector */}
          <div className="mt-3 space-y-1.5">
            <div className="grid grid-cols-4 gap-1.5">
              {PRIMARY_TEMPLATES.map((key) => {
                const active = easing === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleSelectTemplate(key)}
                    className={`flex flex-col items-center gap-0.5 rounded-md border px-1.5 py-1.5 text-[10px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-white'
                        : 'border-white/8 bg-[#161B23] text-[#9CA3AF] hover:border-white/20 hover:text-white'
                    }`}
                  >
                    <MiniCurvePreview bezier={EASING_TEMPLATES[key]} active={active} />
                    <span className="whitespace-nowrap">{EASING_LABELS[key]}</span>
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {SECONDARY_TEMPLATES.map((key) => {
                const active = easing === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleSelectTemplate(key)}
                    className={`flex items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-[10px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-white'
                        : 'border-white/8 bg-[#161B23] text-[#9CA3AF] hover:border-white/20 hover:text-white'
                    }`}
                  >
                    <MiniCurvePreview bezier={EASING_TEMPLATES[key]} active={active} />
                    <span className="whitespace-nowrap">{EASING_LABELS[key]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-white/8 bg-[#0E1217] px-4 py-2.5">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 rounded-md border border-white/10 px-2.5 py-1.5 text-[11px] font-medium text-[#9CA3AF] hover:border-white/20 hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            되돌리기
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-white/10 px-3 py-1.5 text-[11px] font-medium text-[#E5E7EB] hover:bg-white/8 cursor-pointer"
            >
              취소
            </button>
            <button
              type="button"
              onClick={() => onApply(easing, bezier)}
              className="rounded-md bg-[#38BDF8] px-3.5 py-1.5 text-[11px] font-semibold text-[#0B0D10] hover:bg-[#7DD3FC] cursor-pointer"
            >
              이 구간에 적용
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
