export const MAX_HISTORY_ENTRIES = 25;

export type QrMode = 'json' | 'direct_url';

export interface QrFormInput {
  name: string;
  url: string;
  scale: string;
  mode: QrMode;
}

export interface QrValidationResult {
  valid: boolean;
  error?: string;
  parsedScale: number;
  normalizedUrl: string;
  normalizedName: string;
}

export interface ProjectHistoryItem {
  id: string;
  name: string;
  url: string;
  scale: number;
  mode: QrMode;
  payload: string;
  updatedAtIso: string;
}

export function validateQrForm(input: QrFormInput): QrValidationResult {
  const trimmedUrl = input.url.trim();
  const trimmedName = input.name.trim();
  const scaleValue = Number(input.scale);

  if (!trimmedUrl) {
    return {
      valid: false,
      error: 'Ingresá la URL HTTPS del archivo .GLB.',
      parsedScale: 1,
      normalizedUrl: '',
      normalizedName: trimmedName,
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmedUrl);
  } catch {
    return {
      valid: false,
      error: 'La dirección ingresada no es una URL válida.',
      parsedScale: 1,
      normalizedUrl: trimmedUrl,
      normalizedName: trimmedName,
    };
  }

  if (parsedUrl.protocol !== 'https:') {
    return {
      valid: false,
      error: 'La URL debe usar HTTPS por seguridad en Android y Google Play.',
      parsedScale: 1,
      normalizedUrl: trimmedUrl,
      normalizedName: trimmedName,
    };
  }

  if (!Number.isFinite(scaleValue) || scaleValue < 0.01 || scaleValue > 10) {
    return {
      valid: false,
      error: 'La escala debe ser un número entre 0.01 y 10.0.',
      parsedScale: 1,
      normalizedUrl: trimmedUrl,
      normalizedName: trimmedName,
    };
  }

  if (input.mode === 'json' && !trimmedName) {
    return {
      valid: false,
      error: 'Ingresá un nombre para identificar la obra en el JSON del QR.',
      parsedScale: scaleValue,
      normalizedUrl: parsedUrl.toString(),
      normalizedName: '',
    };
  }

  return {
    valid: true,
    parsedScale: Math.round(scaleValue * 1000) / 1000,
    normalizedUrl: parsedUrl.toString(),
    normalizedName: trimmedName || extractNameFromUrl(parsedUrl.toString()),
  };
}

export function extractNameFromUrl(url: string): string {
  try {
    const u = new URL(url);
    const segment = u.pathname.split('/').filter(Boolean).pop() ?? 'obra';
    const clean = segment.replace(/\.(glb|gltf)$/i, '').replace(/[-_]+/g, ' ').trim();
    return clean || 'Obra ARQ·AR';
  } catch {
    return 'Obra ARQ·AR';
  }
}

export function buildQrPayload(
  name: string,
  url: string,
  scale: number,
  mode: QrMode
): string {
  if (mode === 'direct_url') {
    return url.trim();
  }
  return JSON.stringify({
    name: name.trim(),
    url: url.trim(),
    scale: Math.round(scale * 1000) / 1000,
  });
}

export function addProjectToHistory(
  current: ProjectHistoryItem[],
  entry: Omit<ProjectHistoryItem, 'id' | 'updatedAtIso'>,
  nowIso = new Date().toISOString()
): ProjectHistoryItem[] {
  const normalizedUrl = entry.url.trim().toLowerCase();
  const filtered = current.filter((item) => item.url.trim().toLowerCase() !== normalizedUrl);
  const next: ProjectHistoryItem = {
    ...entry,
    id: `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    updatedAtIso: nowIso,
  };
  return [next, ...filtered].slice(0, MAX_HISTORY_ENTRIES);
}

export function formatWhatsappMessage(name: string, scale: number, url: string): string {
  const scaleDesc =
    Math.abs(scale - 0.04) < 0.002 ? 'maqueta 1:25' : scale === 1 ? 'escala real 1:1' : `escala ${scale}x`;
  return `ARQ·AR — Obra: ${name}\nAbrí la app y escaneá el QR adjunto para ver el proyecto en ${scaleDesc}.\nModelo .GLB: ${url}`;
}
