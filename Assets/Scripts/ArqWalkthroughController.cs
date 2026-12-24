using System;
using UnityEngine;
using UnityEngine.UI;

namespace ArqAr
{
    /// <summary>
    /// Permite recorrer la casa a escala real 1:1 caminando con el teléfono en AR
    /// (tracking 6DoF de Vuforia Ground Plane) o saltando entre ambientes (Living, Cocina, Baño, Dormitorio)
    /// desplazando la raíz del modelo para que la persona quede parada exactamente dentro del ambiente elegido.
    /// </summary>
    public class ArqWalkthroughController : MonoBehaviour
    {
        [Serializable]
        public struct RoomPoint
        {
            public string roomName;
            [Tooltip("Posición local dentro de houseRoot donde queda parada la persona (a nivel de piso).")]
            public Vector3 localFloorOffset;
        }

        [Header("Referencias")]
        [SerializeField] private Transform houseRoot;
        [SerializeField] private Camera arCamera;
        [SerializeField] private ArqHousePlacer housePlacer;
        [SerializeField] private Text statusText;

        [Header("Puntos interiores (opcionales, en coordenadas locales del .GLB)")]
        [SerializeField] private RoomPoint[] roomPoints =
        {
            new RoomPoint { roomName = "Living", localFloorOffset = new Vector3(0f, 0f, -1.5f) },
            new RoomPoint { roomName = "Cocina", localFloorOffset = new Vector3(2.8f, 0f, -2.2f) },
            new RoomPoint { roomName = "Baño", localFloorOffset = new Vector3(-3.2f, 0f, -2.4f) },
            new RoomPoint { roomName = "Dormitorio", localFloorOffset = new Vector3(-1.5f, 3.3f, -1.2f) },
        };

        [Header("Opciones")]
        [SerializeField] private bool disableTouchTransformWhileWalking = true;
        [SerializeField] private ArqTouchTransform touchTransform;

        private bool isInsideWalkMode;
        private Vector3 savedHouseLocalPos;

        public bool IsInsideWalkMode => isInsideWalkMode;

        /// <summary>
        /// Activa el modo recorrido 1:1 (bloquea la casa para caminar libremente por las habitaciones).
        /// </summary>
        public void EnterRealScaleWalkMode()
        {
            if (houseRoot == null || arCamera == null) return;

            if (!isInsideWalkMode)
            {
                savedHouseLocalPos = houseRoot.localPosition;
            }

            if (housePlacer != null)
            {
                housePlacer.SetScaleReal();
                housePlacer.SetLocked(true);
            }

            isInsideWalkMode = true;

            if (disableTouchTransformWhileWalking && touchTransform != null)
            {
                touchTransform.enabled = false;
            }

            UpdateStatus("Modo recorrido 1:1 activo. Caminá con el celular para atravesar la casa.");
        }

        /// <summary>
        /// Desplaza el modelo para posicionar al usuario dentro del ambiente seleccionado (ej. "Baño").
        /// Ideal para terrenos chicos o cuando el cliente quiere ver cómo queda un ambiente específico al instante.
        /// </summary>
        public void JumpToRoom(string roomName)
        {
            if (houseRoot == null || arCamera == null) return;

            if (!isInsideWalkMode)
            {
                EnterRealScaleWalkMode();
            }

            for (int i = 0; i < roomPoints.Length; i++)
            {
                if (!string.Equals(roomPoints[i].roomName, roomName, StringComparison.OrdinalIgnoreCase))
                    continue;

                Vector3 camPos = arCamera.transform.position;
                Vector3 desiredLocalWorld = houseRoot.TransformPoint(roomPoints[i].localFloorOffset);
                Vector3 delta = new Vector3(
                    camPos.x - desiredLocalWorld.x,
                    (camPos.y - 1.62f) - desiredLocalWorld.y,
                    camPos.z - desiredLocalWorld.z
                );

                houseRoot.position += delta;
                UpdateStatus($"Estás dentro de: {roomPoints[i].roomName}. Girá el celular para recorrerlo.");
                return;
            }

            UpdateStatus($"Ambiente '{roomName}' no configurado en roomPoints.");
        }

        /// <summary>
        /// Sale del modo interior y restaura la posición original de la casa sobre el terreno.
        /// </summary>
        public void ExitWalkMode()
        {
            if (houseRoot != null && isInsideWalkMode)
            {
                houseRoot.localPosition = savedHouseLocalPos;
            }

            isInsideWalkMode = false;

            if (touchTransform != null)
            {
                touchTransform.enabled = true;
            }

            if (housePlacer != null)
            {
                housePlacer.SetLocked(false);
            }

            UpdateStatus("Saliste al exterior. Podés rotar o reubicar la casa.");
        }

        /// <summary>
        /// Avance virtual en metros sin necesidad de caminar físicamente (útil dentro de lotes chicos).
        /// </summary>
        public void StepForward(float meters)
        {
            if (houseRoot == null || arCamera == null) return;
            Vector3 flatForward = Vector3.ProjectOnPlane(arCamera.transform.forward, Vector3.up).normalized;
            houseRoot.position -= flatForward * meters;
        }

        private void UpdateStatus(string message)
        {
            if (statusText != null)
            {
                statusText.text = message;
            }
        }
    }
}
