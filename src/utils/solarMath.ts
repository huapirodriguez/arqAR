export const SOLAR_MIN_HOUR = 6.0;
export const SOLAR_MAX_HOUR = 20.0;

export interface SolarState {
  hour: number;
  formattedTime: string;
  elevationDeg: number;
  azimuthDeg: number;
  intensity: number;
  sunFactor: number;
  colorHex: string;
  skyTopHex: string;
  skyBottomHex: string;
  ambientIntensity: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
  shadowLengthFactor: number;
  phaseLabel: string;
}

interface Rgb {
  r: number;
  g: number;
  b: number;
}

const DAWN_DUSK: Rgb = { r: 255, g: 158, b: 92 };
const MID_DAY_WARM: Rgb = { r: 255, g: 230, b: 189 };
const NOON_WHITE: Rgb = { r: 255, g: 250, b: 240 };

const SKY_DAWN_TOP: Rgb = { r: 44, g: 62, b: 99 };
const SKY_NOON_TOP: Rgb = { r: 109, g: 156, b: 214 };
const SKY_DAWN_BOTTOM: Rgb = { r: 245, g: 186, b: 138 };
const SKY_NOON_BOTTOM: Rgb = { r: 228, g: 238, b: 248 };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(a: Rgb, b: Rgb, t: number): Rgb {
  const k = clamp(t, 0, 1);
  return {
    r: Math.round(lerp(a.r, b.r, k)),
    g: Math.round(lerp(a.g, b.g, k)),
    b: Math.round(lerp(a.b, b.b, k)),
  };
}

function rgbToHex({ r, g, b }: Rgb): string {
  const toHex = (n: number) => clamp(n, 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Port exacto de la matemática solar de Assets/Scripts/ArqSiteLighting.cs
 * para previsualizar elevación, azimut, color, intensidad y proyección de sombra.
 */
export function computeSunState(
  rawHour: number,
  northOffsetDegrees = 0,
  maxElevationDegrees = 62
): SolarState {
  const hour = clamp(rawHour, SOLAR_MIN_HOUR, SOLAR_MAX_HOUR);
  const normalizedDay = (hour - SOLAR_MIN_HOUR) / (SOLAR_MAX_HOUR - SOLAR_MIN_HOUR);
  const sunFactor = clamp(Math.sin(normalizedDay * Math.PI), 0, 1);

  const elevationDeg = lerp(6, maxElevationDegrees, sunFactor);
  const baseAzimuthDeg = lerp(90, 270, normalizedDay);
  const azimuthDeg = ((baseAzimuthDeg + northOffsetDegrees) % 360 + 360) % 360;

  const intensity = lerp(0.35, 1.45, Math.pow(sunFactor, 0.75));
  const ambientIntensity = lerp(0.45, 1.0, sunFactor);

  const lightRgb =
    sunFactor < 0.45
      ? lerpRgb(DAWN_DUSK, MID_DAY_WARM, sunFactor / 0.45)
      : lerpRgb(MID_DAY_WARM, NOON_WHITE, (sunFactor - 0.45) / 0.55);

  const skyTop = lerpRgb(SKY_DAWN_TOP, SKY_NOON_TOP, Math.pow(sunFactor, 0.65));
  const skyBottom = lerpRgb(SKY_DAWN_BOTTOM, SKY_NOON_BOTTOM, Math.pow(sunFactor, 0.65));

  // Proyección de sombra sobre el plano del terreno (inversa al vector del sol).
  const elevRad = (elevationDeg * Math.PI) / 180;
  const azimRad = (azimuthDeg * Math.PI) / 180;
  const shadowLengthFactor = clamp(1 / Math.tan(elevRad), 0.35, 2.8);
  const shadowOffsetX = -Math.sin(azimRad) * shadowLengthFactor;
  const shadowOffsetY = Math.cos(azimRad) * shadowLengthFactor;

  let totalMinutes = Math.round(hour * 60);
  if (totalMinutes > SOLAR_MAX_HOUR * 60) totalMinutes = SOLAR_MAX_HOUR * 60;
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  const formattedTime = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;

  let phaseLabel = 'Mediodía';
  if (hour < 8.5) phaseLabel = 'Amanecer';
  else if (hour < 11.5) phaseLabel = 'Mañana';
  else if (hour < 15.0) phaseLabel = 'Mediodía';
  else if (hour < 18.0) phaseLabel = 'Tarde';
  else phaseLabel = 'Atardecer';

  return {
    hour,
    formattedTime,
    elevationDeg: Math.round(elevationDeg * 10) / 10,
    azimuthDeg: Math.round(azimuthDeg * 10) / 10,
    intensity: Math.round(intensity * 100) / 100,
    sunFactor: Math.round(sunFactor * 1000) / 1000,
    colorHex: rgbToHex(lightRgb),
    skyTopHex: rgbToHex(skyTop),
    skyBottomHex: rgbToHex(skyBottom),
    ambientIntensity: Math.round(ambientIntensity * 100) / 100,
    shadowOffsetX: Math.round(shadowOffsetX * 1000) / 1000,
    shadowOffsetY: Math.round(shadowOffsetY * 1000) / 1000,
    shadowLengthFactor: Math.round(shadowLengthFactor * 100) / 100,
    phaseLabel,
  };
}
