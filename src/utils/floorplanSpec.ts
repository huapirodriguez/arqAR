export type RoomType = 'living' | 'dormitorio' | 'cocina' | 'bano' | 'galeria' | 'pileta';

export type RoofType = 'losa' | 'chapa' | 'abierto';
export type FacadeStyle = 'hormigon' | 'revoque' | 'madera';

export interface FloorplanRoom {
  id: string;
  type: RoomType;
  label: string;
  x: number; // meters from left
  y: number; // meters from back
  w: number; // width (m)
  d: number; // depth (m)
}

export interface FloorplanSpec {
  rooms: FloorplanRoom[];
  floors: 1 | 2;
  wallHeight: number;
  roofType: RoofType;
  facade: FacadeStyle;
}

export const GRID_COLS = 14;
export const GRID_ROWS = 12;

export const ROOM_META: Record<
  RoomType,
  { label: string; shortLabel: string; defaultW: number; defaultD: number; fill: string; stroke: string; kind: 'cubierto' | 'semi' | 'agua' }
> = {
  living: {
    label: 'Living / Comedor',
    shortLabel: 'Living',
    defaultW: 5,
    defaultD: 4,
    fill: '#3B82F6',
    stroke: '#93C5FD',
    kind: 'cubierto',
  },
  dormitorio: {
    label: 'Dormitorio',
    shortLabel: 'Dorm.',
    defaultW: 4,
    defaultD: 3,
    fill: '#8B5CF6',
    stroke: '#C4B5FD',
    kind: 'cubierto',
  },
  cocina: {
    label: 'Cocina',
    shortLabel: 'Cocina',
    defaultW: 3,
    defaultD: 3,
    fill: '#F59E0B',
    stroke: '#FCD34D',
    kind: 'cubierto',
  },
  bano: {
    label: 'Baño',
    shortLabel: 'Baño',
    defaultW: 2,
    defaultD: 2,
    fill: '#06B6D4',
    stroke: '#67E8F9',
    kind: 'cubierto',
  },
  galeria: {
    label: 'Galería / Quincho',
    shortLabel: 'Galería',
    defaultW: 6,
    defaultD: 3,
    fill: '#D97706',
    stroke: '#FBBF24',
    kind: 'semi',
  },
  pileta: {
    label: 'Pileta',
    shortLabel: 'Pileta',
    defaultW: 5,
    defaultD: 3,
    fill: '#0284C7',
    stroke: '#38BDF8',
    kind: 'agua',
  },
};

export interface FloorplanMetrics {
  coveredGroundM2: number;
  coveredTotalM2: number;
  semiCoveredM2: number;
  poolM2: number;
  footprintW: number;
  footprintD: number;
}

export function computeFloorplanMetrics(spec: FloorplanSpec): FloorplanMetrics {
  let coveredGroundM2 = 0;
  let semiCoveredM2 = 0;
  let poolM2 = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const r of spec.rooms) {
    const area = Math.max(0, r.w) * Math.max(0, r.d);
    const kind = ROOM_META[r.type].kind;
    if (kind === 'cubierto') coveredGroundM2 += area;
    else if (kind === 'semi') semiCoveredM2 += area;
    else poolM2 += area;

    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.w);
    maxY = Math.max(maxY, r.y + r.d);
  }

  const coveredTotalM2 = spec.floors === 2 ? Math.round(coveredGroundM2 * 1.75) : coveredGroundM2;
  return {
    coveredGroundM2: Math.round(coveredGroundM2),
    coveredTotalM2: Math.round(coveredTotalM2),
    semiCoveredM2: Math.round(semiCoveredM2),
    poolM2: Math.round(poolM2),
    footprintW: spec.rooms.length > 0 ? maxX - minX : 0,
    footprintD: spec.rooms.length > 0 ? maxY - minY : 0,
  };
}

export function clampRoomToGrid(room: FloorplanRoom): FloorplanRoom {
  const w = Math.max(2, Math.min(GRID_COLS, Math.round(room.w)));
  const d = Math.max(2, Math.min(GRID_ROWS, Math.round(room.d)));
  const x = Math.max(0, Math.min(GRID_COLS - w, Math.round(room.x)));
  const y = Math.max(0, Math.min(GRID_ROWS - d, Math.round(room.y)));
  return { ...room, x, y, w, d };
}

export const FLOORPLAN_PRESETS: { id: string; name: string; spec: FloorplanSpec }[] = [
  {
    id: 'casa-2d',
    name: 'Casa 2 dorm.',
    spec: {
      floors: 1,
      wallHeight: 2.8,
      roofType: 'losa',
      facade: 'revoque',
      rooms: [
        { id: 'r1', type: 'living', label: 'Living / Comedor', x: 2, y: 2, w: 5, d: 4 },
        { id: 'r2', type: 'cocina', label: 'Cocina', x: 7, y: 2, w: 3, d: 3 },
        { id: 'r3', type: 'bano', label: 'Baño', x: 10, y: 2, w: 2, d: 3 },
        { id: 'r4', type: 'dormitorio', label: 'Dorm. 1', x: 7, y: 5, w: 5, d: 3 },
        { id: 'r5', type: 'galeria', label: 'Galería', x: 2, y: 6, w: 5, d: 2 },
        { id: 'r6', type: 'pileta', label: 'Pileta', x: 2, y: 9, w: 6, d: 2 },
      ],
    },
  },
  {
    id: 'moderna-2p',
    name: 'Moderna 2 pl.',
    spec: {
      floors: 2,
      wallHeight: 2.9,
      roofType: 'losa',
      facade: 'hormigon',
      rooms: [
        { id: 'm1', type: 'living', label: 'Living / Comedor', x: 2, y: 1, w: 6, d: 4 },
        { id: 'm2', type: 'cocina', label: 'Cocina', x: 8, y: 1, w: 4, d: 4 },
        { id: 'm3', type: 'galeria', label: 'Galería', x: 2, y: 5, w: 10, d: 2 },
        { id: 'm4', type: 'pileta', label: 'Pileta', x: 3, y: 8, w: 6, d: 3 },
      ],
    },
  },
  {
    id: 'quincho-chapa',
    name: 'Quincho + Pileta',
    spec: {
      floors: 1,
      wallHeight: 3.0,
      roofType: 'chapa',
      facade: 'madera',
      rooms: [
        { id: 'q1', type: 'galeria', label: 'Quincho', x: 2, y: 2, w: 8, d: 4 },
        { id: 'q2', type: 'cocina', label: 'Parrilla', x: 10, y: 2, w: 2, d: 2 },
        { id: 'q3', type: 'bano', label: 'Baño', x: 10, y: 4, w: 2, d: 2 },
        { id: 'q4', type: 'pileta', label: 'Pileta', x: 2, y: 7, w: 7, d: 3 },
      ],
    },
  },
];

export function generateFloorplanThumbnail(spec: FloorplanSpec): string {
  const pad = 28;
  const vbW = 400;
  const vbH = 300;
  const cellW = (vbW - pad * 2) / GRID_COLS;
  const cellH = (vbH - pad * 2) / GRID_ROWS;

  const rects = spec.rooms
    .map((r) => {
      const m = ROOM_META[r.type];
      const rx = pad + r.x * cellW;
      const ry = pad + r.y * cellH;
      const rw = r.w * cellW;
      const rh = r.d * cellH;
      return `<rect x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" width="${rw.toFixed(1)}" height="${rh.toFixed(1)}" rx="3" fill="${m.fill}" fill-opacity="0.72" stroke="${m.stroke}" stroke-width="2"/><text x="${(rx + rw / 2).toFixed(1)}" y="${(ry + rh / 2 + 4).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-size="11" font-weight="700">${m.shortLabel}</text>`;
    })
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbW} ${vbH}"><rect width="${vbW}" height="${vbH}" fill="#0F1B30"/><rect x="${pad}" y="${pad}" width="${vbW - pad * 2}" height="${vbH - pad * 2}" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="1"/>${rects}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
