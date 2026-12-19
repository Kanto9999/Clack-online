import {
  type EditorConfig,
  type EnhancementParams,
  FIELD_LIMITS,
  type PresetCategory,
  sanitizeEditorConfig,
  sanitizeParams,
} from '../types';

export const CAC_MAGIC = 'CAC_CLACK_V1';
const LEGACY_CAC_MAGIC = 'CAC_VELOFRAME_V1';

/**
 * Strictly anonymous preset payload.
 * Never includes user email, uid, author name, local video filename/path, or timestamps.
 */
export interface CacPresetPayload {
  magic: typeof CAC_MAGIC;
  version: 1;
  name: string;
  description?: string;
  category: PresetCategory;
  params: EnhancementParams;
  editorConfig: EditorConfig;
}

export interface ImportedCacPreset {
  name: string;
  description?: string;
  category: PresetCategory;
  params: EnhancementParams;
  editorConfig: EditorConfig;
}

export function buildCacFileName(rawName: string): string {
  const trimmed = rawName.trim();
  const safe = trimmed
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 60);
  const base = safe.length > 0 ? safe : 'Clack_Preset';
  return base.toLowerCase().endsWith('.cac') ? base : `${base}.cac`;
}

export function serializeCacPreset(input: {
  name: string;
  description?: string;
  category: PresetCategory;
  params: EnhancementParams;
  editorConfig: EditorConfig;
}): string {
  const validCategories: PresetCategory[] = ['cinema', 'anime', 'gaming', 'lowlight', 'custom'];
  const safeCategory: PresetCategory = validCategories.includes(input.category)
    ? input.category
    : 'custom';
  const safeDesc = input.description?.trim().slice(0, FIELD_LIMITS.PRESET_DESC_MAX);

  // Explicit allowlist object — guarantees zero personal information can leak into .cac files
  const payload: CacPresetPayload = {
    magic: CAC_MAGIC,
    version: 1,
    name: input.name.trim().slice(0, FIELD_LIMITS.PRESET_NAME_MAX) || 'Clack Preset',
    category: safeCategory,
    params: sanitizeParams(input.params),
    editorConfig: sanitizeEditorConfig(input.editorConfig),
  };
  if (safeDesc) {
    payload.description = safeDesc;
  }

  return JSON.stringify(payload, null, 2);
}

export function downloadCacPresetFile(input: {
  fileName?: string;
  name: string;
  description?: string;
  category: PresetCategory;
  params: EnhancementParams;
  editorConfig: EditorConfig;
}): string {
  const content = serializeCacPreset(input);
  const finalName = buildCacFileName(input.fileName ?? input.name);
  const blob = new Blob([content], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = finalName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return finalName;
}

export async function parseCacPresetFile(file: File): Promise<ImportedCacPreset> {
  if (!file.name.toLowerCase().endsWith('.cac')) {
    throw new Error('지원하지 않는 확장자입니다. .cac 프리셋 파일을 선택해 주세요.');
  }
  if (file.size > 2 * 1024 * 1024) {
    throw new Error('.cac 프리셋 파일 크기가 너무 큽니다 (최대 2MB).');
  }

  const text = await file.text();
  let parsed: Record<string, unknown>;
  try {
    const raw = JSON.parse(text) as unknown;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error('Invalid');
    }
    parsed = raw as Record<string, unknown>;
  } catch {
    throw new Error('손상되었거나 올바르지 않은 .cac 파일입니다.');
  }

  const magic = parsed.magic;
  if ((magic !== CAC_MAGIC && magic !== LEGACY_CAC_MAGIC) || !parsed.params || typeof parsed.params !== 'object') {
    throw new Error('Clack!에서 생성된 올바른 .cac 프리셋 형식이 아닙니다.');
  }

  const validCategories: PresetCategory[] = ['cinema', 'anime', 'gaming', 'lowlight', 'custom'];
  const category: PresetCategory = validCategories.includes(parsed.category as PresetCategory)
    ? (parsed.category as PresetCategory)
    : 'custom';

  const fallbackName = file.name.replace(/\.cac$/i, '').trim() || '불러온 프리셋';
  // Strictly extract only preset fields (drops any unexpected extra keys)
  return {
    name:
      typeof parsed.name === 'string' && parsed.name.trim().length > 0
        ? parsed.name.trim().slice(0, FIELD_LIMITS.PRESET_NAME_MAX)
        : fallbackName.slice(0, FIELD_LIMITS.PRESET_NAME_MAX),
    description:
      typeof parsed.description === 'string' && parsed.description.trim().length > 0
        ? parsed.description.trim().slice(0, FIELD_LIMITS.PRESET_DESC_MAX)
        : undefined,
    category,
    params: sanitizeParams(parsed.params as Partial<EnhancementParams>),
    editorConfig: sanitizeEditorConfig(parsed.editorConfig as Partial<EditorConfig>),
  };
}
