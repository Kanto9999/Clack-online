/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { CheckCircle2, AlertCircle, X, WifiOff } from 'lucide-react';
import { auth, signInWithGoogle, signOutUser } from './firebase';
import {
  createPreset,
  createProcessingJob,
  deletePreset,
  deleteProcessingJob,
  deletePublicPreset,
  incrementPresetUsage,
  incrementPublicPresetCounter,
  listPresets,
  listProcessingJobs,
  listPublicPresets,
  loadUserSettings,
  publishPublicPreset,
  saveUserSettings,
  updateProcessingJobMeta,
  upsertUserProfile,
} from './services/firestoreService';
import { captureCompactThumbnail, exportProcessedVideo } from './engine/videoProcessor';
import { downloadCacPresetFile, parseCacPresetFile } from './utils/cacFormat';
import {
  type ActiveSource,
  BUILT_IN_PRESETS,
  computeTargetDimensions,
  DEFAULT_EDITOR_CONFIG,
  DEFAULT_PARAMS,
  type EditorConfig,
  type EnhancementParams,
  type EnhancementPreset,
  type OutputFormat,
  type PresetCategory,
  type ProcessingJob,
  type PublicPresetPack,
  ULTRA_MASTER_PARAMS,
  type ViewMode,
  type ViewRoute,
} from './types';
import { TopBar } from './components/TopBar';
import { StudioViewport } from './components/StudioViewport';
import { InspectorPanel, type SyncState } from './components/InspectorPanel';
import { HistoryView } from './components/HistoryView';
import { PresetsView } from './components/PresetsView';
import { SavePresetModal, type SavePresetMode } from './components/SavePresetModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useOnlineStatus } from './hooks/usePWAInstall';

interface ToastState {
  kind: 'success' | 'error';
  message: string;
}

function ClackApp() {
  const [route, setRoute] = useState<ViewRoute>('studio');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const isOnline = useOnlineStatus();

  // Studio source & parameters (starts empty without test samples)
  const [source, setSource] = useState<ActiveSource | null>(null);
  const [params, setParams] = useState<EnhancementParams>(DEFAULT_PARAMS);
  const [editorConfig, setEditorConfig] = useState<EditorConfig>(DEFAULT_EDITOR_CONFIG);
  const [pickTrackingMode, setPickTrackingMode] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [outputFormat, setOutputFormat] = useState<OutputFormat>('webm');
  const [activePresetId, setActivePresetId] = useState<string>('');
  const [loadedCacLabel, setLoadedCacLabel] = useState<string>('');
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Cloud DB state
  const [syncState, setSyncState] = useState<SyncState>('guest');
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [jobs, setJobs] = useState<ProcessingJob[]>([]);
  const [jobsLoading, setJobsLoading] = useState(false);
  const [customPresets, setCustomPresets] = useState<EnhancementPreset[]>([]);
  const [presetsLoading, setPresetsLoading] = useState(false);
  const [publicPresets, setPublicPresets] = useState<PublicPresetPack[]>([]);
  const [publicLoading, setPublicLoading] = useState(false);

  // Modals / actions
  const [savePresetOpen, setSavePresetOpen] = useState(false);
  const [savePresetMode, setSavePresetMode] = useState<SavePresetMode>('private');
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [keyframeRequestSeq, setKeyframeRequestSeq] = useState(0);
  const [savingPreset, setSavingPreset] = useState(false);
  const [savingJob, setSavingJob] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [toast, setToast] = useState<ToastState | null>(null);

  const settingsDocExistsRef = useRef(false);
  const hydratedUidRef = useRef<string | null>(null);
  const skipNextAutoSaveRef = useRef(false);
  const autoSaveTimerRef = useRef<number | null>(null);
  const videoPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const uploadedObjectUrlRef = useRef<string | null>(null);

  const showToast = useCallback((kind: 'success' | 'error', message: string) => {
    setToast({ kind, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    return () => {
      if (uploadedObjectUrlRef.current) {
        URL.revokeObjectURL(uploadedObjectUrlRef.current);
      }
      if (autoSaveTimerRef.current) {
        window.clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, []);

  const refreshJobs = useCallback(
    async (uid: string) => {
      setJobsLoading(true);
      try {
        const list = await listProcessingJobs(uid);
        setJobs(list);
      } catch {
        showToast('error', '작업 내역을 불러오지 못했습니다.');
      } finally {
        setJobsLoading(false);
      }
    },
    [showToast],
  );

  const refreshPresets = useCallback(
    async (uid: string) => {
      setPresetsLoading(true);
      try {
        const list = await listPresets(uid);
        setCustomPresets(list);
      } catch {
        showToast('error', '프리셋을 불러오지 못했습니다.');
      } finally {
        setPresetsLoading(false);
      }
    },
    [showToast],
  );

  const refreshPublicPresets = useCallback(async () => {
    setPublicLoading(true);
    try {
      const list = await listPublicPresets();
      setPublicPresets(list);
    } catch {
      showToast('error', '온라인 프리셋 팩을 불러오지 못했습니다.');
    } finally {
      setPublicLoading(false);
    }
  }, [showToast]);

  // Auth listener + automatic DB hydration on login
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        hydratedUidRef.current = null;
        settingsDocExistsRef.current = false;
        setSyncState('guest');
        setLastSavedAt(null);
        setJobs([]);
        setCustomPresets([]);
        setPublicPresets([]);
        return;
      }

      if (hydratedUidRef.current === nextUser.uid) return;
      hydratedUidRef.current = nextUser.uid;
      setSyncState('idle');

      try {
        await upsertUserProfile(nextUser);
        const saved = await loadUserSettings(nextUser.uid);
        if (saved) {
          settingsDocExistsRef.current = true;
          skipNextAutoSaveRef.current = true;
          setParams(saved.params);
          if (saved.editorConfig) {
            setEditorConfig(saved.editorConfig);
          }
          setViewMode(saved.viewMode);
          setOutputFormat(saved.outputFormat);
          setActivePresetId(saved.activePresetId ?? '');
          setLastSavedAt(saved.updatedAt ?? new Date());
          setSyncState('saved');
          showToast('success', 'DB에 저장된 이전 화질 · 편집 설정을 자동으로 불러왔습니다.');
        } else {
          settingsDocExistsRef.current = false;
          setSyncState('idle');
        }
      } catch {
        setSyncState('error');
        showToast('error', '저장된 설정을 복원하는 중 오류가 발생했습니다.');
      }

      await Promise.all([
        refreshJobs(nextUser.uid),
        refreshPresets(nextUser.uid),
        refreshPublicPresets(),
      ]);
    });

    return () => unsubscribe();
  }, [refreshJobs, refreshPresets, refreshPublicPresets, showToast]);

  // Debounced auto-save to Firestore (>= 1.2s)
  useEffect(() => {
    if (!authReady || !user || hydratedUidRef.current !== user.uid) return;

    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      return;
    }

    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
    }

    setSyncState('saving');
    autoSaveTimerRef.current = window.setTimeout(async () => {
      try {
        await saveUserSettings(
          user.uid,
          {
            params,
            editorConfig,
            viewMode,
            outputFormat,
            activePresetId,
            activeSampleId: '',
          },
          settingsDocExistsRef.current,
        );
        settingsDocExistsRef.current = true;
        setLastSavedAt(new Date());
        setSyncState('saved');
      } catch {
        setSyncState('error');
      }
    }, 1200);

    return () => {
      if (autoSaveTimerRef.current) {
        window.clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [authReady, user, params, editorConfig, viewMode, outputFormat, activePresetId]);

  const activePresetName = useMemo(() => {
    if (loadedCacLabel) return loadedCacLabel;
    if (!activePresetId) return undefined;
    return (
      customPresets.find((p) => p.id === activePresetId)?.name ??
      publicPresets.find((p) => p.id === activePresetId)?.name ??
      BUILT_IN_PRESETS.find((p) => p.id === activePresetId)?.name
    );
  }, [activePresetId, loadedCacLabel, customPresets, publicPresets]);

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error(err);
      showToast('error', 'Google 로그인에 실패했습니다. 팝업 차단 여부를 확인해 주세요.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutUser();
      showToast('success', '로그아웃되었습니다.');
    } catch {
      showToast('error', '로그아웃 중 오류가 발생했습니다.');
    }
  };

  const handleChangeParams = (patch: Partial<EnhancementParams>) => {
    setParams((prev) => ({ ...prev, ...patch }));
    setActivePresetId('');
    setLoadedCacLabel('');
  };

  const handleChangeEditorConfig = (patch: Partial<EditorConfig>) => {
    setEditorConfig((prev) => ({ ...prev, ...patch }));
    setActivePresetId('');
    setLoadedCacLabel('');
  };

  const handleResetParams = () => {
    setParams(DEFAULT_PARAMS);
    setEditorConfig(DEFAULT_EDITOR_CONFIG);
    setPickTrackingMode(false);
    setActivePresetId('');
    setLoadedCacLabel('');
    showToast('success', '화질 · 모션블러 · 편집 설정을 기본값으로 초기화했습니다.');
  };

  const handleUploadFile = (file: File) => {
    if (!file.type.startsWith('video/')) {
      setUploadError('지원하지 않는 파일 형식입니다. MP4, WebM, MOV 같은 영상 파일이나 .cac 프리셋을 선택해 주세요.');
      return;
    }
    if (file.size > 500 * 1024 * 1024) {
      setUploadError('브라우저 실시간 처리를 위해 500MB 이하의 영상 파일을 권장합니다.');
      return;
    }
    setUploadError(null);

    const url = URL.createObjectURL(file);
    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.src = url;

    probe.onloadedmetadata = () => {
      if (uploadedObjectUrlRef.current) {
        URL.revokeObjectURL(uploadedObjectUrlRef.current);
      }
      uploadedObjectUrlRef.current = url;
      setSource({
        type: 'upload',
        id: `upload_${Date.now()}`,
        name: file.name,
        width: probe.videoWidth || 1280,
        height: probe.videoHeight || 720,
        fps: 30,
        durationSec: Number.isFinite(probe.duration) && probe.duration > 0 ? probe.duration : 10,
        objectUrl: url,
      });
      showToast('success', `'${file.name}' 영상을 불러왔습니다.`);
    };

    probe.onerror = () => {
      URL.revokeObjectURL(url);
      setUploadError('영상 메타데이터를 읽을 수 없습니다. 다른 코덱의 MP4/WebM 파일로 시도해 주세요.');
    };
  };

  const handleImportCacFile = async (file: File) => {
    try {
      const imported = await parseCacPresetFile(file);
      setParams(imported.params);
      setEditorConfig(imported.editorConfig);
      setActivePresetId('');
      setLoadedCacLabel(`${imported.name} (.cac)`);
      setRoute('studio');
      showToast(
        'success',
        `'${file.name}' 불러오기 성공! 원하는 영상을 올리거나 바로 작업할 수 있습니다.`,
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : '.cac 파일을 불러오지 못했습니다.');
    }
  };

  const handleExportCacItem = (item: {
    fileName?: string;
    name: string;
    description?: string;
    category: PresetCategory;
    params: EnhancementParams;
    editorConfig?: EditorConfig;
  }) => {
    const savedName = downloadCacPresetFile({
      fileName: item.fileName,
      name: item.name,
      description: item.description,
      category: item.category,
      params: item.params,
      editorConfig: item.editorConfig ?? DEFAULT_EDITOR_CONFIG,
    });
    showToast('success', `'${savedName}' 파일로 내보냈습니다.`);
  };

  const captureCurrentThumb = (): string | undefined => {
    if (videoPreviewCanvasRef.current && videoPreviewCanvasRef.current.width > 0) {
      return captureCompactThumbnail(videoPreviewCanvasRef.current);
    }
    return undefined;
  };

  const handleSaveDraftJob = async () => {
    if (!source) {
      showToast('error', '먼저 보정할 영상을 불러와 주세요.');
      return;
    }
    if (!user) {
      showToast('error', '작업 기록을 DB에 저장하려면 먼저 Google 로그인을 해주세요.');
      return;
    }
    setSavingJob(true);
    try {
      const targetDims = computeTargetDimensions(source.width, source.height, params.upscaleFactor);
      const created = await createProcessingJob(user.uid, {
        title: `${source.name.replace(/\.[^/.]+$/, '')} 스냅샷`,
        sourceName: source.name,
        sourceType: 'upload',
        sourceWidth: source.width,
        sourceHeight: source.height,
        sourceFps: source.fps,
        targetWidth: targetDims.width,
        targetHeight: targetDims.height,
        targetFps: params.targetFps,
        durationSec: source.durationSec,
        outputFormat,
        fileSizeBytes: 0,
        renderTimeMs: 0,
        status: 'draft',
        presetName: activePresetName,
        thumbnailUrl: captureCurrentThumb(),
        params,
        editorConfig,
      });
      setJobs((prev) => [created, ...prev]);
      showToast('success', '현재 보정 · 편집 스냅샷을 작업 내역에 저장했습니다.');
    } catch {
      showToast('error', '스냅샷 저장 중 오류가 발생했습니다.');
    } finally {
      setSavingJob(false);
    }
  };

  const handleExportVideo = async () => {
    if (!source) {
      showToast('error', '먼저 보정할 영상을 불러와 주세요.');
      return;
    }
    if (isExporting) return;

    const abortController = new AbortController();
    exportAbortRef.current = abortController;
    setIsExporting(true);
    setExportProgress(0);

    try {
      const result = await exportProcessedVideo({
        source,
        params,
        editorConfig,
        outputFormat,
        onProgress: setExportProgress,
        signal: abortController.signal,
      });

      const downloadUrl = URL.createObjectURL(result.blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = result.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 4000);

      if (user) {
        const created = await createProcessingJob(user.uid, {
          title: `${source.name.replace(/\.[^/.]+$/, '')} ${result.outputHeight}p 보정`,
          sourceName: source.name,
          sourceType: 'upload',
          sourceWidth: source.width,
          sourceHeight: source.height,
          sourceFps: source.fps,
          targetWidth: result.outputWidth,
          targetHeight: result.outputHeight,
          targetFps: params.targetFps,
          durationSec: Math.min(source.durationSec, 180),
          outputFormat: result.mimeType.includes('mp4') ? 'mp4' : 'webm',
          fileSizeBytes: result.blob.size,
          renderTimeMs: result.renderTimeMs,
          status: 'completed',
          presetName: activePresetName,
          thumbnailUrl: result.thumbnailUrl ?? captureCurrentThumb(),
          params,
          editorConfig,
        });
        setJobs((prev) => [created, ...prev]);
        showToast('success', '영상 내보내기 완료 및 DB 작업 내역에 자동 저장되었습니다.');
      } else {
        showToast('success', '영상 내보내기가 완료되었습니다. (로그인 시 DB에 자동 저장됩니다)');
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        showToast('error', '영상 내보내기가 취소되었습니다.');
      } else {
        console.error(err);
        showToast('error', err instanceof Error ? err.message : '영상 내보내기 중 오류가 발생했습니다.');
      }
    } finally {
      setIsExporting(false);
      setExportProgress(0);
      exportAbortRef.current = null;
    }
  };

  const handleCancelExport = () => {
    exportAbortRef.current?.abort();
  };

  const openSavePresetModal = (mode: SavePresetMode) => {
    if ((mode === 'private' || mode === 'online') && !user) {
      showToast('error', '클라우드 저장 및 온라인 업로드는 먼저 Google 로그인을 해주세요.');
      return;
    }
    setSavePresetMode(mode);
    setSavePresetOpen(true);
  };

  const handleSavePresetSubmit = async (data: {
    mode: SavePresetMode;
    name: string;
    fileName: string;
    description: string;
    category: PresetCategory;
  }) => {
    if (data.mode === 'cac') {
      handleExportCacItem({
        fileName: data.fileName,
        name: data.name,
        description: data.description || undefined,
        category: data.category,
        params,
        editorConfig,
      });
      setSavePresetOpen(false);
      return;
    }

    if (!user) {
      showToast('error', '프리셋을 저장하려면 먼저 Google 로그인을 해주세요.');
      return;
    }

    setSavingPreset(true);
    try {
      if (data.mode === 'online') {
        const authorName = user.displayName || user.email?.split('@')[0] || '크리에이터';
        const created = await publishPublicPreset(user.uid, authorName, {
          name: data.name,
          description: data.description || undefined,
          category: data.category,
          params,
          editorConfig,
        });
        setPublicPresets((prev) => [created, ...prev]);
        setActivePresetId(created.id);
        setLoadedCacLabel('');
        setSavePresetOpen(false);
        showToast('success', `'${created.name}' 팩을 온라인에 공개 업로드했습니다.`);
      } else {
        const created = await createPreset(user.uid, {
          name: data.name,
          description: data.description || undefined,
          category: data.category,
          params,
          editorConfig,
        });
        setCustomPresets((prev) => [created, ...prev]);
        setActivePresetId(created.id);
        setLoadedCacLabel('');
        setSavePresetOpen(false);
        showToast('success', `'${created.name}' 프리셋을 DB에 저장했습니다.`);
      }
    } catch {
      showToast('error', data.mode === 'online' ? '온라인 팩 업로드에 실패했습니다.' : '프리셋 저장 중 오류가 발생했습니다.');
    } finally {
      setSavingPreset(false);
    }
  };

  const handleApplyPreset = async (preset: EnhancementPreset) => {
    setParams(preset.params);
    if (preset.editorConfig) {
      setEditorConfig(preset.editorConfig);
    }
    setActivePresetId(preset.id);
    setLoadedCacLabel('');
    setRoute('studio');
    showToast('success', `'${preset.name}' 설정을 스튜디오에 적용했습니다.`);

    if (!preset.isBuiltIn && user) {
      try {
        await incrementPresetUsage(preset.id, preset.usageCount);
        setCustomPresets((prev) =>
          prev.map((p) => (p.id === preset.id ? { ...p, usageCount: p.usageCount + 1 } : p)),
        );
      } catch {
        // non-blocking counter update
      }
    }
  };

  const handleApplyPublicPreset = async (pack: PublicPresetPack) => {
    setParams(pack.params);
    if (pack.editorConfig) {
      setEditorConfig(pack.editorConfig);
    }
    setActivePresetId(pack.id);
    setLoadedCacLabel('');
    setRoute('studio');
    showToast('success', `'${pack.name}' 온라인 팩을 스튜디오에 적용했습니다.`);

    if (user) {
      try {
        await incrementPublicPresetCounter(pack.id, 'downloadsCount', pack.downloadsCount);
        setPublicPresets((prev) =>
          prev.map((p) => (p.id === pack.id ? { ...p, downloadsCount: p.downloadsCount + 1 } : p)),
        );
      } catch {
        // non-blocking counter update
      }
    }
  };

  const handleLikePublicPreset = async (pack: PublicPresetPack) => {
    if (!user) return;
    setPublicPresets((prev) =>
      prev.map((p) => (p.id === pack.id ? { ...p, likesCount: p.likesCount + 1 } : p)),
    );
    try {
      await incrementPublicPresetCounter(pack.id, 'likesCount', pack.likesCount);
    } catch {
      setPublicPresets((prev) =>
        prev.map((p) => (p.id === pack.id ? { ...p, likesCount: pack.likesCount } : p)),
      );
      showToast('error', '좋아요를 반영하지 못했습니다.');
    }
  };

  const handleDeletePublicPreset = async (presetId: string) => {
    try {
      await deletePublicPreset(presetId);
      setPublicPresets((prev) => prev.filter((p) => p.id !== presetId));
      if (activePresetId === presetId) setActivePresetId('');
      showToast('success', '온라인 프리셋 팩을 삭제했습니다.');
    } catch {
      showToast('error', '온라인 프리셋 팩 삭제에 실패했습니다.');
    }
  };

  const handleDuplicatePreset = async (preset: EnhancementPreset) => {
    if (!user) {
      showToast('error', '내 프리셋으로 복제하려면 Google 로그인을 해주세요.');
      return;
    }
    try {
      const created = await createPreset(user.uid, {
        name: `${preset.name} 사본`.slice(0, 60),
        description: preset.description,
        category: preset.category === 'custom' ? 'custom' : preset.category,
        params: preset.params,
        editorConfig: preset.editorConfig,
      });
      setCustomPresets((prev) => [created, ...prev]);
      showToast('success', `'${created.name}' 프리셋을 복제했습니다.`);
    } catch {
      showToast('error', '프리셋 복제에 실패했습니다.');
    }
  };

  const handleDeletePreset = async (presetId: string) => {
    try {
      await deletePreset(presetId);
      setCustomPresets((prev) => prev.filter((p) => p.id !== presetId));
      if (activePresetId === presetId) setActivePresetId('');
      showToast('success', '프리셋을 삭제했습니다.');
    } catch {
      showToast('error', '프리셋 삭제에 실패했습니다.');
    }
  };

  const handleRestoreJob = (job: ProcessingJob) => {
    setParams(job.params);
    if (job.editorConfig) {
      setEditorConfig(job.editorConfig);
    }
    setOutputFormat(job.outputFormat);
    setActivePresetId('');
    setLoadedCacLabel('');
    setRoute('studio');
    showToast('success', `'${job.title}'의 화질 · FPS · 편집 설정을 복원했습니다.`);
  };

  const handleToggleFavorite = async (job: ProcessingJob) => {
    const next = !job.isFavorite;
    setJobs((prev) => prev.map((j) => (j.id === job.id ? { ...j, isFavorite: next } : j)));
    try {
      await updateProcessingJobMeta(job.id, { isFavorite: next });
    } catch {
      setJobs((prev) => prev.map((j) => (j.id === job.id ? { ...j, isFavorite: !next } : j)));
      showToast('error', '즐겨찾기 상태를 업데이트하지 못했습니다.');
    }
  };

  const handleUpdateJobMeta = async (jobId: string, patch: { title?: string; notes?: string }) => {
    try {
      await updateProcessingJobMeta(jobId, patch);
      setJobs((prev) =>
        prev.map((j) =>
          j.id === jobId
            ? { ...j, title: patch.title ?? j.title, notes: patch.notes ?? j.notes, updatedAt: new Date() }
            : j,
        ),
      );
      showToast('success', '작업 정보를 업데이트했습니다.');
    } catch {
      showToast('error', '작업 정보 업데이트에 실패했습니다.');
    }
  };

  const handleDeleteJob = async (jobId: string) => {
    try {
      await deleteProcessingJob(jobId);
      setJobs((prev) => prev.filter((j) => j.id !== jobId));
      showToast('success', '작업 내역을 삭제했습니다.');
    } catch {
      showToast('error', '작업 내역 삭제에 실패했습니다.');
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0D10] text-[#E5E7EB]">
      <TopBar
        route={route}
        onNavigate={setRoute}
        user={user}
        authReady={authReady}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
        signingIn={signingIn}
      />

      {route === 'studio' && (
        <main className="relative flex h-[calc(100dvh-56px)] flex-col overflow-hidden max-lg:landscape:flex-row lg:flex-row">
          <StudioViewport
            source={source}
            params={params}
            editorConfig={editorConfig}
            viewMode={viewMode}
            pickTrackingMode={pickTrackingMode}
            onChangeViewMode={setViewMode}
            onChangeEditorConfig={handleChangeEditorConfig}
            onSetPickTrackingMode={setPickTrackingMode}
            onUploadFile={handleUploadFile}
            onImportCacFile={(f) => void handleImportCacFile(f)}
            uploadError={uploadError}
            onClearUploadError={() => setUploadError(null)}
            isExporting={isExporting}
            exportProgress={exportProgress}
            onCancelExport={handleCancelExport}
            mobileInspectorOpen={mobileInspectorOpen}
            onToggleMobileInspector={() => setMobileInspectorOpen((prev) => !prev)}
            onQuickUltraMaster={() => {
              handleChangeParams({ ...ULTRA_MASTER_PARAMS });
              showToast('success', '극한 화질(4K · 120fps · CAS 샤프닝) 설정을 적용했습니다.');
            }}
            onExportVideo={() => void handleExportVideo()}
            keyframeRequestSeq={keyframeRequestSeq}
            onKeyframeFeedback={(msg) =>
              showToast(msg.includes('먼저') ? 'error' : 'success', msg)
            }
            videoPreviewCanvasRef={videoPreviewCanvasRef}
          />

          {/* Smooth inline split Inspector (never covers the video or blocks timeline scrubbing) */}
          <div
            className={`flex shrink-0 flex-col overflow-hidden bg-[#11151B] transition-all duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              mobileInspectorOpen
                ? 'h-[43dvh] w-full opacity-100 translate-y-0 border-t border-white/12 max-lg:landscape:h-full max-lg:landscape:w-[320px] max-lg:landscape:border-l max-lg:landscape:border-t-0 max-lg:landscape:translate-x-0'
                : 'h-0 w-full opacity-0 translate-y-4 pointer-events-none max-lg:landscape:h-full max-lg:landscape:w-0 max-lg:landscape:translate-y-0 max-lg:landscape:translate-x-4'
            } lg:pointer-events-auto lg:h-full lg:w-[412px] lg:opacity-100 lg:translate-y-0 lg:translate-x-0 lg:border-t-0`}
          >
            <div className="mx-auto mt-1.5 h-1 w-9 shrink-0 rounded-full bg-white/15 lg:hidden max-lg:landscape:hidden" />
            <InspectorPanel
              source={source}
              params={params}
              editorConfig={editorConfig}
              outputFormat={outputFormat}
              syncState={syncState}
              lastSavedAt={lastSavedAt}
              activePresetName={activePresetName}
              isExporting={isExporting}
              pickTrackingMode={pickTrackingMode}
              onChangeParams={handleChangeParams}
              onChangeEditorConfig={handleChangeEditorConfig}
              onSetPickTrackingMode={(active) => {
                setPickTrackingMode(active);
                if (active && window.innerWidth < 1024 && window.innerHeight > window.innerWidth) {
                  setMobileInspectorOpen(false);
                }
              }}
              onChangeOutputFormat={setOutputFormat}
              onResetParams={handleResetParams}
              onOpenSavePreset={(mode) => openSavePresetModal(mode)}
              onImportCacFile={(f) => void handleImportCacFile(f)}
              onSaveDraftJob={() => void handleSaveDraftJob()}
              onExportVideo={() => void handleExportVideo()}
              onAddKeyframe={() => setKeyframeRequestSeq((s) => s + 1)}
              savingJob={savingJob}
              onCloseMobile={() => setMobileInspectorOpen(false)}
            />
          </div>
        </main>
      )}

      {route === 'history' && (
        <HistoryView
          jobs={jobs}
          loading={jobsLoading}
          isSignedIn={Boolean(user)}
          onSignIn={() => void handleSignIn()}
          onRefresh={() => user && void refreshJobs(user.uid)}
          onRestoreJob={handleRestoreJob}
          onToggleFavorite={(j) => void handleToggleFavorite(j)}
          onUpdateJobMeta={handleUpdateJobMeta}
          onDeleteJob={(id) => void handleDeleteJob(id)}
          onGoStudio={() => setRoute('studio')}
        />
      )}

      {route === 'presets' && (
        <PresetsView
          customPresets={customPresets}
          publicPresets={publicPresets}
          currentUserId={user?.uid ?? null}
          loading={presetsLoading}
          publicLoading={publicLoading}
          isSignedIn={Boolean(user)}
          onSignIn={() => void handleSignIn()}
          onRefreshPublic={() => void refreshPublicPresets()}
          onApplyPreset={(p) => void handleApplyPreset(p)}
          onApplyPublicPreset={(pack) => void handleApplyPublicPreset(pack)}
          onLikePublicPreset={(pack) => void handleLikePublicPreset(pack)}
          onDeletePublicPreset={(id) => void handleDeletePublicPreset(id)}
          onCreateFromCurrent={openSavePresetModal}
          onExportCacItem={handleExportCacItem}
          onImportCacFile={(f) => void handleImportCacFile(f)}
          onDuplicatePreset={(p) => void handleDuplicatePreset(p)}
          onDeletePreset={(id) => void handleDeletePreset(id)}
        />
      )}

      <SavePresetModal
        open={savePresetOpen}
        initialMode={savePresetMode}
        params={params}
        editorConfig={editorConfig}
        saving={savingPreset}
        isSignedIn={Boolean(user)}
        onClose={() => setSavePresetOpen(false)}
        onSubmit={handleSavePresetSubmit}
      />

      {!isOnline && (
        <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-md border border-amber-500/40 bg-[#1A160D]/95 px-3 py-2 text-xs text-amber-200 shadow-lg">
          <WifiOff className="h-3.5 w-3.5 text-amber-400" />
          오프라인 모드 · 로컬 영상 편집은 계속 사용할 수 있습니다
        </div>
      )}

      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-2.5 rounded-lg border px-4 py-3 text-xs shadow-lg backdrop-blur-md ${
            toast.kind === 'success'
              ? 'border-emerald-500/30 bg-[#111816]/95 text-emerald-100'
              : 'border-red-500/30 bg-[#1A1113]/95 text-red-100'
          }`}
        >
          {toast.kind === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
          )}
          <span className="leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-1 shrink-0 text-white/60 hover:text-white cursor-pointer"
            aria-label="알림 닫기"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ClackApp />
    </ErrorBoundary>
  );
}
