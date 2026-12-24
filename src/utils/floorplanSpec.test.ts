import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampRoomToGrid,
  computeFloorplanMetrics,
  FLOORPLAN_PRESETS,
  GRID_COLS,
  GRID_ROWS,
} from './floorplanSpec.ts';

test('computeFloorplanMetrics calculates covered, semi-covered, pool and 2-story area', () => {
  const oneFloor = computeFloorplanMetrics(FLOORPLAN_PRESETS[0].spec);
  assert.equal(oneFloor.coveredGroundM2, 5 * 4 + 3 * 3 + 2 * 3 + 5 * 3);
  assert.equal(oneFloor.coveredTotalM2, oneFloor.coveredGroundM2);
  assert.equal(oneFloor.semiCoveredM2, 5 * 2);
  assert.equal(oneFloor.poolM2, 6 * 2);

  const twoFloor = computeFloorplanMetrics(FLOORPLAN_PRESETS[1].spec);
  assert.equal(twoFloor.coveredTotalM2, Math.round(twoFloor.coveredGroundM2 * 1.75));
});

test('clampRoomToGrid keeps rooms inside grid bounds with minimum 2x2 size', () => {
  const clamped = clampRoomToGrid({
    id: 't1',
    type: 'dormitorio',
    label: 'D',
    x: 99,
    y: -4,
    w: 1,
    d: 5,
  });
  assert.equal(clamped.w, 2);
  assert.equal(clamped.x, GRID_COLS - 2);
  assert.equal(clamped.y, 0);
  assert.ok(clamped.y + clamped.d <= GRID_ROWS);
});
