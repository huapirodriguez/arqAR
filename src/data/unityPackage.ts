import housePlacerRaw from '../../Assets/Scripts/ArqHousePlacer.cs?raw';
import touchTransformRaw from '../../Assets/Scripts/ArqTouchTransform.cs?raw';
import siteLightingRaw from '../../Assets/Scripts/ArqSiteLighting.cs?raw';
import modelLayersRaw from '../../Assets/Scripts/ArqModelLayers.cs?raw';
import snapshotCaptureRaw from '../../Assets/Scripts/ArqSnapshotCapture.cs?raw';
import projectLibraryRaw from '../../Assets/Scripts/ArqProjectLibrary.cs?raw';
import cloudModelLoaderRaw from '../../Assets/Scripts/ArqCloudModelLoader.cs?raw';
import qrScannerRaw from '../../Assets/Scripts/ArqQrScanner.cs?raw';
import walkthroughControllerRaw from '../../Assets/Scripts/ArqWalkthroughController.cs?raw';
import shadowCatcherUrpRaw from '../../Assets/Shaders/ArqShadowCatcher.shader?raw';
import shadowCatcherBuiltInRaw from '../../Assets/Shaders/ArqShadowCatcher_BuiltIn.shader?raw';
import sceneSetupEditorRaw from '../../Assets/Editor/ArqSceneSetupEditor.cs?raw';
import qrGeneratorHtmlRaw from '../../WebTools/qr-generator.html?raw';
import privacyPolicyHtmlRaw from '../../WebTools/privacy-policy.html?raw';
import manifestRefRaw from '../../Packages/manifest.reference.json?raw';

export type DeliverableCategory = 'todos' | 'scripts' | 'shaders' | 'editor' | 'webtools' | 'config';

export interface DeliverableFile {
  id: string;
  path: string;
  fileName: string;
  category: Exclude<DeliverableCategory, 'todos'>;
  language: 'csharp' | 'shader' | 'html' | 'json';
  summary: string;
  content: string;
  lineCount: number;
  bytes: number;
  isCompanion?: boolean;
}

function makeFile(
  id: string,
  path: string,
  category: Exclude<DeliverableCategory, 'todos'>,
  language: DeliverableFile['language'],
  summary: string,
  content: string,
  isCompanion = false
): DeliverableFile {
  const parts = path.split('/');
  return {
    id,
    path,
    fileName: parts[parts.length - 1],
    category,
    language,
    summary,
    content,
    lineCount: content.split('\n').length,
    bytes: new TextEncoder().encode(content).length,
    isCompanion,
  };
}

export const UNITY_DELIVERABLES: DeliverableFile[] = [
  makeFile(
    'house-placer',
    'Assets/Scripts/ArqHousePlacer.cs',
    'scripts',
    'csharp',
    'Controla PlaneFinderBehaviour y ContentPositioningBehaviour (DuplicateStage = false), orientación Y, bloqueo, reset, escala 1:1 / 1:25, altura Y y textos en español argentino.',
    housePlacerRaw
  ),
  makeFile(
    'touch-transform',
    'Assets/Scripts/ArqTouchTransform.cs',
    'scripts',
    'csharp',
    'Rotación Y con 1 dedo y escala pinch con 2 dedos respetando EventSystem.IsPointerOverGameObject y el estado IsLocked / IsPlaced.',
    touchTransformRaw
  ),
  makeFile(
    'site-lighting',
    'Assets/Scripts/ArqSiteLighting.cs',
    'scripts',
    'csharp',
    'Simulación de asoleamiento de 6:00 a 20:00 hs con elevación, azimut, offset de Norte geográfico, color e intensidad direccional.',
    siteLightingRaw
  ),
  makeFile(
    'model-layers',
    'Assets/Scripts/ArqModelLayers.cs',
    'scripts',
    'csharp',
    'Cambio de variantes y visibilidad de techos, muebles y estructura por referencia directa o detección automática en jerarquías .GLB.',
    modelLayersRaw
  ),
  makeFile(
    'snapshot-capture',
    'Assets/Scripts/ArqSnapshotCapture.cs',
    'scripts',
    'csharp',
    'Oculta el Canvas UI durante 1 frame, captura ScreenCapture.CaptureScreenshotAsTexture(), guarda PNG en persistentDataPath y confirma en pantalla.',
    snapshotCaptureRaw
  ),
  makeFile(
    'project-library',
    'Assets/Scripts/ArqProjectLibrary.cs',
    'scripts',
    'csharp',
    'Índice offline projects_index.json con hasta 25 obras recientes deduplicadas por URL.',
    projectLibraryRaw
  ),
  makeFile(
    'cloud-model-loader',
    'Assets/Scripts/ArqCloudModelLoader.cs',
    'scripts',
    'csharp',
    'Acepta URL HTTPS o JSON QR, cachea con hash SHA-256 en ModelsCache/, barra de progreso UnityWebRequest, GLTFast.GltfImport + Dispose(), centrado X/Z y base en Y=0.',
    cloudModelLoaderRaw
  ),
  makeFile(
    'qr-scanner',
    'Assets/Scripts/ArqQrScanner.cs',
    'scripts',
    'csharp',
    'Feed GRAYSCALE de Vuforia + ZXing.Net BarcodeReaderGeneric (Gray8) en Task.Run cada 0.25 s y ConcurrentQueue al hilo principal.',
    qrScannerRaw
  ),
  makeFile(
    'walkthrough-controller',
    'Assets/Scripts/ArqWalkthroughController.cs',
    'scripts',
    'csharp',
    'Recorrido interior 1:1 caminando con el teléfono en AR (Vuforia 6DoF) con salto rápido a Living, Cocina, Baño y Dormitorio.',
    walkthroughControllerRaw,
    true
  ),
  makeFile(
    'shadow-catcher',
    'Assets/Shaders/ArqShadowCatcher.shader',
    'shaders',
    'shader',
    'Shader transparente receptor de sombras para URP (Unity 6) con desvanecimiento radial en bordes.',
    shadowCatcherUrpRaw
  ),
  makeFile(
    'shadow-catcher-builtin',
    'Assets/Shaders/ArqShadowCatcher_BuiltIn.shader',
    'shaders',
    'shader',
    'Variante complementaria para proyectos en Built-in Render Pipeline.',
    shadowCatcherBuiltInRaw,
    true
  ),
  makeFile(
    'scene-setup-editor',
    'Assets/Editor/ArqSceneSetupEditor.cs',
    'editor',
    'csharp',
    'Menús "ARQ·AR / 1. Configurar Android Play Store (API 36)" y "ARQ·AR / 2. Armar Escena Principal AR" con Canvas móvil responsivo.',
    sceneSetupEditorRaw
  ),
  makeFile(
    'qr-generator-html',
    'WebTools/qr-generator.html',
    'webtools',
    'html',
    'Generador de QR offline en un único HTML con codificador ISO/IEC 18004 embebido, descarga PNG, copia WhatsApp e impresión.',
    qrGeneratorHtmlRaw
  ),
  makeFile(
    'privacy-policy-html',
    'WebTools/privacy-policy.html',
    'webtools',
    'html',
    'Política de privacidad en español lista para hospedar y cargar en Google Play Console.',
    privacyPolicyHtmlRaw
  ),
  makeFile(
    'manifest-reference',
    'Packages/manifest.reference.json',
    'config',
    'json',
    'Referencia de dependencias con com.unity.cloud.gltfast y Vuforia Engine 11.4 (sin AR Foundation).',
    manifestRefRaw,
    true
  ),
];

export const CATEGORY_LABELS: Record<DeliverableCategory, string> = {
  todos: 'Todos',
  scripts: 'Scripts C#',
  shaders: 'Shaders',
  editor: 'Editor',
  webtools: 'WebTools',
  config: 'Manifest',
};
