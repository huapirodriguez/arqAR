using System;
using System.Collections;
using System.IO;
using UnityEngine;
using UnityEngine.UI;

namespace ArqAr
{
    /// <summary>
    /// Captura la vista AR ocultando el Canvas de interfaz durante 1 frame,
    /// guarda el PNG en Application.persistentDataPath/Capturas y muestra confirmación.
    /// </summary>
    public class ArqSnapshotCapture : MonoBehaviour
    {
        [Header("UI a ocultar durante la captura")]
        [SerializeField] private Canvas uiCanvas;
        [SerializeField] private ArqHousePlacer housePlacer;

        [Header("Confirmación en pantalla")]
        [SerializeField] private GameObject confirmationPanel;
        [SerializeField] private Text confirmationText;
        [SerializeField] private float confirmationDuration = 2.8f;

        private bool _isCapturing;
        private Coroutine _confirmationRoutine;

        public string LastSavedPath { get; private set; }

        public void CapturePhoto()
        {
            if (_isCapturing)
            {
                return;
            }

            StartCoroutine(CaptureRoutine());
        }

        private IEnumerator CaptureRoutine()
        {
            _isCapturing = true;
            bool previousCanvasState = uiCanvas != null && uiCanvas.enabled;

            if (uiCanvas != null)
            {
                uiCanvas.enabled = false;
            }

            // Esperar al final del frame renderizado sin UI
            yield return new WaitForEndOfFrame();

            Texture2D screenshot = ScreenCapture.CaptureScreenshotAsTexture();

            if (uiCanvas != null)
            {
                uiCanvas.enabled = previousCanvasState;
            }

            if (screenshot != null)
            {
                try
                {
                    string folder = Path.Combine(Application.persistentDataPath, "Capturas");
                    Directory.CreateDirectory(folder);

                    string fileName = $"ARQ_AR_{DateTime.Now:yyyyMMdd_HHmmss}.png";
                    string fullPath = Path.Combine(folder, fileName);

                    byte[] pngBytes = screenshot.EncodeToPNG();
                    File.WriteAllBytes(fullPath, pngBytes);
                    LastSavedPath = fullPath;

                    ShowConfirmation($"Foto guardada: {fileName}");
                    if (housePlacer != null)
                    {
                        housePlacer.SetStatus($"Captura guardada en el equipo ({fileName}).");
                    }
                }
                catch (Exception ex)
                {
                    ShowConfirmation("Error al guardar la foto.");
                    Debug.LogError($"[ARQ·AR Snapshot] Error guardando PNG: {ex.Message}");
                }
                finally
                {
                    Destroy(screenshot);
                }
            }
            else
            {
                ShowConfirmation("No se pudo capturar la pantalla.");
            }

            _isCapturing = false;
        }

        private void ShowConfirmation(string message)
        {
            if (confirmationText != null)
            {
                confirmationText.text = message;
            }

            if (confirmationPanel == null)
            {
                return;
            }

            if (_confirmationRoutine != null)
            {
                StopCoroutine(_confirmationRoutine);
            }

            _confirmationRoutine = StartCoroutine(ConfirmationTimer());
        }

        private IEnumerator ConfirmationTimer()
        {
            confirmationPanel.SetActive(true);
            yield return new WaitForSeconds(confirmationDuration);
            confirmationPanel.SetActive(false);
            _confirmationRoutine = null;
        }
    }
}
