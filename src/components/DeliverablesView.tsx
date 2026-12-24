import { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, FileJson, Globe, Layers, Search, Wrench } from 'lucide-react';
import {
  CATEGORY_LABELS,
  UNITY_DELIVERABLES,
  type DeliverableCategory,
  type DeliverableFile,
} from '../data/unityPackage';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function getFileIcon(category: DeliverableFile['category']) {
  switch (category) {
    case 'scripts':
      return FileCode2;
    case 'shaders':
      return Layers;
    case 'editor':
      return Wrench;
    case 'webtools':
      return Globe;
    case 'config':
      return FileJson;
  }
}

function downloadSingleFile(file: DeliverableFile) {
  const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.fileName;
  a.click();
  URL.revokeObjectURL(url);
}

const CATEGORIES: DeliverableCategory[] = ['todos', 'scripts', 'shaders', 'editor', 'webtools', 'config'];

export function DeliverablesView() {
  const [category, setCategory] = useState<DeliverableCategory>('todos');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(UNITY_DELIVERABLES[0].id);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredFiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return UNITY_DELIVERABLES.filter((file) => {
      if (category !== 'todos' && file.category !== category) return false;
      if (!q) return true;
      return (
        file.path.toLowerCase().includes(q) ||
        file.summary.toLowerCase().includes(q) ||
        file.fileName.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  const activeFile = useMemo(() => {
    return (
      filteredFiles.find((f) => f.id === selectedId) ??
      filteredFiles[0] ??
      UNITY_DELIVERABLES[0]
    );
  }, [filteredFiles, selectedId]);

  const totalLines = useMemo(
    () => UNITY_DELIVERABLES.reduce((acc, f) => acc + f.lineCount, 0),
    []
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopiedId(activeFile.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === activeFile.id ? null : prev)), 2000);
    } catch {
      setCopiedId(null);
    }
  };

  const lines = useMemo(() => activeFile.content.split('\n'), [activeFile.content]);

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 border-b border-[#E5E7EB] pb-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#6B7280]">
            Unity 6 (6000.0.38f1+) · Vuforia Engine 11.4+ · Android API 36 (ARM64 / IL2CPP)
          </p>
          <h1 className="mt-1.5 text-3xl font-bold tracking-tight text-[#111827] text-balance">
            Paquete técnico ARQ·AR listo para importar
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
            Este entorno web no contenía un proyecto Unity previo (<code className="font-mono text-[12px] text-[#111827]">Packages/manifest.json</code> ni <code className="font-mono text-[12px] text-[#111827]">ProjectSettings/</code>), por lo que se generaron los 12 archivos solicitados más la variante de shader Built-in y la referencia de manifiesto para copiar directamente en tu proyecto.
          </p>
        </div>

        <dl className="grid grid-cols-3 gap-6 shrink-0 border-t border-[#E5E7EB] pt-4 md:border-t-0 md:pt-0">
          <div>
            <dt className="text-xs text-[#6B7280]">Entregables</dt>
            <dd className="mt-0.5 font-mono text-xl font-semibold text-[#111827] tabular-nums">12 + 2</dd>
          </div>
          <div>
            <dt className="text-xs text-[#6B7280]">Líneas totales</dt>
            <dd className="mt-0.5 font-mono text-xl font-semibold text-[#111827] tabular-nums">
              {totalLines.toLocaleString('es-AR')}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#6B7280]">AR Foundation</dt>
            <dd className="mt-0.5 font-mono text-xl font-semibold text-[#111827]">No usado</dd>
          </div>
        </dl>
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="flex flex-wrap items-center gap-1 rounded-lg bg-[#ECECE8] p-1"
          role="tablist"
          aria-label="Filtrar archivos por categoría"
        >
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(cat)}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            );
          })}
        </div>

        <label className="relative flex w-full items-center sm:w-72">
          <span className="sr-only">Buscar archivo</span>
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#6B7280]" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar script, shader o herramienta..."
            className="w-full rounded-lg border border-[#D1D5DB] bg-white py-2 pl-9 pr-3 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white lg:grid-cols-[340px_minmax(0,1fr)]">
        <aside className="border-b border-[#E5E7EB] lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] px-4 py-3">
            <span className="text-xs font-semibold text-[#374151]">Explorador de archivos</span>
            <span className="font-mono text-xs text-[#6B7280] tabular-nums">
              {filteredFiles.length} archivo{filteredFiles.length === 1 ? '' : 's'}
            </span>
          </div>

          {filteredFiles.length === 0 ? (
            <div className="p-6 text-center">
              <p className="text-sm text-[#4B5563]">No se encontraron archivos para esa búsqueda.</p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setCategory('todos');
                }}
                className="mt-3 rounded-md border border-[#D1D5DB] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F9FAFB] cursor-pointer"
              >
                Limpiar filtros
              </button>
            </div>
          ) : (
            <ul className="arq-scroll max-h-[420px] divide-y divide-[#F3F4F6] overflow-y-auto lg:max-h-[620px]">
              {filteredFiles.map((file) => {
                const isSelected = activeFile.id === file.id;
                const Icon = getFileIcon(file.category);
                return (
                  <li key={file.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(file.id)}
                      className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors cursor-pointer ${
                        isSelected ? 'bg-[#EFF6FF]' : 'hover:bg-[#F9FAFB]'
                      }`}
                    >
                      <Icon
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          isSelected ? 'text-[#1D4ED8]' : 'text-[#6B7280]'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block truncate text-sm font-medium ${
                            isSelected ? 'text-[#1E3A8A]' : 'text-[#111827]'
                          }`}
                        >
                          {file.fileName}
                        </span>
                        <span className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-[#6B7280]">
                          <span className="truncate">{file.path.replace(`/${file.fileName}`, '')}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{file.lineCount} lín.</span>
                          {file.isCompanion && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Extra</span>
                            </>
                          )}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        <section className="flex min-w-0 flex-col bg-[#FFFFFF]">
          <div className="flex flex-col gap-3 border-b border-[#E5E7EB] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h2 className="truncate font-mono text-sm font-semibold text-[#111827]">
                {activeFile.path}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#4B5563]">{activeFile.summary}</p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <span className="mr-1 font-mono text-xs text-[#6B7280] tabular-nums">
                {formatBytes(activeFile.bytes)}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-[#D1D5DB] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F9FAFB] cursor-pointer"
              >
                {copiedId === activeFile.id ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-[#4B5563]" aria-hidden="true" />
                    Copiar
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => downloadSingleFile(activeFile)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#111827] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1F2937] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Descargar
              </button>
            </div>
          </div>

          <div className="arq-scroll max-h-[540px] overflow-auto bg-[#FAFAFA] p-4 font-mono text-[12.5px] leading-5 text-[#1F2937]">
            <table className="w-full border-collapse">
              <tbody>
                {lines.map((line, idx) => (
                  <tr key={idx} className="hover:bg-[#F3F4F6]">
                    <td className="w-11 select-none pr-4 text-right align-top text-[#9CA3AF] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="whitespace-pre align-top">{line || ' '}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
