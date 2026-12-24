using System;
using UnityEngine;
using UnityEngine.UI;
using Vuforia;

namespace ArqAr
{
    /// <summary>
    /// Controla la colocación de la casa sobre el terreno usando Vuforia Ground Plane.
    /// Administra escala real (1:1) vs maqueta (1:25), bloqueo de obra, ajuste fino de altura Y
    /// y mensajes de estado en español argentino.
    /// </summary>
    public class ArqHousePlacer : MonoBehaviour
    {
        public const float ScaleReal = 1.0f;
        public const float ScaleMaquette = 0.04f; // 1:25

        [Header("Referencias de Vuforia")]
        [SerializeField] private PlaneFinderBehaviour planeFinder;
        [SerializeField] private ContentPositioningBehaviour contentPositioning;
        [SerializeField] private Transform groundPlaneStage;

        [Header("Raíz de la obra")]
        [SerializeField] private Transform dynamicHouseRoot;
        [SerializeField] private Transform modelContainer;
        [SerializeField] private Transform shadowCatcherPlane;
        [SerializeField] private Camera arCamera;

        [Header("UI de estado y controles")]
        [SerializeField] private Text statusText;
        [SerializeField] private Text lockButtonLabel;
        [SerializeField] private Text scaleButtonLabel;
        [SerializeField] private Slider heightOffsetSlider;
        [SerializeField] private Text heightOffsetLabel;

        [Header("Configuración de altura (metros)")]
        [SerializeField] private float minHeightOffset = -1.5f;
        [SerializeField] private float maxHeightOffset = 1.5f;

        public bool IsPlaced { get; private set; }
        public bool IsLocked { get; private set; }
        public bool IsMaquetteMode { get; private set; }
        public float CurrentHeightOffset { get; private set; }

        public event Action<bool> OnLockChanged;
        public event Action<bool> OnPlacementChanged;
        public event Action<float> OnScaleChanged;

        private Vector3 _baseHouseLocalPos = Vector3.zero;
        private float _modelDefaultScale = ScaleReal;

        private void Awake()
        {
            if (arCamera == null)
            {
                arCamera = Camera.main;
            }

            if (contentPositioning != null)
            {
                // Obligatorio: mantener siempre una sola instancia de la casa en escena.
                contentPositioning.DuplicateStage = false;
                contentPositioning.OnContentPlaced.AddListener(HandleContentPlaced);
            }

            if (dynamicHouseRoot != null)
            {
                _baseHouseLocalPos = dynamicHouseRoot.localPosition;
                dynamicHouseRoot.gameObject.SetActive(false);
            }

            if (shadowCatcherPlane != null)
            {
                shadowCatcherPlane.gameObject.SetActive(false);
            }

            if (heightOffsetSlider != null)
            {
                heightOffsetSlider.minValue = minHeightOffset;
                heightOffsetSlider.maxValue = maxHeightOffset;
                heightOffsetSlider.value = 0f;
                heightOffsetSlider.onValueChanged.AddListener(SetHeightOffset);
            }

            UpdateLockVisuals();
            UpdateScaleVisuals();
            UpdateHeightLabel();
            SetStatus("Mové el celular lento apuntando al suelo para detectar el terreno.");
        }

        private void OnDestroy()
        {
            if (contentPositioning != null)
            {
                contentPositioning.OnContentPlaced.RemoveListener(HandleContentPlaced);
            }

            if (heightOffsetSlider != null)
            {
                heightOffsetSlider.onValueChanged.RemoveListener(SetHeightOffset);
            }
        }

        /// <summary>
        /// Callback vinculado al evento OnInteractiveHitTest de PlaneFinderBehaviour.
        /// Ignora toques accidentales si la obra ya está fijada.
        /// </summary>
        public void HandleInteractiveHitTest(HitTestResult result)
        {
            if (IsLocked || result == null)
            {
                return;
            }

            if (contentPositioning != null)
            {
                contentPositioning.PositionContentAtPlaneAnchor(result);
            }
        }

        /// <summary>
        /// Callback disparado cuando Vuforia posiciona el GroundPlaneStage en el suelo real.
        /// </summary>
        private void HandleContentPlaced(GameObject placedStage)
        {
            if (IsLocked)
            {
                return;
            }

            IsPlaced = true;

            if (dynamicHouseRoot != null)
            {
                dynamicHouseRoot.gameObject.SetActive(true);
                ApplyHeightOffset();
                OrientFrontTowardCamera();
            }

            if (shadowCatcherPlane != null)
            {
                shadowCatcherPlane.gameObject.SetActive(true);
                shadowCatcherPlane.localPosition = new Vector3(0f, 0.01f, 0f);
            }

            OnPlacementChanged?.Invoke(true);
            SetStatus("¡Obra ubicada! Girá con 1 dedo, escalá con 2 o tocá \"Fijar obra\".");
        }

        /// <summary>
        /// Orienta la fachada frontal de la casa hacia la cámara usando únicamente el eje Y.
        /// </summary>
        public void OrientFrontTowardCamera()
        {
            if (dynamicHouseRoot == null || arCamera == null)
            {
                return;
            }

            Vector3 lookDirection = arCamera.transform.position - dynamicHouseRoot.position;
            lookDirection.y = 0f;

            if (lookDirection.sqrMagnitude > 0.0001f)
            {
                dynamicHouseRoot.rotation = Quaternion.LookRotation(lookDirection.normalized, Vector3.up);
            }
        }

        /// <summary>
        /// Alterna entre fijar la obra (deshabilita PlaneFinder y bloquea gestos) o desbloquearla.
        /// </summary>
        public void ToggleLock()
        {
            SetLocked(!IsLocked);
        }

        public void SetLocked(bool locked)
        {
            IsLocked = locked;

            if (planeFinder != null)
            {
                planeFinder.enabled = !IsLocked;
            }

            UpdateLockVisuals();
            OnLockChanged?.Invoke(IsLocked);

            if (IsLocked)
            {
                SetStatus("Obra fijada. Toques bloqueados para recorrer el lote tranquilo.");
            }
            else if (IsPlaced)
            {
                SetStatus("Obra desbloqueada. Podés rotar, escalar o tocar el piso para reubicar.");
            }
            else
            {
                SetStatus("Listo para ubicar. Apuntá al terreno y tocá la pantalla.");
            }
        }

        /// <summary>
        /// Reinicia la ubicación para volver a colocar la casa en otro sector del terreno.
        /// </summary>
        public void ResetPlacement()
        {
            IsPlaced = false;
            IsLocked = false;
            CurrentHeightOffset = 0f;

            if (heightOffsetSlider != null)
            {
                heightOffsetSlider.SetValueWithoutNotify(0f);
            }
            UpdateHeightLabel();

            if (planeFinder != null)
            {
                planeFinder.enabled = true;
            }

            if (dynamicHouseRoot != null)
            {
                dynamicHouseRoot.localPosition = _baseHouseLocalPos;
                dynamicHouseRoot.localRotation = Quaternion.identity;
                dynamicHouseRoot.gameObject.SetActive(false);
            }

            if (shadowCatcherPlane != null)
            {
                shadowCatcherPlane.gameObject.SetActive(false);
            }

            UpdateLockVisuals();
            OnLockChanged?.Invoke(false);
            OnPlacementChanged?.Invoke(false);
            SetStatus("Ubicación reiniciada. Apuntá al suelo y tocá para posicionar la casa.");
        }

        /// <summary>
        /// Cambia rápidamente entre escala real 1:1 y maqueta 1:25.
        /// </summary>
        public void ToggleScalePreset()
        {
            if (IsMaquetteMode)
            {
                SetScaleReal();
            }
            else
            {
                SetScaleMaquette();
            }
        }

        public void SetScaleReal()
        {
            IsMaquetteMode = false;
            ApplyScale(_modelDefaultScale);
            UpdateScaleVisuals();
            SetStatus("Escala real 1:1 activa. Mostrá la casa en tamaño verdadero.");
        }

        public void SetScaleMaquette()
        {
            IsMaquetteMode = true;
            ApplyScale(_modelDefaultScale * ScaleMaquette);
            UpdateScaleVisuals();
            SetStatus("Modo maqueta 1:25 activo. Ideal para ver todo el conjunto sobre una mesa.");
        }

        /// <summary>
        /// Establece la escala base provista por el QR o metadatos del proyecto.
        /// </summary>
        public void SetDefaultModelScale(float scale)
        {
            _modelDefaultScale = Mathf.Clamp(scale, 0.01f, 10f);
            float applied = IsMaquetteMode ? _modelDefaultScale * ScaleMaquette : _modelDefaultScale;
            ApplyScale(applied);
        }

        private void ApplyScale(float uniformScale)
        {
            if (dynamicHouseRoot != null)
            {
                dynamicHouseRoot.localScale = Vector3.one * uniformScale;
            }
            OnScaleChanged?.Invoke(uniformScale);
        }

        /// <summary>
        /// Ajuste fino de altura en el eje Y para compensar pendientes o desniveles del terreno.
        /// </summary>
        public void SetHeightOffset(float offsetMeters)
        {
            CurrentHeightOffset = Mathf.Clamp(offsetMeters, minHeightOffset, maxHeightOffset);
            ApplyHeightOffset();
            UpdateHeightLabel();
        }

        private void ApplyHeightOffset()
        {
            if (dynamicHouseRoot == null)
            {
                return;
            }

            Vector3 pos = _baseHouseLocalPos;
            pos.y += CurrentHeightOffset;
            dynamicHouseRoot.localPosition = pos;

            if (shadowCatcherPlane != null)
            {
                shadowCatcherPlane.localPosition = new Vector3(0f, pos.y + 0.01f, 0f);
            }
        }

        public void SetStatus(string message)
        {
            if (statusText != null)
            {
                statusText.text = message;
            }
        }

        public Transform GetModelContainer()
        {
            return modelContainer != null ? modelContainer : dynamicHouseRoot;
        }

        private void UpdateLockVisuals()
        {
            if (lockButtonLabel != null)
            {
                lockButtonLabel.text = IsLocked ? "Desbloquear" : "Fijar obra";
            }
        }

        private void UpdateScaleVisuals()
        {
            if (scaleButtonLabel != null)
            {
                scaleButtonLabel.text = IsMaquetteMode ? "Escala 1:25" : "Escala 1:1";
            }
        }

        private void UpdateHeightLabel()
        {
            if (heightOffsetLabel != null)
            {
                heightOffsetLabel.text = $"Altura Y: {CurrentHeightOffset:+0.00;-0.00;0.00} m";
            }
        }
    }
}
