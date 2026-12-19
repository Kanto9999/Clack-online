import React, { useMemo, useState } from 'react';
import {
  Search,
  Star,
  Trash2,
  RotateCcw,
  Film,
  X,
  RefreshCw,
  Check,
} from 'lucide-react';
import {
  formatDateTime,
  formatFileSize,
  formatResolutionLabel,
  type ProcessingJob,
  STATUS_LABELS,
} from '../types';

type HistoryFilter = 'all' | 'completed' | 'draft' | 'favorite';
type SortOrder = 'newest' | 'oldest' | 'resolution' | 'size';

interface HistoryViewProps {
  jobs: ProcessingJob[];
  loading: boolean;
  isSignedIn: boolean;
  onSignIn: () => void;
  onRefresh: () => void;
  onRestoreJob: (job: ProcessingJob) => void;
  onToggleFavorite: (job: ProcessingJob) => void;
  onUpdateJobMeta: (jobId: string, patch: { title?: string; notes?: string }) => Promise<void>;
  onDeleteJob: (jobId: string) => void;
  onGoStudio: () => void;
}

export function HistoryView({
  jobs,
  loading,
  isSignedIn,
  onSignIn,
  onRefresh,
  onRestoreJob,
  onToggleFavorite,
  onUpdateJobMeta,
  onDeleteJob,
  onGoStudio,
}: HistoryViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);

  const selectedJob = useMemo(
    () => jobs.find((j) => j.id === selectedId) ?? null,
    [jobs, selectedId],
  );

  const openDetail = (job: ProcessingJob) => {
    setSelectedId(job.id);
    setEditTitle(job.title);
    setEditNotes(job.notes ?? '');
  };

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = jobs.filter((job) => {
      if (filter === 'favorite' && !job.isFavorite) return false;
      if (filter === 'completed' && job.status !== 'completed') return false;
      if (filter === 'draft' && job.status !== 'draft') return false;
      if (q) {
        const hay = `${job.title} ${job.sourceName} ${job.presetName ?? ''} ${job.notes ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortOrder === 'oldest') return a.createdAt.getTime() - b.createdAt.getTime();
      if (sortOrder === 'resolution') return b.targetWidth * b.targetHeight - a.targetWidth * a.targetHeight;
      if (sortOrder === 'size') return b.fileSizeBytes - a.fileSizeBytes;
      return b.createdAt.getTime() - a.createdAt.getTime();
    });
    return list;
  }, [jobs, search, filter, sortOrder]);

  const handleSaveMeta = async () => {
    if (!selectedJob) return;
    setSavingMeta(true);
    try {
      await onUpdateJobMeta(selectedJob.id, { title: editTitle, notes: editNotes });
    } finally {
      setSavingMeta(false);
    }
  };

  if (!isSignedIn) {
    return (
      <main className="mx-auto flex w-full max-w-[1160px] flex-1 flex-col items-center justify-center px-6 py-20 text-center">
        <Film className="mb-3 h-10 w-10 text-[#6B7280]" />
        <h1 className="font-display text-xl font-semibold text-white">이전 작업 내역을 확인하려면 로그인하세요</h1>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-[#9CA3AF]">
          Google 계정으로 로그인하면 영상 처리 결과, 해상도, FPS, 모션블러 설정값이 데이터베이스에 자동 저장되고 언제든 다시 불러올 수 있습니다.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="mt-6 rounded-md bg-[#38BDF8] px-5 py-2.5 text-sm font-semibold text-[#0B0D10] transition-colors hover:bg-[#7DD3FC] cursor-pointer"
        >
          Google 로그인
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-[1240px] flex-1 flex-col px-6 py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-white">작업 내역</h1>
          <p className="mt-1 text-sm text-[#9CA3AF]">
            자동 저장된 영상 처리 결과와 화질·FPS·모션블러 파라미터를 조회하고 즉시 복원합니다.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-[#9CA3AF]">
          <span className="font-mono tabular-nums">총 {jobs.length}건</span>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#161B23] px-3 py-1.5 text-xs font-medium text-[#E5E7EB] transition-colors hover:border-white/20 hover:bg-[#1C222C] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            새로고침
          </button>
        </div>
      </div>

      {/* Controls row */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="파일명, 제목, 프리셋 검색"
              className="h-9 w-64 rounded-md border border-white/10 bg-[#11151B] pl-9 pr-3 text-xs text-white placeholder:text-[#6B7280] focus:border-[#38BDF8] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-0.5 rounded-md bg-[#161B23] p-0.5">
            {(
              [
                ['all', '전체'],
                ['completed', '완료'],
                ['draft', '임시저장'],
                ['favorite', '즐겨찾기'],
              ] as [HistoryFilter, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  filter === id ? 'bg-[#0B0D10] text-white' : 'text-[#9CA3AF] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <select
          value={sortOrder}
          onChange={(e) => setSortOrder(e.target.value as SortOrder)}
          aria-label="정렬 기준"
          className="h-9 rounded-md border border-white/10 bg-[#11151B] px-3 text-xs text-[#E5E7EB] focus:border-[#38BDF8] focus:outline-none"
        >
          <option value="newest">최신순</option>
          <option value="oldest">오래된순</option>
          <option value="resolution">해상도 높은순</option>
          <option value="size">용량 큰순</option>
        </select>
      </div>

      {/* Data table */}
      <div className="overflow-hidden rounded-lg border border-white/8 bg-[#11151B]">
        {loading ? (
          <div className="divide-y divide-white/6">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-3.5">
                <div className="h-11 w-20 rounded bg-white/5 animate-pulse" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-48 rounded bg-white/5 animate-pulse" />
                  <div className="h-3 w-72 rounded bg-white/5 animate-pulse" />
                </div>
                <div className="h-3.5 w-24 rounded bg-white/5 animate-pulse" />
              </div>
            ))}
          </div>
        ) : filteredJobs.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <Film className="mb-3 h-8 w-8 text-[#6B7280]" />
            <p className="text-sm font-medium text-[#E5E7EB]">
              {jobs.length === 0 ? '아직 저장된 작업 내역이 없습니다' : '조건에 맞는 작업 내역이 없습니다'}
            </p>
            <p className="mt-1 text-xs text-[#9CA3AF]">
              스튜디오에서 영상을 내보내거나 스냅샷을 저장하면 이곳에 자동으로 기록됩니다.
            </p>
            {jobs.length === 0 && (
              <button
                type="button"
                onClick={onGoStudio}
                className="mt-5 rounded-md bg-[#38BDF8] px-4 py-2 text-xs font-semibold text-[#0B0D10] hover:bg-[#7DD3FC] cursor-pointer"
              >
                스튜디오로 이동
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead>
                <tr className="border-b border-white/8 text-[11px] font-medium text-[#9CA3AF]">
                  <th className="px-4 py-3">작업</th>
                  <th className="px-4 py-3">해상도 · FPS · 모션</th>
                  <th className="px-4 py-3 text-right">용량</th>
                  <th className="px-4 py-3 text-right">처리 시간</th>
                  <th className="px-4 py-3">상태</th>
                  <th className="px-4 py-3">저장 일시</th>
                  <th className="px-4 py-3 text-right">동작</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {filteredJobs.map((job) => {
                  const statusColor =
                    job.status === 'completed'
                      ? 'text-emerald-400'
                      : job.status === 'failed'
                        ? 'text-red-400'
                        : 'text-amber-300';
                  return (
                    <tr
                      key={job.id}
                      className="transition-colors hover:bg-white/[0.03]"
                    >
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => openDetail(job)}
                          className="flex items-center gap-3 text-left cursor-pointer"
                        >
                          <div className="h-10 w-[72px] shrink-0 overflow-hidden rounded bg-[#0B0D10]">
                            {job.thumbnailUrl ? (
                              <img
                                src={job.thumbnailUrl}
                                alt={job.title}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[#4B5563]">
                                <Film className="h-4 w-4" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="max-w-[210px] truncate font-medium text-white hover:text-[#38BDF8]">
                              {job.title}
                            </p>
                            <p className="mt-0.5 max-w-[210px] truncate text-[11px] text-[#9CA3AF]">
                              {job.sourceName}
                              {job.presetName ? ` · ${job.presetName}` : ''}
                            </p>
                          </div>
                        </button>
                      </td>

                      <td className="px-4 py-3 font-mono tabular-nums text-[#D1D5DB] whitespace-nowrap">
                        {formatResolutionLabel(job.sourceWidth, job.sourceHeight)} →{' '}
                        {formatResolutionLabel(job.targetWidth, job.targetHeight)}
                        <span className="mx-1.5 text-[#4B5563]">·</span>
                        {job.targetFps}fps
                        <span className="mx-1.5 text-[#4B5563]">·</span>
                        {job.params.motionBlurEnabled ? `셔터 ${job.params.shutterAngle}°` : '블러 끔'}
                        {job.editorConfig?.shakeEnabled && (
                          <>
                            <span className="mx-1.5 text-[#4B5563]">·</span>
                            <span className="text-[#7DD3FC]">Shake</span>
                          </>
                        )}
                        {job.editorConfig?.fogEnabled && (
                          <>
                            <span className="mx-1.5 text-[#4B5563]">·</span>
                            <span className="text-sky-200">안개</span>
                          </>
                        )}
                        {job.editorConfig?.trackingEnabled && (
                          <>
                            <span className="mx-1.5 text-[#4B5563]">·</span>
                            <span className="text-[#7DD3FC]">트래킹</span>
                          </>
                        )}
                        {job.editorConfig && job.editorConfig.keyframes.length > 0 && (
                          <>
                            <span className="mx-1.5 text-[#4B5563]">·</span>
                            <span className="text-amber-300">KF {job.editorConfig.keyframes.length}</span>
                          </>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#9CA3AF] whitespace-nowrap">
                        {job.fileSizeBytes > 0 ? formatFileSize(job.fileSizeBytes) : '-'}
                      </td>

                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#9CA3AF] whitespace-nowrap">
                        {job.renderTimeMs > 0 ? `${(job.renderTimeMs / 1000).toFixed(1)}s` : '-'}
                      </td>

                      <td className={`px-4 py-3 font-medium whitespace-nowrap ${statusColor}`}>
                        {STATUS_LABELS[job.status]}
                      </td>

                      <td className="px-4 py-3 font-mono tabular-nums text-[#9CA3AF] whitespace-nowrap">
                        {formatDateTime(job.createdAt)}
                      </td>

                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onToggleFavorite(job)}
                            className={`flex h-8 w-8 items-center justify-center rounded transition-colors hover:bg-white/6 cursor-pointer ${
                              job.isFavorite ? 'text-amber-400' : 'text-[#6B7280] hover:text-white'
                            }`}
                            aria-label="즐겨찾기 토글"
                          >
                            <Star className="h-3.5 w-3.5" fill={job.isFavorite ? 'currentColor' : 'none'} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRestoreJob(job)}
                            className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#161B23] px-2.5 py-1.5 text-[11px] font-medium text-[#E5E7EB] transition-colors hover:border-[#38BDF8]/50 hover:text-white cursor-pointer"
                          >
                            <RotateCcw className="h-3 w-3" />
                            설정 복원
                          </button>
                          {confirmDeleteId === job.id ? (
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteJob(job.id);
                                setConfirmDeleteId(null);
                                if (selectedId === job.id) setSelectedId(null);
                              }}
                              className="inline-flex items-center gap-1 rounded-md bg-red-500/20 px-2 py-1.5 text-[11px] font-medium text-red-300 hover:bg-red-500/30 cursor-pointer"
                            >
                              <Check className="h-3 w-3" />
                              삭제
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(job.id)}
                              className="flex h-8 w-8 items-center justify-center rounded text-[#6B7280] transition-colors hover:bg-white/6 hover:text-red-400 cursor-pointer"
                              aria-label="삭제"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Detail Slide-over Drawer */}
      {selectedJob && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-black/60 backdrop-blur-[2px]"
          onClick={() => setSelectedId(null)}
        >
          <div
            className="studio-scroll flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-white/10 bg-[#11151B] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">작업 상세 파라미터</h2>
                <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#9CA3AF]">
                  {formatDateTime(selectedJob.createdAt)} · {STATUS_LABELS[selectedJob.status]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="flex h-8 w-8 items-center justify-center rounded-md text-[#9CA3AF] hover:bg-white/6 hover:text-white cursor-pointer"
                aria-label="닫기"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {selectedJob.thumbnailUrl && (
              <div className="mb-5 aspect-video w-full overflow-hidden rounded-lg border border-white/8 bg-[#0B0D10]">
                <img
                  src={selectedJob.thumbnailUrl}
                  alt={selectedJob.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#9CA3AF]">작업 제목</label>
                <input
                  type="text"
                  value={editTitle}
                  maxLength={120}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-md border border-white/10 bg-[#0B0D10] px-3 py-2 text-xs text-white focus:border-[#38BDF8] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#9CA3AF]">메모</label>
                <textarea
                  value={editNotes}
                  maxLength={500}
                  rows={2}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="화질 보정 메모나 피드백을 기록하세요"
                  className="w-full rounded-md border border-white/10 bg-[#0B0D10] px-3 py-2 text-xs text-white placeholder:text-[#6B7280] focus:border-[#38BDF8] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleSaveMeta()}
                disabled={savingMeta}
                className="w-full rounded-md border border-white/12 bg-[#161B23] py-2 text-xs font-medium text-white hover:bg-[#1C222C] disabled:opacity-50 cursor-pointer"
              >
                {savingMeta ? '저장 중…' : '제목 · 메모 업데이트'}
              </button>
            </div>

            <div className="my-6 h-px bg-white/8" />

            <h3 className="mb-3 text-xs font-semibold text-white">저장된 화질 · FPS · 모션블러 수치</h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-[#9CA3AF]">업스케일</dt>
                <dd className="font-mono tabular-nums text-white">{selectedJob.params.upscaleFactor}x</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#9CA3AF]">목표 FPS</dt>
                <dd className="font-mono tabular-nums text-white">{selectedJob.params.targetFps}fps</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#9CA3AF]">출력 해상도</dt>
                <dd className="font-mono tabular-nums text-white">
                  {selectedJob.targetWidth}×{selectedJob.targetHeight}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#9CA3AF]">선명도</dt>
                <dd className="font-mono tabular-nums text-white">{selectedJob.params.sharpen}%</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#9CA3AF]">노이즈 제거</dt>
                <dd className="font-mono tabular-nums text-white">{selectedJob.params.denoise}%</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#9CA3AF]">디테일 복원</dt>
                <dd className="font-mono tabular-nums text-white">{selectedJob.params.detailRecovery}%</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#9CA3AF]">압축 보정</dt>
                <dd className="font-mono tabular-nums text-white">{selectedJob.params.deblock}%</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#9CA3AF]">대비 / 채도</dt>
                <dd className="font-mono tabular-nums text-white">
                  {selectedJob.params.contrast}% / {selectedJob.params.saturation}%
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#9CA3AF]">프레임 블렌딩</dt>
                <dd className="text-white">{selectedJob.params.frameBlending ? '켬' : '끔'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#9CA3AF]">모션블러</dt>
                <dd className="text-white">{selectedJob.params.motionBlurEnabled ? '켬' : '끔'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#9CA3AF]">블러 강도</dt>
                <dd className="font-mono tabular-nums text-white">{selectedJob.params.motionBlurStrength}%</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#9CA3AF]">셔터 앵글</dt>
                <dd className="font-mono tabular-nums text-white">{selectedJob.params.shutterAngle}°</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#9CA3AF]">샘플 수</dt>
                <dd className="font-mono tabular-nums text-white">{selectedJob.params.blurSamples}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#9CA3AF]">움직임 감도</dt>
                <dd className="font-mono tabular-nums text-white">{selectedJob.params.motionSensitivity}%</dd>
              </div>
              {selectedJob.editorConfig && (
                <>
                  <div className="flex justify-between">
                    <dt className="text-[#9CA3AF]">확대 / 회전</dt>
                    <dd className="font-mono tabular-nums text-white">
                      {selectedJob.editorConfig.zoom.toFixed(2)}x / {selectedJob.editorConfig.rotation}°
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#9CA3AF]">흔들림 (Shake)</dt>
                    <dd className="text-white">
                      {selectedJob.editorConfig.shakeEnabled
                        ? `${selectedJob.editorConfig.shakeIntensity}%`
                        : '끔'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#9CA3AF]">밝은 안개</dt>
                    <dd className="text-white">
                      {selectedJob.editorConfig.fogEnabled
                        ? `${selectedJob.editorConfig.fogIntensity}% · ${selectedJob.editorConfig.fogBlurCount}개`
                        : '끔'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#9CA3AF]">얼굴·모션 트래킹</dt>
                    <dd className="text-white">
                      {selectedJob.editorConfig.trackingEnabled
                        ? `켬 (${selectedJob.editorConfig.trackingZoom.toFixed(2)}x)`
                        : '끔'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#9CA3AF]">키프레임</dt>
                    <dd className="font-mono tabular-nums text-white">
                      {selectedJob.editorConfig.keyframes.length}개
                    </dd>
                  </div>
                </>
              )}
            </dl>

            <button
              type="button"
              onClick={() => {
                onRestoreJob(selectedJob);
                setSelectedId(null);
              }}
              className="mt-7 flex w-full items-center justify-center gap-2 rounded-md bg-[#38BDF8] py-2.5 text-sm font-semibold text-[#0B0D10] hover:bg-[#7DD3FC] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              이 설정으로 스튜디오 열기
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
