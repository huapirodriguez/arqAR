import { useMemo, useRef, useState } from 'react';
import { Lock, RotateCcw, Unlock } from 'lucide-react';
import { computeSunState, SOLAR_MAX_HOUR, SOLAR_MIN_HOUR } from '../utils/solarMath';

type Variant = 'A' | 'B';

export function ArSimulatorView() {
  const [solarHour, setSolarHour] = useState(14.5);
  const [northOffset, setNorthOffset] = useState(0);
  const [isMaquette, setIsMaquette] = useState(false);
  const [heightOffset, setHeightOffset] = useState(0);
  const [isLocked, setIsLocked] = useState(false);
  const [yawDeg, setYawDeg] = useState(-12);

  const [showRoof, setShowRoof] = useState(true);
  const [showFurniture, setShowFurniture] = useState(true);
  const [showStructure, setShowStructure] = useState(true);
  const [variant, setVariant] = useState<Variant>('A');

  const dragStartRef = useRef<{ x: number; yaw: number } | null>(null);

  const sun = useMemo(
    () => computeSunState(solarHour, northOffset),
    [solarHour, northOffset]
  );

  const handleReset = () => {
    setIsLocked(false);
    setIsMaquette(false);
    setHeightOffset(0);
    setYawDeg(-12);
    setSolarHour(14.5);
    setNorthOffset(0);
    setShowRoof(true);
    setShowFurniture(true);
    setShowStructure(true);
    setVariant('A');
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isLocked) return;
    dragStartRef.current = { x: e.clientX, yaw: yawDeg };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current || isLocked) return;
    const delta = e.clientX - dragStartRef.current.x;
    setYawDeg(Math.max(-45, Math.min(45, dragStartRef.current.yaw + delta * 0.25)));
  };

  const handlePointerUp = () => {
    dragStartRef.current = null;
  };

  const scaleVisual = isMaquette ? 0.56 : 1.0;
  const elevationLiftPx = heightOffset * 28;
  const shadowX = sun.shadowOffsetX * 52 * scaleVisual;
  const shadowY = sun.shadowOffsetY * 24 * scaleVisual;

  // Color de fachada modulado levemente por la luz solar.
  const wallLeftColor = variant === 'A' ? '#F3F4F6' : '#E7E5E4';
  const wallRightColor = variant === 'A' ? '#D1D5DB' : '#D6D3D1';
  const roofColor = variant === 'A' ? '#1E293B' : '#3F3F46';

  const statusMessage = isLocked
    ? 'Obra fijada. Toques bloqueados para recorrer el lote tranquilo.'
    : isMaquette
    ? 'Modo maqueta 1:25 activo. Ideal para revisar el conjunto sobre una mesa.'
    : 'Escala real 1:1 activa. Arrastrá horizontalmente para girar la orientación.';

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-3 border-b border-[#E5E7EB] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium text-[#6B7280]">
            Simulación de ArqSiteLighting.cs · ArqHousePlacer.cs · ArqModelLayers.cs · ShadowCatcher
          </p>
          <h1 className="mt-1.5 text-3xl font-bold tracking-tight text-[#111827] text-balance">
            Simulador de asoleamiento, escala y capas
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#4B5563]">
            Probá el comportamiento exacto de la luz solar entre las 6:00 y las 20:00 hs, la proyección de sombra transparente sobre el terreno, las capas del modelo <code>.GLB</code> y el bloqueo de obra antes de compilar en Android.
          </p>
        </div>

        <p className="max-w-xs text-xs font-medium text-[#374151] md:text-right">
          {statusMessage}
        </p>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.4fr)_360px]">
        <section
          className={`relative overflow-hidden rounded-xl border border-[#E5E7EB] select-none ${
            isLocked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
          }`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          data-testid="ar-simulator-viewport"
          data-scale-mode={isMaquette ? '1:25' : '1:1'}
          data-locked={isLocked ? 'true' : 'false'}
          style={{
            background: `linear-gradient(180deg, ${sun.skyTopHex} 0%, ${sun.skyBottomHex} 62%, #DDE3DA 62%, #CFD7CC 100%)`,
          }}
        >
          {/* Datos solares discretos arriba a la izquierda */}
          <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-start justify-between gap-2 sm:top-4 sm:left-4 sm:right-4 sm:gap-4">
            <div className="rounded-lg bg-white/85 px-2.5 py-1.5 backdrop-blur-xs border border-black/5 sm:px-3 sm:py-2">
              <p className="whitespace-nowrap font-mono text-xs font-semibold text-[#111827] tabular-nums sm:text-sm">
                {sun.formattedTime} hs · {sun.phaseLabel}
              </p>
              <p className="whitespace-nowrap font-mono text-[10px] text-[#4B5563] tabular-nums sm:text-[11px]">
                Elev {sun.elevationDeg}° · Azim {sun.azimuthDeg}°
              </p>
            </div>

            <div className="rounded-lg bg-white/85 px-2.5 py-1.5 text-right backdrop-blur-xs border border-black/5 sm:px-3 sm:py-2">
              <p className="whitespace-nowrap font-mono text-[11px] font-semibold text-[#111827] tabular-nums sm:text-xs">
                {isMaquette ? 'Maqueta 1:25' : 'Escala 1:1'}
              </p>
              <p className="whitespace-nowrap font-mono text-[10px] text-[#4B5563] tabular-nums sm:text-[11px]">
                Y {heightOffset >= 0 ? '+' : ''}
                {heightOffset.toFixed(2)} m · {Math.round(yawDeg)}°
              </p>
            </div>
          </div>

          {/* Escena axonométrica SVG con sombra real en ShadowCatcher */}
          <svg
            viewBox="0 0 760 460"
            className="block h-[420px] w-full sm:h-[460px]"
            role="img"
            aria-label={`Vista previa arquitectónica a las ${sun.formattedTime} horas en escala ${
              isMaquette ? '1:25' : '1:1'
            }`}
          >
            {/* Disco solar posicionado según elevación y azimut */}
            <circle
              cx={380 + Math.cos(((sun.azimuthDeg - 90) * Math.PI) / 180) * 230}
              cy={255 - Math.sin((sun.elevationDeg * Math.PI) / 180) * 195}
              r={32 + sun.sunFactor * 6}
              fill={sun.colorHex}
              opacity={0.22}
            />
            <circle
              cx={380 + Math.cos(((sun.azimuthDeg - 90) * Math.PI) / 180) * 230}
              cy={255 - Math.sin((sun.elevationDeg * Math.PI) / 180) * 195}
              r={18 + sun.sunFactor * 4}
              fill={sun.colorHex}
              opacity={0.95}
            />

            {/* Plano ShadowCatcher (terreno virtual con grilla topográfica) */}
            <g transform="translate(380, 325)">
              <polygon
                points="-270,0 0,-88 270,0 0,88"
                fill="rgba(255,255,255,0.22)"
                stroke="rgba(17,24,39,0.22)"
                strokeWidth="1"
              />
              {[-1, -0.5, 0, 0.5, 1].map((t) => (
                <line
                  key={`g1-${t}`}
                  x1={-135 + t * 135}
                  y1={-44 - t * 44}
                  x2={135 + t * 135}
                  y2={44 - t * 44}
                  stroke="rgba(17,24,39,0.10)"
                  strokeWidth="1"
                />
              ))}
              {[-1, -0.5, 0, 0.5, 1].map((t) => (
                <line
                  key={`g2-${t}`}
                  x1={-135 - t * 135}
                  y1={44 - t * 44}
                  x2={135 - t * 135}
                  y2={-44 - t * 44}
                  stroke="rgba(17,24,39,0.10)"
                  strokeWidth="1"
                />
              ))}

              {/* Sombra proyectada por el shader ArqShadowCatcher */}
              <polygon
                points={`${-105 * scaleVisual + yawDeg * 0.45},${-10 * scaleVisual} ${105 * scaleVisual + yawDeg * 0.45},${-10 * scaleVisual} ${
                  105 * scaleVisual + yawDeg * 0.45 + shadowX
                },${28 * scaleVisual + shadowY} ${-105 * scaleVisual + yawDeg * 0.45 + shadowX},${28 * scaleVisual + shadowY}`}
                fill="rgba(15, 23, 42, 0.28)"
              />

              {/* Contenedor DynamicHouseRoot */}
              <g
                transform={`translate(${yawDeg * 0.45}, ${-elevationLiftPx}) scale(${scaleVisual})`}
              >
                {/* Platea / base en Y = 0 */}
                <polygon
                  points="-118,8 0,-42 118,8 0,58"
                  fill="#94A3B8"
                  stroke="#475569"
                  strokeWidth="1.2"
                />

                {/* Capa Estructura (muros perimetrales, piso interior y columnas) */}
                {showStructure && (
                  <g data-testid="layer-structure">
                    {/* Muros posteriores interiores (visibles cuando el techo está oculto) */}
                    {!showRoof && (
                      <>
                        <polygon
                          points="-108,4 0,-42 0,-116 -108,-78"
                          fill="#CBD5E1"
                          stroke="#475569"
                          strokeWidth="1"
                        />
                        <polygon
                          points="0,-42 108,4 108,-78 0,-116"
                          fill="#E2E8F0"
                          stroke="#475569"
                          strokeWidth="1"
                        />
                        {/* Solado interior */}
                        <polygon
                          points="-106,4 0,-40 106,4 0,48"
                          fill="#ECE6DA"
                          stroke="#9CA3AF"
                          strokeWidth="0.8"
                        />
                        {/* Tabique divisor interior */}
                        <polygon
                          points="-16,-32 -16,-66 36,-44 36,-10"
                          fill="#F3F4F6"
                          stroke="#94A3B8"
                          strokeWidth="0.9"
                        />
                      </>
                    )}

                    {/* Volumen izquierdo principal */}
                    <polygon
                      points="-108,4 -108,-78 0,-32 0,50"
                      fill={wallLeftColor}
                      stroke="#334155"
                      strokeWidth="1.2"
                      opacity={showRoof ? 1 : 0.42}
                    />
                    {/* Volumen derecho */}
                    <polygon
                      points="0,50 0,-32 108,-78 108,4"
                      fill={wallRightColor}
                      stroke="#334155"
                      strokeWidth="1.2"
                      opacity={showRoof ? 1 : 0.42}
                    />
                    {/* Carpinterías / ventanales */}
                    <polygon
                      points="-84,-2 -84,-48 -24,-22 -24,24"
                      fill="#0F172A"
                      opacity={showRoof ? 0.72 : 0.2}
                    />
                    <polygon
                      points="22,22 22,-22 86,-48 86,-4"
                      fill="#1E293B"
                      opacity={showRoof ? 0.68 : 0.2}
                    />
                    {/* Segundo piso en Variante B */}
                    {variant === 'B' && (
                      <g>
                        <polygon
                          points="-76,-66 -76,-126 12,-90 12,-30"
                          fill="#E7E5E4"
                          stroke="#334155"
                          strokeWidth="1.2"
                        />
                        <polygon
                          points="12,-30 12,-90 74,-114 74,-54"
                          fill="#CBD5E1"
                          stroke="#334155"
                          strokeWidth="1.2"
                        />
                      </g>
                    )}
                    {/* Columnas de galería */}
                    <line x1="-102" y1="6" x2="-102" y2="-74" stroke="#1E293B" strokeWidth="3.5" />
                    <line x1="0" y1="50" x2="0" y2="-32" stroke="#1E293B" strokeWidth="3.5" />
                  </g>
                )}

                {/* Capa Muebles interiores visibles al ocultar techo o en transparencia */}
                {showFurniture && (
                  <g data-testid="layer-furniture" opacity={showRoof ? 0.2 : 1}>
                    {/* Sofá */}
                    <polygon points="-70,-6 -34,-21 -12,-11 -48,4" fill="#1D4ED8" stroke="#1E3A8A" strokeWidth="1" />
                    <polygon points="-70,-6 -34,-21 -34,-30 -70,-15" fill="#1E40AF" />
                    {/* Mesa de comedor */}
                    <polygon points="18,-2 48,-15 74,-4 44,9" fill="#92400E" stroke="#78350F" strokeWidth="1" />
                    {/* Isla cocina */}
                    <polygon points="-14,-28 10,-38 30,-29 6,-19" fill="#475569" stroke="#1E293B" strokeWidth="1" />
                  </g>
                )}

                {/* Capa Techos */}
                {showRoof && (
                  <g data-testid="layer-roof">
                    {variant === 'A' ? (
                      <>
                        <polygon
                          points="-126,-78 0,-128 126,-78 0,-28"
                          fill={roofColor}
                          stroke="#0F172A"
                          strokeWidth="1.2"
                        />
                        <polygon
                          points="-126,-78 0,-28 0,-18 -126,-68"
                          fill="#0F172A"
                        />
                        <polygon
                          points="0,-28 126,-78 126,-68 0,-18"
                          fill="#334155"
                        />
                      </>
                    ) : (
                      <>
                        <polygon
                          points="-90,-128 12,-168 88,-132 12,-90"
                          fill={roofColor}
                          stroke="#0F172A"
                          strokeWidth="1.2"
                        />
                        <polygon
                          points="-126,-78 -76,-98 -76,-66 0,-32 0,-22 -126,-70"
                          fill="#0F172A"
                        />
                      </>
                    )}
                  </g>
                )}
              </g>
            </g>

            {/* Indicador de Norte geográfico en esquina inferior izquierda */}
            <g transform="translate(54, 412)">
              <circle r="22" fill="rgba(255,255,255,0.82)" stroke="rgba(17,24,39,0.18)" />
              <g transform={`rotate(${northOffset})`}>
                <polygon points="0,-16 5,0 -5,0" fill="#DC2626" />
                <polygon points="0,16 5,0 -5,0" fill="#64748B" />
              </g>
              <text
                x="0"
                y="-26"
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#111827"
              >
                N
              </text>
            </g>
          </svg>
        </section>

        <aside className="space-y-5 rounded-xl border border-[#E5E7EB] bg-white p-5">
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="sim-solar" className="text-xs font-semibold text-[#374151]">
                Hora solar
              </label>
              <span className="font-mono text-xs font-medium text-[#111827] tabular-nums">
                {sun.formattedTime} hs
              </span>
            </div>
            <input
              id="sim-solar"
              type="range"
              min={SOLAR_MIN_HOUR}
              max={SOLAR_MAX_HOUR}
              step={0.25}
              value={solarHour}
              onChange={(e) => setSolarHour(Number(e.target.value))}
              className="mt-2 w-full accent-[#1D4ED8]"
            />
            <div className="mt-1 flex justify-between font-mono text-[11px] text-[#6B7280] tabular-nums">
              <span>06:00</span>
              <span>13:00</span>
              <span>20:00</span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="sim-north" className="text-xs font-semibold text-[#374151]">
                Offset Norte geográfico
              </label>
              <span className="font-mono text-xs font-medium text-[#111827] tabular-nums">
                {northOffset}°
              </span>
            </div>
            <input
              id="sim-north"
              type="range"
              min={0}
              max={360}
              step={5}
              value={northOffset}
              onChange={(e) => setNorthOffset(Number(e.target.value))}
              className="mt-2 w-full accent-[#1D4ED8]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="sim-height" className="text-xs font-semibold text-[#374151]">
                Ajuste fino de altura Y
              </label>
              <span className="font-mono text-xs font-medium text-[#111827] tabular-nums">
                {heightOffset >= 0 ? '+' : ''}
                {heightOffset.toFixed(2)} m
              </span>
            </div>
            <input
              id="sim-height"
              type="range"
              min={-1.5}
              max={1.5}
              step={0.05}
              disabled={isLocked}
              value={heightOffset}
              onChange={(e) => setHeightOffset(Number(e.target.value))}
              className="mt-2 w-full accent-[#1D4ED8] disabled:opacity-45"
            />
          </div>

          <div className="border-t border-[#E5E7EB] pt-4">
            <p className="text-xs font-semibold text-[#374151]">Escala y colocación</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsMaquette(false)}
                className={`rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
                  !isMaquette
                    ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'border-[#D1D5DB] bg-white text-[#374151] hover:bg-[#F9FAFB]'
                }`}
              >
                Escala 1:1
              </button>
              <button
                type="button"
                onClick={() => setIsMaquette(true)}
                className={`rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
                  isMaquette
                    ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'border-[#D1D5DB] bg-white text-[#374151] hover:bg-[#F9FAFB]'
                }`}
              >
                Maqueta 1:25
              </button>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsLocked((v) => !v)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer ${
                  isLocked
                    ? 'bg-[#111827] text-white'
                    : 'border border-[#D1D5DB] bg-white text-[#111827] hover:bg-[#F9FAFB]'
                }`}
              >
                {isLocked ? (
                  <>
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    Desbloquear
                  </>
                ) : (
                  <>
                    <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                    Fijar obra
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs font-semibold text-[#374151] hover:bg-[#F9FAFB] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </button>
            </div>
          </div>

          <div className="border-t border-[#E5E7EB] pt-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[#374151]">Capas del modelo .GLB</p>
              <div className="flex gap-1">
                {(['A', 'B'] as Variant[]).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setVariant(v)}
                    className={`rounded px-2 py-0.5 text-[11px] font-semibold cursor-pointer ${
                      variant === v
                        ? 'bg-[#111827] text-white'
                        : 'bg-[#F3F4F6] text-[#4B5563] hover:text-[#111827]'
                    }`}
                  >
                    Var. {v}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-2.5 grid grid-cols-3 gap-2">
              <button
                type="button"
                aria-pressed={showRoof}
                onClick={() => setShowRoof((v) => !v)}
                className={`rounded-lg border px-2 py-2 text-xs font-medium cursor-pointer ${
                  showRoof
                    ? 'border-[#111827] bg-[#111827] text-white'
                    : 'border-[#D1D5DB] bg-white text-[#4B5563]'
                }`}
              >
                Techos
              </button>
              <button
                type="button"
                aria-pressed={showFurniture}
                onClick={() => setShowFurniture((v) => !v)}
                className={`rounded-lg border px-2 py-2 text-xs font-medium cursor-pointer ${
                  showFurniture
                    ? 'border-[#111827] bg-[#111827] text-white'
                    : 'border-[#D1D5DB] bg-white text-[#4B5563]'
                }`}
              >
                Muebles
              </button>
              <button
                type="button"
                aria-pressed={showStructure}
                onClick={() => setShowStructure((v) => !v)}
                className={`rounded-lg border px-2 py-2 text-xs font-medium cursor-pointer ${
                  showStructure
                    ? 'border-[#111827] bg-[#111827] text-white'
                    : 'border-[#D1D5DB] bg-white text-[#4B5563]'
                }`}
              >
                Estructura
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
