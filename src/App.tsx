import { useMemo, useState } from 'react';
import {
  Box,
  FolderArchive,
  MapPin,
  Plus,
  QrCode,
  Search,
  Trash2,
  WifiOff,
  CheckCircle2,
  X,
} from 'lucide-react';
import {
  DEFAULT_EXPERIENCES,
  loadCustomExperiences,
  removeCustomExperience,
  saveCustomExperience,
} from './data/experiences';
import { deleteLocalGlbFile } from './data/localModelsDb';
import {
  filterExperiences,
  type ArExperience,
  type ExperienceFilter,
} from './utils/experiencesHelper';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ArViewfinder } from './components/ArViewfinder';
import { QrScannerView } from './components/QrScannerView';
import { UnityExportDrawer } from './components/UnityExportDrawer';
import { StudioModal } from './components/StudioModal';

type Screen = 'library' | 'scanner' | 'ar';

const FILTER_OPTIONS: { id: ExperienceFilter; label: string }[] = [
  { id: 'todas', label: 'Todas' },
  { id: 'offline', label: 'Offline' },
  { id: '1:1', label: '1:1 Real' },
  { id: '1:25', label: '1:25 Maqueta' },
];

function getInitialScreen(): { screen: Screen; exp: ArExperience | null; startPlaced: boolean } {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return { screen: 'ar', exp: DEFAULT_EXPERIENCES[0], startPlaced: true };
    }
  }
  return { screen: 'library', exp: null, startPlaced: false };
}

export default function App() {
  const initial = useMemo(() => getInitialScreen(), []);
  const isOnline = useOnlineStatus();

  const [customExperiences, setCustomExperiences] = useState<ArExperience[]>(() =>
    loadCustomExperiences()
  );
  const [screen, setScreen] = useState<Screen>(initial.screen);
  const [activeExp, setActiveExp] = useState<ArExperience | null>(initial.exp);
  const [startPlaced, setStartPlaced] = useState(initial.startPlaced);
  const [filter, setFilter] = useState<ExperienceFilter>('todas');
  const [search, setSearch] = useState('');
  const [showExportDrawer, setShowExportDrawer] = useState(false);
  const [showStudio, setShowStudio] = useState(false);

  const allExperiences = useMemo(
    () => [...customExperiences, ...DEFAULT_EXPERIENCES],
    [customExperiences]
  );

  const visibleExperiences = useMemo(
    () => filterExperiences(allExperiences, filter, search),
    [allExperiences, filter, search]
  );

  const openExperience = (exp: ArExperience, placedImmediately = false) => {
    setActiveExp(exp);
    setStartPlaced(placedImmediately);
    setScreen('ar');
  };

  const handleCreateFromQr = (payload: { name: string; url: string; scale: number }) => {
    const isMaqueta = payload.scale > 0 && payload.scale <= 0.1;
    const entry: ArExperience = {
      id: `qr-${Date.now().toString(36)}`,
      name: payload.name,
      location: 'Cargado por QR / HTTPS',
      studio: 'Obra externa .GLB',
      areaM2: 0,
      floors: 1,
      defaultScaleMode: isMaqueta ? '1:25' : '1:1',
      defaultScale: payload.scale,
      houseType: 'nordelta',
      thumbnail: DEFAULT_EXPERIENCES[0].thumbnail,
      offlineCached: false,
      isCustom: true,
      glbUrl: payload.url,
      updatedAtIso: new Date().toISOString(),
    };
    const next = saveCustomExperience(entry);
    setCustomExperiences(next);
    openExperience(entry, false);
  };

  const handleDeleteCustom = (e: React.MouseEvent, exp: ArExperience) => {
    e.stopPropagation();
    if (exp.localGlbKey) {
      deleteLocalGlbFile(exp.localGlbKey).catch(() => {});
    }
    const next = removeCustomExperience(exp.id);
    setCustomExperiences(next);
  };

  const handleSaveFromStudio = (entry: ArExperience) => {
    const next = saveCustomExperience(entry);
    setCustomExperiences(next);
    setShowStudio(false);
    openExperience(entry, true);
  };

  if (screen === 'ar' && activeExp) {
    return (
      <ArViewfinder
        experience={activeExp}
        startPlaced={startPlaced}
        onBack={() => setScreen('library')}
      />
    );
  }

  if (screen === 'scanner') {
    return (
      <QrScannerView
        onClose={() => setScreen('library')}
        onSelectExperience={(exp) => openExperience(exp, false)}
        onCreateFromQr={handleCreateFromQr}
      />
    );
  }

  return (
    <div className="min-h-dvh bg-[#0B1220] text-slate-100">
      {/* Compact Vuforia View–style App Bar */}
      <header className="pt-safe sticky top-0 z-20 border-b border-white/10 bg-[#0B1220]/95 px-4 pb-3">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/icon.svg"
              alt=""
              className="h-9 w-9 shrink-0 rounded-xl border border-white/10"
            />
            <div>
              <h1 className="text-lg leading-tight font-bold tracking-tight text-white">
                ARQ·AR
              </h1>
              <p className="text-[11px] leading-tight text-slate-400">
                Biblioteca de obras AR
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setShowExportDrawer(true)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-slate-200 transition hover:bg-white/10 active:scale-95"
              aria-label="Exportar proyecto Unity 6"
            >
              <FolderArchive className="h-4 w-4 shrink-0 text-sky-400" />
              <span className="hidden sm:inline">Unity 6</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content: Library Gallery */}
      <main className="mx-auto max-w-6xl px-4 pt-4 pb-28 sm:pt-5">
        {!isOnline && (
          <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3.5 py-2.5 text-xs font-medium text-amber-100">
            <WifiOff className="h-4 w-4 shrink-0 text-amber-300" />
            <span>Sin señal: las obras marcadas como Offline siguen listas para proyectar en el terreno.</span>
          </div>
        )}

        {/* Search + Clean Filter Tabs */}
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar obra o barrio…"
              aria-label="Buscar obra"
              className="min-h-11 w-full rounded-xl border border-white/12 bg-[#121D33] pr-9 pl-10 text-sm text-white placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
                aria-label="Limpiar búsqueda"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilter(opt.id)}
                  className={`min-h-10 shrink-0 rounded-xl px-3.5 text-xs font-semibold transition active:scale-95 ${
                    active
                      ? 'bg-emerald-500 text-slate-950'
                      : 'border border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Quiet section count */}
        <div className="mb-3 flex items-center justify-between text-xs text-slate-400">
          <span>
            {visibleExperiences.length}{' '}
            {visibleExperiences.length === 1 ? 'obra disponible' : 'obras disponibles'}
          </span>
          <span className="hidden sm:inline">Tocá una obra o escaneá el código QR del plano</span>
        </div>

        {/* Experience Cards Grid (2 cols phone, 3 cols tablet, 4 cols desktop) */}
        {visibleExperiences.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-[#121D33]/60 px-6 py-16 text-center">
            <Box className="mb-3 h-10 w-10 text-slate-500" />
            <p className="text-sm font-semibold text-white">No encontramos obras con ese filtro</p>
            <p className="mt-1 text-xs text-slate-400">
              Probá otro término o escaneá un código QR para cargar un .GLB nuevo.
            </p>
            <button
              type="button"
              onClick={() => {
                setFilter('todas');
                setSearch('');
              }}
              className="mt-4 min-h-10 rounded-xl bg-white/10 px-4 text-xs font-semibold text-white hover:bg-white/15"
            >
              Mostrar todas
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {visibleExperiences.map((exp) => (
              <div
                key={exp.id}
                role="button"
                tabIndex={0}
                onClick={() => openExperience(exp, false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openExperience(exp, false);
                  }
                }}
                className="group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#121D33] text-left transition hover:border-emerald-400/50 active:scale-[0.98]"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-900">
                  <img
                    src={exp.thumbnail}
                    alt={exp.name}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                  {/* Quiet scale label in corner */}
                  <span className="absolute top-2 left-2 rounded-md bg-[#0B1220]/85 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white">
                    {exp.defaultScaleMode}
                  </span>
                  {exp.offlineCached && (
                    <span
                      className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-[#0B1220]/85 text-emerald-400"
                      title="Disponible sin conexión"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    </span>
                  )}
                  {exp.isCustom && (
                    <button
                      type="button"
                      onClick={(e) => handleDeleteCustom(e, exp)}
                      className="absolute right-2 bottom-2 flex h-8 w-8 items-center justify-center rounded-lg bg-[#0B1220]/90 text-red-300 hover:bg-red-500 hover:text-white"
                      aria-label={`Eliminar ${exp.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between p-3">
                  <div>
                    <h2 className="line-clamp-2 text-sm leading-snug font-bold text-white">
                      {exp.name}
                    </h2>
                    <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-400">
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate">{exp.location}</span>
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between border-t border-white/10 pt-2 text-[11px] text-slate-300">
                    <span>{exp.areaM2 > 0 ? `${exp.areaM2} m² · ${exp.floors} pl.` : 'Modelo .GLB'}</span>
                    <span className="font-semibold text-emerald-400">Ver AR</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Floating Vuforia View Bottom Actions: Cargar obra + Escanear QR */}
      <div className="pb-safe-dock pointer-events-none fixed right-0 bottom-0 left-0 z-30 flex justify-center px-4">
        <div className="pointer-events-auto flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowStudio(true)}
            className="inline-flex min-h-14 items-center gap-2 rounded-full border border-white/20 bg-[#121D33] px-5 text-sm font-bold text-white shadow-[0_12px_28px_rgba(0,0,0,0.45)] transition hover:bg-[#1B2B4B] active:scale-95"
          >
            <Plus className="h-5 w-5 text-emerald-400" />
            <span>Cargar obra</span>
          </button>
          <button
            type="button"
            onClick={() => setScreen('scanner')}
            className="inline-flex min-h-14 items-center gap-2 rounded-full border border-emerald-300/40 bg-emerald-500 px-5 text-sm font-bold text-slate-950 shadow-[0_12px_32px_rgba(16,185,129,0.42)] transition hover:bg-emerald-400 active:scale-95"
          >
            <QrCode className="h-5 w-5" />
            <span>Escanear QR</span>
          </button>
        </div>
      </div>

      {/* Draw / Upload / CAD Guide Studio */}
      {showStudio && (
        <StudioModal
          onClose={() => setShowStudio(false)}
          onSaveAndLaunch={handleSaveFromStudio}
        />
      )}

      {/* Quiet Unity 6 & Play Store Export Drawer */}
      {showExportDrawer && <UnityExportDrawer onClose={() => setShowExportDrawer(false)} />}
    </div>
  );
}
