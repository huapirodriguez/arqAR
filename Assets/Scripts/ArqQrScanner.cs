using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Threading.Tasks;
using UnityEngine;
using UnityEngine.UI;
using Vuforia;
using ZXing;
using ZXing.Common;
using Image = Vuforia.Image;

namespace ArqAr
{
    /// <summary>
    /// Escanea códigos QR directamente desde el feed GRAYSCALE de Vuforia (NO usa WebCamTexture).
    /// Usa ZXing.Net BarcodeReaderGeneric (sin System.Drawing) compatible con IL2CPP / Android ARM64.
    /// Decodifica en hilo secundario cada 0.25 s y despacha el resultado al hilo principal con ConcurrentQueue.
    /// </summary>
    public class ArqQrScanner : MonoBehaviour
    {
        [Header("Dependencias")]
        [SerializeField] private ArqCloudModelLoader modelLoader;
        [SerializeField] private ArqHousePlacer housePlacer;

        [Header("Overlay visual de escaneo")]
        [SerializeField] private GameObject qrOverlayPanel;
        [SerializeField] private Text scanHintText;
        [SerializeField] private Text scanButtonLabel;

        [Header("Rendimiento y batería")]
        [SerializeField] private float decodeIntervalSeconds = 0.25f;

        private BarcodeReaderGeneric _barcodeReader;
        private readonly ConcurrentQueue<string> _decodedQueue = new ConcurrentQueue<string>();

        private bool _isScanning;
        private bool _frameFormatRegistered;
        private volatile bool _isDecodeInFlight;
        private float _nextDecodeTime;
        private byte[] _grayBufferCopy;

        public bool IsScanning => _isScanning;
        public event Action<string> OnQrDecoded;

        private void Awake()
        {
            _barcodeReader = new BarcodeReaderGeneric
            {
                AutoRotate = true,
                Options = new DecodingOptions
                {
                    TryHarder = true,
                    PossibleFormats = new List<BarcodeFormat> { BarcodeFormat.QR_CODE }
                }
            };

            if (qrOverlayPanel != null)
            {
                qrOverlayPanel.SetActive(false);
            }

            UpdateButtonLabel();
        }

        private void OnDisable()
        {
            StopScanning();
        }

        private void OnDestroy()
        {
            StopScanning();
        }

        public void ToggleScanning()
        {
            if (_isScanning)
            {
                StopScanning();
            }
            else
            {
                StartScanning();
            }
        }

        public void StartScanning()
        {
            if (_isScanning)
            {
                return;
            }

            if (VuforiaBehaviour.Instance == null || VuforiaBehaviour.Instance.CameraDevice == null)
            {
                housePlacer?.SetStatus("La cámara AR todavía se está iniciando. Probá en un segundo.");
                return;
            }

            bool enabledFormat = VuforiaBehaviour.Instance.CameraDevice.SetFrameFormat(PixelFormat.GRAYSCALE, true);
            if (!enabledFormat)
            {
                housePlacer?.SetStatus("No se pudo activar el modo de lectura QR en esta cámara.");
                return;
            }

            _frameFormatRegistered = true;
            _isScanning = true;
            _nextDecodeTime = Time.unscaledTime + 0.1f;

            if (qrOverlayPanel != null)
            {
                qrOverlayPanel.SetActive(true);
            }

            if (scanHintText != null)
            {
                scanHintText.text = "Apuntá al código QR de la obra";
            }

            UpdateButtonLabel();
            housePlacer?.SetStatus("Escáner QR activo. Encuadrá el código del plano o WhatsApp.");
        }

        public void StopScanning()
        {
            if (!_isScanning && !_frameFormatRegistered)
            {
                return;
            }

            _isScanning = false;

            if (_frameFormatRegistered && VuforiaBehaviour.Instance != null && VuforiaBehaviour.Instance.CameraDevice != null)
            {
                VuforiaBehaviour.Instance.CameraDevice.SetFrameFormat(PixelFormat.GRAYSCALE, false);
            }

            _frameFormatRegistered = false;

            if (qrOverlayPanel != null)
            {
                qrOverlayPanel.SetActive(false);
            }

            UpdateButtonLabel();
        }

        private void Update()
        {
            // Despachar resultados del hilo secundario en el hilo principal de Unity.
            while (_decodedQueue.TryDequeue(out string payload))
            {
                HandleDecodedQr(payload);
            }

            if (!_isScanning || _isDecodeInFlight || Time.unscaledTime < _nextDecodeTime)
            {
                return;
            }

            _nextDecodeTime = Time.unscaledTime + decodeIntervalSeconds;
            TryCaptureAndDecodeFrame();
        }

        private void TryCaptureAndDecodeFrame()
        {
            if (VuforiaBehaviour.Instance == null || VuforiaBehaviour.Instance.CameraDevice == null)
            {
                return;
            }

            Image image = VuforiaBehaviour.Instance.CameraDevice.GetCameraImage(PixelFormat.GRAYSCALE);
            if (image == null || !image.IsValid() || image.Pixels == null || image.BufferWidth <= 0 || image.BufferHeight <= 0)
            {
                return;
            }

            int width = image.BufferWidth;
            int height = image.BufferHeight;
            int requiredLength = width * height;

            if (_grayBufferCopy == null || _grayBufferCopy.Length != requiredLength)
            {
                _grayBufferCopy = new byte[requiredLength];
            }

            // Copiar píxeles respetando Stride antes de ir a Task.Run porque Vuforia recicla el buffer nativo.
            byte[] src = image.Pixels;
            int stride = image.Stride > 0 ? image.Stride : width;

            if (stride == width && src.Length >= requiredLength)
            {
                Buffer.BlockCopy(src, 0, _grayBufferCopy, 0, requiredLength);
            }
            else
            {
                for (int y = 0; y < height; y++)
                {
                    int srcOffset = y * stride;
                    int dstOffset = y * width;
                    if (srcOffset + width <= src.Length && dstOffset + width <= _grayBufferCopy.Length)
                    {
                        Buffer.BlockCopy(src, srcOffset, _grayBufferCopy, dstOffset, width);
                    }
                }
            }

            byte[] frameSnapshot = _grayBufferCopy;
            _isDecodeInFlight = true;

            Task.Run(() =>
            {
                try
                {
                    var luminance = new RGBLuminanceSource(
                        frameSnapshot,
                        width,
                        height,
                        RGBLuminanceSource.BitmapFormat.Gray8
                    );

                    Result result = _barcodeReader.Decode(luminance);
                    if (result != null && !string.IsNullOrWhiteSpace(result.Text))
                    {
                        _decodedQueue.Enqueue(result.Text);
                    }
                }
                catch (Exception)
                {
                    // Ignorar frames aislados corruptos o ilegibles durante el movimiento de cámara.
                }
                finally
                {
                    _isDecodeInFlight = false;
                }
            });
        }

        private void HandleDecodedQr(string payload)
        {
            StopScanning();
            OnQrDecoded?.Invoke(payload);

            if (modelLoader != null)
            {
                modelLoader.LoadFromQrOrUrl(payload);
            }
            else
            {
                housePlacer?.SetStatus($"QR leído: {payload}");
            }
        }

        private void UpdateButtonLabel()
        {
            if (scanButtonLabel != null)
            {
                scanButtonLabel.text = _isScanning ? "Cerrar QR" : "Escanear QR";
            }
        }
    }
}
