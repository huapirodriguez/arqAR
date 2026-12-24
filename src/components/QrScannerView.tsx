import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { ArrowLeft, Camera, Link2, QrCode, X } from 'lucide-react';
import { parseIncomingQrPayload, type ArExperience } from '../utils/experiencesHelper';
import { DEFAULT_EXPERIENCES } from '../data/experiences';

interface QrScannerViewProps {
  onClose: () => void;
  onSelectExperience: (exp: ArExperience) => void;
  onCreateFromQr: (payload: { name: string; url: string; scale: number }) => void;
}

export function QrScannerView({
  onClose,
  onSelectExperience,
  onCreateFromQr,
}: QrScannerViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const onCreateRef = useRef(onCreateFromQr);
  onCreateRef.current = onCreateFromQr;

  const [cameraState, setCameraState] = useState<'loading' | 'active' | 'fallback'>('loading');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [showPasteSheet, setShowPasteSheet] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);
  const [scanFeedback, setScanFeedback] = useState<string | null>(null);
  const handledRef = useRef(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const handleDecoded = useCallback(
    (rawText: string) => {
      if (handledRef.current) return;
      const parsed = parseIncomingQrPayload(rawText);
      if (!parsed.ok) {
        setScanFeedback(parsed.error);
        return;
      }
      handledRef.current = true;
      setScanFeedback(`Código detectado: ${parsed.name}`);
      stopCamera();
      onCreateRef.current({ name: parsed.name, url: parsed.url, scale: parsed.scale });
    },
    [stopCamera]
  );

  useEffect(() => {
    let cancelled = false;
    let timerId: number | null = null;

    async function initCamera() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (!cancelled) {
          setCameraState('fallback');
          setCameraError('Tu navegador no permite abrir la cámara acá. Podés pegar el link HTTPS o elegir una obra.');
        }
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraState('active');

        timerId = window.setInterval(() => {
          if (handledRef.current) return;
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!video || !canvas || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;

          const w = Math.min(640, video.videoWidth);
          const h = Math.round((video.videoHeight / video.videoWidth) * w);
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;
          ctx.drawImage(video, 0, 0, w, h);
          const img = ctx.getImageData(0, 0, w, h);
          const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
          if (code && code.data) {
            handleDecoded(code.data);
          }
        }, 250);
      } catch {
        if (!cancelled) {
          setCameraState('fallback');
          setCameraError('No pudimos acceder a la cámara. Hacé clic en "Pegar enlace o JSON" o elegí una obra demo.');
        }
      }
    }

    initCamera();

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearInterval(timerId);
      stopCamera();
    };
  }, [handleDecoded, stopCamera]);

  const submitManual = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseIncomingQrPayload(manualInput);
    if (!parsed.ok) {
      setManualError(parsed.error);
      return;
    }
    setManualError(null);
    stopCamera();
    onCreateFromQr({ name: parsed.name, url: parsed.url, scale: parsed.scale });
  };

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-[#060A13] text-white">
      {/* Live Camera Video */}
      <video
        ref={videoRef}
        playsInline
        muted
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
          cameraState === 'active' ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <canvas ref={canvasRef} className="hidden" />

      {/* Fallback atmospheric gradient */}
      {cameraState !== 'active' && (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(34, 197, 94, 0.14), rgba(11, 18, 32, 0.96) 62%, #060A13 100%)',
          }}
        />
      )}

      {/* Subtle dark vignette over camera */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(0,0,0,0.06) 36%, rgba(6,10,19,0.72) 100%)',
        }}
      />

      {/* Top Bar */}
      <header className="pt-safe relative z-10 flex items-center justify-between px-4 pb-3">
        <button
          type="button"
          onClick={() => {
            stopCamera();
            onClose();
          }}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/20 bg-[#0B1220]/85 px-4 text-sm font-semibold text-white transition hover:bg-[#152238] active:scale-95"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver
        </button>
        <div className="rounded-full border border-white/15 bg-[#0B1220]/80 px-3.5 py-2 text-xs font-semibold tracking-wide text-slate-200">
          Escáner QR
        </div>
        <button
          type="button"
          onClick={() => {
            setShowPasteSheet(true);
            setManualError(null);
          }}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/20 px-3.5 text-xs font-semibold text-emerald-100 transition hover:bg-emerald-500/30 active:scale-95"
        >
          <Link2 className="h-4 w-4" />
          <span className="hidden sm:inline">Pegar URL</span>
        </button>
      </header>

      {/* Center Viewfinder Reticle */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-6">
        <div className="relative flex h-64 w-64 items-center justify-center sm:h-72 sm:w-72">
          {/* Corner Brackets */}
          <span className="absolute top-0 left-0 h-11 w-11 rounded-tl-2xl border-t-4 border-l-4 border-emerald-400" />
          <span className="absolute top-0 right-0 h-11 w-11 rounded-tr-2xl border-t-4 border-r-4 border-emerald-400" />
          <span className="absolute bottom-0 left-0 h-11 w-11 rounded-bl-2xl border-b-4 border-l-4 border-emerald-400" />
          <span className="absolute right-0 bottom-0 h-11 w-11 rounded-br-2xl border-r-4 border-b-4 border-emerald-400" />

          {cameraState !== 'active' && (
            <div className="flex flex-col items-center gap-2 text-center text-slate-200">
              {cameraState === 'loading' ? (
                <>
                  <Camera className="h-10 w-10 text-emerald-400" />
                  <span className="text-xs font-medium text-slate-300">Activando cámara trasera…</span>
                </>
              ) : (
                <>
                  <QrCode className="h-12 w-12 text-emerald-400/90" />
                  <span className="max-w-[200px] text-xs leading-relaxed text-slate-300">
                    {cameraError}
                  </span>
                </>
              )}
            </div>
          )}

          {cameraState === 'active' && (
            <div className="h-0.5 w-48 rounded-full bg-emerald-400/80 shadow-[0_0_16px_rgba(34,197,94,0.8)]" />
          )}
        </div>

        <p className="mt-6 max-w-xs text-center text-sm font-medium text-white">
          Apuntá al código QR de la obra para abrir el modelo .GLB en el terreno
        </p>

        {scanFeedback && (
          <div className="mt-3 rounded-xl border border-amber-400/35 bg-[#0B1220]/90 px-4 py-2 text-xs font-medium text-amber-200">
            {scanFeedback}
          </div>
        )}
      </main>

      {/* Bottom Action Drawer */}
      <footer className="pb-safe relative z-10 px-4 pt-2">
        <div className="mx-auto max-w-lg rounded-2xl border border-white/15 bg-[#0B1220]/90 p-3.5 shadow-2xl">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-300">Acceso rápido</span>
            <button
              type="button"
              onClick={() => {
                setShowPasteSheet(true);
                setManualError(null);
              }}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-emerald-500 px-3 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
            >
              <Link2 className="h-3.5 w-3.5" />
              Pegar enlace o JSON
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {DEFAULT_EXPERIENCES.slice(0, 2).map((exp) => (
              <button
                key={exp.id}
                type="button"
                onClick={() => {
                  stopCamera();
                  onSelectExperience(exp);
                }}
                className="flex min-h-12 items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 p-1.5 text-left transition hover:bg-white/10 active:scale-[0.98]"
              >
                <img
                  src={exp.thumbnail}
                  alt={exp.name}
                  className="h-9 w-9 shrink-0 rounded-lg object-cover"
                />
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-white">{exp.name}</div>
                  <div className="truncate text-[11px] text-slate-400">
                    Escala {exp.defaultScaleMode}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </footer>

      {/* Manual URL / JSON Sheet */}
      {showPasteSheet && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="paste-qr-title"
          onClick={() => setShowPasteSheet(false)}
        >
          <form
            onSubmit={submitManual}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0F192D] p-5 text-white shadow-2xl"
          >
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <h2 id="paste-qr-title" className="text-base font-bold">
                  Abrir modelo .GLB por URL o JSON
                </h2>
                <p className="mt-0.5 text-xs text-slate-300">
                  Pegá el mismo contenido que contiene el código QR de la obra.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPasteSheet(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-slate-200 hover:bg-white/20"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <textarea
              value={manualInput}
              onChange={(e) => {
                setManualInput(e.target.value);
                if (manualError) setManualError(null);
              }}
              rows={4}
              placeholder='https://cdn.tuestudio.com/casa.glb  o  {"name":"Casa Lote 42","url":"https://...","scale":1.0}'
              className="w-full rounded-xl border border-white/15 bg-[#080E1A] p-3 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
            />

            {manualError && (
              <p className="mt-2 rounded-lg border border-red-400/35 bg-red-500/15 px-3 py-2 text-xs text-red-200">
                {manualError}
              </p>
            )}

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setShowPasteSheet(false)}
                className="min-h-11 flex-1 rounded-xl border border-white/15 bg-white/5 text-sm font-semibold text-slate-200 hover:bg-white/10"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-11 flex-1 rounded-xl bg-emerald-500 text-sm font-bold text-slate-950 hover:bg-emerald-400"
              >
                Cargar en AR
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
