import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Download,
  ExternalLink,
  FolderUp,
  Layers,
  Minus,
  PencilRuler,
  Plus,
  QrCode,
  Sparkles,
  Trash2,
  Upload,
  X,
  HelpCircle,
} from 'lucide-react';
import {
  clampRoomToGrid,
  computeFloorplanMetrics,
  FLOORPLAN_PRESETS,
  generateFloorplanThumbnail,
  GRID_COLS,
  GRID_ROWS,
  ROOM_META,
  type FacadeStyle,
  type FloorplanRoom,
  type FloorplanSpec,
  type RoofType,
  type RoomType,
} from '../utils/floorplanSpec';
import { saveLocalGlbFile } from '../data/localModelsDb';
import { DEFAULT_EXPERIENCES } from '../data/experiences';
import type { ArExperience } from '../utils/experiencesHelper';
import { buildQrPayload, validateQrForm } from '../utils/qrPayload';
import { buildFloorplanModel, exportModelToGlbFile } from '../three/buildFloorplanModel';
import { disposeObject3D } from '../three/buildHouseModel';

type StudioTab = 'dibujar' | 'subir' | 'apps';

interface StudioModalProps {
  onClose: () => void;
  onSaveAndLaunch: (exp: ArExperience) => void;
}

const ROOM_TYPES: RoomType[] = ['living', 'dormitorio', 'cocina', 'bano', 'galeria', 'pileta'];

const DRAWING_APPS = [
  {
    name: 'SketchUp',
    tag: 'Más usado por arquitectos',
    level: 'Fácil / Intermedio',
    exportStep: 'Archivo → Exportar → Modelo 3D → .GLB (o extensión glTF gratis).',
    bestFor: 'Casas, frentes, quinchos, pérgolas y terrenos con detalle.',
    url: 'https://www.sketchup.com/',
  },
  {
    name: 'Sweet Home 3D',
    tag: 'Ideal para Maestro Mayor de Obra',
    level: 'Muy simple · Gratis',
    exportStep: 'Dibujás paredes, puertas y muebles → Exportar .OBJ → convertir a .GLB en Blender.',
    bestFor: 'Armar plantas rápidas con medidas exactas sin curva técnica.',
    url: 'https://www.sweethome3d.com/es/',
  },
  {
    name: 'Revit / Archicad',
    tag: 'BIM profesional',
    level: 'Estudios',
    exportStep: 'Vista 3D limpia → Exportar a .GLB usando complemento glTF gratuito.',
    bestFor: 'Obras completas con documentación ejecutiva y cómputo.',
    url: 'https://www.autodesk.com/products/revit/overview',
  },
  {
    name: 'Blender',
    tag: '100% gratis · Convierte todo',
    level: 'Puente universal',
    exportStep: 'Importar .OBJ/.FBX/.DAE → File → Export → glTF 2.0 (.glb).',
    bestFor: 'Optimizar peso, separar capas (TECHO, MUEBLE, ESTRUCTURA) y exportar .GLB.',
    url: 'https://www.blender.org/',
  },
];

export function StudioModal({ onClose, onSaveAndLaunch }: StudioModalProps) {
  const [tab, setTab] = useState<StudioTab>('dibujar');

  // --- Tab 1: 2D -> 3D Floorplan builder state ---
  const [spec, setSpec] = useState<FloorplanSpec>(() => structuredClone(FLOORPLAN_PRESETS[0].spec));
  const [projectName, setProjectName] = useState('Casa Nueva Lote 12');
  const [projectLocation, setProjectLocation] = useState('Buenos Aires');
  const [activeTool, setActiveTool] = useState<RoomType>('dormitorio');
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(
    FLOORPLAN_PRESETS[0].spec.rooms[0].id
  );
  const [exportingGlb, setExportingGlb] = useState(false);
  const [drawToast, setDrawToast] = useState<string | null>(null);

  // --- Tab 2: Upload .GLB (offline IndexedDB) OR HTTPS URL -> QR ---
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadName, setUploadName] = useState('');
  const [uploadLocation, setUploadLocation] = useState('Terreno propio');
  const [uploadScaleMode, setUploadScaleMode] = useState<'1:1' | '1:25'>('1:1');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [savingFile, setSavingFile] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const [cloudUrl, setCloudUrl] = useState('');
  const [cloudQrDataUrl, setCloudQrDataUrl] = useState<string | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);

  const metrics = computeFloorplanMetrics(spec);
  const selectedRoom = spec.rooms.find((r) => r.id === selectedRoomId) ?? null;

  const flashDrawToast = (msg: string) => {
    setDrawToast(msg);
    window.setTimeout(() => setDrawToast((c) => (c === msg ? null : c)), 2400);
  };

  // Generate QR preview whenever cloud URL changes and is valid
  useEffect(() => {
    const trimmed = cloudUrl.trim();
    if (!trimmed) {
      setCloudQrDataUrl(null);
      setCloudError(null);
      return;
    }
    const validation = validateQrForm({
      name: uploadName.trim() || 'Obra ARQ·AR',
      url: trimmed,
      scale: uploadScaleMode === '1:25' ? '0.04' : '1',
      mode: 'json',
    });
    if (!validation.valid) {
      setCloudQrDataUrl(null);
      setCloudError(validation.error ?? 'URL inválida');
      return;
    }
    setCloudError(null);
    const payload = buildQrPayload(
      validation.normalizedName,
      validation.normalizedUrl,
      validation.parsedScale,
      'json'
    );
    QRCode.toDataURL(payload, { width: 260, margin: 2 })
      .then(setCloudQrDataUrl)
      .catch(() => setCloudQrDataUrl(null));
  }, [cloudUrl, uploadName, uploadScaleMode]);

  const handleGridCellTap = (gx: number, gy: number) => {
    // Check if user tapped an existing room -> select it
    const hit = [...spec.rooms]
      .reverse()
      .find((r) => gx >= r.x && gx < r.x + r.w && gy >= r.y && gy < r.y + r.d);
    if (hit) {
      setSelectedRoomId(hit.id);
      return;
    }

    // Otherwise add new room centered near tap
    const meta = ROOM_META[activeTool];
    const nextRoom = clampRoomToGrid({
      id: `r_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      type: activeTool,
      label: meta.shortLabel,
      x: gx - Math.floor(meta.defaultW / 2),
      y: gy - Math.floor(meta.defaultD / 2),
      w: meta.defaultW,
      d: meta.defaultD,
    });
    setSpec((prev) => ({ ...prev, rooms: [...prev.rooms, nextRoom] }));
    setSelectedRoomId(nextRoom.id);
  };

  const updateSelectedRoom = (patch: Partial<FloorplanRoom>) => {
    if (!selectedRoomId) return;
    setSpec((prev) => ({
      ...prev,
      rooms: prev.rooms.map((r) => (r.id === selectedRoomId ? clampRoomToGrid({ ...r, ...patch }) : r)),
    }));
  };

  const deleteSelectedRoom = () => {
    if (!selectedRoomId) return;
    setSpec((prev) => {
      const rest = prev.rooms.filter((r) => r.id !== selectedRoomId);
      setSelectedRoomId(rest[0]?.id ?? null);
      return { ...prev, rooms: rest };
    });
  };

  const handleLaunchDrawn = () => {
    if (spec.rooms.length === 0) {
      flashDrawToast('Agregá al menos un ambiente en la grilla');
      return;
    }
    const cleanName = projectName.trim() || 'Plano Rápido';
    const exp: ArExperience = {
      id: `plan-${Date.now().toString(36)}`,
      name: cleanName,
      location: projectLocation.trim() || 'Terreno propio',
      studio: 'Dibujado en ARQ·AR',
      areaM2: metrics.coveredTotalM2 || metrics.semiCoveredM2,
      floors: spec.floors,
      defaultScaleMode: '1:1',
      defaultScale: 1,
      houseType: 'nordelta',
      thumbnail: generateFloorplanThumbnail(spec),
      offlineCached: true,
      isCustom: true,
      floorplan: structuredClone(spec),
      updatedAtIso: new Date().toISOString(),
    };
    onSaveAndLaunch(exp);
  };

  const handleExportGlb = async () => {
    if (spec.rooms.length === 0 || exportingGlb) return;
    setExportingGlb(true);
    try {
      const built = buildFloorplanModel(spec, true);
      const safeName = (projectName.trim() || 'plano_arqar').toLowerCase().replace(/[^a-z0-9]+/g, '_');
      await exportModelToGlbFile(built.root, `${safeName}.glb`);
      disposeObject3D(built.root);
      flashDrawToast('.GLB descargado listo para compartir');
    } catch {
      flashDrawToast('No se pudo exportar el archivo .GLB');
    } finally {
      setExportingGlb(false);
    }
  };

  const handlePickFile = (file: File | undefined | null) => {
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.glb') && !lower.endsWith('.gltf')) {
      setUploadError('Elegí un archivo .GLB o .GLTF exportado desde tu programa de diseño.');
      return;
    }
    if (file.size > 45 * 1024 * 1024) {
      setUploadError('El archivo supera 45 MB. Recomendamos optimizarlo debajo de 25 MB para celular.');
      return;
    }
    setUploadError(null);
    setUploadFile(file);
    if (!uploadName.trim()) {
      setUploadName(file.name.replace(/\.(glb|gltf)$/i, '').replace(/[-_]+/g, ' ').trim());
    }
  };

  const handleSaveLocalGlb = async () => {
    if (!uploadFile) {
      setUploadError('Primero elegí un archivo .GLB desde tu teléfono o computadora.');
      return;
    }
    setSavingFile(true);
    setUploadError(null);
    try {
      const buffer = await uploadFile.arrayBuffer();
      const id = `glb-${Date.now().toString(36)}`;
      await saveLocalGlbFile(id, buffer);
      const exp: ArExperience = {
        id,
        name: uploadName.trim() || uploadFile.name.replace(/\.(glb|gltf)$/i, ''),
        location: uploadLocation.trim() || 'Archivo local offline',
        studio: 'Subido (.GLB)',
        areaM2: 0,
        floors: 1,
        defaultScaleMode: uploadScaleMode,
        defaultScale: uploadScaleMode === '1:25' ? 0.04 : 1,
        houseType: 'nordelta',
        thumbnail: DEFAULT_EXPERIENCES[0].thumbnail,
        offlineCached: true,
        isCustom: true,
        localGlbKey: id,
        updatedAtIso: new Date().toISOString(),
      };
      onSaveAndLaunch(exp);
    } catch {
      setUploadError('No pudimos guardar el archivo offline en este dispositivo.');
    } finally {
      setSavingFile(false);
    }
  };

  const handleSaveCloudUrl = () => {
    const validation = validateQrForm({
      name: uploadName.trim() || 'Obra Nube',
      url: cloudUrl,
      scale: uploadScaleMode === '1:25' ? '0.04' : '1',
      mode: 'json',
    });
    if (!validation.valid) {
      setCloudError(validation.error ?? 'URL HTTPS inválida.');
      return;
    }
    const exp: ArExperience = {
      id: `url-${Date.now().toString(36)}`,
      name: validation.normalizedName,
      location: uploadLocation.trim() || 'Nube HTTPS',
      studio: 'Modelo remoto .GLB',
      areaM2: 0,
      floors: 1,
      defaultScaleMode: uploadScaleMode,
      defaultScale: validation.parsedScale,
      houseType: 'nordelta',
      thumbnail: DEFAULT_EXPERIENCES[1].thumbnail,
      offlineCached: false,
      isCustom: true,
      glbUrl: validation.normalizedUrl,
      updatedAtIso: new Date().toISOString(),
    };
    onSaveAndLaunch(exp);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#0B1220] text-slate-100"
      role="dialog"
      aria-modal="true"
      aria-label="Cargar o dibujar obra"
    >
      {/* Header */}
      <header className="pt-safe shrink-0 border-b border-white/10 bg-[#0F192D] px-4 pb-3">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-white sm:text-lg">
              Cargar o dibujar obra
            </h2>
            <p className="truncate text-xs text-slate-400">
              Para arquitectos y maestros mayores de obra · sin programar
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/10"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="mx-auto mt-3 grid max-w-5xl grid-cols-3 gap-1.5 rounded-xl bg-[#080E1A] p-1">
          <button
            type="button"
            onClick={() => setTab('dibujar')}
            className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition ${
              tab === 'dibujar' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <PencilRuler className="h-4 w-4" />
            <span>Dibujar plano</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('subir')}
            className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition ${
              tab === 'subir' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Upload className="h-4 w-4" />
            <span>Subir .GLB</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('apps')}
            className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition ${
              tab === 'apps' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <HelpCircle className="h-4 w-4" />
            <span>¿Qué app uso?</span>
          </button>
        </nav>
      </header>

      {/* Content */}
      <div className="arq-scroll pb-safe flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto max-w-5xl">
          {/* TAB 1: EXPRESS 2D -> 3D FLOORPLAN */}
          {tab === 'dibujar' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.25fr_1fr] lg:items-start">
              {/* Left: Touch Grid Canvas */}
              <section className="rounded-2xl border border-white/12 bg-[#121D33] p-3.5 sm:p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-200">
                    Plantillas rápidas:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {FLOORPLAN_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setSpec(structuredClone(preset.spec));
                          setSelectedRoomId(preset.spec.rooms[0]?.id ?? null);
                          flashDrawToast(`Plantilla "${preset.name}" cargada`);
                        }}
                        className="min-h-8 rounded-lg border border-white/15 bg-white/5 px-2.5 text-[11px] font-semibold text-slate-200 hover:bg-white/10"
                      >
                        {preset.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Room brush picker */}
                <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1">
                  {ROOM_TYPES.map((rt) => {
                    const meta = ROOM_META[rt];
                    const active = activeTool === rt;
                    return (
                      <button
                        key={rt}
                        type="button"
                        onClick={() => setActiveTool(rt)}
                        className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                          active
                            ? 'border-white text-white shadow'
                            : 'border-white/10 bg-white/5 text-slate-300'
                        }`}
                        style={active ? { backgroundColor: meta.fill } : undefined}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: active ? '#fff' : meta.fill }}
                        />
                        {meta.shortLabel}
                      </button>
                    );
                  })}
                </div>

                {/* Interactive SVG Grid (1 cell = 1 meter) */}
                <div className="overflow-hidden rounded-xl border border-white/15 bg-[#09101E]">
                  <svg
                    viewBox={`0 0 ${GRID_COLS * 32} ${GRID_ROWS * 32}`}
                    className="block w-full touch-manipulation select-none"
                    role="img"
                    aria-label="Grilla de planta 14 por 12 metros"
                  >
                    {/* Grid cells */}
                    {Array.from({ length: GRID_ROWS }).map((_, gy) =>
                      Array.from({ length: GRID_COLS }).map((__, gx) => (
                        <rect
                          key={`${gx}-${gy}`}
                          x={gx * 32}
                          y={gy * 32}
                          width={32}
                          height={32}
                          fill="transparent"
                          stroke="rgba(148,163,184,0.16)"
                          strokeWidth="1"
                          className="cursor-pointer hover:fill-white/10"
                          onClick={() => handleGridCellTap(gx, gy)}
                        />
                      ))
                    )}

                    {/* Rooms */}
                    {spec.rooms.map((r) => {
                      const meta = ROOM_META[r.type];
                      const isSel = r.id === selectedRoomId;
                      return (
                        <g
                          key={r.id}
                          onClick={() => setSelectedRoomId(r.id)}
                          className="cursor-pointer"
                        >
                          <rect
                            x={r.x * 32 + 2}
                            y={r.y * 32 + 2}
                            width={r.w * 32 - 4}
                            height={r.d * 32 - 4}
                            rx={5}
                            fill={meta.fill}
                            fillOpacity={isSel ? 0.85 : 0.62}
                            stroke={isSel ? '#FFFFFF' : meta.stroke}
                            strokeWidth={isSel ? 3 : 1.5}
                          />
                          <text
                            x={(r.x + r.w / 2) * 32}
                            y={(r.y + r.d / 2) * 32 - 2}
                            textAnchor="middle"
                            fill="#FFFFFF"
                            fontSize="11"
                            fontWeight="700"
                          >
                            {meta.shortLabel}
                          </text>
                          <text
                            x={(r.x + r.w / 2) * 32}
                            y={(r.y + r.d / 2) * 32 + 12}
                            textAnchor="middle"
                            fill="rgba(255,255,255,0.88)"
                            fontSize="9"
                            fontFamily="monospace"
                          >
                            {r.w}×{r.d}m
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span className="min-w-0 leading-snug">
                    Tocá un espacio vacío para agregar {ROOM_META[activeTool].shortLabel.toLowerCase()} (1 cuadro = 1 m)
                  </span>
                  <span className="shrink-0 whitespace-nowrap font-mono font-semibold text-emerald-300">
                    {metrics.footprintW}×{metrics.footprintD} m
                  </span>
                </div>
              </section>

              {/* Right: Room Editor + Project Options + Launch */}
              <section className="space-y-3">
                {/* Selected Room Quick Adjust */}
                {selectedRoom ? (
                  <div className="rounded-2xl border border-white/12 bg-[#121D33] p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: ROOM_META[selectedRoom.type].fill }}
                        />
                        <h3 className="text-sm font-bold text-white">
                          {ROOM_META[selectedRoom.type].label} ({selectedRoom.w * selectedRoom.d} m²)
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={deleteSelectedRoom}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-500/15 text-red-300 hover:bg-red-500/30"
                        aria-label="Eliminar ambiente"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="flex items-center justify-between gap-1.5 rounded-xl bg-white/5 px-2.5 py-2">
                        <span className="text-slate-300">Ancho</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateSelectedRoom({ w: selectedRoom.w - 1 })}
                            className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-5 text-center font-mono font-bold">{selectedRoom.w}</span>
                          <button
                            type="button"
                            onClick={() => updateSelectedRoom({ w: selectedRoom.w + 1 })}
                            className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-1.5 rounded-xl bg-white/5 px-2.5 py-2">
                        <span className="text-slate-300">Largo</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateSelectedRoom({ d: selectedRoom.d - 1 })}
                            className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-5 text-center font-mono font-bold">{selectedRoom.d}</span>
                          <button
                            type="button"
                            onClick={() => updateSelectedRoom({ d: selectedRoom.d + 1 })}
                            className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-white/15 bg-[#121D33]/60 p-4 text-xs text-slate-400">
                    Tocá un ambiente en el plano para cambiar sus medidas o borrarlo.
                  </div>
                )}

                {/* House Settings */}
                <div className="rounded-2xl border border-white/12 bg-[#121D33] p-4 space-y-3">
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <label className="text-[11px] font-semibold text-slate-300">
                      Nombre de la obra
                      <input
                        type="text"
                        value={projectName}
                        onChange={(e) => setProjectName(e.target.value)}
                        className="mt-1 min-h-10 w-full rounded-xl border border-white/15 bg-[#080E1A] px-3 text-sm text-white focus:border-emerald-400 focus:outline-none"
                      />
                    </label>
                    <label className="text-[11px] font-semibold text-slate-300">
                      Barrio / Ciudad
                      <input
                        type="text"
                        value={projectLocation}
                        onChange={(e) => setProjectLocation(e.target.value)}
                        className="mt-1 min-h-10 w-full rounded-xl border border-white/15 bg-[#080E1A] px-3 text-sm text-white focus:border-emerald-400 focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="mb-1 block text-[11px] text-slate-400">Plantas</span>
                      <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#080E1A] p-0.5">
                        {([1, 2] as const).map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setSpec((p) => ({ ...p, floors: f }))}
                            className={`min-h-8 rounded-md font-bold ${
                              spec.floors === f ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
                            }`}
                          >
                            {f}P
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="mb-1 block text-[11px] text-slate-400">Techo</span>
                      <select
                        value={spec.roofType}
                        onChange={(e) => setSpec((p) => ({ ...p, roofType: e.target.value as RoofType }))}
                        className="min-h-9 w-full rounded-lg border border-white/15 bg-[#080E1A] px-2 text-xs font-semibold text-white"
                      >
                        <option value="losa">Losa plana</option>
                        <option value="chapa">Chapa inclinada</option>
                        <option value="abierto">Sin techo</option>
                      </select>
                    </div>

                    <div>
                      <span className="mb-1 block text-[11px] text-slate-400">Fachada</span>
                      <select
                        value={spec.facade}
                        onChange={(e) => setSpec((p) => ({ ...p, facade: e.target.value as FacadeStyle }))}
                        className="min-h-9 w-full rounded-lg border border-white/15 bg-[#080E1A] px-2 text-xs font-semibold text-white"
                      >
                        <option value="revoque">Revoque</option>
                        <option value="hormigon">Hormigón</option>
                        <option value="madera">Madera</option>
                      </select>
                    </div>
                  </div>

                  {/* Surface Summary */}
                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-white/5 p-2.5 text-center">
                    <div>
                      <div className="font-mono text-sm font-bold text-white">{metrics.coveredTotalM2} m²</div>
                      <div className="text-[10px] text-slate-400">Cubiertos</div>
                    </div>
                    <div>
                      <div className="font-mono text-sm font-bold text-amber-300">{metrics.semiCoveredM2} m²</div>
                      <div className="text-[10px] text-slate-400">Galería</div>
                    </div>
                    <div>
                      <div className="font-mono text-sm font-bold text-sky-300">{metrics.poolM2} m²</div>
                      <div className="text-[10px] text-slate-400">Pileta</div>
                    </div>
                  </div>

                  {drawToast && (
                    <div className="flex items-center gap-1.5 rounded-lg bg-emerald-500/20 px-3 py-2 text-xs font-semibold text-emerald-200">
                      <Check className="h-3.5 w-3.5" />
                      {drawToast}
                    </div>
                  )}

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={handleExportGlb}
                      disabled={exportingGlb || spec.rooms.length === 0}
                      className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/5 px-4 text-xs font-bold text-white transition hover:bg-white/10 disabled:opacity-50"
                    >
                      <Download className="h-4 w-4" />
                      {exportingGlb ? 'Exportando…' : 'Descargar .GLB'}
                    </button>
                    <button
                      type="button"
                      onClick={handleLaunchDrawn}
                      disabled={spec.rooms.length === 0}
                      className="inline-flex min-h-12 flex-[1.4] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
                    >
                      <Sparkles className="h-4 w-4" />
                      Crear y ver en AR
                    </button>
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* TAB 2: UPLOAD .GLB (LOCAL OFFLINE + CLOUD HTTPS -> QR) */}
          {tab === 'subir' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
              {/* Local Device Upload */}
              <section className="rounded-2xl border border-white/12 bg-[#121D33] p-5 space-y-4">
                <div>
                  <h3 className="text-base font-bold text-white">Subir archivo .GLB desde tu equipo</h3>
                  <p className="mt-1 text-xs text-slate-300">
                    No necesitás hosting ni servidor: el modelo se guarda directo en el teléfono o tablet para mostrarlo sin señal en el terreno.
                  </p>
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    handlePickFile(e.dataTransfer.files?.[0]);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-8 text-center transition ${
                    dragActive
                      ? 'border-emerald-400 bg-emerald-500/15'
                      : uploadFile
                      ? 'border-emerald-400/60 bg-emerald-500/10'
                      : 'border-white/20 bg-[#09101E] hover:border-white/40'
                  }`}
                >
                  <FolderUp className="mb-2 h-9 w-9 text-emerald-400" />
                  {uploadFile ? (
                    <>
                      <p className="text-sm font-bold text-white">{uploadFile.name}</p>
                      <p className="mt-0.5 text-xs text-emerald-300">
                        {(uploadFile.size / (1024 * 1024)).toFixed(2)} MB · listo para guardar offline
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-sm font-semibold text-white">
                        Tocá para elegir tu .GLB / .GLTF
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        O arrastralo acá · Recomendado hasta 25 MB
                      </p>
                    </>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".glb,.gltf"
                    className="hidden"
                    onChange={(e) => handlePickFile(e.target.files?.[0])}
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="text-xs font-semibold text-slate-300">
                    Nombre de la obra
                    <input
                      type="text"
                      value={uploadName}
                      onChange={(e) => setUploadName(e.target.value)}
                      placeholder="Ej: Casa Funes Lote 8"
                      className="mt-1 min-h-10 w-full rounded-xl border border-white/15 bg-[#080E1A] px-3 text-sm text-white focus:border-emerald-400 focus:outline-none"
                    />
                  </label>
                  <label className="text-xs font-semibold text-slate-300">
                    Ubicación
                    <input
                      type="text"
                      value={uploadLocation}
                      onChange={(e) => setUploadLocation(e.target.value)}
                      placeholder="Ej: Rosario, Santa Fe"
                      className="mt-1 min-h-10 w-full rounded-xl border border-white/15 bg-[#080E1A] px-3 text-sm text-white focus:border-emerald-400 focus:outline-none"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-300">Escala inicial</span>
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#080E1A] p-1 text-xs">
                    {(['1:1', '1:25'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setUploadScaleMode(m)}
                        className={`min-h-8 rounded-lg px-3.5 font-bold ${
                          uploadScaleMode === m ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
                        }`}
                      >
                        {m === '1:1' ? '1:1 Real' : '1:25 Maqueta'}
                      </button>
                    ))}
                  </div>
                </div>

                {uploadError && (
                  <p className="rounded-xl border border-red-400/35 bg-red-500/15 px-3 py-2 text-xs text-red-200">
                    {uploadError}
                  </p>
                )}

                <button
                  type="button"
                  onClick={handleSaveLocalGlb}
                  disabled={savingFile || !uploadFile}
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-45"
                >
                  <Upload className="h-4 w-4" />
                  {savingFile ? 'Guardando offline…' : 'Guardar y ver en AR'}
                </button>
              </section>

              {/* Share by HTTPS Cloud Link -> Instant QR */}
              <section className="rounded-2xl border border-white/12 bg-[#121D33] p-5 space-y-4">
                <div>
                  <h3 className="text-base font-bold text-white">Compartir por link HTTPS → QR</h3>
                  <p className="mt-1 text-xs text-slate-300">
                    Si subiste el .GLB a tu nube (Firebase Storage, Cloudflare R2, AWS S3 o tu web), pegá el link para generar el QR y mandarlo por WhatsApp al cliente.
                  </p>
                </div>

                <label className="block text-xs font-semibold text-slate-300">
                  Link directo HTTPS al archivo .GLB
                  <input
                    type="url"
                    value={cloudUrl}
                    onChange={(e) => setCloudUrl(e.target.value)}
                    placeholder="https://cdn.tuestudio.com/casa-perez.glb"
                    className="mt-1 min-h-10 w-full rounded-xl border border-white/15 bg-[#080E1A] px-3 font-mono text-xs text-white focus:border-emerald-400 focus:outline-none"
                  />
                </label>

                {cloudError && (
                  <p className="rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-2 text-xs text-amber-200">
                    {cloudError}
                  </p>
                )}

                {cloudQrDataUrl ? (
                  <div className="flex flex-col items-center rounded-2xl bg-white p-4 text-slate-900">
                    <img src={cloudQrDataUrl} alt="Código QR de la obra" className="h-44 w-44" />
                    <p className="mt-2 text-xs font-bold">{uploadName.trim() || 'Obra ARQ·AR'}</p>
                    <div className="mt-3 flex w-full gap-2">
                      <a
                        href={cloudQrDataUrl}
                        download={`QR_${(uploadName.trim() || 'obra').toLowerCase().replace(/[^a-z0-9]+/g, '_')}.png`}
                        className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 text-xs font-bold text-white"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Bajar PNG
                      </a>
                      <button
                        type="button"
                        onClick={handleSaveCloudUrl}
                        className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 text-xs font-bold text-slate-950"
                      >
                        Abrir en AR
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-[#09101E] py-10 text-center text-slate-400">
                    <QrCode className="mb-2 h-10 w-10 text-slate-600" />
                    <p className="max-w-xs text-xs">
                      Pegá una URL HTTPS válida para generar el código QR al instante.
                    </p>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 3: WHAT APP DO ARCHITECTS / MMO USE? */}
          {tab === 'apps' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4 text-sm text-emerald-100">
                <p className="font-bold text-white">No hace falta usar Unity para cada casa.</p>
                <p className="mt-1 text-xs leading-relaxed text-emerald-100/90">
                  El arquitecto o maestro mayor de obra dibuja en su programa habitual, exporta un solo archivo <strong>.GLB</strong> y lo sube acá (o lo comparte por QR). Unity solo se usa una vez si querés compilar la app propia para Google Play.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {DRAWING_APPS.map((app) => (
                  <article
                    key={app.name}
                    className="flex flex-col justify-between rounded-2xl border border-white/12 bg-[#121D33] p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-bold text-white">{app.name}</h3>
                          <p className="text-xs font-semibold text-emerald-400">{app.tag}</p>
                        </div>
                        <span className="rounded-lg bg-white/10 px-2 py-1 text-[10px] font-semibold text-slate-200">
                          {app.level}
                        </span>
                      </div>
                      <p className="mt-2.5 text-xs text-slate-300">
                        <strong className="text-white">Sirve para:</strong> {app.bestFor}
                      </p>
                      <p className="mt-2 rounded-xl bg-[#09101E] p-2.5 text-xs text-slate-200">
                        <strong className="text-sky-300">Exportar:</strong> {app.exportStep}
                      </p>
                    </div>

                    <a
                      href={app.url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-sky-300 hover:text-sky-200"
                    >
                      Ir al sitio oficial
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </article>
                ))}
              </div>

              <div className="rounded-2xl border border-white/12 bg-[#121D33] p-4">
                <div className="mb-2 flex items-center gap-2 text-sm font-bold text-white">
                  <Layers className="h-4 w-4 text-emerald-400" />
                  Reglas simples para que el modelo quede perfecto en AR
                </div>
                <ul className="grid grid-cols-1 gap-2 text-xs text-slate-300 sm:grid-cols-3">
                  <li className="rounded-xl bg-white/5 p-3">
                    <strong className="block text-white">1. Escala real en metros</strong>
                    Exportá en metros (1 unidad = 1 m). ARQ·AR apoya la base en el suelo automáticamente.
                  </li>
                  <li className="rounded-xl bg-white/5 p-3">
                    <strong className="block text-white">2. Peso liviano</strong>
                    Ideal debajo de 25 MB para que cargue rápido en celulares dentro del lote.
                  </li>
                  <li className="rounded-xl bg-white/5 p-3">
                    <strong className="block text-white">3. Nombres de capas</strong>
                    Si nombrás grupos como <code>TECHO</code>, <code>MUEBLE</code> o <code>ESTRUCTURA</code>, los botones de capas se conectan solos.
                  </li>
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
