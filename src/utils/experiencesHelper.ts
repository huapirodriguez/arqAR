import type { FloorplanSpec } from './floorplanSpec';

export type HouseType = 'nordelta' | 'cedros' | 'patagonia' | 'quincho';

export type ExperienceFilter = 'todas' | 'offline' | '1:1' | '1:25';

export interface ArExperience {
  id: string;
  name: string;
  location: string;
  studio: string;
  areaM2: number;
  floors: number;
  defaultScaleMode: '1:1' | '1:25';
  defaultScale: number;
  houseType: HouseType;
  thumbnail: string;
  offlineCached: boolean;
  isCustom?: boolean;
  glbUrl?: string;
  localGlbKey?: string;
  floorplan?: FloorplanSpec;
  updatedAtIso: string;
}

export const MAX_CUSTOM_EXPERIENCES = 25;

export function filterExperiences(
  items: ArExperience[],
  filter: ExperienceFilter,
  searchQuery: string
): ArExperience[] {
  const q = searchQuery.trim().toLowerCase();
  return items.filter((item) => {
    if (filter === 'offline' && !item.offlineCached) return false;
    if (filter === '1:1' && item.defaultScaleMode !== '1:1') return false;
    if (filter === '1:25' && item.defaultScaleMode !== '1:25') return false;
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.location.toLowerCase().includes(q) ||
      item.studio.toLowerCase().includes(q)
    );
  });
}

export function parseIncomingQrPayload(raw: string): {
  ok: true;
  name: string;
  url: string;
  scale: number;
} | {
  ok: false;
  error: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'El código QR está vacío.' };
  }

  let candidateName = '';
  let candidateUrl = '';
  let candidateScale = 1;

  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { name?: unknown; url?: unknown; scale?: unknown };
      if (typeof parsed.url !== 'string' || !parsed.url.trim()) {
        return { ok: false, error: 'El JSON del QR no contiene una URL válida.' };
      }
      candidateUrl = parsed.url.trim();
      candidateName = typeof parsed.name === 'string' ? parsed.name.trim() : '';
      if (typeof parsed.scale === 'number' && Number.isFinite(parsed.scale)) {
        candidateScale = Math.min(10, Math.max(0.01, parsed.scale));
      }
    } catch {
      return { ok: false, error: 'El formato JSON del código QR no es válido.' };
    }
  } else {
    candidateUrl = trimmed;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(candidateUrl);
  } catch {
    return { ok: false, error: 'La dirección del QR no es una URL válida.' };
  }

  if (parsedUrl.protocol !== 'https:') {
    return { ok: false, error: 'Solo se permiten modelos .GLB servidos por HTTPS.' };
  }

  if (!candidateName) {
    const seg = parsedUrl.pathname.split('/').filter(Boolean).pop() ?? 'obra';
    candidateName = seg.replace(/\.(glb|gltf)$/i, '').replace(/[-_]+/g, ' ').trim() || 'Obra QR';
  }

  return {
    ok: true,
    name: candidateName,
    url: parsedUrl.toString(),
    scale: Math.round(candidateScale * 1000) / 1000,
  };
}

export function upsertCustomExperience(
  existing: ArExperience[],
  entry: ArExperience
): ArExperience[] {
  const key = (entry.glbUrl ?? entry.id).trim().toLowerCase();
  const filtered = existing.filter((item) => (item.glbUrl ?? item.id).trim().toLowerCase() !== key);
  return [entry, ...filtered].slice(0, MAX_CUSTOM_EXPERIENCES);
}

/**
 * Normalización geométrica de modelos 3D: centra X/Z y apoya bounds.min.y sobre Y=0.
 */
export function computeGroundingOffset(bounds: {
  minX: number;
  maxX: number;
  minY: number;
  minZ: number;
  maxZ: number;
}): { x: number; y: number; z: number } {
  return {
    x: -((bounds.minX + bounds.maxX) / 2),
    y: -bounds.minY,
    z: -((bounds.minZ + bounds.maxZ) / 2),
  };
}
