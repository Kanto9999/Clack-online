import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  type EditorConfig,
  type EnhancementParams,
  type EnhancementPreset,
  FIELD_LIMITS,
  type JobStatus,
  type OutputFormat,
  type PresetCategory,
  type ProcessingJob,
  type PublicPresetPack,
  sanitizeEditorConfig,
  sanitizeParams,
  type SourceType,
  type TargetFps,
  type UserSettingsDoc,
  type ViewMode,
} from '../types';

function toDate(value: unknown): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

function makeDocId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9]/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now()}_${rand}`.slice(0, 128);
}

function truncate(value: string | undefined, maxLen: number): string {
  return (value ?? '').trim().slice(0, maxLen);
}

export async function upsertUserProfile(user: User): Promise<void> {
  const path = 'users';
  const docRef = doc(db, path, user.uid);
  const displayName = truncate(user.displayName || user.email?.split('@')[0] || '사용자', FIELD_LIMITS.DISPLAY_NAME_MAX);
  const email = truncate(user.email || '', 254);
  const photoURL = user.photoURL ? truncate(user.photoURL, 1000) : undefined;

  try {
    const existing = await getDoc(docRef);
    if (existing.exists()) {
      const payload: Record<string, unknown> = {
        displayName,
        email,
        updatedAt: serverTimestamp(),
      };
      if (photoURL) payload.photoURL = photoURL;
      await updateDoc(docRef, payload);
    } else {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        email,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoURL) payload.photoURL = photoURL;
      await setDoc(docRef, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${user.uid}`);
  }
}

export async function loadUserSettings(uid: string): Promise<UserSettingsDoc | null> {
  const path = `userSettings/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'userSettings', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    const viewMode: ViewMode =
      data.viewMode === 'split' || data.viewMode === 'side' || data.viewMode === 'after' || data.viewMode === 'before'
        ? data.viewMode
        : 'split';
    const outputFormat: OutputFormat = data.outputFormat === 'mp4' ? 'mp4' : 'webm';
    return {
      ownerId: uid,
      params: sanitizeParams(data.params as Partial<EnhancementParams>),
      editorConfig: data.editorConfig ? sanitizeEditorConfig(data.editorConfig as Partial<EditorConfig>) : undefined,
      viewMode,
      outputFormat,
      activePresetId: typeof data.activePresetId === 'string' ? data.activePresetId : '',
      activeSampleId: typeof data.activeSampleId === 'string' ? data.activeSampleId : '',
      updatedAt: toDate(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserSettings(
  uid: string,
  settings: {
    params: EnhancementParams;
    editorConfig: EditorConfig;
    viewMode: ViewMode;
    outputFormat: OutputFormat;
    activePresetId?: string;
    activeSampleId?: string;
  },
  docExists: boolean,
): Promise<boolean> {
  const docRef = doc(db, 'userSettings', uid);
  const path = `userSettings/${uid}`;
  const cleanParams = sanitizeParams(settings.params);
  const cleanEditor = sanitizeEditorConfig(settings.editorConfig);
  const payload: Record<string, unknown> = {
    params: cleanParams,
    editorConfig: cleanEditor,
    viewMode: settings.viewMode,
    outputFormat: settings.outputFormat,
    activePresetId: truncate(settings.activePresetId, 128),
    activeSampleId: truncate(settings.activeSampleId, 64),
    updatedAt: serverTimestamp(),
  };

  try {
    if (docExists) {
      await updateDoc(docRef, payload);
      return true;
    }
    const existing = await getDoc(docRef);
    if (existing.exists()) {
      await updateDoc(docRef, payload);
    } else {
      await setDoc(docRef, {
        ownerId: uid,
        ...payload,
      });
    }
    return true;
  } catch (error) {
    handleFirestoreError(error, docExists ? OperationType.UPDATE : OperationType.WRITE, path);
  }
}

export async function listProcessingJobs(uid: string): Promise<ProcessingJob[]> {
  const path = 'processingJobs';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    const jobs: ProcessingJob[] = snap.docs.map((d) => {
      const data = d.data();
      const status: JobStatus =
        data.status === 'completed' || data.status === 'draft' || data.status === 'failed'
          ? data.status
          : 'completed';
      const sourceType: SourceType = data.sourceType === 'upload' ? 'upload' : 'sample';
      const outputFormat: OutputFormat = data.outputFormat === 'mp4' ? 'mp4' : 'webm';
      const validFps = [24, 30, 60, 120, 144, 240];
      const targetFps: TargetFps = validFps.includes(Number(data.targetFps))
        ? (Number(data.targetFps) as TargetFps)
        : 60;

      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        title: String(data.title ?? '제목 없는 작업'),
        sourceName: String(data.sourceName ?? 'video'),
        sourceType,
        sourceWidth: Number(data.sourceWidth ?? 1280),
        sourceHeight: Number(data.sourceHeight ?? 720),
        sourceFps: Number(data.sourceFps ?? 30),
        targetWidth: Number(data.targetWidth ?? 2560),
        targetHeight: Number(data.targetHeight ?? 1440),
        targetFps,
        durationSec: Number(data.durationSec ?? 0),
        outputFormat,
        fileSizeBytes: Number(data.fileSizeBytes ?? 0),
        renderTimeMs: Number(data.renderTimeMs ?? 0),
        status,
        isFavorite: Boolean(data.isFavorite),
        presetName: typeof data.presetName === 'string' ? data.presetName : undefined,
        notes: typeof data.notes === 'string' ? data.notes : undefined,
        thumbnailUrl: typeof data.thumbnailUrl === 'string' ? data.thumbnailUrl : undefined,
        params: sanitizeParams(data.params as Partial<EnhancementParams>),
        editorConfig: data.editorConfig ? sanitizeEditorConfig(data.editorConfig as Partial<EditorConfig>) : undefined,
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
    jobs.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return jobs;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface CreateJobInput {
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
  isFavorite?: boolean;
  presetName?: string;
  notes?: string;
  thumbnailUrl?: string;
  params: EnhancementParams;
  editorConfig?: EditorConfig;
}

export async function createProcessingJob(uid: string, input: CreateJobInput): Promise<ProcessingJob> {
  const id = makeDocId('job');
  const path = `processingJobs/${id}`;
  const cleanParams = sanitizeParams(input.params);
  const cleanEditor = input.editorConfig ? sanitizeEditorConfig(input.editorConfig) : undefined;
  const safeThumb =
    input.thumbnailUrl && input.thumbnailUrl.length <= FIELD_LIMITS.THUMBNAIL_MAX
      ? input.thumbnailUrl
      : undefined;

  const payload: Record<string, unknown> = {
    ownerId: uid,
    title: truncate(input.title, FIELD_LIMITS.JOB_TITLE_MAX) || '영상 보정 작업',
    sourceName: truncate(input.sourceName, FIELD_LIMITS.SOURCE_NAME_MAX) || 'source_video',
    sourceType: input.sourceType,
    sourceWidth: Math.min(15360, Math.max(16, Math.round(input.sourceWidth))),
    sourceHeight: Math.min(15360, Math.max(16, Math.round(input.sourceHeight))),
    sourceFps: Math.min(240, Math.max(1, Math.round(input.sourceFps))),
    targetWidth: Math.min(15360, Math.max(16, Math.round(input.targetWidth))),
    targetHeight: Math.min(15360, Math.max(16, Math.round(input.targetHeight))),
    targetFps: cleanParams.targetFps,
    durationSec: Math.min(86400, Math.max(0, Number(input.durationSec.toFixed(2)))),
    outputFormat: input.outputFormat,
    fileSizeBytes: Math.min(100000000000, Math.max(0, Math.round(input.fileSizeBytes))),
    renderTimeMs: Math.min(86400000, Math.max(0, Math.round(input.renderTimeMs))),
    status: input.status,
    isFavorite: Boolean(input.isFavorite),
    params: cleanParams,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (cleanEditor) payload.editorConfig = cleanEditor;
  if (input.presetName) payload.presetName = truncate(input.presetName, FIELD_LIMITS.PRESET_LABEL_MAX);
  if (input.notes) payload.notes = truncate(input.notes, FIELD_LIMITS.NOTES_MAX);
  if (safeThumb) payload.thumbnailUrl = safeThumb;

  try {
    await setDoc(doc(db, 'processingJobs', id), payload);
    const now = new Date();
    return {
      id,
      ownerId: uid,
      title: payload.title as string,
      sourceName: payload.sourceName as string,
      sourceType: payload.sourceType as SourceType,
      sourceWidth: payload.sourceWidth as number,
      sourceHeight: payload.sourceHeight as number,
      sourceFps: payload.sourceFps as number,
      targetWidth: payload.targetWidth as number,
      targetHeight: payload.targetHeight as number,
      targetFps: payload.targetFps as TargetFps,
      durationSec: payload.durationSec as number,
      outputFormat: payload.outputFormat as OutputFormat,
      fileSizeBytes: payload.fileSizeBytes as number,
      renderTimeMs: payload.renderTimeMs as number,
      status: payload.status as JobStatus,
      isFavorite: payload.isFavorite as boolean,
      presetName: payload.presetName as string | undefined,
      notes: payload.notes as string | undefined,
      thumbnailUrl: safeThumb,
      params: cleanParams,
      editorConfig: cleanEditor,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProcessingJobMeta(
  jobId: string,
  patch: { isFavorite?: boolean; title?: string; notes?: string },
): Promise<void> {
  const path = `processingJobs/${jobId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (typeof patch.isFavorite === 'boolean') payload.isFavorite = patch.isFavorite;
  if (typeof patch.title === 'string') {
    payload.title = truncate(patch.title, FIELD_LIMITS.JOB_TITLE_MAX) || '영상 보정 작업';
  }
  if (typeof patch.notes === 'string') {
    payload.notes = truncate(patch.notes, FIELD_LIMITS.NOTES_MAX);
  }

  try {
    await updateDoc(doc(db, 'processingJobs', jobId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProcessingJob(jobId: string): Promise<void> {
  const path = `processingJobs/${jobId}`;
  try {
    await deleteDoc(doc(db, 'processingJobs', jobId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Private User Presets
// ---------------------------------------------------------------------------
export async function listPresets(uid: string): Promise<EnhancementPreset[]> {
  const path = 'presets';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    const presets: EnhancementPreset[] = snap.docs.map((d) => {
      const data = d.data();
      const cat: PresetCategory =
        data.category === 'cinema' ||
        data.category === 'anime' ||
        data.category === 'gaming' ||
        data.category === 'lowlight' ||
        data.category === 'custom'
          ? data.category
          : 'custom';
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        name: String(data.name ?? '프리셋'),
        description: typeof data.description === 'string' ? data.description : undefined,
        category: cat,
        params: sanitizeParams(data.params as Partial<EnhancementParams>),
        editorConfig: data.editorConfig ? sanitizeEditorConfig(data.editorConfig as Partial<EditorConfig>) : undefined,
        usageCount: Number(data.usageCount ?? 0),
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
    presets.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
    return presets;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createPreset(
  uid: string,
  input: {
    name: string;
    description?: string;
    category: PresetCategory;
    params: EnhancementParams;
    editorConfig?: EditorConfig;
  },
): Promise<EnhancementPreset> {
  const id = makeDocId('preset');
  const path = `presets/${id}`;
  const cleanParams = sanitizeParams(input.params);
  const cleanEditor = input.editorConfig ? sanitizeEditorConfig(input.editorConfig) : undefined;
  const name = truncate(input.name, FIELD_LIMITS.PRESET_NAME_MAX) || '새 프리셋';
  const description = input.description ? truncate(input.description, FIELD_LIMITS.PRESET_DESC_MAX) : undefined;

  const payload: Record<string, unknown> = {
    ownerId: uid,
    name,
    category: input.category,
    params: cleanParams,
    usageCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (cleanEditor) payload.editorConfig = cleanEditor;
  if (description) payload.description = description;

  try {
    await setDoc(doc(db, 'presets', id), payload);
    const now = new Date();
    return {
      id,
      ownerId: uid,
      name,
      description,
      category: input.category,
      params: cleanParams,
      editorConfig: cleanEditor,
      usageCount: 0,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function incrementPresetUsage(presetId: string, currentCount: number): Promise<void> {
  const path = `presets/${presetId}`;
  try {
    await updateDoc(doc(db, 'presets', presetId), {
      usageCount: Math.min(1000000, currentCount + 1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePreset(presetId: string): Promise<void> {
  const path = `presets/${presetId}`;
  try {
    await deleteDoc(doc(db, 'presets', presetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Online Community Preset Packs (/publicPresets)
// ---------------------------------------------------------------------------
export async function listPublicPresets(): Promise<PublicPresetPack[]> {
  const path = 'publicPresets';
  try {
    const q = query(collection(db, path), where('isPublic', '==', true), limit(50));
    const snap = await getDocs(q);
    const packs: PublicPresetPack[] = snap.docs.map((d) => {
      const data = d.data();
      const cat: PresetCategory =
        data.category === 'cinema' ||
        data.category === 'anime' ||
        data.category === 'gaming' ||
        data.category === 'lowlight' ||
        data.category === 'custom'
          ? data.category
          : 'custom';
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? ''),
        authorName: String(data.authorName ?? '크리에이터'),
        name: String(data.name ?? '온라인 팩'),
        description: typeof data.description === 'string' ? data.description : undefined,
        category: cat,
        isPublic: true,
        params: sanitizeParams(data.params as Partial<EnhancementParams>),
        editorConfig: data.editorConfig ? sanitizeEditorConfig(data.editorConfig as Partial<EditorConfig>) : undefined,
        likesCount: Number(data.likesCount ?? 0),
        downloadsCount: Number(data.downloadsCount ?? 0),
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
    packs.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return packs;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function publishPublicPreset(
  uid: string,
  authorName: string,
  input: {
    name: string;
    description?: string;
    category: PresetCategory;
    params: EnhancementParams;
    editorConfig: EditorConfig;
  },
): Promise<PublicPresetPack> {
  const id = makeDocId('pack');
  const path = `publicPresets/${id}`;
  const cleanParams = sanitizeParams(input.params);
  const cleanEditor = sanitizeEditorConfig(input.editorConfig);
  const safeAuthor = truncate(authorName, FIELD_LIMITS.AUTHOR_NAME_MAX) || '크리에이터';
  const name = truncate(input.name, FIELD_LIMITS.PRESET_NAME_MAX) || '온라인 프리셋 팩';
  const description = input.description ? truncate(input.description, FIELD_LIMITS.PUBLIC_DESC_MAX) : undefined;

  const payload: Record<string, unknown> = {
    ownerId: uid,
    authorName: safeAuthor,
    name,
    category: input.category,
    isPublic: true,
    params: cleanParams,
    editorConfig: cleanEditor,
    likesCount: 0,
    downloadsCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (description) payload.description = description;

  try {
    await setDoc(doc(db, 'publicPresets', id), payload);
    const now = new Date();
    return {
      id,
      ownerId: uid,
      authorName: safeAuthor,
      name,
      description,
      category: input.category,
      isPublic: true,
      params: cleanParams,
      editorConfig: cleanEditor,
      likesCount: 0,
      downloadsCount: 0,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function incrementPublicPresetCounter(
  presetId: string,
  field: 'likesCount' | 'downloadsCount',
  currentCount: number,
): Promise<void> {
  const path = `publicPresets/${presetId}`;
  try {
    await updateDoc(doc(db, 'publicPresets', presetId), {
      [field]: Math.min(10000000, currentCount + 1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePublicPreset(presetId: string): Promise<void> {
  const path = `publicPresets/${presetId}`;
  try {
    await deleteDoc(doc(db, 'publicPresets', presetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
