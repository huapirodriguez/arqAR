import type { ArExperience } from '../utils/experiencesHelper';
import { upsertCustomExperience } from '../utils/experiencesHelper';

export const LOT_BACKDROP_URL = '/src/assets/images/lot_backdrop_argentina_1798136268964.jpg';

export const DEFAULT_EXPERIENCES: ArExperience[] = [
  {
    id: 'exp-nordelta-42',
    name: 'Casa Nordelta Lote 42',
    location: 'Tigre, Buenos Aires',
    studio: 'Estudio Sur',
    areaM2: 312,
    floors: 2,
    defaultScaleMode: '1:1',
    defaultScale: 1,
    houseType: 'nordelta',
    thumbnail: '/src/assets/images/exp_casa_nordelta_1798136269016.jpg',
    offlineCached: true,
    updatedAtIso: '2026-12-20T14:30:00Z',
  },
  {
    id: 'exp-duplex-cedros',
    name: 'Dúplex Los Cedros',
    location: 'Villa Belgrano, Córdoba',
    studio: 'Estudio Sur',
    areaM2: 196,
    floors: 2,
    defaultScaleMode: '1:25',
    defaultScale: 0.04,
    houseType: 'cedros',
    thumbnail: '/src/assets/images/exp_duplex_cedros_1798136270043.jpg',
    offlineCached: true,
    updatedAtIso: '2026-12-18T11:15:00Z',
  },
  {
    id: 'exp-refugio-patagonia',
    name: 'Refugio Patagonia',
    location: 'Bariloche, Río Negro',
    studio: 'Taller Austral',
    areaM2: 148,
    floors: 1,
    defaultScaleMode: '1:1',
    defaultScale: 1,
    houseType: 'patagonia',
    thumbnail: '/src/assets/images/exp_refugio_patagonia_1798136269701.jpg',
    offlineCached: true,
    updatedAtIso: '2026-12-15T17:00:00Z',
  },
  {
    id: 'exp-quincho-galeria',
    name: 'Quincho & Galería',
    location: 'Pilar, Buenos Aires',
    studio: 'Estudio Sur',
    areaM2: 124,
    floors: 1,
    defaultScaleMode: '1:25',
    defaultScale: 0.04,
    houseType: 'quincho',
    thumbnail: '/src/assets/images/exp_quincho_galeria_1798136270047.jpg',
    offlineCached: true,
    updatedAtIso: '2026-12-10T09:45:00Z',
  },
];

const CUSTOM_STORAGE_KEY = 'arqar_custom_experiences_v1';

export function loadCustomExperiences(): ArExperience[] {
  try {
    const raw = localStorage.getItem(CUSTOM_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomExperience(entry: ArExperience): ArExperience[] {
  const current = loadCustomExperiences();
  const next = upsertCustomExperience(current, entry);
  try {
    localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // storage quota guard
  }
  return next;
}

export function removeCustomExperience(id: string): ArExperience[] {
  const next = loadCustomExperiences().filter((item) => item.id !== id);
  try {
    localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // storage quota guard
  }
  return next;
}
