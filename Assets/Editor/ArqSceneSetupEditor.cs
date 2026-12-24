#if UNITY_EDITOR
using System;
using System.IO;
using UnityEditor;
using UnityEditor.Events;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.Rendering;
using UnityEngine.UI;
using Vuforia;

namespace ArqAr.Editor
{
    /// <summary>
    /// Automatiza la configuración Android para Google Play (API 36, ARM64, IL2CPP)
    /// y el armado completo de la escena principal ARQ·AR con UI lista para obra.
    /// </summary>
    public static class ArqSceneSetupEditor
    {
        private const string PackageName = "com.tu_estudio.arqar";
        private const string ProductName = "ARQ·AR";
        private const string ShadowMaterialPath = "Assets/Shaders/ArqShadowCatcher.mat";

        [MenuItem("ARQ·AR / 1. Configurar Android Play Store (API 36)")]
        public static void ConfigureAndroidPlayStore()
        {
            // Cambiar build target a Android si es necesario.
            if (EditorUserBuildSettings.activeBuildTarget != BuildTarget.Android)
            {
                EditorUserBuildSettings.SwitchActiveBuildTarget(BuildTargetGroup.Android, BuildTarget.Android);
            }

            PlayerSettings.productName = ProductName;
            PlayerSettings.companyName = "ARQ·AR";
            PlayerSettings.SetApplicationIdentifier(BuildTargetGroup.Android, PackageName);

            // Scripting backend IL2CPP + ARM64 únicamente (requisito Google Play 64-bit).
            PlayerSettings.SetScriptingBackend(BuildTargetGroup.Android, ScriptingImplementation.IL2CPP);
            PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64;

            // Target API Level 36 (Android 16). Cast seguro para compatibilidad entre parches de Unity 6.
            PlayerSettings.Android.targetSdkVersion = (AndroidSdkVersions)36;
            if ((int)PlayerSettings.Android.minSdkVersion < 26)
            {
                PlayerSettings.Android.minSdkVersion = AndroidSdkVersions.AndroidApiLevel26;
            }

            // Red e interfaz móvil vertical (Portrait).
            PlayerSettings.Android.forceInternetPermission = true;
            PlayerSettings.defaultInterfaceOrientation = UIOrientation.Portrait;
            PlayerSettings.allowedAutorotateToLandscapeLeft = false;
            PlayerSettings.allowedAutorotateToLandscapeRight = false;
            PlayerSettings.allowedAutorotateToPortraitUpsideDown = false;
            PlayerSettings.allowedAutorotateToPortrait = true;

            // Build App Bundle (.AAB) activado por defecto para Google Play.
            EditorUserBuildSettings.buildAppBundle = true;

            // Active Input Handling = Both (2) para compatibilidad con Vuforia y UI.
            SetActiveInputHandlingBoth();

            // Advertencia si se detecta AR Foundation instalado en Packages/manifest.json.
            CheckNoArFoundationConflict();

            string pipeline = GraphicsSettings.currentRenderPipeline != null ? "URP/SRP" : "Built-in";
            AssetDatabase.SaveAssets();

            Debug.Log($"[ARQ·AR Setup] Android configurado: IL2CPP, ARM64, API 36, Internet Require, Portrait, AAB, Package={PackageName}, Pipeline={pipeline}.");
            EditorUtility.DisplayDialog(
                "ARQ·AR — Android Configurado",
                $"Configuración lista para Google Play:\n\n" +
                $"• Nombre: {ProductName}\n" +
                $"• Package: {PackageName}\n" +
                $"• Backend: IL2CPP · ARM64 únicamente\n" +
                $"• Target API: 36 (Android 16)\n" +
                $"• Internet Access: Require\n" +
                $"• Active Input Handling: Both\n" +
                $"• Orientación: Portrait\n" +
                $"• Pipeline detectado: {pipeline}\n\n" +
                "Recordá cargar tu licencia de Vuforia Engine 11.4 y tu Keystore antes de compilar el .AAB.",
                "Entendido"
            );
        }

        [MenuItem("ARQ·AR / 2. Armar Escena Principal AR")]
        public static void BuildMainArScene()
        {
            EnsureEventSystem();
            Light sunLight = EnsureDirectionalLight();

            // 1. Vuforia Ground Plane Stage + Plane Finder
            GameObject groundPlaneStage = FindOrCreate("GroundPlaneStage");
            AnchorBehaviour anchor = EnsureComponent<AnchorBehaviour>(groundPlaneStage);

            GameObject planeFinderGo = FindOrCreate("PlaneFinder");
            PlaneFinderBehaviour planeFinder = EnsureComponent<PlaneFinderBehaviour>(planeFinderGo);
            ContentPositioningBehaviour positioning = EnsureComponent<ContentPositioningBehaviour>(planeFinderGo);
            positioning.DuplicateStage = false;
            positioning.AnchorStage = anchor;

            // 2. DynamicHouseRoot + ModelContainer
            GameObject dynamicHouseRoot = FindOrCreate("DynamicHouseRoot");
            dynamicHouseRoot.transform.SetParent(groundPlaneStage.transform, false);
            dynamicHouseRoot.transform.localPosition = Vector3.zero;
            ArqTouchTransform touchTransform = EnsureComponent<ArqTouchTransform>(dynamicHouseRoot);

            GameObject modelContainer = FindOrCreateChild(dynamicHouseRoot, "ModelContainer");
            modelContainer.transform.localPosition = Vector3.zero;

            // 3. Plano ShadowCatcher en Y = 0.01
            GameObject shadowPlane = EnsureShadowCatcherPlane(groundPlaneStage.transform);

            // 4. ArqManager con todos los scripts conectados
            GameObject managerGo = FindOrCreate("ArqManager");
            ArqHousePlacer housePlacer = EnsureComponent<ArqHousePlacer>(managerGo);
            ArqSiteLighting siteLighting = EnsureComponent<ArqSiteLighting>(managerGo);
            ArqModelLayers modelLayers = EnsureComponent<ArqModelLayers>(managerGo);
            ArqSnapshotCapture snapshotCapture = EnsureComponent<ArqSnapshotCapture>(managerGo);
            ArqProjectLibrary projectLibrary = EnsureComponent<ArqProjectLibrary>(managerGo);
            ArqCloudModelLoader modelLoader = EnsureComponent<ArqCloudModelLoader>(managerGo);
            ArqQrScanner qrScanner = EnsureComponent<ArqQrScanner>(managerGo);

            touchTransform.SetHousePlacer(housePlacer);

            // 5. Canvas móvil responsivo con botones grandes para obra
            Canvas canvas = BuildMobileCanvas(
                housePlacer,
                siteLighting,
                modelLayers,
                snapshotCapture,
                qrScanner,
                out Text statusText,
                out Text lockBtnLabel,
                out Text scaleBtnLabel,
                out Slider heightSlider,
                out Text heightLabel,
                out Slider sunSlider,
                out Text sunLabel,
                out Text roofLabel,
                out Text furnitureLabel,
                out Text structureLabel,
                out Text variantLabel,
                out GameObject loadingPanel,
                out Slider progressBar,
                out Text progressLabel,
                out Text projectTitleLabel,
                out GameObject qrOverlay,
                out Text qrHintText,
                out Text qrBtnLabel,
                out GameObject confirmationPanel,
                out Text confirmationText
            );

            // 6. Cablear referencias serializadas en todos los scripts
            WireSerializedRef(housePlacer, "planeFinder", planeFinder);
            WireSerializedRef(housePlacer, "contentPositioning", positioning);
            WireSerializedRef(housePlacer, "groundPlaneStage", groundPlaneStage.transform);
            WireSerializedRef(housePlacer, "dynamicHouseRoot", dynamicHouseRoot.transform);
            WireSerializedRef(housePlacer, "modelContainer", modelContainer.transform);
            WireSerializedRef(housePlacer, "shadowCatcherPlane", shadowPlane.transform);
            WireSerializedRef(housePlacer, "arCamera", Camera.main);
            WireSerializedRef(housePlacer, "statusText", statusText);
            WireSerializedRef(housePlacer, "lockButtonLabel", lockBtnLabel);
            WireSerializedRef(housePlacer, "scaleButtonLabel", scaleBtnLabel);
            WireSerializedRef(housePlacer, "heightOffsetSlider", heightSlider);
            WireSerializedRef(housePlacer, "heightOffsetLabel", heightLabel);

            WireSerializedRef(siteLighting, "sunLight", sunLight);
            WireSerializedRef(siteLighting, "hourSlider", sunSlider);
            WireSerializedRef(siteLighting, "hourLabel", sunLabel);

            WireSerializedRef(modelLayers, "roofButtonLabel", roofLabel);
            WireSerializedRef(modelLayers, "furnitureButtonLabel", furnitureLabel);
            WireSerializedRef(modelLayers, "structureButtonLabel", structureLabel);
            WireSerializedRef(modelLayers, "variantButtonLabel", variantLabel);

            WireSerializedRef(snapshotCapture, "uiCanvas", canvas);
            WireSerializedRef(snapshotCapture, "housePlacer", housePlacer);
            WireSerializedRef(snapshotCapture, "confirmationPanel", confirmationPanel);
            WireSerializedRef(snapshotCapture, "confirmationText", confirmationText);

            WireSerializedRef(modelLoader, "modelContainer", modelContainer.transform);
            WireSerializedRef(modelLoader, "housePlacer", housePlacer);
            WireSerializedRef(modelLoader, "modelLayers", modelLayers);
            WireSerializedRef(modelLoader, "projectLibrary", projectLibrary);
            WireSerializedRef(modelLoader, "loadingPanel", loadingPanel);
            WireSerializedRef(modelLoader, "progressBar", progressBar);
            WireSerializedRef(modelLoader, "progressLabel", progressLabel);
            WireSerializedRef(modelLoader, "projectTitleLabel", projectTitleLabel);

            WireSerializedRef(qrScanner, "modelLoader", modelLoader);
            WireSerializedRef(qrScanner, "housePlacer", housePlacer);
            WireSerializedRef(qrScanner, "qrOverlayPanel", qrOverlay);
            WireSerializedRef(qrScanner, "scanHintText", qrHintText);
            WireSerializedRef(qrScanner, "scanButtonLabel", qrBtnLabel);

            // Vincular evento OnInteractiveHitTest -> HandleInteractiveHitTest
            UnityEventTools.RemovePersistentListener<HitTestResult>(planeFinder.OnInteractiveHitTest, housePlacer.HandleInteractiveHitTest);
            UnityEventTools.AddPersistentListener(planeFinder.OnInteractiveHitTest, housePlacer.HandleInteractiveHitTest);

            EditorSceneManager.MarkSceneDirty(EditorSceneManager.GetActiveScene());
            AssetDatabase.SaveAssets();

            Debug.Log("[ARQ·AR Setup] Escena principal AR armada con GroundPlaneStage, DynamicHouseRoot, ShadowCatcher, ArqManager y Canvas móvil.");
            EditorUtility.DisplayDialog(
                "ARQ·AR — Escena Lista",
                "Se armó la escena principal con:\n\n" +
                "• GroundPlaneStage + PlaneFinder (DuplicateStage = false)\n" +
                "• DynamicHouseRoot + ModelContainer + ArqTouchTransform\n" +
                "• ShadowCatcher en Y = 0.01\n" +
                "• ArqManager con los 7 scripts conectados\n" +
                "• Canvas móvil responsivo (Fijar, 1:1/Maqueta, QR, Foto, Reset, Techo, Hora Solar, Altura, Progreso y Overlay QR)\n\n" +
                "Si todavía no agregaste la ARCamera de Vuforia, insertala desde GameObject → Vuforia Engine → AR Camera.",
                "Perfecto"
            );
        }

        private static GameObject EnsureShadowCatcherPlane(Transform parent)
        {
            Transform existing = parent.Find("ShadowCatcher");
            GameObject plane = existing != null ? existing.gameObject : GameObject.CreatePrimitive(PrimitiveType.Plane);
            plane.name = "ShadowCatcher";
            plane.transform.SetParent(parent, false);
            plane.transform.localPosition = new Vector3(0f, 0.01f, 0f);
            plane.transform.localScale = new Vector3(2.8f, 1f, 2.8f); // 28m x 28m para viviendas estándar

            Collider col = plane.GetComponent<Collider>();
            if (col != null)
            {
                UnityEngine.Object.DestroyImmediate(col);
            }

            Renderer renderer = plane.GetComponent<Renderer>();
            if (renderer != null)
            {
                Material mat = AssetDatabase.LoadAssetAtPath<Material>(ShadowMaterialPath);
                if (mat == null)
                {
                    bool isUrp = GraphicsSettings.currentRenderPipeline != null;
                    string shaderName = isUrp ? "ARQ_AR/ShadowCatcher" : "ARQ_AR/ShadowCatcher_BuiltIn";
                    Shader shader = Shader.Find(shaderName);
                    if (shader != null)
                    {
                        mat = new Material(shader);
                        AssetDatabase.CreateAsset(mat, ShadowMaterialPath);
                    }
                }
                if (mat != null)
                {
                    renderer.sharedMaterial = mat;
                    renderer.shadowCastingMode = ShadowCastingMode.Off;
                    renderer.receiveShadows = true;
                }
            }

            return plane;
        }

        private static Canvas BuildMobileCanvas(
            ArqHousePlacer placer,
            ArqSiteLighting lighting,
            ArqModelLayers layers,
            ArqSnapshotCapture snapshot,
            ArqQrScanner scanner,
            out Text statusText,
            out Text lockBtnLabel,
            out Text scaleBtnLabel,
            out Slider heightSlider,
            out Text heightLabel,
            out Slider sunSlider,
            out Text sunLabel,
            out Text roofLabel,
            out Text furnitureLabel,
            out Text structureLabel,
            out Text variantLabel,
            out GameObject loadingPanel,
            out Slider progressBar,
            out Text progressLabel,
            out Text projectTitleLabel,
            out GameObject qrOverlay,
            out Text qrHintText,
            out Text qrBtnLabel,
            out GameObject confirmationPanel,
            out Text confirmationText)
        {
            GameObject canvasGo = FindOrCreate("ARQ_Canvas");
            Canvas canvas = EnsureComponent<Canvas>(canvasGo);
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;

            CanvasScaler scaler = EnsureComponent<CanvasScaler>(canvasGo);
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1080f, 1920f);
            scaler.matchWidthOrHeight = 0.5f;

            EnsureComponent<GraphicRaycaster>(canvasGo);

            // Limpiar contenido previo del canvas si se vuelve a ejecutar el menú.
            for (int i = canvasGo.transform.childCount - 1; i >= 0; i--)
            {
                UnityEngine.Object.DestroyImmediate(canvasGo.transform.GetChild(i).gameObject);
            }

            // Barra superior: título de obra + estado
            GameObject topBar = CreatePanel(canvasGo.transform, "TopBar", new Vector2(0f, 1f), new Vector2(1f, 1f), new Vector2(0.5f, 1f), new Vector2(0f, -24f), new Vector2(-48f, 150f), new Color(0.07f, 0.10f, 0.15f, 0.80f));
            projectTitleLabel = CreateText(topBar.transform, "ProjectTitle", "ARQ·AR — Sin modelo", 34, TextAnchor.MiddleLeft, Color.white, new Vector2(0f, 0.55f), new Vector2(1f, 1f), new Vector2(28f, -12f), new Vector2(-28f, -4f));
            statusText = CreateText(topBar.transform, "StatusText", "Apuntá al terreno y tocá para ubicar la obra.", 24, TextAnchor.MiddleLeft, new Color(0.84f, 0.89f, 0.96f), new Vector2(0f, 0f), new Vector2(1f, 0.55f), new Vector2(28f, 10f), new Vector2(-28f, 4f));

            // Panel inferior principal de obra
            GameObject bottomPanel = CreatePanel(canvasGo.transform, "BottomControls", new Vector2(0f, 0f), new Vector2(1f, 0f), new Vector2(0.5f, 0f), new Vector2(0f, 24f), new Vector2(-36f, 420f), new Color(0.07f, 0.10f, 0.15f, 0.84f));

            // Fila 1 de acciones principales (botones grandes para dedo en obra)
            CreateButton(bottomPanel.transform, "BtnFijar", "Fijar obra", new Vector2(0.02f, 0.72f), new Vector2(0.32f, 0.94f), new Color(0.11f, 0.31f, 0.85f), out lockBtnLabel, placer.ToggleLock);
            CreateButton(bottomPanel.transform, "BtnEscala", "Escala 1:1", new Vector2(0.35f, 0.72f), new Vector2(0.65f, 0.94f), new Color(0.20f, 0.25f, 0.33f), out scaleBtnLabel, placer.ToggleScalePreset);
            CreateButton(bottomPanel.transform, "BtnQr", "Escanear QR", new Vector2(0.68f, 0.72f), new Vector2(0.98f, 0.94f), new Color(0.09f, 0.52f, 0.38f), out qrBtnLabel, scanner.ToggleScanning);

            // Fila 2 de utilidades y capas
            CreateButton(bottomPanel.transform, "BtnFoto", "Foto", new Vector2(0.02f, 0.48f), new Vector2(0.24f, 0.67f), new Color(0.20f, 0.25f, 0.33f), out _, snapshot.CapturePhoto);
            CreateButton(bottomPanel.transform, "BtnReset", "Reset", new Vector2(0.26f, 0.48f), new Vector2(0.48f, 0.67f), new Color(0.48f, 0.18f, 0.18f), out _, placer.ResetPlacement);
            CreateButton(bottomPanel.transform, "BtnTecho", "Techo: ON", new Vector2(0.50f, 0.48f), new Vector2(0.74f, 0.67f), new Color(0.20f, 0.25f, 0.33f), out roofLabel, layers.ToggleRoof);
            CreateButton(bottomPanel.transform, "BtnMuebles", "Muebles: ON", new Vector2(0.76f, 0.48f), new Vector2(0.98f, 0.67f), new Color(0.20f, 0.25f, 0.33f), out furnitureLabel, layers.ToggleFurniture);

            // Fila 3: Slider Hora Solar + Estructura / Variante
            CreateButton(bottomPanel.transform, "BtnEstructura", "Estructura: ON", new Vector2(0.02f, 0.33f), new Vector2(0.32f, 0.44f), new Color(0.20f, 0.25f, 0.33f), out structureLabel, layers.ToggleStructure);
            CreateButton(bottomPanel.transform, "BtnVariante", "Variante única", new Vector2(0.35f, 0.33f), new Vector2(0.65f, 0.44f), new Color(0.20f, 0.25f, 0.33f), out variantLabel, layers.NextVariant);

            // Sliders de Hora Solar y Altura Y
            sunSlider = CreateLabeledSlider(bottomPanel.transform, "SunSlider", "Sol: 14:30 hs", 6f, 20f, 14.5f, 0.19f, 0.29f, out sunLabel);
            heightSlider = CreateLabeledSlider(bottomPanel.transform, "HeightSlider", "Altura Y: 0.00 m", -1.5f, 1.5f, 0f, 0.05f, 0.15f, out heightLabel);

            // Overlay visual de escaneo QR
            qrOverlay = CreatePanel(canvasGo.transform, "QrOverlayPanel", Vector2.zero, Vector2.one, new Vector2(0.5f, 0.5f), Vector2.zero, Vector2.zero, new Color(0f, 0f, 0f, 0.45f));
            CreatePanel(qrOverlay.transform, "QrReticle", new Vector2(0.20f, 0.32f), new Vector2(0.80f, 0.68f), new Vector2(0.5f, 0.5f), Vector2.zero, Vector2.zero, new Color(1f, 1f, 1f, 0.10f));
            qrHintText = CreateText(qrOverlay.transform, "QrHintText", "Apuntá al código QR de la obra", 32, TextAnchor.MiddleCenter, Color.white, new Vector2(0.1f, 0.22f), new Vector2(0.9f, 0.30f), Vector2.zero, Vector2.zero);
            qrOverlay.SetActive(false);

            // Panel de descarga con barra de progreso real
            loadingPanel = CreatePanel(canvasGo.transform, "LoadingPanel", new Vector2(0.1f, 0.42f), new Vector2(0.9f, 0.58f), new Vector2(0.5f, 0.5f), Vector2.zero, Vector2.zero, new Color(0.07f, 0.10f, 0.15f, 0.94f));
            progressLabel = CreateText(loadingPanel.transform, "ProgressLabel", "Descargando modelo...", 28, TextAnchor.MiddleCenter, Color.white, new Vector2(0.05f, 0.52f), new Vector2(0.95f, 0.90f), Vector2.zero, Vector2.zero);
            progressBar = CreateProgressBar(loadingPanel.transform, "ProgressBar", new Vector2(0.08f, 0.20f), new Vector2(0.92f, 0.42f));
            loadingPanel.SetActive(false);

            // Confirmación de foto guardada
            confirmationPanel = CreatePanel(canvasGo.transform, "SnapshotConfirmPanel", new Vector2(0.12f, 0.80f), new Vector2(0.88f, 0.86f), new Vector2(0.5f, 0.5f), Vector2.zero, Vector2.zero, new Color(0.09f, 0.52f, 0.38f, 0.95f));
            confirmationText = CreateText(confirmationPanel.transform, "ConfirmationText", "Foto guardada", 26, TextAnchor.MiddleCenter, Color.white, Vector2.zero, Vector2.one, new Vector2(16f, 0f), new Vector2(-16f, 0f));
            confirmationPanel.SetActive(false);

            // Garantizar que el slider de sol funcione incluso antes del primer Play
            if (lighting != null && sunSlider != null)
            {
                sunSlider.value = lighting.CurrentSolarHour;
            }

            return canvas;
        }

        private static void SetActiveInputHandlingBoth()
        {
            var assets = AssetDatabase.LoadAllAssetsAtPath("ProjectSettings/ProjectSettings.asset");
            if (assets != null && assets.Length > 0)
            {
                var serialized = new SerializedObject(assets[0]);
                SerializedProperty prop = serialized.FindProperty("activeInputHandler");
                if (prop != null)
                {
                    prop.intValue = 2; // 0 = Old, 1 = New, 2 = Both
                    serialized.ApplyModifiedPropertiesWithoutUndo();
                }
            }
        }

        private static void CheckNoArFoundationConflict()
        {
            string manifestPath = Path.Combine(Directory.GetCurrentDirectory(), "Packages", "manifest.json");
            if (!File.Exists(manifestPath))
            {
                return;
            }

            string text = File.ReadAllText(manifestPath);
            if (text.Contains("com.unity.xr.arfoundation"))
            {
                Debug.LogError("[ARQ·AR Setup] ALERTA CRÍTICA: Se detectó com.unity.xr.arfoundation en Packages/manifest.json. Debe eliminarse porque es incompatible con Vuforia Engine 11.4.");
            }
        }

        private static void EnsureEventSystem()
        {
            if (UnityEngine.Object.FindFirstObjectByType<EventSystem>() != null)
            {
                return;
            }

            var es = new GameObject("EventSystem");
            es.AddComponent<EventSystem>();
            es.AddComponent<StandaloneInputModule>();
        }

        private static Light EnsureDirectionalLight()
        {
            Light light = UnityEngine.Object.FindFirstObjectByType<Light>();
            if (light != null && light.type == LightType.Directional)
            {
                return light;
            }

            var sunGo = new GameObject("Directional Light (Sun)");
            Light sun = sunGo.AddComponent<Light>();
            sun.type = LightType.Directional;
            sun.shadows = LightShadows.Soft;
            sun.intensity = 1.25f;
            sunGo.transform.rotation = Quaternion.Euler(48f, 150f, 0f);
            return sun;
        }

        private static GameObject FindOrCreate(string name)
        {
            GameObject existing = GameObject.Find(name);
            return existing != null ? existing : new GameObject(name);
        }

        private static GameObject FindOrCreateChild(GameObject parent, string name)
        {
            Transform child = parent.transform.Find(name);
            if (child != null) return child.gameObject;
            var go = new GameObject(name);
            go.transform.SetParent(parent.transform, false);
            return go;
        }

        private static T EnsureComponent<T>(GameObject go) where T : Component
        {
            T comp = go.GetComponent<T>();
            return comp != null ? comp : go.AddComponent<T>();
        }

        private static void WireSerializedRef(UnityEngine.Object target, string fieldName, UnityEngine.Object value)
        {
            if (target == null) return;
            var so = new SerializedObject(target);
            SerializedProperty prop = so.FindProperty(fieldName);
            if (prop != null)
            {
                prop.objectReferenceValue = value;
                so.ApplyModifiedPropertiesWithoutUndo();
            }
        }

        private static GameObject CreatePanel(Transform parent, string name, Vector2 anchorMin, Vector2 anchorMax, Vector2 pivot, Vector2 anchoredPos, Vector2 sizeDelta, Color bgColor)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            var rt = go.AddComponent<RectTransform>();
            rt.anchorMin = anchorMin;
            rt.anchorMax = anchorMax;
            rt.pivot = pivot;
            rt.anchoredPosition = anchoredPos;
            rt.sizeDelta = sizeDelta;
            var img = go.AddComponent<UnityEngine.UI.Image>();
            img.color = bgColor;
            return go;
        }

        private static Text CreateText(Transform parent, string name, string content, int fontSize, TextAnchor align, Color color, Vector2 anchorMin, Vector2 anchorMax, Vector2 offsetMin, Vector2 offsetMax)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            var rt = go.AddComponent<RectTransform>();
            rt.anchorMin = anchorMin;
            rt.anchorMax = anchorMax;
            rt.offsetMin = offsetMin;
            rt.offsetMax = offsetMax;

            var text = go.AddComponent<Text>();
            text.text = content;
            text.font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            text.fontSize = fontSize;
            text.alignment = align;
            text.color = color;
            return text;
        }

        private static Button CreateButton(Transform parent, string name, string label, Vector2 anchorMin, Vector2 anchorMax, Color bgColor, out Text labelText, UnityEngine.Events.UnityAction action)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            var rt = go.AddComponent<RectTransform>();
            rt.anchorMin = anchorMin;
            rt.anchorMax = anchorMax;
            rt.offsetMin = Vector2.zero;
            rt.offsetMax = Vector2.zero;

            var img = go.AddComponent<UnityEngine.UI.Image>();
            img.color = bgColor;

            var btn = go.AddComponent<Button>();
            btn.targetGraphic = img;
            if (action != null)
            {
                UnityEventTools.AddPersistentListener(btn.onClick, action);
            }

            labelText = CreateText(go.transform, "Label", label, 24, TextAnchor.MiddleCenter, Color.white, Vector2.zero, Vector2.one, new Vector2(8f, 4f), new Vector2(-8f, -4f));
            return btn;
        }

        private static Slider CreateLabeledSlider(Transform parent, string name, string initialLabel, float min, float max, float val, float minY, float maxY, out Text labelText)
        {
            labelText = CreateText(parent, name + "_Label", initialLabel, 22, TextAnchor.MiddleLeft, new Color(0.88f, 0.91f, 0.96f), new Vector2(0.03f, minY), new Vector2(0.36f, maxY), Vector2.zero, Vector2.zero);
            Slider slider = CreateProgressBar(parent, name, new Vector2(0.38f, minY + 0.015f), new Vector2(0.97f, maxY - 0.015f));
            slider.minValue = min;
            slider.maxValue = max;
            slider.value = val;
            slider.interactable = true;
            return slider;
        }

        private static Slider CreateProgressBar(Transform parent, string name, Vector2 anchorMin, Vector2 anchorMax)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            var rt = go.AddComponent<RectTransform>();
            rt.anchorMin = anchorMin;
            rt.anchorMax = anchorMax;
            rt.offsetMin = Vector2.zero;
            rt.offsetMax = Vector2.zero;

            var bg = CreatePanel(go.transform, "Background", Vector2.zero, Vector2.one, new Vector2(0.5f, 0.5f), Vector2.zero, Vector2.zero, new Color(0.22f, 0.27f, 0.34f));
            var fillArea = new GameObject("Fill Area");
            fillArea.transform.SetParent(go.transform, false);
            var faRt = fillArea.AddComponent<RectTransform>();
            faRt.anchorMin = Vector2.zero;
            faRt.anchorMax = Vector2.one;
            faRt.offsetMin = Vector2.zero;
            faRt.offsetMax = Vector2.zero;

            var fill = CreatePanel(fillArea.transform, "Fill", Vector2.zero, Vector2.one, new Vector2(0.5f, 0.5f), Vector2.zero, Vector2.zero, new Color(0.18f, 0.45f, 0.95f));

            var slider = go.AddComponent<Slider>();
            slider.fillRect = fill.GetComponent<RectTransform>();
            slider.targetGraphic = bg.GetComponent<UnityEngine.UI.Image>();
            slider.minValue = 0f;
            slider.maxValue = 1f;
            slider.value = 0f;
            slider.interactable = false;
            return slider;
        }
    }
}
#endif
