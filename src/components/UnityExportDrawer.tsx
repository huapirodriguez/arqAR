import { useState } from 'react';
import JSZip from 'jszip';
import { Archive, Check, FileCode2, QrCode, ShieldCheck, X } from 'lucide-react';
import { UNITY_DELIVERABLES } from '../data/unityPackage';
import { DeliverablesView } from './DeliverablesView';
import { QrGeneratorView } from './QrGeneratorView';
import { PlayStoreView } from './PlayStoreView';

interface UnityExportDrawerProps {
  onClose: () => void;
}

type DrawerTab = 'scripts' | 'qr' | 'playstore';

export function UnityExportDrawer({ onClose }: UnityExportDrawerProps) {
  const [tab, setTab] = useState<DrawerTab>('scripts');
  const [zipping, setZipping] = useState(false);
  const [zippedOk, setZippedOk] = useState(false);

  const handleDownloadZip = async () => {
    if (zipping) return;
    setZipping(true);
    try {
      const zip = new JSZip();
      for (const file of UNITY_DELIVERABLES) {
        zip.file(file.path, file.content);
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ARQ-AR_Unity6_Vuforia11_4.zip';
      a.click();
      URL.revokeObjectURL(url);
      setZippedOk(true);
      window.setTimeout(() => setZippedOk(false), 2600);
    } finally {
      setZipping(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#F7F7F5] text-slate-900"
      role="dialog"
      aria-modal="true"
      aria-label="Exportar proyecto Unity 6 y Play Store"
    >
      {/* Clean top bar */}
      <header className="pt-safe shrink-0 border-b border-slate-200 bg-white px-4 pb-3">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-slate-900">
              Paquete Unity 6 · Vuforia 11.4
            </h2>
            <p className="truncate text-xs text-slate-500">
              Scripts C#, Shader ShadowCatcher, Generador QR y Play Store API 36
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadZip}
              disabled={zipping}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              {zippedOk ? <Check className="h-4 w-4 text-emerald-400" /> : <Archive className="h-4 w-4" />}
              <span className="hidden sm:inline">
                {zipping ? 'Generando…' : zippedOk ? 'ZIP listo' : 'Descargar ZIP'}
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200"
              aria-label="Volver a ARQ·AR"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <nav className="mx-auto mt-3 grid max-w-6xl grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setTab('scripts')}
            className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition ${
              tab === 'scripts' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <FileCode2 className="h-3.5 w-3.5" />
            <span>Archivos ({UNITY_DELIVERABLES.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('qr')}
            className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition ${
              tab === 'qr' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <QrCode className="h-3.5 w-3.5" />
            <span>Generador QR</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('playstore')}
            className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition ${
              tab === 'playstore' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Play Store</span>
          </button>
        </nav>
      </header>

      <div className="arq-scroll pb-safe flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl p-4 sm:p-6">
          {tab === 'scripts' && <DeliverablesView />}
          {tab === 'qr' && <QrGeneratorView />}
          {tab === 'playstore' && <PlayStoreView />}
        </div>
      </div>
    </div>
  );
}
