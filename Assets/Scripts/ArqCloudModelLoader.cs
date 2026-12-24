using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using GLTFast;
using UnityEngine;
using UnityEngine.Networking;
using UnityEngine.UI;

namespace ArqAr
{
    [Serializable]
    internal class ArqQrPayloadDto
    {
        public string name;
        public string url;
        public float scale = 1.0f;
    }

    /// <summary>
    /// Descarga, cachea (SHA-256) e instancia modelos .GLB en runtime usando GLTFast.
    /// Acepta URL directa HTTPS o JSON {"name":"...","url":"https://...","scale":1.0}.
    /// Centra en X/Z y apoya bounds.min.y exactamente en Y = 0 dentro de modelContainer.
    /// </summary>
    public class ArqCloudModelLoader : MonoBehaviour
    {
        private const string CacheFolderName = "ModelsCache";

        [Header("Dependencias de escena")]
        [SerializeField] private Transform modelContainer;
        [SerializeField] private ArqHousePlacer housePlacer;
        [SerializeField] private ArqModelLayers modelLayers;
        [SerializeField] private ArqProjectLibrary projectLibrary;

        [Header("Panel de descarga")]
        [SerializeField] private GameObject loadingPanel;
        [SerializeField] private Slider progressBar;
        [SerializeField] private Text progressLabel;
        [SerializeField] private Text projectTitleLabel;

        [Header("Opciones de red y caché")]
        [SerializeField] private int downloadTimeoutSeconds = 90;

        private GltfImport _activeGltf;
        private GameObject _activeModelRoot;
        private bool _isLoading;

        public bool IsLoading => _isLoading;
        public string CurrentProjectName { get; private set; }
        public string CurrentModelUrl { get; private set; }

        public event Action<string> OnModelLoaded;
        public event Action<string> OnModelLoadFailed;

        private void Awake()
        {
            if (loadingPanel != null)
            {
                loadingPanel.SetActive(false);
            }
        }

        private void OnDestroy()
        {
            DisposeCurrentModel();
        }

        /// <summary>
        /// Punto de entrada principal desde el escáner QR o biblioteca local.
        /// Soporta URL HTTPS directa a .GLB o JSON {"name":"...","url":"https://...","scale":1.0}.
        /// </summary>
        public async void LoadFromQrOrUrl(string rawInput, bool forceRefresh = false)
        {
            if (_isLoading)
            {
                return;
            }

            if (!TryParseInput(rawInput, out string projectName, out string modelUrl, out float modelScale, out string error))
            {
                housePlacer?.SetStatus(error);
                OnModelLoadFailed?.Invoke(error);
                return;
            }

            await LoadModelAsync(projectName, modelUrl, modelScale, forceRefresh);
        }

        public async Task LoadModelAsync(string projectName, string modelUrl, float modelScale = 1.0f, bool forceRefresh = false)
        {
            if (_isLoading)
            {
                return;
            }

            _isLoading = true;
            SetLoadingVisible(true, 0.02f, $"Preparando {projectName}...");

            try
            {
                string cachePath = GetCacheFilePath(modelUrl);
                byte[] glbBytes = null;
                bool loadedFromCache = false;

                if (!forceRefresh && File.Exists(cachePath))
                {
                    SetLoadingVisible(true, 0.45f, "Abriendo modelo guardado offline...");
                    glbBytes = await File.ReadAllBytesAsync(cachePath);
                    loadedFromCache = glbBytes != null && glbBytes.Length > 0;
                }

                if (!loadedFromCache)
                {
                    glbBytes = await DownloadGlbWithProgressAsync(modelUrl);
                    if (glbBytes == null || glbBytes.Length == 0)
                    {
                        throw new InvalidOperationException("El archivo descargado está vacío.");
                    }

                    Directory.CreateDirectory(Path.GetDirectoryName(cachePath));
                    await File.WriteAllBytesAsync(cachePath, glbBytes);
                }

                SetLoadingVisible(true, 0.85f, "Armando geometría 3D en escena...");
                await InstantiateGlbAsync(glbBytes, projectName, modelUrl, modelScale, cachePath, loadedFromCache);
            }
            catch (Exception ex)
            {
                string message = $"No se pudo cargar el modelo: {ex.Message}";
                Debug.LogError($"[ARQ·AR Loader] {message}");
                housePlacer?.SetStatus(message);
                OnModelLoadFailed?.Invoke(message);
            }
            finally
            {
                SetLoadingVisible(false, 0f, string.Empty);
                _isLoading = false;
            }
        }

        private async Task<byte[]> DownloadGlbWithProgressAsync(string url)
        {
            using (UnityWebRequest request = UnityWebRequest.Get(url))
            {
                request.timeout = downloadTimeoutSeconds;
                request.downloadHandler = new DownloadHandlerBuffer();

                UnityWebRequestAsyncOperation op = request.SendWebRequest();
                while (!op.isDone)
                {
                    float pct = Mathf.Clamp01(request.downloadProgress);
                    SetLoadingVisible(true, Mathf.Lerp(0.05f, 0.80f, pct), $"Descargando modelo... {Mathf.RoundToInt(pct * 100f)}%");
                    await Task.Yield();
                }

                if (request.result != UnityWebRequest.Result.Success)
                {
                    throw new IOException($"Error de red ({request.responseCode}): {request.error}");
                }

                return request.downloadHandler.data;
            }
        }

        private async Task InstantiateGlbAsync(
            byte[] glbBytes,
            string projectName,
            string modelUrl,
            float modelScale,
            string cachePath,
            bool fromCache)
        {
            Transform targetContainer = modelContainer != null
                ? modelContainer
                : housePlacer?.GetModelContainer();

            if (targetContainer == null)
            {
                throw new MissingReferenceException("Falta asignar modelContainer en ArqCloudModelLoader.");
            }

            // Liberar primero el modelo anterior para evitar fugas de memoria GPU en Android.
            DisposeCurrentModel();

            var gltf = new GltfImport();
            bool loaded = await gltf.Load(glbBytes);
            if (!loaded)
            {
                gltf.Dispose();
                throw new InvalidDataException("El archivo .GLB no es válido o está dañado.");
            }

            var rootGo = new GameObject($"Obra_{SanitizeName(projectName)}");
            rootGo.transform.SetParent(targetContainer, false);
            rootGo.transform.localPosition = Vector3.zero;
            rootGo.transform.localRotation = Quaternion.identity;
            rootGo.transform.localScale = Vector3.one;

            bool instantiated = await gltf.InstantiateMainSceneAsync(rootGo.transform);
            if (!instantiated)
            {
                gltf.Dispose();
                Destroy(rootGo);
                throw new InvalidOperationException("GLTFast no pudo instanciar la escena principal del modelo.");
            }

            _activeGltf = gltf;
            _activeModelRoot = rootGo;
            CurrentProjectName = projectName;
            CurrentModelUrl = modelUrl;

            CenterAndGroundModel(rootGo.transform);

            if (housePlacer != null)
            {
                housePlacer.SetDefaultModelScale(modelScale);
            }

            if (modelLayers != null)
            {
                modelLayers.BindModelRoot(rootGo);
            }

            if (projectLibrary != null)
            {
                projectLibrary.SaveOrUpdateProject(projectName, modelUrl, modelScale, cachePath);
            }

            if (projectTitleLabel != null)
            {
                projectTitleLabel.text = projectName;
            }

            string sourceLabel = fromCache ? "desde caché offline" : "descargado y guardado offline";
            housePlacer?.SetStatus($"\"{projectName}\" listo ({sourceLabel}). Apuntá al terreno.");
            OnModelLoaded?.Invoke(projectName);
        }

        /// <summary>
        /// Centra el modelo en X/Z y apoya exactamente su base (bounds.min.y) en Y = 0 local.
        /// </summary>
        private static void CenterAndGroundModel(Transform modelRoot)
        {
            Renderer[] renderers = modelRoot.GetComponentsInChildren<Renderer>(true);
            if (renderers.Length == 0)
            {
                return;
            }

            // Reset antes de medir para asegurar cálculo preciso en espacio local del contenedor.
            modelRoot.localPosition = Vector3.zero;

            Bounds combinedBounds = renderers[0].bounds;
            for (int i = 1; i < renderers.Length; i++)
            {
                combinedBounds.Encapsulate(renderers[i].bounds);
            }

            Transform parent = modelRoot.parent;
            Vector3 localCenter = parent != null ? parent.InverseTransformPoint(combinedBounds.center) : combinedBounds.center;
            Vector3 localMin = parent != null ? parent.InverseTransformPoint(combinedBounds.min) : combinedBounds.min;

            modelRoot.localPosition = new Vector3(
                modelRoot.localPosition.x - localCenter.x,
                modelRoot.localPosition.y - localMin.y,
                modelRoot.localPosition.z - localCenter.z
            );
        }

        public void DisposeCurrentModel()
        {
            if (_activeModelRoot != null)
            {
                Destroy(_activeModelRoot);
                _activeModelRoot = null;
            }

            if (_activeGltf != null)
            {
                _activeGltf.Dispose();
                _activeGltf = null;
            }
        }

        public static bool TryParseInput(string rawInput, out string name, out string url, out float scale, out string error)
        {
            name = "Obra ARQ·AR";
            url = string.Empty;
            scale = 1.0f;
            error = string.Empty;

            if (string.IsNullOrWhiteSpace(rawInput))
            {
                error = "El código QR está vacío.";
                return false;
            }

            string trimmed = rawInput.Trim();

            if (trimmed.StartsWith("{", StringComparison.Ordinal))
            {
                try
                {
                    ArqQrPayloadDto dto = JsonUtility.FromJson<ArqQrPayloadDto>(trimmed);
                    if (dto == null || string.IsNullOrWhiteSpace(dto.url))
                    {
                        error = "El JSON del QR no contiene una URL válida.";
                        return false;
                    }

                    url = dto.url.Trim();
                    name = string.IsNullOrWhiteSpace(dto.name) ? ExtractNameFromUrl(url) : dto.name.Trim();
                    scale = dto.scale > 0.001f ? dto.scale : 1.0f;
                }
                catch
                {
                    error = "No se pudo interpretar el formato JSON del QR.";
                    return false;
                }
            }
            else
            {
                url = trimmed;
                name = ExtractNameFromUrl(url);
                scale = 1.0f;
            }

            if (!Uri.TryCreate(url, UriKind.Absolute, out Uri parsedUri) || parsedUri.Scheme != Uri.UriSchemeHttps)
            {
                error = "La URL del modelo debe comenzar con HTTPS.";
                return false;
            }

            return true;
        }

        public static string GetCacheFilePath(string url)
        {
            string folder = Path.Combine(Application.persistentDataPath, CacheFolderName);
            string hash = ComputeSha256Hex(url.Trim().ToLowerInvariant());
            return Path.Combine(folder, $"{hash}.glb");
        }

        private static string ComputeSha256Hex(string input)
        {
            using (SHA256 sha = SHA256.Create())
            {
                byte[] bytes = sha.ComputeHash(Encoding.UTF8.GetBytes(input));
                var sb = new StringBuilder(bytes.Length * 2);
                for (int i = 0; i < bytes.Length; i++)
                {
                    sb.Append(bytes[i].ToString("x2"));
                }
                return sb.ToString();
            }
        }

        private static string ExtractNameFromUrl(string url)
        {
            try
            {
                var uri = new Uri(url);
                string file = Path.GetFileNameWithoutExtension(uri.AbsolutePath);
                return string.IsNullOrWhiteSpace(file) ? "Obra ARQ·AR" : file.Replace('-', ' ').Replace('_', ' ');
            }
            catch
            {
                return "Obra ARQ·AR";
            }
        }

        private static string SanitizeName(string value)
        {
            foreach (char c in Path.GetInvalidFileNameChars())
            {
                value = value.Replace(c, '_');
            }
            return value;
        }

        private void SetLoadingVisible(bool visible, float progress, string label)
        {
            if (loadingPanel != null)
            {
                loadingPanel.SetActive(visible);
            }

            if (progressBar != null)
            {
                progressBar.value = Mathf.Clamp01(progress);
            }

            if (progressLabel != null)
            {
                progressLabel.text = label;
            }
        }
    }
}
