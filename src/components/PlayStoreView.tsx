import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import privacyHtmlRaw from '../../WebTools/privacy-policy.html?raw';

const CHECKLIST_STORAGE_KEY = 'arqar_playstore_checklist_v1';

interface ChecklistItem {
  id: string;
  title: string;
  detail: string;
}

const MANUAL_CHECKLIST: ChecklistItem[] = [
  {
    id: 'vuforia-pkg',
    title: 'Importar Vuforia Engine 11.4+ (sin AR Foundation)',
    detail: 'Descargá el paquete .tgz desde developer.vuforia.com y verificá que com.unity.xr.arfoundation NO figure en Packages/manifest.json.',
  },
  {
    id: 'vuforia-license',
    title: 'Pegar licencia Vuforia Basic en VuforiaConfiguration',
    detail: 'En Unity: Window → Vuforia Configuration → App License Key.',
  },
  {
    id: 'gltfast-pkg',
    title: 'Instalar com.unity.cloud.gltfast en Packages/manifest.json',
    detail: 'Usá el archivo Packages/manifest.reference.json como referencia exacta.',
  },
  {
    id: 'zxing-dll',
    title: 'Copiar zxing.unity.dll en Assets/Plugins/ZXing/',
    detail: 'Asegurate de usar la build para Unity (sin System.Drawing) compatible con IL2CPP y Android ARM64.',
  },
  {
    id: 'editor-menus',
    title: 'Ejecutar los 2 menús de ARQ·AR en el Editor de Unity',
    detail: 'Primero "ARQ·AR / 1. Configurar Android Play Store (API 36)" y luego "ARQ·AR / 2. Armar Escena Principal AR".',
  },
  {
    id: 'keystore',
    title: 'Crear Keystore de publicación (.keystore / .jks)',
    detail: 'Guardá contraseñas y alias fuera del repositorio. Requisito obligatorio para firmar el archivo .AAB de Google Play.',
  },
  {
    id: 'privacy-url',
    title: 'Publicar WebTools/privacy-policy.html en una URL HTTPS',
    detail: 'Reemplazá el nombre de tu estudio, package name y correo antes de subirla a tu hosting o GitHub Pages.',
  },
];

const TECH_SPECS: Array<[string, string]> = [
  ['Motor y SDK AR', 'Unity 6 (6000.0.38f1+) + Vuforia Engine 11.4+ (Ground Plane)'],
  ['Paquete incompatible prohibido', 'Unity AR Foundation (no instalado ni referenciado)'],
  ['Cargador runtime .GLB', 'com.unity.cloud.gltfast (Dispose() en cada reemplazo)'],
  ['Escáner QR', 'ZXing.Net BarcodeReaderGeneric (Gray8, sin System.Drawing)'],
  ['Scripting / Arquitectura', 'IL2CPP · ARM64 únicamente (sin ARMv7)'],
  ['Target API Android', 'API Level 36 (Android 16)'],
  ['Input / Red / Orientación', 'Active Input Handling = Both · Internet = Require · Portrait'],
  ['Package Name / App Name', 'com.tu_estudio.arqar · ARQ·AR'],
];

function downloadPrivacyPolicy() {
  const blob = new Blob([privacyHtmlRaw], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'privacy-policy.html';
  a.click();
  URL.revokeObjectURL(url);
}

export function PlayStoreView() {
  const [checkedIds, setCheckedIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(checkedIds));
    } catch {
      // Ignorar errores de cuota.
    }
  }, [checkedIds]);

  const toggleItem = (id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <div className="space-y-8">
      <section className="flex flex-col gap-4 border-b border-[#E5E7EB] pb-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#6B7280]">
            Google Play Console · Target API 36 (2026)
          </p>
          <h1 className="mt-1.5 text-3xl font-bold tracking-tight text-[#111827] text-balance">
            Checklist de publicación y guía de compilación
          </h1>
          <p className="mt-2 text-sm text-[#4B5563]">
            Pasos manuales obligatorios antes de generar el <code>.APK</code> de prueba en dispositivo físico y el <code>.AAB</code> firmado para Google Play.
          </p>
        </div>

        <div className="shrink-0 font-mono text-sm font-semibold text-[#111827] tabular-nums">
          {checkedIds.length} / {MANUAL_CHECKLIST.length} completados
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[#E5E7EB] bg-white">
          <div className="border-b border-[#E5E7EB] px-6 py-4">
            <h2 className="text-base font-semibold text-[#111827]">
              Requisitos manuales en Unity 6
            </h2>
          </div>
          <ul className="divide-y divide-[#F3F4F6]">
            {MANUAL_CHECKLIST.map((item) => {
              const checked = checkedIds.includes(item.id);
              return (
                <li key={item.id}>
                  <label className="flex cursor-pointer items-start gap-3.5 px-6 py-4 hover:bg-[#F9FAFB]">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleItem(item.id)}
                      className="mt-1 h-4 w-4 shrink-0 rounded border-[#D1D5DB] accent-[#1D4ED8]"
                    />
                    <span className="min-w-0">
                      <span
                        className={`block text-sm font-medium ${
                          checked ? 'text-[#6B7280] line-through' : 'text-[#111827]'
                        }`}
                      >
                        {item.title}
                      </span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-[#4B5563]">
                        {item.detail}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </section>

        <div className="space-y-6">
          <section className="rounded-xl border border-[#E5E7EB] bg-white">
            <div className="border-b border-[#E5E7EB] px-6 py-4">
              <h2 className="text-base font-semibold text-[#111827]">
                Especificaciones técnicas fijadas
              </h2>
            </div>
            <dl className="divide-y divide-[#F3F4F6]">
              {TECH_SPECS.map(([label, value]) => (
                <div key={label} className="grid grid-cols-[190px_1fr] gap-4 px-6 py-3 text-xs">
                  <dt className="font-medium text-[#6B7280]">{label}</dt>
                  <dd className="font-mono text-[#111827]">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="rounded-xl border border-[#E5E7EB] bg-white p-6">
            <h2 className="text-base font-semibold text-[#111827]">
              Pasos finales: APK de prueba y AAB
            </h2>
            <ol className="mt-3 list-decimal space-y-2.5 pl-5 text-sm leading-relaxed text-[#374151]">
              <li>
                <strong>APK de prueba:</strong> abrí <em>File → Build Profiles → Android</em>, desmarcá <em>Build App Bundle</em>, conectá un celular ARM64 con ARCore compatible y ejecutá <em>Build And Run</em>. Verificá detección de terreno, lectura de QR, caché en modo avión, sombra en Y = 0.01 y captura PNG.
              </li>
              <li>
                <strong>AAB para Play Store:</strong> incrementá <em>Bundle Version Code</em> en Player Settings, activá <em>Build App Bundle (Google Play)</em>, firmá con tu <code>.keystore</code> y compilá <code>ARQ-AR.aab</code>.
              </li>
              <li>
                <strong>Publicación:</strong> subí el <code>.AAB</code> a <em>Pruebas internas</em> en Google Play Console, completá el formulario de Seguridad de los datos (cámara solo procesamiento local, sin venta de datos) y pegá la URL HTTPS de tu política de privacidad.
              </li>
            </ol>

            <button
              type="button"
              onClick={downloadPrivacyPolicy}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F2937] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Descargar WebTools/privacy-policy.html
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
