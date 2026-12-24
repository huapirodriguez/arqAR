import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, Printer, Trash2 } from 'lucide-react';
import {
  addProjectToHistory,
  buildQrPayload,
  formatWhatsappMessage,
  validateQrForm,
  type ProjectHistoryItem,
  type QrMode,
} from '../utils/qrPayload';

const HISTORY_STORAGE_KEY = 'arqar_qr_history_v1';

const DEFAULT_SEED_PROJECT: ProjectHistoryItem = {
  id: 'seed_nordelta',
  name: 'Casa Nordelta Lote 42',
  url: 'https://cdn.arqar.app/modelos/casa-nordelta.glb',
  scale: 1,
  mode: 'json',
  payload: '{"name":"Casa Nordelta Lote 42","url":"https://cdn.arqar.app/modelos/casa-nordelta.glb","scale":1}',
  updatedAtIso: '2026-12-20T14:30:00.000Z',
};

function loadInitialHistory(): ProjectHistoryItem[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [DEFAULT_SEED_PROJECT];
    const parsed = JSON.parse(raw) as ProjectHistoryItem[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [DEFAULT_SEED_PROJECT];
  } catch {
    return [DEFAULT_SEED_PROJECT];
  }
}

export function QrGeneratorView() {
  const [name, setName] = useState('Casa Nordelta Lote 42');
  const [url, setUrl] = useState('https://cdn.arqar.app/modelos/casa-nordelta.glb');
  const [scale, setScale] = useState('1');
  const [mode, setMode] = useState<QrMode>('json');
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedWa, setCopiedWa] = useState(false);

  const [history, setHistory] = useState<ProjectHistoryItem[]>(loadInitialHistory);
  const [activePayload, setActivePayload] = useState<string>(DEFAULT_SEED_PROJECT.payload);
  const [activeTitle, setActiveTitle] = useState<string>(DEFAULT_SEED_PROJECT.name);
  const [activeScale, setActiveScale] = useState<number>(DEFAULT_SEED_PROJECT.scale);
  const [activeUrl, setActiveUrl] = useState<string>(DEFAULT_SEED_PROJECT.url);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Ignorar errores de cuota en navegadores restringidos.
    }
  }, [history]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !activePayload) return;
    QRCode.toCanvas(
      canvas,
      activePayload,
      {
        errorCorrectionLevel: 'M',
        margin: 3,
        width: 280,
        color: {
          dark: '#111827',
          light: '#FFFFFF',
        },
      },
      (err) => {
        if (err) {
          setError('No se pudo renderizar el código QR para este contenido.');
        }
      }
    );
  }, [activePayload]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const check = validateQrForm({ name, url, scale, mode });
    if (!check.valid) {
      setError(check.error ?? 'Revisá los datos ingresados.');
      return;
    }

    setError(null);
    const payload = buildQrPayload(
      check.normalizedName,
      check.normalizedUrl,
      check.parsedScale,
      mode
    );

    setActivePayload(payload);
    setActiveTitle(check.normalizedName);
    setActiveScale(check.parsedScale);
    setActiveUrl(check.normalizedUrl);

    setHistory((prev) =>
      addProjectToHistory(prev, {
        name: check.normalizedName,
        url: check.normalizedUrl,
        scale: check.parsedScale,
        mode,
        payload,
      })
    );
    setFeedback('Código QR generado y guardado en el historial local.');
  };

  const scaleDescription =
    Math.abs(activeScale - 0.04) < 0.002
      ? 'Maqueta 1:25'
      : activeScale === 1
      ? 'Escala real 1:1'
      : `Escala ${activeScale}x`;

  const handleDownloadPng = () => {
    const src = canvasRef.current;
    if (!src) return;
    const out = document.createElement('canvas');
    const pad = 32;
    out.width = src.width + pad * 2;
    out.height = src.height + pad * 2 + 80;
    const ctx = out.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(src, pad, pad);
    ctx.fillStyle = '#111827';
    ctx.font = '700 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(activeTitle, out.width / 2, src.height + pad + 32);
    ctx.fillStyle = '#4B5563';
    ctx.font = '400 14px sans-serif';
    ctx.fillText(`ARQ·AR · ${scaleDescription}`, out.width / 2, src.height + pad + 56);

    const slug = activeTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'obra';
    const link = document.createElement('a');
    link.download = `QR-${slug}.png`;
    link.href = out.toDataURL('image/png');
    link.click();
    setFeedback('Tarjeta PNG descargada para plano o WhatsApp.');
  };

  const handleCopyWhatsapp = async () => {
    const msg = formatWhatsappMessage(activeTitle, activeScale, activeUrl);
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedWa(true);
      setFeedback('Texto listo para pegar en WhatsApp.');
      window.setTimeout(() => setCopiedWa(false), 2000);
    } catch {
      setError('No se pudo copiar al portapapeles en este navegador.');
    }
  };

  const handleLoadFromHistory = (item: ProjectHistoryItem) => {
    setError(null);
    setFeedback(null);
    setName(item.name);
    setUrl(item.url);
    setScale(String(item.scale));
    setMode(item.mode);
    setActivePayload(item.payload);
    setActiveTitle(item.name);
    setActiveScale(item.scale);
    setActiveUrl(item.url);
  };

  const handleRemoveHistory = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div className="space-y-8">
      <section className="border-b border-[#E5E7EB] pb-6">
        <p className="text-xs font-medium text-[#6B7280]">
          Compatible con ArqQrScanner.cs y ArqCloudModelLoader.cs · Historial offline máx. 25 obras
        </p>
        <h1 className="mt-1.5 text-3xl font-bold tracking-tight text-[#111827] text-balance">
          Generador de códigos QR para obra
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[#4B5563]">
          Creá el código QR en formato JSON o enlace directo HTTPS al archivo <code className="font-mono text-[12px] text-[#111827]">.GLB</code>. También está disponible como archivo autónomo 100% offline en <code className="font-mono text-[12px] text-[#111827]">WebTools/qr-generator.html</code>.
        </p>
      </section>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <section className="rounded-xl border border-[#E5E7EB] bg-white p-6">
          <h2 className="text-lg font-semibold text-[#111827]">Datos del proyecto</h2>
          <p className="mt-1 text-sm text-[#4B5563]">
            Validación estricta HTTPS obligatoria para descarga segura en Android.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
            >
              {error}
            </div>
          )}

          {feedback && !error && (
            <div
              role="status"
              className="mt-4 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-sm text-[#166534]"
            >
              {feedback}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="qr-name" className="block text-xs font-semibold text-[#374151]">
                Nombre de la obra
              </label>
              <input
                id="qr-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Casa Nordelta Lote 42"
                className="mt-1.5 w-full rounded-lg border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
              />
            </div>

            <div>
              <label htmlFor="qr-url" className="block text-xs font-semibold text-[#374151]">
                URL HTTPS del archivo .GLB
              </label>
              <input
                id="qr-url"
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://cdn.tu-estudio.com/obra.glb"
                className="mt-1.5 w-full rounded-lg border border-[#D1D5DB] bg-white px-3.5 py-2.5 font-mono text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="qr-scale" className="block text-xs font-semibold text-[#374151]">
                  Escala inicial
                </label>
                <input
                  id="qr-scale"
                  type="number"
                  step="0.01"
                  value={scale}
                  onChange={(e) => setScale(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#D1D5DB] bg-white px-3.5 py-2.5 font-mono text-sm text-[#111827] tabular-nums focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
                />
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setScale('1')}
                    className="flex-1 rounded-md border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F3F4F6] cursor-pointer"
                  >
                    1:1 Real (1.0)
                  </button>
                  <button
                    type="button"
                    onClick={() => setScale('0.04')}
                    className="flex-1 rounded-md border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F3F4F6] cursor-pointer"
                  >
                    1:25 Maqueta
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="qr-mode" className="block text-xs font-semibold text-[#374151]">
                  Formato del QR
                </label>
                <select
                  id="qr-mode"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as QrMode)}
                  className="mt-1.5 w-full rounded-lg border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
                >
                  <option value="json">JSON ARQ·AR (nombre + URL + escala)</option>
                  <option value="direct_url">URL HTTPS directa al .GLB</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              className="mt-2 w-full rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] cursor-pointer"
            >
              Generar código QR
            </button>
          </form>
        </section>

        <section className="flex flex-col justify-between rounded-xl border border-[#E5E7EB] bg-white p-6">
          <div className="flex flex-col items-center text-center">
            <p className="text-xs font-medium text-[#6B7280]">Vista previa imprimible</p>
            <div className="mt-3 rounded-lg border border-[#E5E7EB] bg-white p-3">
              <canvas
                ref={canvasRef}
                data-testid="qr-preview-canvas"
                className="h-auto w-[240px] max-w-full"
              />
            </div>
            <h3 className="mt-4 text-lg font-semibold text-[#111827]">{activeTitle}</h3>
            <p className="mt-0.5 text-xs text-[#4B5563]">
              {scaleDescription} · Escaneá con la app ARQ·AR
            </p>

            <div className="mt-4 w-full rounded-lg bg-[#F3F4F6] px-3 py-2.5 text-left font-mono text-[11.5px] leading-relaxed break-words [overflow-wrap:anywhere] text-[#1F2937]">
              {activePayload}
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#111827] px-3 py-2.5 text-xs font-semibold text-white hover:bg-[#1F2937] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Descargar PNG
            </button>
            <button
              type="button"
              onClick={handleCopyWhatsapp}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3 py-2.5 text-xs font-semibold text-[#111827] hover:bg-[#F9FAFB] cursor-pointer"
            >
              {copiedWa ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                  Copiado
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[#4B5563]" aria-hidden="true" />
                  WhatsApp
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 text-xs font-medium text-[#374151] hover:bg-[#F3F4F6] cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Imprimir tarjeta para plano
            </button>
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-[#E5E7EB] bg-white">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-6 py-4">
          <h2 className="text-base font-semibold text-[#111827]">Historial local de obras</h2>
          <span className="font-mono text-xs text-[#6B7280] tabular-nums">
            {history.length} / 25 guardadas
          </span>
        </div>

        {history.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-[#6B7280]">
            No hay obras guardadas todavía. Generá un código QR para empezar.
          </div>
        ) : (
          <ul className="divide-y divide-[#F3F4F6]">
            {history.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-2 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[#111827]">{item.name}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 truncate font-mono text-xs text-[#6B7280]">
                    <span className="truncate">{item.url}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {Math.abs(item.scale - 0.04) < 0.002 ? '1:25' : `${item.scale}x`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{item.mode === 'json' ? 'JSON' : 'URL'}</span>
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleLoadFromHistory(item)}
                    className="rounded-md border border-[#D1D5DB] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F9FAFB] cursor-pointer"
                  >
                    Cargar
                  </button>
                  <button
                    type="button"
                    aria-label={`Eliminar ${item.name}`}
                    onClick={() => handleRemoveHistory(item.id)}
                    className="rounded-md border border-[#E5E7EB] p-1.5 text-[#6B7280] hover:bg-[#FEF2F2] hover:text-[#B91C1C] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
