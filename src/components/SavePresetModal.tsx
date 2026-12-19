import React, { useState, useEffect } from 'react';
import { X, Globe, BookmarkPlus, FileDown } from 'lucide-react';
import {
  CATEGORY_LABELS,
  type EditorConfig,
  type EnhancementParams,
  FIELD_LIMITS,
  type PresetCategory,
} from '../types';
import { buildCacFileName } from '../utils/cacFormat';

export type SavePresetMode = 'private' | 'online' | 'cac';

interface SavePresetModalProps {
  open: boolean;
  initialMode?: SavePresetMode;
  params: EnhancementParams;
  editorConfig: EditorConfig;
  saving: boolean;
  isSignedIn: boolean;
  onClose: () => void;
  onSubmit: (data: {
    mode: SavePresetMode;
    name: string;
    fileName: string;
    description: string;
    category: PresetCategory;
  }) => Promise<void>;
}

const CATEGORIES: PresetCategory[] = ['custom', 'cinema', 'gaming', 'anime', 'lowlight'];

export function SavePresetModal({
  open,
  initialMode = 'private',
  params,
  editorConfig,
  saving,
  isSignedIn,
  onClose,
  onSubmit,
}: SavePresetModalProps) {
  const [mode, setMode] = useState<SavePresetMode>(initialMode);
  const [name, setName] = useState('');
  const [fileName, setFileName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<PresetCategory>('custom');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setName('');
      setFileName('');
      setDescription('');
      setCategory('custom');
      setError(null);
    }
  }, [open, initialMode]);

  if (!open) return null;

  const effectTags = [
    editorConfig.zoom > 1.01 ? `줌 ${editorConfig.zoom.toFixed(2)}x` : null,
    editorConfig.shakeEnabled ? `Shake ${editorConfig.shakeIntensity}%` : null,
    editorConfig.fogEnabled ? `밝은 안개 ${editorConfig.fogIntensity}% (${editorConfig.fogBlurCount}개)` : null,
    editorConfig.trackingEnabled ? '트래킹' : null,
    editorConfig.keyframes.length > 0 ? `키프레임 ${editorConfig.keyframes.length}개` : null,
  ].filter(Boolean);

  const previewCacName = buildCacFileName(fileName || name);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('프리셋 이름을 입력해 주세요.');
      return;
    }
    if ((mode === 'private' || mode === 'online') && !isSignedIn) {
      setError('클라우드 저장 및 온라인 업로드는 Google 로그인 후 이용할 수 있습니다.');
      return;
    }
    setError(null);
    await onSubmit({
      mode,
      name: trimmed,
      fileName: fileName.trim() || trimmed,
      description: description.trim(),
      category,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-white/10 bg-[#161B23] p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-white">프리셋 저장 · 업로드 · 내보내기</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-md text-[#9CA3AF] hover:bg-white/6 hover:text-white cursor-pointer"
            aria-label="닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode selector */}
        <div className="mb-4 grid grid-cols-3 gap-0.5 rounded-md bg-[#0B0D10] p-0.5">
          <button
            type="button"
            onClick={() => setMode('private')}
            className={`inline-flex items-center justify-center gap-1 rounded py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'private' ? 'bg-[#1C222C] text-white' : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            <BookmarkPlus className="h-3 w-3" />
            내 프리셋
          </button>
          <button
            type="button"
            onClick={() => setMode('online')}
            className={`inline-flex items-center justify-center gap-1 rounded py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'online' ? 'bg-[#1C222C] text-white' : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            <Globe className="h-3 w-3" />
            온라인 업로드
          </button>
          <button
            type="button"
            onClick={() => setMode('cac')}
            className={`inline-flex items-center justify-center gap-1 rounded py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'cac' ? 'bg-[#1C222C] text-white' : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            <FileDown className="h-3 w-3" />
            .cac 파일
          </button>
        </div>

        <p className="mb-4 font-mono text-[11px] tabular-nums text-[#9CA3AF] leading-relaxed">
          {params.upscaleFactor}x · {params.targetFps}fps · 선명도 {params.sharpen}% ·{' '}
          {params.motionBlurEnabled ? `셔터 ${params.shutterAngle}°` : '블러 끔'}
          {effectTags.length > 0 && (
            <>
              <br />
              <span className="text-[#7DD3FC]">{effectTags.join(' · ')}</span>
            </>
          )}
        </p>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
          <div>
            <label htmlFor="preset-name" className="mb-1 block text-xs font-medium text-[#D1D5DB]">
              프리셋 이름
            </label>
            <input
              id="preset-name"
              type="text"
              value={name}
              maxLength={FIELD_LIMITS.PRESET_NAME_MAX}
              onChange={(e) => setName(e.target.value)}
              placeholder="예: 4K 120fps 시네마 Shake 팩"
              className="w-full rounded-md border border-white/10 bg-[#0B0D10] px-3 py-2 text-sm text-white placeholder:text-[#6B7280] focus:border-[#38BDF8] focus:outline-none"
              autoFocus
            />
          </div>

          {mode === 'cac' && (
            <div>
              <label htmlFor="cac-filename" className="mb-1 flex items-baseline justify-between text-xs font-medium text-[#D1D5DB]">
                <span>내보낼 파일명</span>
                <span className="font-mono text-[11px] text-[#7DD3FC]">{previewCacName}</span>
              </label>
              <input
                id="cac-filename"
                type="text"
                value={fileName}
                maxLength={56}
                onChange={(e) => setFileName(e.target.value)}
                placeholder="원하는 파일명 입력 (비워두면 이름 기반 .cac 생성)"
                className="w-full rounded-md border border-white/10 bg-[#0B0D10] px-3 py-2 font-mono text-xs text-white placeholder:text-[#6B7280] focus:border-[#38BDF8] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="preset-category" className="mb-1 block text-xs font-medium text-[#D1D5DB]">
              카테고리
            </label>
            <select
              id="preset-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as PresetCategory)}
              className="w-full rounded-md border border-white/10 bg-[#0B0D10] px-3 py-2 text-sm text-white focus:border-[#38BDF8] focus:outline-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="preset-desc" className="mb-1 block text-xs font-medium text-[#D1D5DB]">
              설명 (선택)
            </label>
            <textarea
              id="preset-desc"
              value={description}
              maxLength={mode === 'online' ? FIELD_LIMITS.PUBLIC_DESC_MAX : FIELD_LIMITS.PRESET_DESC_MAX}
              rows={2}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                mode === 'online'
                  ? '다른 사용자들이 어떤 영상에 쓰면 좋은지 간단히 소개해 주세요'
                  : '어떤 영상에 어울리는 설정인지 간단히 적어두세요'
              }
              className="w-full rounded-md border border-white/10 bg-[#0B0D10] px-3 py-2 text-sm text-white placeholder:text-[#6B7280] focus:border-[#38BDF8] focus:outline-none"
            />
          </div>

          {mode === 'cac' && (
            <p className="text-[11px] leading-relaxed text-emerald-300/90">
              이메일·계정 ID·작성자 이름·로컬 영상 파일명 등 개인정보는 .cac 파일에 포함되지 않습니다.
            </p>
          )}

          {mode === 'online' && (
            <p className="text-[11px] leading-relaxed text-[#9CA3AF]">
              온라인 프리셋 팩으로 올리면 로그인한 모든 사용자가 이 화질·편집 조합을 보고 적용하거나 .cac 파일로 받을 수 있습니다.
            </p>
          )}

          {error && <p className="text-xs text-red-400">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-white/10 px-4 py-2 text-xs font-medium text-[#E5E7EB] hover:bg-white/6 cursor-pointer"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-[#38BDF8] px-4 py-2 text-xs font-semibold text-[#0B0D10] hover:bg-[#7DD3FC] disabled:opacity-50 cursor-pointer"
            >
              {saving
                ? '처리 중…'
                : mode === 'online'
                  ? '온라인에 공개 업로드'
                  : mode === 'cac'
                    ? `${previewCacName} 내보내기`
                    : '내 프리셋에 저장'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
