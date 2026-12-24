import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSunState, SOLAR_MIN_HOUR, SOLAR_MAX_HOUR } from './solarMath';

test('computeSunState clamps hours to [6:00, 20:00]', () => {
  const early = computeSunState(2);
  const late = computeSunState(23.5);
  assert.equal(early.hour, SOLAR_MIN_HOUR);
  assert.equal(early.formattedTime, '06:00');
  assert.equal(late.hour, SOLAR_MAX_HOUR);
  assert.equal(late.formattedTime, '20:00');
});

test('computeSunState peaks elevation and intensity near solar noon (13:00)', () => {
  const morning = computeSunState(7.5);
  const noon = computeSunState(13.0);
  const evening = computeSunState(19.0);

  assert.ok(noon.elevationDeg > morning.elevationDeg);
  assert.ok(noon.elevationDeg > evening.elevationDeg);
  assert.ok(noon.intensity > morning.intensity);
  assert.ok(noon.shadowLengthFactor < morning.shadowLengthFactor);
  assert.equal(noon.phaseLabel, 'Mediodía');
  assert.equal(morning.phaseLabel, 'Amanecer');
  assert.equal(evening.phaseLabel, 'Atardecer');
});

test('computeSunState wraps azimuth cleanly with north offset', () => {
  const base = computeSunState(13.0, 0);
  const rotated = computeSunState(13.0, 90);
  assert.equal(base.azimuthDeg, 180);
  assert.equal(rotated.azimuthDeg, 270);

  const wrapped = computeSunState(20.0, 120);
  assert.ok(wrapped.azimuthDeg >= 0 && wrapped.azimuthDeg < 360);
});
