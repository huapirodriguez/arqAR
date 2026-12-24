import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeQrMatrix } from './offlineQrEncoder';

test('encodeQrMatrix produces valid finder patterns, timing patterns, and dimensions', () => {
  const payload = JSON.stringify({
    name: 'Casa Nordelta Lote 42',
    url: 'https://cdn.arqar.app/modelos/casa-nordelta.glb',
    scale: 1,
  });
  const qr = encodeQrMatrix(payload);
  assert.equal(qr.size, 17 + qr.version * 4);
  assert.equal(qr.modules.length, qr.size);
  assert.equal(qr.modules[0].length, qr.size);

  // Top-left finder pattern center (3x3 black)
  for (let r = 2; r <= 4; r++) {
    for (let c = 2; c <= 4; c++) {
      assert.equal(qr.modules[r][c], true);
    }
  }

  // Dark module at (size - 8, 8)
  assert.equal(qr.modules[qr.size - 8][8], true);

  // Timing pattern alternates
  for (let i = 8; i < qr.size - 8; i++) {
    assert.equal(qr.modules[6][i], i % 2 === 0);
    assert.equal(qr.modules[i][6], i % 2 === 0);
  }
});

test('encodeQrMatrix scales version cleanly for short URLs vs longer JSON payloads', () => {
  const shortQr = encodeQrMatrix('https://a.co/x.glb');
  const longQr = encodeQrMatrix(
    JSON.stringify({
      name: 'Vivienda Unifamiliar Barrio Cerrado Los Cedros Etapa 2',
      url: 'https://storage.googleapis.com/arqar-proyectos/los-cedros-lote-118-v2.glb',
      scale: 0.04,
    })
  );
  assert.ok(shortQr.version < longQr.version);
  assert.ok(longQr.version <= 12);
});
