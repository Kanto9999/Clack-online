import React, { useRef, useState } from 'react';
import {
  Download,
  BookmarkPlus,
  RotateCcw,
  Save,
  Zap,
  Globe,
  Crosshair,
  FileUp,
  FileDown,
  Trash2,
  X,
  Diamond,
} from 'lucide-react';
import {
  type ActiveSource,
  computeTargetDimensions,
  DEFAULT_EDITOR_CONFIG,
  type EditorConfig,
  type EnhancementParams,
  formatResolutionLabel,
  formatTimeShort,
  type OutputFormat,
  type TargetFps,
  ULTRA_MASTER_PARAMS,
  type UpscaleFactor,
} from '../types';

export type SyncState = 'idle' | 'saving' | 'saved' | 'error' | 'guest';
type InspectorTab = 'quality' | 'edit';

interface InspectorPanelProps {
  source: ActiveSource | null;
  params: EnhancementParams;
  editorConfig: EditorConfig;
  outputFormat: OutputFormat;
  syncState: SyncState;
  lastSavedAt: Date | null;
  activePresetName?: string;
  isExporting: boolean;
  pickTrackingMode: boolean;
  onChangeParams: (patch: Partial<EnhancementParams>) => void;
  onChangeEditorConfig: (patch: Partial<EditorConfig>) => void;
  onSetPickTrackingMode: (active: boolean) => void;
  onChangeOutputFormat: (fmt: OutputFormat) => void;
  onResetParams: () => void;
  onOpenSavePreset: (mode: 'private' | 'online' | 'cac') => void;
  onImportCacFile: (file: File) => void;
  onSaveDraftJob: () => void;
  onExportVideo: () => void;
  onAddKeyframe: () => void;
  savingJob: boolean;
  onCloseMobile?: () => void;
}

const UPSCALE_OPTIONS: { value: UpscaleFactor; label: string }[] = [
  { value: 1, label: '1x' },
  { value: 1.5, label: '1.5x' },
  { value: 2, label: '2x' },
  { value: 4, label: '4x' },
];

const FPS_OPTIONS: TargetFps[] = [24, 30, 60, 120, 144, 240];

interface SliderControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  disabled?: boolean;
  onChange: (val: number) => void;
}

function CompactSlider({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  disabled = false,
  onChange,
}: SliderControlProps) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-1 text-[11px]">
        <span className={`truncate ${disabled ? 'text-[#6B7280]' : 'text-[#D1D5DB]'}`}>{label}</span>
        <span
          className={`font-mono tabular-nums shrink-0 ${disabled ? 'text-[#4B5563]' : 'text-[#E5E7EB]'}`}
        >
          {step < 1 ? value.toFixed(step === 0.05 ? 2 : 1) : value}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="studio-slider w-full"
        aria-label={label}
      />
    </div>
  );
}

export function InspectorPanel({
  source,
  params,
  editorConfig,
  outputFormat,
  syncState,
  lastSavedAt,
  activePresetName,
  isExporting,
  pickTrackingMode,
  onChangeParams,
  onChangeEditorConfig,
  onSetPickTrackingMode,
  onChangeOutputFormat,
  onResetParams,
  onOpenSavePreset,
  onImportCacFile,
  onSaveDraftJob,
  onExportVideo,
  onAddKeyframe,
  savingJob,
  onCloseMobile,
}: InspectorPanelProps) {
  const [tab, setTab] = useState<InspectorTab>('quality');
  const cacInputRef = useRef<HTMLInputElement>(null);

  const refW = source?.width ?? 1280;
  const refH = source?.height ?? 720;
  const targetDims = computeTargetDimensions(refW, refH, params.upscaleFactor);
  const syncLabel =
    syncState === 'saving'
      ? 'DB 저장 중…'
      : syncState === 'saved'
        ? `DB 자동 저장${lastSavedAt ? ` · ${formatTimeShort(lastSavedAt)}` : ''}`
        : syncState === 'error'
          ? '저장 오류'
          : syncState === 'guest'
            ? '로그인 시 자동 저장'
            : '동기화 대기';

  const handleResetTransform = () => {
    onChangeEditorConfig({
      zoom: DEFAULT_EDITOR_CONFIG.zoom,
      panX: DEFAULT_EDITOR_CONFIG.panX,
      panY: DEFAULT_EDITOR_CONFIG.panY,
      rotation: DEFAULT_EDITOR_CONFIG.rotation,
    });
  };

  return (
    <aside className="flex min-h-0 w-full flex-1 flex-col border-t border-white/8 bg-[#11151B] lg:h-full lg:w-[412px] lg:flex-none lg:shrink-0 lg:border-l lg:border-t-0">
      <input
        ref={cacInputRef}
        type="file"
        accept=".cac"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportCacFile(f);
          e.target.value = '';
        }}
      />

      {/* Compact Header with 1-click Ultra Master button */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/8 px-3.5 py-2 lg:px-4 lg:py-2.5">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-semibold text-white">스튜디오 제어</h2>
          <p className="truncate text-[11px] text-[#9CA3AF]">
            {activePresetName ? `${activePresetName} · ` : ''}
            {syncLabel}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onChangeParams({ ...ULTRA_MASTER_PARAMS })}
            className="inline-flex items-center gap-1 rounded-md border border-[#38BDF8]/40 bg-[#38BDF8]/12 px-2.5 py-1 text-[11px] font-semibold text-[#7DD3FC] transition-colors hover:bg-[#38BDF8] hover:text-[#0B0D10] whitespace-nowrap cursor-pointer"
            title="최고 수준의 선명도·디테일·프레임 설정 즉시 적용"
          >
            <Zap className="h-3 w-3" />
            극한 화질
          </button>
          <button
            type="button"
            onClick={onResetParams}
            title="기본값으로 초기화"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#9CA3AF] transition-colors hover:bg-white/6 hover:text-white cursor-pointer"
            aria-label="설정 초기화"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#9CA3AF] transition-colors hover:bg-white/10 hover:text-white lg:hidden cursor-pointer"
              aria-label="세부 설정 닫기"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* 2-tab segmented switcher */}
      <div className="shrink-0 border-b border-white/8 px-3.5 py-1.5 lg:px-4 lg:py-2">
        <div className="grid grid-cols-2 gap-0.5 rounded-md bg-[#0B0D10] p-0.5">
          <button
            type="button"
            onClick={() => setTab('quality')}
            className={`rounded py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'quality' ? 'bg-[#1C222C] text-white' : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            화질 · 모션
          </button>
          <button
            type="button"
            onClick={() => setTab('edit')}
            className={`rounded py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'edit' ? 'bg-[#1C222C] text-white' : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            편집 · 효과
            {(editorConfig.shakeEnabled ||
              editorConfig.trackingEnabled ||
              editorConfig.keyframes.length > 0) && (
              <span className="ml-1.5 font-mono text-[10px] text-[#38BDF8]">
                {editorConfig.keyframes.length > 0 ? editorConfig.keyframes.length : 'ON'}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Tab Content */}
      <div className="studio-scroll flex-1 space-y-2.5 overflow-y-auto overscroll-contain px-3.5 py-2.5 lg:space-y-3 lg:px-4 lg:py-3">
        {tab === 'quality' ? (
          <>
            {/* Upscale */}
            <section className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-1">
                <h3 className="text-[11px] font-semibold text-white">해상도 업스케일</h3>
                <span className="font-mono text-[10px] tabular-nums text-[#38BDF8]">
                  {targetDims.width}×{targetDims.height}px · {formatResolutionLabel(targetDims.width, targetDims.height)}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-0.5 rounded-md bg-[#0B0D10] p-0.5">
                {UPSCALE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChangeParams({ upscaleFactor: opt.value })}
                    className={`rounded px-1 py-1 font-mono text-[11px] font-medium tabular-nums transition-colors cursor-pointer ${
                      params.upscaleFactor === opt.value
                        ? 'bg-[#1C222C] text-white'
                        : 'text-[#9CA3AF] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </section>

            {/* FPS up to 240 */}
            <section className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold text-white">목표 프레임 (FPS)</h3>
                <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[#D1D5DB]">
                  <span>프레임 블렌딩</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={params.frameBlending}
                    onClick={() => onChangeParams({ frameBlending: !params.frameBlending })}
                    className={`relative h-4 w-7 shrink-0 rounded-full transition-colors cursor-pointer ${
                      params.frameBlending ? 'bg-[#38BDF8]' : 'bg-white/15'
                    }`}
                  >
                    <span
                      className={`block h-3 w-3 rounded-full bg-white transition-transform ${
                        params.frameBlending ? 'translate-x-[14px]' : 'translate-x-[2px]'
                      }`}
                    />
                  </button>
                </label>
              </div>
              <div className="grid grid-cols-6 gap-0.5 rounded-md bg-[#0B0D10] p-0.5">
                {FPS_OPTIONS.map((fps) => (
                  <button
                    key={fps}
                    type="button"
                    onClick={() => onChangeParams({ targetFps: fps })}
                    className={`rounded px-1 py-1 font-mono text-[11px] font-medium tabular-nums transition-colors cursor-pointer ${
                      params.targetFps === fps
                        ? 'bg-[#1C222C] text-white'
                        : 'text-[#9CA3AF] hover:text-white'
                    }`}
                  >
                    {fps}
                  </button>
                ))}
              </div>
            </section>

            <div className="h-px bg-white/8" />

            {/* Quality sliders */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold text-white">화질 복원 (적응형 CAS · 디테일)</h3>
                <button
                  type="button"
                  disabled={!source}
                  onClick={onAddKeyframe}
                  className="inline-flex items-center gap-1 rounded border border-amber-400/35 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300 transition-colors hover:bg-amber-400/20 disabled:opacity-35 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                  title="현재 재생 위치에 화질 키프레임 추가/갱신"
                >
                  <Diamond className="h-2.5 w-2.5" fill="currentColor" />
                  KF
                </button>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                <CompactSlider
                  label="선명도 (CAS)"
                  value={params.sharpen}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(sharpen) => onChangeParams({ sharpen })}
                />
                <CompactSlider
                  label="노이즈 제거"
                  value={params.denoise}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(denoise) => onChangeParams({ denoise })}
                />
                <CompactSlider
                  label="미세 디테일"
                  value={params.detailRecovery}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(detailRecovery) => onChangeParams({ detailRecovery })}
                />
                <CompactSlider
                  label="압축 보정"
                  value={params.deblock}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(deblock) => onChangeParams({ deblock })}
                />
                <CompactSlider
                  label="필름 대비"
                  value={params.contrast}
                  min={50}
                  max={150}
                  unit="%"
                  onChange={(contrast) => onChangeParams({ contrast })}
                />
                <CompactSlider
                  label="스마트 채도"
                  value={params.saturation}
                  min={0}
                  max={200}
                  unit="%"
                  onChange={(saturation) => onChangeParams({ saturation })}
                />
              </div>
            </section>

            <div className="h-px bg-white/8" />

            {/* Motion Blur */}
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold text-white">모션블러 (움직임 적응형)</h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!source}
                    onClick={onAddKeyframe}
                    className="inline-flex items-center gap-1 rounded border border-amber-400/35 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300 transition-colors hover:bg-amber-400/20 disabled:opacity-35 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                    title="현재 재생 위치에 모션블러 키프레임 추가/갱신"
                  >
                    <Diamond className="h-2.5 w-2.5" fill="currentColor" />
                    KF
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={params.motionBlurEnabled}
                    onClick={() => onChangeParams({ motionBlurEnabled: !params.motionBlurEnabled })}
                    className={`relative h-4 w-7 shrink-0 rounded-full transition-colors cursor-pointer ${
                      params.motionBlurEnabled ? 'bg-[#38BDF8]' : 'bg-white/15'
                    }`}
                    aria-label="모션블러 사용"
                  >
                    <span
                      className={`block h-3 w-3 rounded-full bg-white transition-transform ${
                        params.motionBlurEnabled ? 'translate-x-[14px]' : 'translate-x-[2px]'
                      }`}
                    />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                <CompactSlider
                  label="블러 강도"
                  value={params.motionBlurStrength}
                  min={0}
                  max={100}
                  unit="%"
                  disabled={!params.motionBlurEnabled}
                  onChange={(motionBlurStrength) => onChangeParams({ motionBlurStrength })}
                />
                <CompactSlider
                  label="셔터 앵글"
                  value={params.shutterAngle}
                  min={0}
                  max={360}
                  unit="°"
                  disabled={!params.motionBlurEnabled}
                  onChange={(shutterAngle) => onChangeParams({ shutterAngle })}
                />
                <CompactSlider
                  label="샘플 수"
                  value={params.blurSamples}
                  min={1}
                  max={12}
                  disabled={!params.motionBlurEnabled}
                  onChange={(blurSamples) => onChangeParams({ blurSamples })}
                />
                <CompactSlider
                  label="움직임 감도"
                  value={params.motionSensitivity}
                  min={0}
                  max={100}
                  unit="%"
                  disabled={!params.motionBlurEnabled}
                  onChange={(motionSensitivity) => onChangeParams({ motionSensitivity })}
                />
              </div>

              <CompactSlider
                label="윤곽 보호"
                value={params.edgeProtection}
                min={0}
                max={100}
                unit="%"
                onChange={(edgeProtection) => onChangeParams({ edgeProtection })}
              />
            </section>

            <div className="h-px bg-white/8" />

            {/* Output format */}
            <section className="flex items-center justify-between gap-3">
              <h3 className="text-[11px] font-semibold text-white">출력 포맷</h3>
              <div className="grid w-36 grid-cols-2 gap-0.5 rounded-md bg-[#0B0D10] p-0.5">
                {(['webm', 'mp4'] as OutputFormat[]).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => onChangeOutputFormat(fmt)}
                    className={`rounded px-2 py-1 font-mono text-[11px] font-medium uppercase transition-colors cursor-pointer ${
                      outputFormat === fmt ? 'bg-[#1C222C] text-white' : 'text-[#9CA3AF] hover:text-white'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </section>
          </>
        ) : (
          <>
            {/* Zoom / Pan / Rotation */}
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold text-white">확대 · 축소 · 회전</h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!source}
                    onClick={onAddKeyframe}
                    className="inline-flex items-center gap-1 rounded border border-amber-400/35 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300 transition-colors hover:bg-amber-400/20 disabled:opacity-35 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                    title="현재 재생 위치에 줌/이동/회전 키프레임 추가/갱신"
                  >
                    <Diamond className="h-2.5 w-2.5" fill="currentColor" />
                    KF
                  </button>
                  <button
                    type="button"
                    onClick={handleResetTransform}
                    className="text-[10px] text-[#9CA3AF] hover:text-white cursor-pointer"
                  >
                    변형 초기화
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                <CompactSlider
                  label="확대 / 축소"
                  value={editorConfig.zoom}
                  min={1}
                  max={4}
                  step={0.05}
                  unit="x"
                  onChange={(zoom) => onChangeEditorConfig({ zoom })}
                />
                <CompactSlider
                  label="회전"
                  value={editorConfig.rotation}
                  min={-45}
                  max={45}
                  step={0.5}
                  unit="°"
                  onChange={(rotation) => onChangeEditorConfig({ rotation })}
                />
                <CompactSlider
                  label="가로 이동 (X)"
                  value={editorConfig.panX}
                  min={-100}
                  max={100}
                  unit="%"
                  onChange={(panX) => onChangeEditorConfig({ panX })}
                />
                <CompactSlider
                  label="세로 이동 (Y)"
                  value={editorConfig.panY}
                  min={-100}
                  max={100}
                  unit="%"
                  onChange={(panY) => onChangeEditorConfig({ panY })}
                />
              </div>
            </section>

            <div className="h-px bg-white/8" />

            {/* Shake Effect */}
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold text-white">흔들림 (Shake)</h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!source}
                    onClick={onAddKeyframe}
                    className="inline-flex items-center gap-1 rounded border border-amber-400/35 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300 transition-colors hover:bg-amber-400/20 disabled:opacity-35 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                    title="현재 재생 위치에 흔들림 키프레임 추가/갱신"
                  >
                    <Diamond className="h-2.5 w-2.5" fill="currentColor" />
                    KF
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={editorConfig.shakeEnabled}
                    onClick={() => onChangeEditorConfig({ shakeEnabled: !editorConfig.shakeEnabled })}
                    className={`relative h-4 w-7 shrink-0 rounded-full transition-colors cursor-pointer ${
                      editorConfig.shakeEnabled ? 'bg-[#38BDF8]' : 'bg-white/15'
                    }`}
                    aria-label="흔들림 효과 사용"
                  >
                    <span
                      className={`block h-3 w-3 rounded-full bg-white transition-transform ${
                        editorConfig.shakeEnabled ? 'translate-x-[14px]' : 'translate-x-[2px]'
                      }`}
                    />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                <CompactSlider
                  label="강도"
                  value={editorConfig.shakeIntensity}
                  min={0}
                  max={100}
                  unit="%"
                  disabled={!editorConfig.shakeEnabled}
                  onChange={(shakeIntensity) => onChangeEditorConfig({ shakeIntensity })}
                />
                <CompactSlider
                  label="속도 (진동수)"
                  value={editorConfig.shakeFrequency}
                  min={1}
                  max={30}
                  unit="Hz"
                  disabled={!editorConfig.shakeEnabled}
                  onChange={(shakeFrequency) => onChangeEditorConfig({ shakeFrequency })}
                />
              </div>
              <CompactSlider
                label="회전 흔들림"
                value={editorConfig.shakeRotation}
                min={0}
                max={20}
                step={0.5}
                unit="°"
                disabled={!editorConfig.shakeEnabled}
                onChange={(shakeRotation) => onChangeEditorConfig({ shakeRotation })}
              />
            </section>

            <div className="h-px bg-white/8" />

            {/* Bright Fog (Luminous Haze + Controllable Blur Object Count) */}
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold text-white">밝은 안개 (밝기 · 흐림)</h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!source}
                    onClick={onAddKeyframe}
                    className="inline-flex items-center gap-1 rounded border border-amber-400/35 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300 transition-colors hover:bg-amber-400/20 disabled:opacity-35 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                    title="현재 재생 위치에 밝은 안개 키프레임 추가/갱신"
                  >
                    <Diamond className="h-2.5 w-2.5" fill="currentColor" />
                    KF
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={editorConfig.fogEnabled}
                    onClick={() => onChangeEditorConfig({ fogEnabled: !editorConfig.fogEnabled })}
                    className={`relative h-4 w-7 shrink-0 rounded-full transition-colors cursor-pointer ${
                      editorConfig.fogEnabled ? 'bg-[#38BDF8]' : 'bg-white/15'
                    }`}
                    aria-label="밝은 안개 효과 사용"
                  >
                    <span
                      className={`block h-3 w-3 rounded-full bg-white transition-transform ${
                        editorConfig.fogEnabled ? 'translate-x-[14px]' : 'translate-x-[2px]'
                      }`}
                    />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                <CompactSlider
                  label="밝기 · 흐림 강도"
                  value={editorConfig.fogIntensity}
                  min={0}
                  max={100}
                  unit="%"
                  disabled={!editorConfig.fogEnabled}
                  onChange={(fogIntensity) => onChangeEditorConfig({ fogIntensity })}
                />
                <CompactSlider
                  label="흐려지는 개체 수"
                  value={editorConfig.fogBlurCount}
                  min={1}
                  max={16}
                  unit="개"
                  disabled={!editorConfig.fogEnabled}
                  onChange={(fogBlurCount) => onChangeEditorConfig({ fogBlurCount })}
                />
              </div>
            </section>

            <div className="h-px bg-white/8" />

            {/* Face / Motion Tracking */}
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold text-white">얼굴 · 모션 트래킹</h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!source}
                    onClick={onAddKeyframe}
                    className="inline-flex items-center gap-1 rounded border border-amber-400/35 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300 transition-colors hover:bg-amber-400/20 disabled:opacity-35 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                    title="현재 재생 위치에 트래킹 키프레임 추가/갱신"
                  >
                    <Diamond className="h-2.5 w-2.5" fill="currentColor" />
                    KF
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={editorConfig.trackingEnabled}
                    onClick={() => {
                      const next = !editorConfig.trackingEnabled;
                      onChangeEditorConfig({ trackingEnabled: next });
                      if (!next) onSetPickTrackingMode(false);
                    }}
                    className={`relative h-4 w-7 shrink-0 rounded-full transition-colors cursor-pointer ${
                      editorConfig.trackingEnabled ? 'bg-[#38BDF8]' : 'bg-white/15'
                    }`}
                    aria-label="얼굴 및 모션 트래킹 사용"
                  >
                    <span
                      className={`block h-3 w-3 rounded-full bg-white transition-transform ${
                        editorConfig.trackingEnabled ? 'translate-x-[14px]' : 'translate-x-[2px]'
                      }`}
                    />
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={!source || !editorConfig.trackingEnabled}
                  onClick={() => onSetPickTrackingMode(!pickTrackingMode)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed ${
                    pickTrackingMode
                      ? 'border-[#38BDF8] bg-[#38BDF8]/20 text-[#7DD3FC]'
                      : 'border-white/10 bg-[#161B23] text-[#E5E7EB] hover:border-white/20'
                  }`}
                >
                  <Crosshair className="h-3 w-3" />
                  {pickTrackingMode ? '화면에서 대상 클릭 중…' : '화면에서 대상 지정'}
                </button>
                <span className="font-mono text-[10px] tabular-nums text-[#9CA3AF]">
                  X {Math.round(editorConfig.trackingTargetX * 100)}% · Y{' '}
                  {Math.round(editorConfig.trackingTargetY * 100)}%
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                <CompactSlider
                  label="추적 부드러움"
                  value={editorConfig.trackingSmoothing}
                  min={0}
                  max={100}
                  unit="%"
                  disabled={!editorConfig.trackingEnabled}
                  onChange={(trackingSmoothing) => onChangeEditorConfig({ trackingSmoothing })}
                />
                <CompactSlider
                  label="팔로우 줌"
                  value={editorConfig.trackingZoom}
                  min={1}
                  max={3}
                  step={0.05}
                  unit="x"
                  disabled={!editorConfig.trackingEnabled}
                  onChange={(trackingZoom) => onChangeEditorConfig({ trackingZoom })}
                />
              </div>
            </section>

            <div className="h-px bg-white/8" />

            {/* Keyframes summary */}
            <section className="flex items-center justify-between gap-2">
              <div className="text-[11px]">
                <span className="font-semibold text-white">키프레임</span>
                <span className="ml-2 font-mono tabular-nums text-[#9CA3AF]">
                  {editorConfig.keyframes.length}개 등록됨
                </span>
              </div>
              <button
                type="button"
                disabled={editorConfig.keyframes.length === 0}
                onClick={() => onChangeEditorConfig({ keyframes: [] })}
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-[10px] text-[#9CA3AF] hover:bg-red-500/15 hover:text-red-300 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              >
                <Trash2 className="h-3 w-3" />
                전체 삭제
              </button>
            </section>

            <div className="h-px bg-white/8" />

            {/* .cac quick import / export */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-semibold text-white">.cac 프리셋 파일</h3>
                <span className="font-mono text-[10px] text-[#6B7280]">보정 + 편집 통합</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => cacInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-white/10 bg-[#161B23] px-2.5 py-1.5 text-[11px] font-medium text-[#E5E7EB] hover:border-[#38BDF8]/50 hover:bg-[#1C222C] whitespace-nowrap cursor-pointer"
                >
                  <FileUp className="h-3.5 w-3.5 text-[#38BDF8]" />
                  .cac 불러오기
                </button>
                <button
                  type="button"
                  onClick={() => onOpenSavePreset('cac')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-white/10 bg-[#161B23] px-2.5 py-1.5 text-[11px] font-medium text-[#E5E7EB] hover:border-[#38BDF8]/50 hover:bg-[#1C222C] whitespace-nowrap cursor-pointer"
                >
                  <FileDown className="h-3.5 w-3.5 text-[#38BDF8]" />
                  .cac 내보내기
                </button>
              </div>
            </section>
          </>
        )}
      </div>

      {/* Pinned action bar (hides duplicate main Export button only inside mobile portrait split view where quick bar stays visible) */}
      <div className="shrink-0 space-y-1.5 border-t border-white/8 bg-[#11151B] px-3.5 py-2 lg:space-y-2 lg:px-4 lg:py-3">
        <button
          type="button"
          onClick={onExportVideo}
          disabled={isExporting || !source}
          className="hidden lg:flex w-full items-center justify-center gap-2 rounded-md bg-[#38BDF8] px-4 py-2 text-xs font-semibold text-[#0B0D10] transition-colors hover:bg-[#7DD3FC] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
        >
          <Download className="h-3.5 w-3.5" />
          {isExporting
            ? '고화질 렌더링 진행 중…'
            : source
              ? '마스터 화질 내보내기 및 기록 저장'
              : '영상을 먼저 불러오세요'}
        </button>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => onOpenSavePreset('private')}
            className="flex items-center justify-center gap-1 rounded-md border border-white/10 bg-[#161B23] px-2 py-1.5 text-[11px] font-medium text-[#E5E7EB] transition-colors hover:border-white/20 hover:bg-[#1C222C] whitespace-nowrap cursor-pointer"
          >
            <BookmarkPlus className="h-3.5 w-3.5 shrink-0" />
            프리셋
          </button>
          <button
            type="button"
            onClick={() => onOpenSavePreset('online')}
            className="flex items-center justify-center gap-1 rounded-md border border-white/10 bg-[#161B23] px-2 py-1.5 text-[11px] font-medium text-[#E5E7EB] transition-colors hover:border-[#38BDF8]/50 hover:bg-[#1C222C] whitespace-nowrap cursor-pointer"
          >
            <Globe className="h-3.5 w-3.5 shrink-0 text-[#38BDF8]" />
            온라인 팩
          </button>
          <button
            type="button"
            onClick={onSaveDraftJob}
            disabled={savingJob || !source}
            className="flex items-center justify-center gap-1 rounded-md border border-white/10 bg-[#161B23] px-2 py-1.5 text-[11px] font-medium text-[#E5E7EB] transition-colors hover:border-white/20 hover:bg-[#1C222C] disabled:opacity-45 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
          >
            <Save className="h-3.5 w-3.5 shrink-0" />
            {savingJob ? '저장 중' : '스냅샷'}
          </button>
        </div>
      </div>
    </aside>
  );
}
