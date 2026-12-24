using UnityEngine;
using UnityEngine.UI;

namespace ArqAr
{
    /// <summary>
    /// Simula el asoleamiento en vivo (de 6:00 a 20:00 hs) ajustando elevación, azimut,
    /// offset de Norte geográfico, temperatura de color e intensidad de la luz direccional.
    /// </summary>
    public class ArqSiteLighting : MonoBehaviour
    {
        public const float MinHour = 6.0f;
        public const float MaxHour = 20.0f;

        [Header("Luz principal del terreno")]
        [SerializeField] private Light sunLight;

        [Header("Parámetros solares")]
        [SerializeField, Range(MinHour, MaxHour)] private float solarHour = 14.5f;
        [SerializeField, Range(0f, 360f)] private float northOffsetDegrees = 0f;
        [SerializeField, Range(20f, 80f)] private float maxElevationDegrees = 62f;

        [Header("Curvas visuales")]
        [SerializeField] private float minIntensity = 0.35f;
        [SerializeField] private float maxIntensity = 1.45f;
        [SerializeField] private Color dawnDuskColor = new Color(1.0f, 0.62f, 0.36f);
        [SerializeField] private Color morningAfternoonColor = new Color(1.0f, 0.90f, 0.74f);
        [SerializeField] private Color noonColor = new Color(1.0f, 0.98f, 0.94f);

        [Header("UI opcional")]
        [SerializeField] private Slider hourSlider;
        [SerializeField] private Text hourLabel;

        public float CurrentSolarHour => solarHour;
        public float NorthOffsetDegrees => northOffsetDegrees;

        private void Awake()
        {
            if (sunLight == null)
            {
                sunLight = FindFirstObjectByType<Light>();
            }

            if (hourSlider != null)
            {
                hourSlider.minValue = MinHour;
                hourSlider.maxValue = MaxHour;
                hourSlider.value = solarHour;
                hourSlider.onValueChanged.AddListener(SetSolarHour);
            }

            ApplyLighting();
        }

        private void OnDestroy()
        {
            if (hourSlider != null)
            {
                hourSlider.onValueChanged.RemoveListener(SetSolarHour);
            }
        }

        public void SetSolarHour(float hour)
        {
            solarHour = Mathf.Clamp(hour, MinHour, MaxHour);
            ApplyLighting();
        }

        public void SetNorthOffset(float degrees)
        {
            northOffsetDegrees = Mathf.Repeat(degrees, 360f);
            ApplyLighting();
        }

        public void ApplyLighting()
        {
            // t = 0 a las 6:00 hs, t = 0.5 a las 13:00 hs (cenit aprox.), t = 1 a las 20:00 hs
            float normalizedDay = Mathf.InverseLerp(MinHour, MaxHour, solarHour);

            // Elevación suave con seno (mínimo 6° cerca del horizonte para mantener sombras largas legibles)
            float elevationDeg = Mathf.Lerp(6f, maxElevationDegrees, Mathf.Sin(normalizedDay * Mathf.PI));

            // Azimut Este (90°) -> Norte (0° / 360°) -> Oeste (270°) + offset geográfico del lote
            float baseAzimuthDeg = Mathf.Lerp(90f, 270f, normalizedDay);
            float azimuthDeg = baseAzimuthDeg + northOffsetDegrees;

            // Intensidad realista vinculada al seno de la altura solar
            float sunFactor = Mathf.Clamp01(Mathf.Sin(normalizedDay * Mathf.PI));
            float intensity = Mathf.Lerp(minIntensity, maxIntensity, Mathf.Pow(sunFactor, 0.75f));

            // Temperatura de color: cálido al amanecer/atardecer, neutro brillante al mediodía
            Color lightColor;
            if (sunFactor < 0.45f)
            {
                lightColor = Color.Lerp(dawnDuskColor, morningAfternoonColor, sunFactor / 0.45f);
            }
            else
            {
                lightColor = Color.Lerp(morningAfternoonColor, noonColor, (sunFactor - 0.45f) / 0.55f);
            }

            if (sunLight != null)
            {
                sunLight.transform.rotation = Quaternion.Euler(elevationDeg, azimuthDeg, 0f);
                sunLight.intensity = intensity;
                sunLight.color = lightColor;
                sunLight.shadows = LightShadows.Soft;
            }

            // Iluminación ambiental equilibrada con la hora para evitar sombras empastadas
            RenderSettings.ambientIntensity = Mathf.Lerp(0.45f, 1.0f, sunFactor);

            if (hourLabel != null)
            {
                int hours = Mathf.FloorToInt(solarHour);
                int minutes = Mathf.RoundToInt((solarHour - hours) * 60f);
                if (minutes >= 60)
                {
                    hours += 1;
                    minutes = 0;
                }
                hourLabel.text = $"Sol: {hours:00}:{minutes:00} hs · Elev {elevationDeg:0}°";
            }
        }
    }
}
