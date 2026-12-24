using UnityEngine;
using UnityEngine.EventSystems;

namespace ArqAr
{
    /// <summary>
    /// Gestos táctiles sobre la casa colocada en AR:
    /// - 1 dedo: rotación en eje Y.
    /// - 2 dedos (pinch): escala uniforme con límites configurables.
    /// Ignora gestos iniciados sobre UI y respeta IsLocked / IsPlaced de ArqHousePlacer.
    /// </summary>
    public class ArqTouchTransform : MonoBehaviour
    {
        [Header("Dependencias")]
        [SerializeField] private ArqHousePlacer housePlacer;

        [Header("Sensibilidad y límites")]
        [SerializeField] private float rotationSpeed = 0.25f;
        [SerializeField] private float pinchScaleSensitivity = 0.002f;
        [SerializeField] private float minScale = 0.02f;
        [SerializeField] private float maxScale = 2.5f;

        private bool _isDraggingSingle;
        private bool _isPinching;
        private float _previousPinchDistance;

        private void Update()
        {
            if (housePlacer != null && (!housePlacer.IsPlaced || housePlacer.IsLocked))
            {
                _isDraggingSingle = false;
                _isPinching = false;
                return;
            }

            int touchCount = Input.touchCount;

            if (touchCount == 1)
            {
                _isPinching = false;
                HandleSingleTouch(Input.GetTouch(0));
            }
            else if (touchCount == 2)
            {
                _isDraggingSingle = false;
                HandlePinch(Input.GetTouch(0), Input.GetTouch(1));
            }
            else
            {
                _isDraggingSingle = false;
                _isPinching = false;
            }
        }

        private void HandleSingleTouch(Touch touch)
        {
            if (IsPointerOverUi(touch.fingerId))
            {
                if (touch.phase == TouchPhase.Began)
                {
                    _isDraggingSingle = false;
                }
                return;
            }

            switch (touch.phase)
            {
                case TouchPhase.Began:
                    _isDraggingSingle = true;
                    break;

                case TouchPhase.Moved:
                    if (_isDraggingSingle)
                    {
                        float yawDelta = -touch.deltaPosition.x * rotationSpeed;
                        transform.Rotate(0f, yawDelta, 0f, Space.Self);
                    }
                    break;

                case TouchPhase.Ended:
                case TouchPhase.Canceled:
                    _isDraggingSingle = false;
                    break;
            }
        }

        private void HandlePinch(Touch first, Touch second)
        {
            if (IsPointerOverUi(first.fingerId) || IsPointerOverUi(second.fingerId))
            {
                return;
            }

            float currentDistance = Vector2.Distance(first.position, second.position);

            if (first.phase == TouchPhase.Began || second.phase == TouchPhase.Began || !_isPinching)
            {
                _isPinching = true;
                _previousPinchDistance = currentDistance;
                return;
            }

            float delta = currentDistance - _previousPinchDistance;
            _previousPinchDistance = currentDistance;

            if (Mathf.Abs(delta) < 0.01f)
            {
                return;
            }

            float currentScale = transform.localScale.x;
            float scaleFactor = 1f + (delta * pinchScaleSensitivity);
            float nextScale = Mathf.Clamp(currentScale * scaleFactor, minScale, maxScale);
            transform.localScale = Vector3.one * nextScale;
        }

        private static bool IsPointerOverUi(int fingerId)
        {
            return EventSystem.current != null && EventSystem.current.IsPointerOverGameObject(fingerId);
        }

        public void SetHousePlacer(ArqHousePlacer placer)
        {
            housePlacer = placer;
        }
    }
}
