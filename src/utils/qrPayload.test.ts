import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateQrForm,
  buildQrPayload,
  addProjectToHistory,
  MAX_HISTORY_ENTRIES,
  type ProjectHistoryItem,
} from './qrPayload';

test('validateQrForm rejects empty, HTTP, invalid URL, and out-of-range scale', () => {
  assert.equal(
    validateQrForm({ name: 'Casa', url: '', scale: '1', mode: 'json' }).valid,
    false
  );
  assert.equal(
    validateQrForm({ name: 'Casa', url: 'http://cdn.ejemplo.com/a.glb', scale: '1', mode: 'json' }).valid,
    false
  );
  assert.equal(
    validateQrForm({ name: 'Casa', url: 'no-es-una-url', scale: '1', mode: 'json' }).valid,
    false
  );
  assert.equal(
    validateQrForm({ name: 'Casa', url: 'https://cdn.ejemplo.com/a.glb', scale: '0', mode: 'json' }).valid,
    false
  );
  assert.equal(
    validateQrForm({ name: '', url: 'https://cdn.ejemplo.com/a.glb', scale: '1', mode: 'json' }).valid,
    false
  );
});

test('validateQrForm accepts valid HTTPS URL and direct_url without name', () => {
  const res = validateQrForm({
    name: '',
    url: 'https://cdn.arqar.app/modelos/casa-delta.glb',
    scale: '0.04',
    mode: 'direct_url',
  });
  assert.equal(res.valid, true);
  assert.equal(res.parsedScale, 0.04);
  assert.equal(res.normalizedName, 'casa delta');
});

test('buildQrPayload formats JSON contract or raw HTTPS URL', () => {
  const json = buildQrPayload('Casa Lote 42', 'https://cdn.arqar.app/c42.glb', 1, 'json');
  const parsed = JSON.parse(json);
  assert.deepEqual(parsed, {
    name: 'Casa Lote 42',
    url: 'https://cdn.arqar.app/c42.glb',
    scale: 1,
  });

  const direct = buildQrPayload('Casa Lote 42', 'https://cdn.arqar.app/c42.glb', 1, 'direct_url');
  assert.equal(direct, 'https://cdn.arqar.app/c42.glb');
});

test('addProjectToHistory deduplicates by URL and caps at 25 entries', () => {
  let list: ProjectHistoryItem[] = [];
  for (let i = 0; i < 30; i++) {
    list = addProjectToHistory(list, {
      name: `Obra ${i}`,
      url: `https://cdn.arqar.app/obra-${i}.glb`,
      scale: 1,
      mode: 'json',
      payload: `{"name":"Obra ${i}","url":"https://cdn.arqar.app/obra-${i}.glb","scale":1}`,
    });
  }
  assert.equal(list.length, MAX_HISTORY_ENTRIES);
  assert.equal(list[0].name, 'Obra 29');

  const updated = addProjectToHistory(list, {
    name: 'Obra 20 Actualizada',
    url: 'https://cdn.arqar.app/obra-20.glb',
    scale: 0.04,
    mode: 'json',
    payload: '{}',
  });
  assert.equal(updated.length, MAX_HISTORY_ENTRIES);
  assert.equal(updated[0].name, 'Obra 20 Actualizada');
});
