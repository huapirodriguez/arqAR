import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeGroundingOffset,
  filterExperiences,
  parseIncomingQrPayload,
  upsertCustomExperience,
  type ArExperience,
} from './experiencesHelper.ts';

const SAMPLE: ArExperience[] = [
  {
    id: 'a',
    name: 'Casa Nordelta Lote 42',
    location: 'Tigre, Buenos Aires',
    studio: 'Estudio Sur',
    areaM2: 310,
    floors: 2,
    defaultScaleMode: '1:1',
    defaultScale: 1,
    houseType: 'nordelta',
    thumbnail: '/x.jpg',
    offlineCached: true,
    updatedAtIso: '2026-12-01T12:00:00Z',
  },
  {
    id: 'b',
    name: 'Dúplex Los Cedros',
    location: 'Córdoba',
    studio: 'Taller Alto',
    areaM2: 185,
    floors: 2,
    defaultScaleMode: '1:25',
    defaultScale: 0.04,
    houseType: 'cedros',
    thumbnail: '/y.jpg',
    offlineCached: false,
    updatedAtIso: '2026-12-02T12:00:00Z',
  },
];

test('filterExperiences filters by scale mode, offline flag and search text', () => {
  assert.equal(filterExperiences(SAMPLE, 'todas', '').length, 2);
  assert.equal(filterExperiences(SAMPLE, 'offline', '').length, 1);
  assert.equal(filterExperiences(SAMPLE, '1:1', '')[0].id, 'a');
  assert.equal(filterExperiences(SAMPLE, '1:25', '')[0].id, 'b');
  assert.equal(filterExperiences(SAMPLE, 'todas', 'córdoba')[0].id, 'b');
});

test('parseIncomingQrPayload accepts JSON payload and direct HTTPS URL and rejects HTTP', () => {
  const okJson = parseIncomingQrPayload('{"name":"Obra Pilar","url":"https://cdn.ejemplo.com/casa.glb","scale":0.04}');
  assert.equal(okJson.ok, true);
  if (okJson.ok) {
    assert.equal(okJson.name, 'Obra Pilar');
    assert.equal(okJson.scale, 0.04);
  }

  const okUrl = parseIncomingQrPayload('https://cdn.ejemplo.com/lote-14_final.glb');
  assert.equal(okUrl.ok, true);
  if (okUrl.ok) {
    assert.equal(okUrl.name, 'lote 14 final');
    assert.equal(okUrl.scale, 1);
  }

  const badHttp = parseIncomingQrPayload('http://inseguro.com/casa.glb');
  assert.equal(badHttp.ok, false);
});

test('upsertCustomExperience deduplicates by glbUrl and keeps newest first', () => {
  const item: ArExperience = { ...SAMPLE[0], id: 'c1', glbUrl: 'https://cdn.ejemplo.com/a.glb' };
  const dup: ArExperience = { ...SAMPLE[1], id: 'c2', glbUrl: 'https://CDN.ejemplo.com/a.glb' };
  const next = upsertCustomExperience([item], dup);
  assert.equal(next.length, 1);
  assert.equal(next[0].id, 'c2');
});

test('computeGroundingOffset centers X/Z and snaps minY to 0', () => {
  const off = computeGroundingOffset({ minX: -2, maxX: 6, minY: 1.5, minZ: -5, maxZ: 1 });
  assert.deepEqual(off, { x: -2, y: -1.5, z: 2 });
});
