import { useState } from 'react';
import { Download, Share, PlusSquare, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstalled, isInstallable, isIOS, promptInstall } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await promptInstall();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 font-semibold text-emerald-200 transition hover:bg-emerald-500/25 active:scale-95 ${
          compact ? 'min-h-10 px-2.5 text-xs' : 'min-h-11 px-3.5 text-sm'
        }`}
        aria-label="Instalar app en el teléfono o tablet"
      >
        <Download className="h-4 w-4 shrink-0" />
        <span className={compact ? 'hidden sm:inline' : ''}>Instalar</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#0F192D] p-5 text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <h2 id="pwa-install-title" className="text-base font-bold text-white">
                  Instalá ARQ·AR en tu dispositivo
                </h2>
                <p className="mt-1 text-xs text-slate-300">
                  Usala a pantalla completa desde el inicio, sin barras del navegador y lista para lotes sin señal.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-slate-200 hover:bg-white/20"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-3 rounded-xl bg-white/5 p-3.5 text-sm text-slate-200">
                <li className="flex items-center gap-2.5">
                  <Share className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>
                    Tocá <strong>Compartir</strong> en la barra inferior de Safari.
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <PlusSquare className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>
                    Elegí <strong>Agregar a inicio</strong> y confirmá.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 rounded-xl bg-white/5 p-3.5 text-sm text-slate-200">
                <li>1. Abrí el menú del navegador (tres puntos arriba a la derecha).</li>
                <li>
                  2. Tocá <strong>Instalar app</strong> o <strong>Agregar a pantalla principal</strong>.
                </li>
                <li>3. Abrila desde el ícono <strong>ARQ·AR</strong> en tu celu o tablet.</li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full min-h-11 rounded-xl bg-emerald-500 font-semibold text-slate-950 transition hover:bg-emerald-400"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
}
