import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  Copy,
  Play,
  Check,
  Globe,
  Heart,
  FileUp,
  FileDown,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  BUILT_IN_PRESETS,
  CATEGORY_LABELS,
  type EditorConfig,
  type EnhancementPreset,
  type PresetCategory,
  type PublicPresetPack,
} from '../types';

type PresetsTab = 'online' | 'mine' | 'builtin';
type CategoryFilter = 'all' | PresetCategory;

interface PresetsViewProps {
  customPresets: EnhancementPreset[];
  publicPresets: PublicPresetPack[];
  currentUserId: string | null;
  loading: boolean;
  publicLoading: boolean;
  isSignedIn: boolean;
  onSignIn: () => void;
  onRefreshPublic: () => void;
  onApplyPreset: (preset: EnhancementPreset) => void;
  onApplyPublicPreset: (pack: PublicPresetPack) => void;
  onLikePublicPreset: (pack: PublicPresetPack) => void;
  onDeletePublicPreset: (presetId: string) => void;
  onCreateFromCurrent: (mode: 'private' | 'online' | 'cac') => void;
  onExportCacItem: (item: {
    name: string;
    description?: string;
    category: PresetCategory;
    params: EnhancementPreset['params'];
    editorConfig?: EditorConfig;
  }) => void;
  onImportCacFile: (file: File) => void;
  onDuplicatePreset: (preset: EnhancementPreset) => void;
  onDeletePreset: (presetId: string) => void;
}

function summarizeEditor(ed?: EditorConfig): string[] {
  if (!ed) return [];
  const parts: string[] = [];
  if (ed.zoom > 1.01) parts.push(`줌 ${ed.zoom.toFixed(1)}x`);
  if (ed.shakeEnabled) parts.push('Shake');
  if (ed.fogEnabled) parts.push('안개');
  if (ed.trackingEnabled) parts.push('트래킹');
  if (ed.keyframes.length > 0) parts.push(`KF ${ed.keyframes.length}`);
  return parts;
}

export function PresetsView({
  customPresets,
  publicPresets,
  currentUserId,
  loading,
  publicLoading,
  isSignedIn,
  onSignIn,
  onRefreshPublic,
  onApplyPreset,
  onApplyPublicPreset,
  onLikePublicPreset,
  onDeletePublicPreset,
  onCreateFromCurrent,
  onExportCacItem,
  onImportCacFile,
  onDuplicatePreset,
  onDeletePreset,
}: PresetsViewProps) {
  const [tab, setTab] = useState<PresetsTab>('online');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const cacInputRef = useRef<HTMLInputElement>(null);

  const filteredOnline = useMemo(() => {
    const q = search.trim().toLowerCase();
    return publicPresets.filter((p) => {
      if (category !== 'all' && p.category !== category) return false;
      if (q) {
        const hay = `${p.name} ${p.description ?? ''} ${p.authorName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [publicPresets, category, search]);

  const filteredLocal = useMemo(() => {
    const list = tab === 'mine' ? customPresets : BUILT_IN_PRESETS;
    const q = search.trim().toLowerCase();
    return list.filter((p) => {
      if (category !== 'all' && p.category !== category) return false;
      if (q) {
        const hay = `${p.name} ${p.description ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tab, customPresets, category, search]);

  return (
    <main className="mx-auto flex w-full max-w-[1240px] flex-1 flex-col px-6 py-8">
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

      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-white">프리셋 · 온라인 팩</h1>
          <p className="mt-1 text-sm text-[#9CA3AF]">
            화질·FPS·모션블러와 Shake·트래킹·키프레임 편집 세팅을 온라인에 올리거나 .cac 파일로 주고받으세요.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => cacInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#161B23] px-3 py-2 text-xs font-medium text-[#E5E7EB] transition-colors hover:border-[#38BDF8]/50 hover:bg-[#1C222C] whitespace-nowrap cursor-pointer"
          >
            <FileUp className="h-3.5 w-3.5 text-[#38BDF8]" />
            .cac 불러오기
          </button>
          <button
            type="button"
            onClick={() => onCreateFromCurrent('online')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#38BDF8]/40 bg-[#38BDF8]/12 px-3 py-2 text-xs font-medium text-[#7DD3FC] transition-colors hover:bg-[#38BDF8] hover:text-[#0B0D10] whitespace-nowrap cursor-pointer"
          >
            <Globe className="h-3.5 w-3.5" />
            온라인 팩 올리기
          </button>
          <button
            type="button"
            onClick={() => onCreateFromCurrent('private')}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#38BDF8] px-3.5 py-2 text-xs font-semibold text-[#0B0D10] transition-colors hover:bg-[#7DD3FC] whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            현재 설정 저장
          </button>
        </div>
      </div>

      {/* Primary tabs + search */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-0.5 rounded-md bg-[#161B23] p-0.5">
          <button
            type="button"
            onClick={() => setTab('online')}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'online' ? 'bg-[#0B0D10] text-white' : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            온라인 팩
            <span className="font-mono text-[11px] text-[#6B7280]">{publicPresets.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('mine')}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'mine' ? 'bg-[#0B0D10] text-white' : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            내 프리셋
            <span className="font-mono text-[11px] text-[#6B7280]">{customPresets.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('builtin')}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'builtin' ? 'bg-[#0B0D10] text-white' : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            기본 제공
            <span className="font-mono text-[11px] text-[#6B7280]">{BUILT_IN_PRESETS.length}</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="프리셋·작성자 검색"
              className="h-8 w-52 rounded-md border border-white/10 bg-[#11151B] pl-8 pr-3 text-xs text-white placeholder:text-[#6B7280] focus:border-[#38BDF8] focus:outline-none"
            />
          </div>
          {tab === 'online' && isSignedIn && (
            <button
              type="button"
              onClick={onRefreshPublic}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/10 bg-[#161B23] text-[#9CA3AF] hover:text-white cursor-pointer"
              aria-label="온라인 팩 새로고침"
              title="새로고침"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Category filters */}
      <div className="mb-6 flex flex-wrap items-center gap-1">
        {(
          [
            ['all', '전체'],
            ['cinema', '시네마'],
            ['gaming', '게임'],
            ['anime', '애니메이션'],
            ['lowlight', '저조도'],
            ['custom', '사용자'],
          ] as [CategoryFilter, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setCategory(id)}
            className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
              category === id
                ? 'bg-white/10 text-white'
                : 'text-[#9CA3AF] hover:bg-white/5 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'online' ? (
        !isSignedIn ? (
          <div className="rounded-lg border border-white/8 bg-[#11151B] px-6 py-16 text-center">
            <Globe className="mx-auto mb-3 h-8 w-8 text-[#38BDF8]/80" />
            <p className="font-display text-base font-semibold text-white">
              온라인 프리셋 팩은 로그인 후 이용할 수 있습니다
            </p>
            <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#9CA3AF]">
              Google 계정으로 로그인하면 다른 사용자가 올린 화질·편집 팩을 둘러보고 적용하거나, 내가 만든 설정을 직접 온라인에 공개할 수 있습니다.
            </p>
            <button
              type="button"
              onClick={onSignIn}
              className="mt-5 rounded-md bg-[#38BDF8] px-5 py-2 text-xs font-semibold text-[#0B0D10] hover:bg-[#7DD3FC] cursor-pointer"
            >
              Google 로그인
            </button>
          </div>
        ) : publicLoading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-44 rounded-lg border border-white/8 bg-[#11151B] p-5">
                <div className="h-4 w-36 rounded bg-white/5 animate-pulse" />
                <div className="mt-3 h-3 w-full rounded bg-white/5 animate-pulse" />
                <div className="mt-8 h-3 w-2/3 rounded bg-white/5 animate-pulse" />
              </div>
            ))}
          </div>
        ) : filteredOnline.length === 0 ? (
          <div className="rounded-lg border border-white/8 bg-[#11151B] px-6 py-16 text-center">
            <p className="text-sm font-medium text-[#E5E7EB]">
              {publicPresets.length === 0
                ? '아직 공개된 온라인 프리셋 팩이 없습니다'
                : '검색 조건에 맞는 온라인 팩이 없습니다'}
            </p>
            <p className="mt-1 text-xs text-[#9CA3AF]">
              첫 번째 화질 · 편집 프리셋 팩을 온라인에 올려 보세요.
            </p>
            {publicPresets.length === 0 && (
              <button
                type="button"
                onClick={() => onCreateFromCurrent('online')}
                className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-[#38BDF8] px-4 py-2 text-xs font-semibold text-[#0B0D10] hover:bg-[#7DD3FC] cursor-pointer"
              >
                <Globe className="h-3.5 w-3.5" />
                현재 설정 온라인에 올리기
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredOnline.map((pack) => {
              const editParts = summarizeEditor(pack.editorConfig);
              const isOwner = currentUserId !== null && pack.ownerId === currentUserId;
              return (
                <article
                  key={pack.id}
                  className="flex flex-col justify-between rounded-lg border border-white/8 bg-[#11151B] p-5 transition-colors hover:border-white/16"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="truncate font-display text-sm font-semibold text-white">
                          {pack.name}
                        </h2>
                        <p className="mt-0.5 truncate text-[11px] text-[#9CA3AF]">
                          {CATEGORY_LABELS[pack.category]}
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          {pack.authorName}
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          적용 <span className="font-mono tabular-nums">{pack.downloadsCount}</span>
                        </p>
                      </div>
                    </div>

                    {pack.description && (
                      <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-[#D1D5DB]">
                        {pack.description}
                      </p>
                    )}

                    <div className="mt-4 flex flex-wrap gap-x-2 gap-y-1 font-mono text-[11px] tabular-nums text-[#9CA3AF]">
                      <span>{pack.params.upscaleFactor}x</span>
                      <span aria-hidden="true">·</span>
                      <span>{pack.params.targetFps}fps</span>
                      <span aria-hidden="true">·</span>
                      <span>선명도 {pack.params.sharpen}%</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {pack.params.motionBlurEnabled
                          ? `셔터 ${pack.params.shutterAngle}°`
                          : '블러 끔'}
                      </span>
                      {editParts.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#7DD3FC]">{editParts.join(' · ')}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-2 border-t border-white/8 pt-3.5">
                    <button
                      type="button"
                      onClick={() => onApplyPublicPreset(pack)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#161B23] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#38BDF8] hover:text-[#0B0D10] cursor-pointer"
                    >
                      <Play className="h-3 w-3" />
                      적용
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onLikePublicPreset(pack)}
                        className="inline-flex h-8 items-center gap-1 rounded px-2 font-mono text-[11px] tabular-nums text-[#9CA3AF] hover:bg-white/6 hover:text-rose-400 cursor-pointer"
                        title="좋아요"
                      >
                        <Heart className="h-3.5 w-3.5" />
                        {pack.likesCount}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onExportCacItem({
                            name: pack.name,
                            description: pack.description,
                            category: pack.category,
                            params: pack.params,
                            editorConfig: pack.editorConfig,
                          })
                        }
                        title=".cac 파일로 내보내기"
                        className="flex h-8 w-8 items-center justify-center rounded text-[#9CA3AF] hover:bg-white/6 hover:text-[#38BDF8] cursor-pointer"
                        aria-label=".cac 내보내기"
                      >
                        <FileDown className="h-3.5 w-3.5" />
                      </button>
                      {isOwner &&
                        (confirmDeleteId === pack.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              onDeletePublicPreset(pack.id);
                              setConfirmDeleteId(null);
                            }}
                            className="inline-flex items-center gap-1 rounded bg-red-500/20 px-2 py-1 text-[11px] font-medium text-red-300 hover:bg-red-500/30 cursor-pointer"
                          >
                            <Check className="h-3 w-3" />
                            삭제
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(pack.id)}
                            className="flex h-8 w-8 items-center justify-center rounded text-[#6B7280] hover:bg-white/6 hover:text-red-400 cursor-pointer"
                            aria-label="온라인 팩 삭제"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ))}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : loading && tab === 'mine' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-44 rounded-lg border border-white/8 bg-[#11151B] p-5">
              <div className="h-4 w-36 rounded bg-white/5 animate-pulse" />
              <div className="mt-3 h-3 w-full rounded bg-white/5 animate-pulse" />
            </div>
          ))}
        </div>
      ) : filteredLocal.length === 0 ? (
        <div className="rounded-lg border border-white/8 bg-[#11151B] px-6 py-16 text-center">
          <p className="text-sm font-medium text-[#E5E7EB]">
            {tab === 'mine' && !isSignedIn
              ? '로그인 후 저장한 내 프리셋이 표시됩니다'
              : '조건에 맞는 프리셋이 없습니다'}
          </p>
          <p className="mt-1 text-xs text-[#9CA3AF]">
            스튜디오에서 원하는 설정을 맞춘 뒤 저장하거나 .cac 파일을 불러와 보세요.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredLocal.map((preset) => {
            const editParts = summarizeEditor(preset.editorConfig);
            return (
              <article
                key={preset.id}
                className="flex flex-col justify-between rounded-lg border border-white/8 bg-[#11151B] p-5 transition-colors hover:border-white/16"
              >
                <div>
                  <h2 className="truncate font-display text-sm font-semibold text-white">
                    {preset.name}
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[#9CA3AF]">
                    {CATEGORY_LABELS[preset.category]}
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    {preset.isBuiltIn ? '기본 제공' : `사용 ${preset.usageCount}회`}
                  </p>

                  {preset.description && (
                    <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-[#D1D5DB]">
                      {preset.description}
                    </p>
                  )}

                  <div className="mt-4 flex flex-wrap gap-x-2 gap-y-1 font-mono text-[11px] tabular-nums text-[#9CA3AF]">
                    <span>{preset.params.upscaleFactor}x</span>
                    <span aria-hidden="true">·</span>
                    <span>{preset.params.targetFps}fps</span>
                    <span aria-hidden="true">·</span>
                    <span>선명도 {preset.params.sharpen}%</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {preset.params.motionBlurEnabled
                        ? `셔터 ${preset.params.shutterAngle}°`
                        : '블러 끔'}
                    </span>
                    {editParts.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#7DD3FC]">{editParts.join(' · ')}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between gap-2 border-t border-white/8 pt-3.5">
                  <button
                    type="button"
                    onClick={() => onApplyPreset(preset)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#161B23] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#38BDF8] hover:text-[#0B0D10] cursor-pointer"
                  >
                    <Play className="h-3 w-3" />
                    스튜디오에 적용
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onExportCacItem({
                          name: preset.name,
                          description: preset.description,
                          category: preset.category,
                          params: preset.params,
                          editorConfig: preset.editorConfig,
                        })
                      }
                      title=".cac 파일로 내보내기"
                      className="flex h-8 w-8 items-center justify-center rounded text-[#9CA3AF] hover:bg-white/6 hover:text-[#38BDF8] cursor-pointer"
                      aria-label=".cac 내보내기"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicatePreset(preset)}
                      title="내 프리셋으로 복제"
                      className="flex h-8 w-8 items-center justify-center rounded text-[#9CA3AF] hover:bg-white/6 hover:text-white cursor-pointer"
                      aria-label="프리셋 복제"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    {!preset.isBuiltIn &&
                      (confirmDeleteId === preset.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            onDeletePreset(preset.id);
                            setConfirmDeleteId(null);
                          }}
                          className="inline-flex items-center gap-1 rounded bg-red-500/20 px-2 py-1 text-[11px] font-medium text-red-300 hover:bg-red-500/30 cursor-pointer"
                        >
                          <Check className="h-3 w-3" />
                          삭제
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(preset.id)}
                          className="flex h-8 w-8 items-center justify-center rounded text-[#6B7280] hover:bg-white/6 hover:text-red-400 cursor-pointer"
                          aria-label="프리셋 삭제"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ))}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
